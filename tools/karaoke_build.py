#!/usr/bin/env python3
"""Каталог «Караоке» для «Стрима» (src/bsstream.js, вкладка «Караоке» рядом с «Новым годом»).

Владелец 2026-12-11: «раздел караоке как в системах караоке, песни с YouTube». Поиск по всему YouTube даёт грязные
названия (из 39 наших песен «Исполнитель — Песня» разбирались 10), поэтому песни берём только с проверенных караоке-каналов,
у которых название всегда одного вида. Каждую песню проверяем через oEmbed: видео, которое нельзя показывать в чужом
приложении (401) или удалённое (404), в каталог не идёт.

Владелец 2026-12-30: «искал «Любэ» — ни одна песня не вышла, «О море, море» тоже не ищет». Песни были на «Калинке»,
но среди старых видео канала (Любэ, Пугачёва, Антонов, Цой, Магомаев — 1500–3300-е от новых), а мы смотрели 1500
последних и брали 900 «наших». Теперь «Калинка» и MnogoNotka — целиком, «наших» — 3000 самых просматриваемых; одна и та же
песня с разных каналов — одна запись; одно имя исполнителя — одно написание («ЛЮБЭ» и «Любэ» — нет).

Ревью 2026-12-31: со всего канала шло и не караоке (у MnogoNotka — пианино-каверы, «ПОЮ … кавер», мемы; у «Калинки» —
стримы и реклама) — теперь в названии должно быть «караоке», пианино-каверы — не песни. «Новогодние» — только по названию
песни и по началу слова («Ёлка — Хочу», «Малиновый закат», «Фиксипелка» — не новогодние). ТВ хранит «Мои песни», «Пели
недавно» и очередь по id видео, а каталог качает каждый ТВ: песня, которая уже в каталоге на ТВ (ветка ny-data), остаётся
в нём со своими разделами, если она не мусор по новым правилам и её можно показывать; новая копия такой песни не добавляется.

Запуск: python tools/karaoke_build.py OUT  → OUT/karaoke.json
        python tools/karaoke_build.py --self-test

karaoke.json: {"b": дата, "s": [[id, песня, исполнитель, секунды], ...], "c": {раздел: [номера в s], ...}}
Разделы: ny (новогодние), kids (детские), pop (популярное), ru (наши), world (зарубежные), uz (узбекские).
"""
import collections
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

UA = 'Mozilla/5.0 (SunicApps karaoke-build)'
# каталог, который уже на ТВ: его песни остаются (ТВ хранит «Мои песни», «Пели недавно» и очередь по id видео)
PUB_URL = 'https://raw.githubusercontent.com/sunic007/lampa-samsung/ny-data/karaoke.json'
# только «… (Караоке)» в конце названия: на канале есть и каверы, и клипы с текстом («(Текст Lyrics)»)
KARAOKE_ONLY = re.compile(r'[(\[](караоке|karaoke)[)\]]\s*$', re.I)
# «(Караоке)» в скобках («Калинка» так подписывает все песни; без скобок там стримы, конкурсы, реклама, трейлер канала)
KARAOKE_BR = re.compile(r'[(\[][^)\]]*(караоке|karaoke)', re.I)
# слово «караоке» где угодно («● караоке | MnogoNotka»; без него у MnogoNotka — пианино-каверы, «ПОЮ … кавер», мемы)
KARAOKE_WORD = re.compile(r'караоке|karaoke', re.I)
# (id канала, название, раздел, сколько последних видео смотреть[, каким должно быть название])
CHANNELS = [
    # весь канал (~3700 песен, 2026-12-30): старые хиты — среди первых видео
    ('UC2XLrPeYgf0n1W2HG4XgXpA', 'Калинка Караоке', 'ru', 6000, KARAOKE_BR),
    # тот же автор: «ЛЮБЭ — Конь» (19 млн просмотров), «Кукушка» Гагариной; остальное там — каверы
    ('UCCmFDKAKbiTJg9NWsGk5nEA', 'Калинка Live', 'ru', 300, KARAOKE_ONLY),
    ('UCfHPrVIc0QavHNRvCwugWbQ', 'MnogoNotka', 'ru', 3000, KARAOKE_WORD),
    # «Фактор-2 — Красавица», «Танцы Минус — Город сказка», «Комбинация — American Boy» — их нет на «Калинке»
    ('UCl6Y8rlQPwq64QFlTkJQaoA', 'KAS Karaoke All Stars', 'ru', 1500, KARAOKE_WORD),
    ('UCJPG0yyVK5n447UncibX1ew', 'Караоке Stepnoy', 'ru', 1200, KARAOKE_ONLY),
    ('UCOZPhZevLZfdFRfQynflx8g', 'Караоке для детей', 'kids', 600),
    # Sing King (15 млн) запрещает показ в чужих приложениях (oEmbed 401) — в Lampa не играет; зарубежные — с тех, кто разрешает
    # Stingray пишет и «Wham! - Last Christmas (Karaoke Version)», и «Last Christmas - Wham! | KARAOKE WITH LYRICS» — во втором
    # виде песня и исполнитель у нас меняются местами (~30 песен; ревью 2026-12-31, отложено)
    ('UCYi9TC1HC_U2kaRAK6I4FSQ', 'Stingray Karaoke', 'world', 1200),
    ('UCrk8mp-ugqtAbjif6JARjlw', 'Zoom Karaoke', 'world', 800),
    ('UCWLqO9ztz16a_Ko4YB9PnFQ', 'Party Tyme Karaoke', 'world', 800),
    # узбекские — весь канал (~1750 песен; владелец 2026-12-11: «добавь песни узбекских исполнителей» — Фаррух Зокиров и др.)
    ('UCRR37yX_y353K_05tIQfp9g', 'Milliy Karaoke', 'uz', 2500),
]
PER_CAT = {'ru': 3000, 'world': 700, 'kids': 300, 'uz': 2000}
POP = 150
DMIN, DMAX = 50, 900
DSAME = 20      # песни без исполнителя с одним названием — одна песня, если длина отличается не больше чем на столько секунд
# новогодняя — по названию песни (не исполнителя), слово — с начала: «Ёлка — Хочу», «Малиновый закат», «Фиксипелка»,
# «Новый Мерин» — нет; «qora» (узб. «чёрный»), «qorong'u» («тёмный») — не «qor» («снег»), «Santana» — не «Santa».
# У зарубежных — и по полю исполнителя (is_ny): у Stingray «Last Christmas - Wham! | …» песня оказывается там
NY_WORD = re.compile(r'(?<!\w)(нов(ый|ого|ом|ым)\s+год|новогод|рождеств|ёлк|елк|ёлоч|елоч|дед мороз|снегурочк|зимн|снег|'
                     r'christmas|xmas|santa(?!na)|jingle|snowman|new year|navidad|yangi yil|qor(?![ao]))', re.I)
KIDS_WORD = re.compile(r'(детск|для детей|мультфильм|м/ф|из мультика|kids)', re.I)
# пианино-каверы («ЛСП - МОНЕТКА ● на пианино | Piano Cover ● + КАРАОКЕ»), но не «● караоке на пианино» — так MnogoNotka
# подписывает и караоке; просто «cover» — нет: «Біля Тополі (Cover Гурт Enej) ● караоке» — караоке
BAD = re.compile(r'(#shorts|reaction|реакция|урок|tutorial|trailer|трейлер|live stream|трансляц|24/7|топ ?\d+|top ?\d+|'
                 r'сборник|подборк|(?<!little )\bmix\b|medley|non ?stop|нон ?стоп|\d+ ?час|\d+ ?hour|угадай|guess the|викторин|quiz|челлендж|challenge|\bdars\b|darslari|fle[sc]h ?mob|flash ?mob|'
                 r'(?<!караоке )(?<!karaoke )на пианино|piano cover)', re.I)
EMOJI = re.compile('[\U00010000-\U0010FFFF☀-➿⬀-⯿️‍]+')
# хвосты названий: «(Караоке)», «(Karaoke Version)», «[Караоке]», «● караоке | MnogoNotka», «| Karaoke», «- минус»
TAIL = re.compile(r'\s*([(\[][^)\]]*(караоке|karaoke|минус|instrumental|lyrics|version|текст|original key|with vocals|'
                  r'piano|акустик|acoustic)[^)\]]*[)\]]|[●|•].*$|(?<=\S)\s+(караоке|karaoke)\b.*$|\s+with lyrics$)', re.I)
POPBY = re.compile(r'\s*[(\[](?:made )?popular(?:ized)? by ([^)\]]+)[)\]]', re.I)
EXTRA = re.compile(r'\s*[(\[][^)\]]*(edit|remaster|from |ost|radio|official)[^)\]]*[)\]]', re.I)
SPLIT = re.compile(r'\s+[-–—]\s+')
# метка перед песней у MnogoNotka: «🔥 Хит TikTok | Мышка-Сосиска ● караоке» — иначе десятки песен назывались «Хит TikTok»
TIKTOK = re.compile(r'^хит\s+(tik\s*tok|тик\s*ток)\w*\s*\|\s*', re.I)
# военные песни без исполнителя: «Катюша / Военные песни (Караоке)» («Калинка») и «Катюша (военная песня)» (MnogoNotka) —
# исполнитель «Военные песни»: одна песня с двух каналов — одна запись
SLASH = re.compile(r'^([^/]+?) / ([^/]+)$')
WAR = re.compile(r'^(.+?)\s*\(военная песня\)$', re.I)
# песни, которые ищут по припеву, а не по названию: к названию — припев в скобках
ALSO = {('муслим магомаев', 'синяя вечность'): 'О море, море'}
# кого ищут под другим именем: песни группы «Кино» «Калинка» подписывает «Виктор Цой» — найдутся и «кино», и «цой»
AKA = {'виктор цой': 'Кино (Виктор Цой)', 'кино': 'Кино (Виктор Цой)'}


def tidy(t):
    t = EMOJI.sub(' ', t or '')
    t = re.sub(r'#[\w-]+', ' ', t)
    return re.sub(r'\s+', ' ', t).strip(' -|•·,.:;')


def split_top(t):
    """«Исполнитель - Песня» → [исполнитель, песня]; тире в скобках не делит: «Jingle Bells (Рождественская песня - колядка)»."""
    for m in SPLIT.finditer(t):
        h = t[:m.start()]
        if h.count('(') <= h.count(')') and h.count('[') <= h.count(']'):
            return [h, t[m.end():]]
    return [t]


def parse(title, kind):
    """Название видео → (песня, исполнитель) или None. Исполнитель может быть пустым (детские, народные)."""
    t = tidy(title)
    if not t or BAD.search(t):
        return None
    t = re.sub(r'^party tyme karaoke\s*[-–—]\s*', '', t, flags=re.I)
    t = TIKTOK.sub('', t)
    by = POPBY.search(t)                              # «Jingle Bell Rock (Made Popular By Bobby Helms)»
    if by:
        t = POPBY.sub('', t)
    for _ in range(3):                                # хвостов бывает несколько: «(Karaoke Version) [Lyrics]»
        t2 = TAIL.sub('', t).strip(' -|•·,.:;')
        if t2 == t:
            break
        t = t2
    if not t:
        return None
    if by:
        return t.strip(' "«»')[:80], by.group(1).strip()[:60]
    m = re.match(r'^[«"](.+?)[»"]\s*\((.+?)\)$', t)  # «"Новый год к нам мчится" (Дискотека Авария - Новогодняя)»
    if m:
        return m.group(1).strip(), SPLIT.split(m.group(2), 1)[0].strip()
    t = EXTRA.sub('', t).strip()
    parts = split_top(t)
    if len(parts) == 2 and parts[0] and parts[1]:
        a, s = parts
        if kind == 'world' and re.match(r'(christmas carols|traditional)$', a, re.I):
            a = ''
        return s.strip(' "«»')[:80], a.strip()[:60]
    m = WAR.match(t)
    if m:
        return m.group(1).strip(' "«»')[:80], 'Военные песни'
    m = SLASH.match(t) if kind == 'ru' and KARAOKE_BR.search(title or '') else None
    if m:                                             # «Катюша / Военные песни (Караоке)»: после « / » — исполнитель
        return m.group(1).strip(' "«»')[:80], m.group(2).strip()[:60]
    return t.strip(' "«»')[:80], ''


def key(t):
    """Имя или название для сравнения: без регистра и знаков, ё = е."""
    return re.sub(r'\W+', ' ', (t or '').lower().replace('ё', 'е')).strip()


def rename(s, a):
    """(песня, исполнитель) → с припевом в названии (ALSO) и под именем, под которым ищут (AKA)."""
    also = ALSO.get((key(a), key(s)))
    if also:
        s = s + ' (' + also + ')'
    return s, AKA.get(key(a), a)


def canon_artists(songs):
    """Одно имя — одно написание: «ЛЮБЭ» и «Любэ», «Пугачева» и «Пугачёва» — иначе в «Исполнители А–Я» их два.
    Берём то, что чаще; поровну — не заглавными буквами. С «@» (так MnogoNotka пишет ютуберов: «@FixEye») — только если
    другого написания нет: имена с «@» ТВ в «Исполнители А–Я» не показывает."""
    seen = collections.defaultdict(collections.Counter)
    for x in songs:
        if x['a']:
            seen[key(x['a'])][x['a']] += 1
    best = {k: max(c.items(), key=lambda kv: (not kv[0].startswith('@'), kv[1], not kv[0].isupper(), kv[0]))[0]
            for k, c in seen.items()}
    for x in songs:
        if x['a']:
            x['a'] = best[key(x['a'])]


def dkey(x):
    """Ключ песни для повторов: раздел, исполнитель, название. Без исполнителя — только название из двух слов и больше
    («Кукутики» у разных песен одно и то же)."""
    s = key(x['s'])
    if x['a']:
        return x['k'], key(x['a']), s
    return (x['k'], '', s) if len(s.split()) >= 2 else None


def same(k, x, y):
    """x и y с одним ключом k — одна песня: с исполнителем — да, без исполнителя — если и длина почти та же (DSAME)."""
    return bool(k[1]) or abs(x['d'] - y['d']) <= DSAME


def dedupe(songs, taken=None):
    """Новые песни: одна песня с нескольких каналов одного раздела («Калинка» и MnogoNotka поют одни хиты) — одна запись.
    Песня уже есть в каталоге на ТВ (taken: ключ → её записи) — новая копия не добавляется, а место песни в списках — по
    самой просматриваемой копии. Остальные копии — по просмотрам: первая идёт в каталог, вторая — запасная (x['alt']), если
    первую нельзя показывать; новогодняя или детская — если так у любой."""
    groups, out = collections.OrderedDict(), []
    for x in songs:
        k = dkey(x)
        if k is None:
            x['alt'] = None
            out.append(x)
            continue
        old = [y for y in (taken or {}).get(k, ()) if same(k, x, y)]
        for y in old:
            y['v'] = max(y['v'], x['v'])
        if not old:
            groups.setdefault(k, []).append(x)
    for k, xs in groups.items():
        xs.sort(key=lambda x: -x['v'])
        one = []                                      # [[копии одной песни], ...]
        for x in xs:
            for g in one:
                if same(k, g[0], x):
                    g.append(x)
                    break
            else:
                one.append([x])
        for g in one:
            c, v = set(), 0
            for y in g:
                c |= y['c']
                v = max(v, y['v'])
            for y in g[:2]:
                y['c'], y['v'] = set(c), v
            g[0]['alt'] = g[1] if len(g) > 1 else None
            out.append(g[0])
    return out


def yt_dlp(cid, n):
    url = 'https://www.youtube.com/channel/' + cid + '/videos'
    try:
        out = subprocess.run([sys.executable, '-m', 'yt_dlp', '--flat-playlist', '-J', '--no-warnings', '--playlist-end', str(n), url],
                             capture_output=True, text=True, timeout=900)
        j = json.loads(out.stdout)
    except Exception as e:
        print('yt-dlp', cid, 'нет:', str(e)[:80])
        return []
    return [{'id': x.get('id'), 'title': x.get('title'), 'duration': x.get('duration'), 'views': x.get('view_count')}
            for x in j.get('entries') or []]


def embeddable(vid):
    """oEmbed: 200 — можно показывать в приложении; 401 — запрещено владельцем; 404 — удалено. Сеть упала — считаем можно."""
    u = 'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=' + vid
    for n in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=15):
                return True
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404):
                return False
            time.sleep(2 + 3 * n)             # 429 / 5xx — YouTube просит подождать: ждём и спрашиваем снова
        except Exception:
            time.sleep(1)
    return True                               # так и не ответил — не знаем; лучше оставить, чем потерять песню


def is_ny(s, a, kind):
    """Новогодняя — по названию песни, не по исполнителю («Ёлка — Хочу» — нет) и не по хвостам названия видео. У зарубежных —
    и по полю исполнителя: Stingray пишет и «Last Christmas - Wham! | KARAOKE WITH LYRICS», и тогда песня у нас в поле
    исполнителя (песня и исполнитель местами — отложено; 17 таких песен уже в «Новогодних» на ТВ)."""
    return bool(NY_WORD.search(s) or kind == 'world' and NY_WORD.search(a))


def take(title, kind, need=None):
    """Название видео канала → (песня, исполнитель, новогодняя ли) или None — не караоке по правилам канала (need), не песня
    (BAD) или не разбирается."""
    if need and not need.search(title or ''):
        return None
    p = parse(title, kind)
    if not p:
        return None
    s, a = rename(*p)
    return s, a, is_ny(p[0], p[1], kind)


def song(e, kind, need=None):
    """Видео канала (id, title, duration, views) → песня каталога или None: длина DMIN–DMAX, название годится (take)."""
    vid, d, title = e.get('id') or '', e.get('duration'), e.get('title') or ''
    if not re.fullmatch(r'[\w-]{11}', vid) or d is None or not (DMIN <= d <= DMAX):
        return None
    p = take(title, kind, need)
    if not p:
        return None
    cats = {kind}
    if p[2]:
        cats.add('ny')
    if kind != 'world' and kind != 'uz' and KIDS_WORD.search(title):
        cats.add('kids')
    return {'id': vid, 's': p[0], 'a': p[1], 'd': int(d), 'v': int(e.get('views') or 0), 'c': cats, 'k': kind}


def kind_of(c):
    """Раздел песни по её разделам в каталоге: наша детская песня — «ru», с канала детских песен — «kids»."""
    for k in ('ru', 'world', 'uz', 'kids'):
        if k in c:
            return k
    return 'ru'


def published():
    """Каталог, который сейчас на ТВ (ветка ny-data): {id: {s, a, d, c — разделы ru/world/uz/kids}}. Не скачался — None."""
    try:
        with urllib.request.urlopen(urllib.request.Request(PUB_URL, headers={'User-Agent': UA}), timeout=30) as r:
            j = json.loads(r.read().decode('utf-8'))
        sec = collections.defaultdict(set)
        for c in ('ru', 'world', 'uz', 'kids'):
            for i in j['c'].get(c) or []:
                sec[i].add(c)
        out = {}
        for i, x in enumerate(j['s']):
            if isinstance(x, list) and len(x) >= 4 and isinstance(x[0], str) and re.fullmatch(r'[\w-]{11}', x[0]) and x[1]:
                out[x[0]] = {'id': x[0], 's': str(x[1]), 'a': str(x[2] or ''), 'd': int(x[3] or 0), 'c': set(sec[i])}
        return out
    except Exception as e:
        print('каталог с ТВ не скачался:', str(e)[:80])
        return None


def gather(chans, pub, emb=embeddable, log=print):
    """Видео каналов → (песни с ТВ, новые песни, убранные с ТВ [(id, почему)]). chans: [(канал, раздел, need, видео)],
    pub: каталог на ТВ (published()). Песня с ТВ остаётся со своими разделами («Новогодние» — по новым правилам), название —
    по сегодняшнему списку канала. Уходит, только если она мусор по новым правилам или её нет в списках каналов и oEmbed
    её не показывает (удалена, запрещена); есть в списке канала — значит, жива, oEmbed не спрашиваем."""
    pub = pub or {}
    old, new, gone, seen = [], [], [], set()
    for name, kind, need, raw in chans:
        n = m = 0
        for e in raw:
            vid = e.get('id') or ''
            if vid in seen:
                continue
            if vid in pub:
                seen.add(vid)
                y, title = pub[vid], e.get('title') or ''
                p = take(title, kind, need)
                if not p:
                    gone.append((vid, 'не караоке по новым правилам: ' + tidy(title)[:80]))
                    continue
                d = e.get('duration')
                old.append({'id': vid, 's': p[0], 'a': p[1], 'd': int(d) if d else y['d'], 'v': int(e.get('views') or 0),
                            'c': (y['c'] or {kind}) | ({'ny'} if p[2] else set()), 'k': kind})
                m += 1
                continue
            x = song(e, kind, need)
            if x:
                seen.add(vid)
                new.append(x)
                n += 1
        log('канал', name, 'видео', len(raw), 'песен', n + m, '— из них уже на ТВ', m)
    miss = [y for vid, y in pub.items() if vid not in seen]
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok = list(ex.map(lambda y: emb(y['id']), miss))
    for y, o in zip(miss, ok):
        if o:
            k = kind_of(y['c'])
            old.append({'id': y['id'], 's': y['s'], 'a': y['a'], 'd': y['d'], 'v': 0, 'k': k,
                        'c': (y['c'] or {k}) | ({'ny'} if is_ny(y['s'], y['a'], k) else set())})
        else:
            gone.append((y['id'], 'нет в списках каналов, oEmbed: удалено или нельзя показывать'))
    log('песен с ТВ нет в списках каналов:', len(miss), '— из них удалены или нельзя показывать:', ok.count(False))
    return old, new, gone


def check(songs, emb=embeddable):
    """Песни, которые можно показывать (oEmbed). Нельзя — проверяем запасную копию той же песни (x['alt']) и ставим её.
    → (песни, сколько нельзя было показывать, сколько из них заменено другой копией)."""
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok = list(ex.map(lambda x: emb(x['id']), songs))
    bad = ok.count(False)
    alt = [i for i, o in enumerate(ok) if not o and songs[i].get('alt')]
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok2 = list(ex.map(lambda i: emb(songs[i]['alt']['id']), alt))
    for i, o in zip(alt, ok2):
        if o:
            songs[i], ok[i] = songs[i]['alt'], True
    return [x for x, o in zip(songs, ok) if o], bad, ok2.count(True)


def build():
    pub = published()
    if pub is None:
        print('ВНИМАНИЕ: каталог с ТВ не скачался — собираем без него; песни, сохранённые на ТВ, могут пропасть')
    else:
        print('песен в каталоге на ТВ:', len(pub))
    chans = [(ch[1], ch[2], ch[4] if len(ch) > 4 else None, yt_dlp(ch[0], ch[3])) for ch in CHANNELS]
    old, new, gone = gather(chans, pub)
    for vid, why in gone:
        print('убрано с ТВ:', vid, pub[vid]['s'], '—', pub[vid]['a'], '|', why)
    canon_artists(old + new)
    taken = collections.defaultdict(list)
    for y in old:
        if dkey(y):
            taken[dkey(y)].append(y)
    before = len(new)
    new = dedupe(new, taken)
    print('новых песен', before, '→', len(new), '(копии песен с ТВ не добавляем; одна песня с нескольких каналов — одна)')
    # песни с ТВ — все; новые — самые популярные в разделе, пока раздел не полон; новогодние — все
    keep = set(y['id'] for y in old)
    for kind, lim in PER_CAT.items():
        part = sorted((x for x in old + new if x['k'] == kind), key=lambda x: -x['v'])[:lim]
        keep.update(x['id'] for x in part)
    keep.update(x['id'] for x in new if 'ny' in x['c'])
    new, bad, alt = check([x for x in new if x['id'] in keep])
    print('новых нельзя показывать в приложении или удалены:', bad, '— вместо них другая копия той же песни:', alt)
    songs = old + new
    print('песен с ТВ осталось', len(old), '— убрано', len(gone), '| новых', len(new))
    songs.sort(key=lambda x: -x['v'])
    for x in songs[:POP]:
        if x['k'] != 'kids':
            x['c'].add('pop')
    pos = {x['id']: i for i, x in enumerate(songs)}
    cats = {}
    for c in ('ny', 'kids', 'pop', 'ru', 'world', 'uz'):
        cats[c] = [pos[x['id']] for x in songs if c in x['c']]
    return {'b': time.strftime('%Y-%m-%d'), 's': [[x['id'], x['s'], x['a'], x['d']] for x in songs], 'c': cats}


def self_test():
    assert parse('Алсу - Зимний сон (Караоке)', 'ru') == ('Зимний сон', 'Алсу')
    assert parse('Wham! - Last Christmas (Single Edit) (Karaoke Version)', 'world') == ('Last Christmas', 'Wham!')
    assert parse('Sia - Snowman (Karaoke Version)', 'world') == ('Snowman', 'Sia')
    assert parse('"Новый год к нам мчится" (Дискотека Авария - Новогодняя) ● караоке | MnogoNotka. Com', 'ru')[0] == 'Новый год к нам мчится'
    assert parse('The Limba, JONY, Егор Крид, А4 - Новогодняя песня ● караоке | MnogoNotka. Com', 'ru') == ('Новогодняя песня', 'The Limba, JONY, Егор Крид, А4')
    assert parse('Кабы не было зимы (Караоке) из мультфильма "Зима в Простоквашино"', 'kids')[0].startswith('Кабы не было зимы')
    assert parse('Christmas Carols - Jingle Bells (Karaoke Version)', 'world') == ('Jingle Bells', '')
    assert parse('ТОП 10 НОВОГОДНИХ ПЕСЕН ● караоке', 'ru') is None
    assert parse('Новогодние песни караоке сборник 1 час', 'ru') is None
    assert NY_WORD.search('Алсу - Зимний сон') and not NY_WORD.search('Алсу - Весна')
    assert parse("Fat Larry's Band - Zoom (Karaoke Version) with Lyrics", 'world') == ('Zoom', "Fat Larry's Band")
    assert parse('Party Tyme Karaoke - Jingle Bell Rock (Made Popular By Bobby Helms) [Karaoke Version]', 'world') == ('Jingle Bell Rock', 'Bobby Helms')
    assert parse('The Beatles - Hey Jude (Karaoke with Lyrics)', 'world') == ('Hey Jude', 'The Beatles')
    assert parse('Farrux Zokirov - Majnun tol | Milliy Karaoke', 'uz') == ('Majnun tol', 'Farrux Zokirov')
    assert parse('Umidaxon & Farrux Zokirov - Ota shukronasi | Milliy Karaoke', 'uz') == ('Ota shukronasi', 'Umidaxon & Farrux Zokirov')
    assert parse('17-dars | “FALSH” KUYLAYSIZMI? | Vokal darslari', 'uz') is None
    assert parse('Milliy Fleshmob yuzlab yuraklarga quvonch ulashdi', 'uz') is None
    # 2026-12-30: «О море, море» — припев «Синей вечности»; «кино» — песни Цоя; одна песня с двух каналов — одна
    assert rename(*parse('Муслим Магомаев - Синяя вечность (Караоке)', 'ru')) == ('Синяя вечность (О море, море)', 'Муслим Магомаев')
    assert rename(*parse('Виктор Цой - Группа крови (Караоке)', 'ru')) == ('Группа крови', 'Кино (Виктор Цой)')
    assert rename(*parse('ЛЮБЭ - Комбат (Караоке)', 'ru')) == ('Комбат', 'ЛЮБЭ')
    assert KARAOKE_ONLY.search('ЛЮБЭ - Конь (Караоке)') and not KARAOKE_ONLY.search('Burito — Береги (Текст Lyrics)')
    assert not KARAOKE_ONLY.search('В ЛЕСУ РОДИЛАСЬ ЁЛОЧКА - КАЛИНКА ЛАЙФ КАВЕР / НОВЫЙ ГОД 2022')
    t = [{'id': 'a', 's': 'Комбат', 'a': 'ЛЮБЭ', 'd': 200, 'v': 9, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'b', 's': 'комбат', 'a': 'Любэ', 'd': 200, 'v': 5, 'c': {'ru', 'ny'}, 'k': 'ru'},
         {'id': 'c', 's': 'Конь', 'a': 'ЛЮБЭ', 'd': 200, 'v': 7, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'd', 's': 'Кукутики', 'a': '', 'd': 200, 'v': 3, 'c': {'kids'}, 'k': 'kids'},
         {'id': 'e', 's': 'Кукутики', 'a': '', 'd': 200, 'v': 2, 'c': {'kids'}, 'k': 'kids'},
         {'id': 'f', 's': 'Zombie', 'a': 'The Cranberries', 'd': 200, 'v': 4, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'g', 's': 'Zombie', 'a': 'The Cranberries', 'd': 200, 'v': 8, 'c': {'world'}, 'k': 'world'},
         {'id': 'h', 's': 'Арлекино', 'a': 'Алла Пугачева', 'd': 200, 'v': 1, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'i', 's': 'Айсберг', 'a': 'Алла Пугачёва', 'd': 200, 'v': 1, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'j', 's': 'Миллион алых роз', 'a': 'Алла Пугачёва', 'd': 200, 'v': 1, 'c': {'ru'}, 'k': 'ru'}]
    canon_artists(t)
    assert [x['a'] for x in t][:3] == ['ЛЮБЭ', 'ЛЮБЭ', 'ЛЮБЭ'] and t[7]['a'] == 'Алла Пугачёва'
    u = {x['id']: x for x in dedupe(t)}
    assert sorted(u) == ['a', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] and u['a']['c'] == {'ru', 'ny'} and u['a']['alt']['id'] == 'b'

    # ревью 2026-12-31. Каналы «наших»: только видео со словом «караоке» (на MnogoNotka — пианино-каверы и «кавер» без него)
    def e(title, d=200):
        return {'id': 'abcdefghijk', 'title': title, 'duration': d, 'views': 5}
    assert all(len(ch) > 4 for ch in CHANNELS if ch[2] == 'ru')
    assert song(e('ESTRADARADA - Вите Надо Выйти ● на пианино | Piano Cover ● ᴴᴰ'), 'ru', KARAOKE_WORD) is None
    assert song(e('ПОЮ "ГРЕННИ" ● кавер | cover ● ᴴᴰ + НОТЫ | Granny\'s song "Get away from me"'), 'ru', KARAOKE_WORD) is None
    assert song(e('Directed by Robert B. Weide theme meme on piano'), 'ru', KARAOKE_WORD) is None
    assert song(e('SHUMEI - Біля Тополі (Cover Гурт Enej) ● караоке на пианино | PIANO_KARAOKE ● ᴴᴰ + НОТЫ & MIDI'), 'ru',
                KARAOKE_WORD)['s'] == 'Біля Тополі (Cover Гурт Enej)'
    # пианино-каверы — не песни, хоть и со словом «караоке»; «● караоке на пианино» — караоке
    assert parse('ЛСП - МОНЕТКА ● на пианино | Piano Cover ● ᴴᴰ + КАРАОКЕ', 'ru') is None
    assert parse('Айдана Меденова - Ұмыт ● пианино | Piano Cover ● ᴴᴰ + НОТЫ & MIDI', 'ru') is None
    assert parse('Kvinka - Песня про Гугу Гага ● КАРАОКЕ НА ПИАНИНО | PIANO_KARAOKE ● ᴴᴰ + НОТЫ & MIDI', 'ru') == ('Песня про Гугу Гага', 'Kvinka')
    assert song(e('TOP CREATOR / STREAMING AWARDS 2020 / DONATIONALERTS / КОНКУРС / ЛУЧШИЙ СТРИМЕР'), 'ru', KARAOKE_BR) is None
    assert song(e('СДЕЛАТЬ КАРАОКЕ ЗА 5 МИНУТ / НЕЙРОСЕТЬ ДЛЯ КАРАОКЕ / YOUKA'), 'ru', KARAOKE_BR) is None
    assert song(e('Калинка Караоке - Что будет дальше? #калинкакараоке #калинка #караоке'), 'ru', KARAOKE_BR) is None
    assert song(e('Noize МC feat Atlantida Project - Иордан (Иордан Караоке'), 'ru', KARAOKE_BR)
    # «Новогодние» — по названию песни и словам с начала: исполнитель «Ёлка» и «малиНОВЫЙ», «фиксипЕЛКа» — не новый год
    for x in ('Ёлка - Хочу (Караоке)', 'Макс Корж - Малиновый закат (Караоке)', 'Morgenshtern - Новый Мерин (Караоке)',
              'Flёur – Шелкопряд ● караоке', 'Кис-Кис - Мелочь (Караоке)', 'GONE.Fludd - БАНАНОВЫЙ СОК (Караоке)'):
        assert song(e(x), 'ru', KARAOKE_WORD)['c'] == {'ru'}, x
    assert song(e('Фиксики - Фиксипелка (Караоке)'), 'kids')['c'] == {'kids'}
    assert song(e("Xamdam Sobirov & Ziyoda - Qora atirgul | Milliy Karaoke"), 'uz')['c'] == {'uz'}
    assert song(e("Botir Qodirov - Oyning o'n beshi qorong'u | Milliy Karaoke"), 'uz')['c'] == {'uz'}
    assert song(e('Carlos Santana - Maria Maria (Karaoke Version)'), 'world')['c'] == {'world'}
    for x, k in (('Дискотека Авария - Новый год к нам мчится (Караоке)', 'ru'), ('Верка Сердючка - Новогодняя (Караоке)', 'ru'),
                 ('В лесу родилась ёлочка (Караоке)', 'ru'), ('Нюша - Это Новый Год (Караоке)', 'ru'),
                 ('🔔 🎄 Jingle Bells (Рождественская песня - колядка) ● караоке | PIANO_KARAOKE', 'ru'),
                 ('Wham! - Last Christmas (Karaoke Version)', 'world'), ('Ariana Grande - Santa Tell Me (Karaoke Version)', 'world'),
                 ("Asrorbek Abduhamidov - Osmondan yog'gan qor | Milliy Karaoke", 'uz')):
        assert 'ny' in song(e(x), k, KARAOKE_WORD)['c'], x
    assert parse('🔔 🎄 Jingle Bells (Рождественская песня - колядка) ● караоке', 'ru') == ('Jingle Bells (Рождественская песня - колядка)', '')
    # военные песни «Калинки» и MnogoNotka — одна запись; «Хит TikTok» — метка, а не название
    assert parse('Катюша / Военные песни (Караоке)', 'ru') == ('Катюша', 'Военные песни')
    assert parse('🎖️ Катюша (военная песня) ● караоке на пианино | PIANO_KARAOKE ● ᴴᴰ + НОТЫ & MIDI', 'ru') == ('Катюша', 'Военные песни')
    assert parse('🇷🇺 Wellerman / Валерман (НА РУССКОМ) ● караоке | PIANO_KARAOKE', 'ru') == ('Wellerman / Валерман (НА РУССКОМ)', '')
    assert parse('🔥 Хит TIkTok | Мышка-Сосиска 🐭🌭 ● караоке | PIANO_KARAOKE ● ᴴᴰ + НОТЫ & MIDI', 'ru') == ('Мышка-Сосиска', '')
    t = [{'id': 'k', 's': 'В лесу родилась ёлочка', 'a': '', 'd': 152, 'v': 9, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'l', 's': 'В лесу родилась елочка', 'a': '', 'd': 154, 'v': 3, 'c': {'ru', 'ny'}, 'k': 'ru'},
         {'id': 'm', 's': 'Песня про кота', 'a': '', 'd': 100, 'v': 5, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'n', 's': 'Песня про кота', 'a': '', 'd': 200, 'v': 4, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'o', 's': 'Синий василек', 'a': '@FixEye', 'd': 200, 'v': 1, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'p', 's': 'Соловей', 'a': '@FixEye', 'd': 200, 'v': 1, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'q', 's': 'ИИИУУУ', 'a': 'FixEye', 'd': 200, 'v': 1, 'c': {'ru'}, 'k': 'ru'}]
    canon_artists(t)
    assert [x['a'] for x in t[4:]] == ['FixEye'] * 3                  # ТВ не показывает имена с «@» в «Исполнители А–Я»
    u = {x['id']: x for x in dedupe(t)}
    assert sorted(u) == ['k', 'm', 'n', 'o', 'p', 'q'] and u['k']['c'] == {'ru', 'ny'}
    # первую копию показывать нельзя — в каталог идёт запасная; нет запасной — песни нет
    t = [{'id': 'r', 's': 'Конь', 'a': 'ЛЮБЭ', 'd': 200, 'v': 900, 'c': {'ru'}, 'k': 'ru'},
         {'id': 's', 's': 'Конь', 'a': 'ЛЮБЭ', 'd': 210, 'v': 100, 'c': {'ru'}, 'k': 'ru'},
         {'id': 't', 's': 'Комбат', 'a': 'ЛЮБЭ', 'd': 200, 'v': 50, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'w', 's': 'Скоро', 'a': 'ЛЮБЭ', 'd': 200, 'v': 30, 'c': {'ru'}, 'k': 'ru'}]
    u, bad, alt = check(dedupe(t), lambda vid: vid not in ('r', 'w'))
    assert [(x['id'], x['v']) for x in u] == [('s', 900), ('t', 50)] and (bad, alt) == (2, 1)

    # песни, которые уже на ТВ (ТВ хранит «Мои песни», «Пели недавно» и очередь по id): остаются со своими разделами, кроме
    # мусора по новым правилам и удалённых; «Новогодние» — по новым правилам; новая копия такой песни не добавляется
    def p(s, a, c, d=200):
        return {'s': s, 'a': a, 'd': d, 'c': set(c)}
    pub = {'aaaaaaaaaaa': p('Около тебя', 'Ёлка', ['ru']), 'bbbbbbbbbbb': p('Калинка', '', ['ru'], 432),
           'ccccccccccc': p('Голубой вагон', 'Караоке для детей', ['kids'], 131), 'ddddddddddd': p('Удалённая', 'Кто-то', ['ru']),
           'eeeeeeeeeee': p('Катюша (военная песня)', '', ['ru'], 172), 'iiiiiiiiiii': p('Последний снег', '', ['kids'], 99)}
    for k, y in pub.items():
        y['id'] = k

    def v(vid, title, d=200, n=10):
        return {'id': vid, 'title': title, 'duration': d, 'views': n}
    chans = [('Калинка Караоке', 'ru', KARAOKE_BR, [
        v('aaaaaaaaaaa', 'Ёлка - Около тебя (Караоке)'), v('bbbbbbbbbbb', 'Калинка Караоке - Что будет дальше? #калинка', 432),
        v('fffffffffff', 'Катюша / Военные песни (Караоке)', 166, 900), v('ggggggggggg', 'ЛЮБЭ - Конь (Караоке)', 250, 50)]),
        ('MnogoNotka', 'ru', KARAOKE_WORD, [
            v('eeeeeeeeeee', '🎖️ Катюша (военная песня) ● караоке на пианино | PIANO_KARAOKE', 172, 70),
            v('hhhhhhhhhhh', 'ЛСП - МОНЕТКА ● на пианино | Piano Cover ● ᴴᴰ + КАРАОКЕ', 106)])]
    old, new, gone = gather(chans, pub, emb=lambda vid: vid != 'ddddddddddd', log=lambda *a: None)
    o = {y['id']: y for y in old}
    assert sorted(o) == ['aaaaaaaaaaa', 'ccccccccccc', 'eeeeeeeeeee', 'iiiiiiiiiii'] and sorted(g[0] for g in gone) == ['bbbbbbbbbbb', 'ddddddddddd']
    assert o['aaaaaaaaaaa']['c'] == {'ru'} and (o['eeeeeeeeeee']['s'], o['eeeeeeeeeee']['a']) == ('Катюша', 'Военные песни')
    assert (o['ccccccccccc']['s'], o['ccccccccccc']['k'], o['ccccccccccc']['c'], o['ccccccccccc']['v']) == ('Голубой вагон', 'kids', {'kids'}, 0)
    assert o['iiiiiiiiiii']['c'] == {'kids', 'ny'} and sorted(x['id'] for x in new) == ['fffffffffff', 'ggggggggggg']
    taken = collections.defaultdict(list)
    for y in old:
        if dkey(y):
            taken[dkey(y)].append(y)
    assert [x['id'] for x in dedupe(new, taken)] == ['ggggggggggg'] and o['eeeeeeeeeee']['v'] == 900
    # песня с ТВ без раздела (была только в «Новогодних») — в раздел канала; «Ёлка — Хочу» — не новогодняя; у зарубежных —
    # новогодняя и по полю исполнителя (Stingray «Last Christmas - Wham! | KARAOKE WITH LYRICS»), в списке канала и нет
    old = gather([('Калинка Караоке', 'ru', KARAOKE_BR, [v('kkkkkkkkkkk', 'Ёлка - Хочу (Караоке)')]),
                  ('Stingray Karaoke', 'world', None, [v('mmmmmmmmmmm', 'Last Christmas - Wham! | KARAOKE WITH LYRICS')])],
                 {'kkkkkkkkkkk': dict(p('Хочу', 'Ёлка', []), id='kkkkkkkkkkk'), 'lllllllllll': dict(p('Снег идёт', '', []), id='lllllllllll'),
                  'mmmmmmmmmmm': dict(p('Wham!', 'Last Christmas', ['world']), id='mmmmmmmmmmm'),
                  'nnnnnnnnnnn': dict(p('Traditional', 'Here Comes Santa Claus', ['world']), id='nnnnnnnnnnn')},
                 emb=lambda vid: True, log=lambda *a: None)[0]
    assert {y['id']: y['c'] for y in old} == {'kkkkkkkkkkk': {'ru'}, 'lllllllllll': {'ru', 'ny'}, 'mmmmmmmmmmm': {'world', 'ny'},
                                              'nnnnnnnnnnn': {'world', 'ny'}}
    assert song(e('Last Christmas - Wham! | KARAOKE WITH LYRICS'), 'world')['c'] == {'world', 'ny'}
    assert song(e('Ёлка - Прованс (Караоке)'), 'ru', KARAOKE_BR)['c'] == {'ru'}
    # без исполнителя песня с ТВ «та же», только если и длина почти та же
    t = [{'id': 'x', 's': 'Последний снег', 'a': '', 'd': 99, 'v': 1, 'c': {'kids'}, 'k': 'kids'},
         {'id': 'y', 's': 'Последний снег', 'a': '', 'd': 250, 'v': 1, 'c': {'kids'}, 'k': 'kids'}]
    assert [x['id'] for x in dedupe(t, taken)] == ['y']
    print('self-test OK')


def main():
    if '--self-test' in sys.argv:
        return self_test()
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    os.makedirs(out, exist_ok=True)
    j = build()
    with open(os.path.join(out, 'karaoke.json'), 'w', encoding='utf-8') as f:
        json.dump(j, f, ensure_ascii=False, separators=(',', ':'))
    print('итог: песен', len(j['s']), {k: len(v) for k, v in j['c'].items()})


if __name__ == '__main__':
    main()
