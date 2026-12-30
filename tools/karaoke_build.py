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
# только «… (Караоке)» в конце названия: на канале есть и каверы, и клипы с текстом («(Текст Lyrics)»)
KARAOKE_ONLY = re.compile(r'[(\[](караоке|karaoke)[)\]]\s*$', re.I)
# (id канала, название, раздел, сколько последних видео смотреть[, каким должно быть название])
CHANNELS = [
    # весь канал (~3700 песен, 2026-12-30): старые хиты — среди первых видео
    ('UC2XLrPeYgf0n1W2HG4XgXpA', 'Калинка Караоке', 'ru', 6000),
    # тот же автор: «ЛЮБЭ — Конь» (19 млн просмотров), «Кукушка» Гагариной; остальное там — каверы
    ('UCCmFDKAKbiTJg9NWsGk5nEA', 'Калинка Live', 'ru', 300, KARAOKE_ONLY),
    ('UCfHPrVIc0QavHNRvCwugWbQ', 'MnogoNotka', 'ru', 3000),
    # «Фактор-2 — Красавица», «Танцы Минус — Город сказка», «Комбинация — American Boy» — их нет на «Калинке»
    ('UCl6Y8rlQPwq64QFlTkJQaoA', 'KAS Karaoke All Stars', 'ru', 1500),
    ('UCJPG0yyVK5n447UncibX1ew', 'Караоке Stepnoy', 'ru', 1200, KARAOKE_ONLY),
    ('UCOZPhZevLZfdFRfQynflx8g', 'Караоке для детей', 'kids', 600),
    # Sing King (15 млн) запрещает показ в чужих приложениях (oEmbed 401) — в Lampa не играет; зарубежные — с тех, кто разрешает
    ('UCYi9TC1HC_U2kaRAK6I4FSQ', 'Stingray Karaoke', 'world', 1200),
    ('UCrk8mp-ugqtAbjif6JARjlw', 'Zoom Karaoke', 'world', 800),
    ('UCWLqO9ztz16a_Ko4YB9PnFQ', 'Party Tyme Karaoke', 'world', 800),
    # узбекские — весь канал (~1750 песен; владелец 2026-12-11: «добавь песни узбекских исполнителей» — Фаррух Зокиров и др.)
    ('UCRR37yX_y353K_05tIQfp9g', 'Milliy Karaoke', 'uz', 2500),
]
PER_CAT = {'ru': 3000, 'world': 700, 'kids': 300, 'uz': 2000}
POP = 150
DMIN, DMAX = 50, 900
NY_WORD = re.compile(r'(нов(ый|ого|огод|огодн)|рождеств|ёлк|елк|ёлоч|елоч|дед мороз|снегурочк|зимн|снег|christmas|xmas|santa|'
                     r'jingle|snowman|new year|navidad|yangi yil|qor)', re.I)
KIDS_WORD = re.compile(r'(детск|для детей|мультфильм|м/ф|из мультика|kids)', re.I)
BAD = re.compile(r'(#shorts|reaction|реакция|урок|tutorial|trailer|трейлер|live stream|трансляц|24/7|топ ?\d+|top ?\d+|'
                 r'сборник|подборк|(?<!little )\bmix\b|medley|non ?stop|нон ?стоп|\d+ ?час|\d+ ?hour|угадай|guess the|викторин|quiz|челлендж|challenge|\bdars\b|darslari|fle[sc]h ?mob|flash ?mob)', re.I)
EMOJI = re.compile('[\U00010000-\U0010FFFF☀-➿⬀-⯿️‍]+')
# хвосты названий: «(Караоке)», «(Karaoke Version)», «[Караоке]», «● караоке | MnogoNotka», «| Karaoke», «- минус»
TAIL = re.compile(r'\s*([(\[][^)\]]*(караоке|karaoke|минус|instrumental|lyrics|version|текст|original key|with vocals|'
                  r'piano|акустик|acoustic)[^)\]]*[)\]]|[●|•].*$|(?<=\S)\s+(караоке|karaoke)\b.*$|\s+with lyrics$)', re.I)
POPBY = re.compile(r'\s*[(\[](?:made )?popular(?:ized)? by ([^)\]]+)[)\]]', re.I)
EXTRA = re.compile(r'\s*[(\[][^)\]]*(edit|remaster|from |ost|radio|official)[^)\]]*[)\]]', re.I)
SPLIT = re.compile(r'\s+[-–—]\s+')
# песни, которые ищут по припеву, а не по названию: к названию — припев в скобках
ALSO = {('муслим магомаев', 'синяя вечность'): 'О море, море'}
# кого ищут под другим именем: песни группы «Кино» «Калинка» подписывает «Виктор Цой» — найдутся и «кино», и «цой»
AKA = {'виктор цой': 'Кино (Виктор Цой)', 'кино': 'Кино (Виктор Цой)'}


def tidy(t):
    t = EMOJI.sub(' ', t or '')
    t = re.sub(r'#[\w-]+', ' ', t)
    return re.sub(r'\s+', ' ', t).strip(' -|•·,.:;')


def parse(title, kind):
    """Название видео → (песня, исполнитель) или None. Исполнитель может быть пустым (детские, народные)."""
    t = tidy(title)
    if not t or BAD.search(t):
        return None
    t = re.sub(r'^party tyme karaoke\s*[-–—]\s*', '', t, flags=re.I)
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
    parts = SPLIT.split(t, 1)
    if len(parts) == 2 and parts[0] and parts[1]:
        a, s = parts
        if kind == 'world' and re.match(r'(christmas carols|traditional)$', a, re.I):
            a = ''
        return s.strip(' "«»')[:80], a.strip()[:60]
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
    Берём то, что чаще; поровну — не заглавными буквами."""
    seen = collections.defaultdict(collections.Counter)
    for x in songs:
        if x['a']:
            seen[key(x['a'])][x['a']] += 1
    best = {k: max(c.items(), key=lambda kv: (kv[1], not kv[0].isupper(), kv[0]))[0] for k, c in seen.items()}
    for x in songs:
        if x['a']:
            x['a'] = best[key(x['a'])]


def dedupe(songs):
    """Одна песня с нескольких каналов одного раздела («Калинка» и MnogoNotka поют одни хиты) — одна запись, где больше
    просмотров; новогодняя или детская — если так у любой. Без исполнителя не сравниваем: «Кукутики» — разные песни."""
    best, out = {}, []
    for x in songs:
        if not x['a']:
            out.append(x)
            continue
        k = (x['k'], key(x['a']), key(x['s']))
        y = best.get(k)
        if y is None or x['v'] > y['v']:
            if y is not None:
                x['c'] = x['c'] | y['c']
            best[k] = x
        else:
            y['c'] = y['c'] | x['c']
    return out + list(best.values())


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


def build():
    songs, seen = [], set()
    for ch in CHANNELS:
        cid, name, kind, n = ch[:4]
        need = ch[4] if len(ch) > 4 else None
        raw = yt_dlp(cid, n)
        got = 0
        for e in raw:
            vid, d = e.get('id') or '', e.get('duration')
            if not re.fullmatch(r'[\w-]{11}', vid) or vid in seen or d is None or not (DMIN <= d <= DMAX):
                continue
            title = e.get('title') or ''
            if need and not need.search(title):
                continue
            p = parse(title, kind)
            if not p:
                continue
            p = rename(*p)
            cats = {kind}
            if NY_WORD.search(title):
                cats.add('ny')
            if kind != 'world' and kind != 'uz' and KIDS_WORD.search(title):
                cats.add('kids')
            seen.add(vid)
            songs.append({'id': vid, 's': p[0], 'a': p[1], 'd': int(d), 'v': int(e.get('views') or 0), 'c': cats, 'k': kind})
            got += 1
        print('канал', name, 'видео', len(raw), 'песен', got)
    canon_artists(songs)
    before = len(songs)
    songs = dedupe(songs)
    print('одна песня с нескольких каналов:', before - len(songs))
    # по разделу — самые популярные; новогодние и популярное — из всех
    keep = set()
    for kind, lim in PER_CAT.items():
        part = sorted((x for x in songs if x['k'] == kind), key=lambda x: -x['v'])[:lim]
        keep.update(x['id'] for x in part)
    keep.update(x['id'] for x in songs if 'ny' in x['c'])
    songs = [x for x in songs if x['id'] in keep]
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok = list(ex.map(lambda x: embeddable(x['id']), songs))
    bad = sum(1 for o in ok if not o)
    songs = [x for x, o in zip(songs, ok) if o]
    print('нельзя показывать в приложении или удалены:', bad)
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
    t = [{'id': 'a', 's': 'Комбат', 'a': 'ЛЮБЭ', 'v': 9, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'b', 's': 'комбат', 'a': 'Любэ', 'v': 5, 'c': {'ru', 'ny'}, 'k': 'ru'},
         {'id': 'c', 's': 'Конь', 'a': 'ЛЮБЭ', 'v': 7, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'd', 's': 'Кукутики', 'a': '', 'v': 3, 'c': {'kids'}, 'k': 'kids'},
         {'id': 'e', 's': 'Кукутики', 'a': '', 'v': 2, 'c': {'kids'}, 'k': 'kids'},
         {'id': 'f', 's': 'Zombie', 'a': 'The Cranberries', 'v': 4, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'g', 's': 'Zombie', 'a': 'The Cranberries', 'v': 8, 'c': {'world'}, 'k': 'world'},
         {'id': 'h', 's': 'Арлекино', 'a': 'Алла Пугачева', 'v': 1, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'i', 's': 'Айсберг', 'a': 'Алла Пугачёва', 'v': 1, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'j', 's': 'Миллион алых роз', 'a': 'Алла Пугачёва', 'v': 1, 'c': {'ru'}, 'k': 'ru'}]
    canon_artists(t)
    assert [x['a'] for x in t][:3] == ['ЛЮБЭ', 'ЛЮБЭ', 'ЛЮБЭ'] and t[7]['a'] == 'Алла Пугачёва'
    u = {x['id']: x for x in dedupe(t)}
    assert sorted(u) == ['a', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] and u['a']['c'] == {'ru', 'ny'}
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
