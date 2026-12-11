#!/usr/bin/env python3
"""Каталог «Караоке» для «Стрима» (src/bsstream.js, вкладка «Караоке» рядом с «Новым годом»).

Владелец 2026-12-11: «раздел караоке как в системах караоке, песни с YouTube». Поиск по всему YouTube даёт грязные
названия (из 39 наших песен «Исполнитель — Песня» разбирались 10), поэтому песни берём только с проверенных караоке-каналов,
у которых название всегда одного вида. Каждую песню проверяем через oEmbed: видео, которое нельзя показывать в чужом
приложении (401) или удалённое (404), в каталог не идёт.

Запуск: python tools/karaoke_build.py OUT  → OUT/karaoke.json
        python tools/karaoke_build.py --self-test

karaoke.json: {"b": дата, "s": [[id, песня, исполнитель, секунды], ...], "c": {раздел: [номера в s], ...}}
Разделы: ny (новогодние), kids (детские), pop (популярное), ru (наши), world (зарубежные), uz (узбекские).
"""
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
# (id канала, название, раздел, сколько последних видео смотреть)
CHANNELS = [
    ('UC2XLrPeYgf0n1W2HG4XgXpA', 'Калинка Караоке', 'ru', 1500),
    ('UCfHPrVIc0QavHNRvCwugWbQ', 'MnogoNotka', 'ru', 1000),
    ('UCOZPhZevLZfdFRfQynflx8g', 'Караоке для детей', 'kids', 600),
    # Sing King (15 млн) запрещает показ в чужих приложениях (oEmbed 401) — в Lampa не играет; зарубежные — с тех, кто разрешает
    ('UCYi9TC1HC_U2kaRAK6I4FSQ', 'Stingray Karaoke', 'world', 1200),
    ('UCrk8mp-ugqtAbjif6JARjlw', 'Zoom Karaoke', 'world', 800),
    ('UCWLqO9ztz16a_Ko4YB9PnFQ', 'Party Tyme Karaoke', 'world', 800),
    # узбекские — весь канал (~1750 песен; владелец 2026-12-11: «добавь песни узбекских исполнителей» — Фаррух Зокиров и др.)
    ('UCRR37yX_y353K_05tIQfp9g', 'Milliy Karaoke', 'uz', 2500),
]
PER_CAT = {'ru': 900, 'world': 700, 'kids': 300, 'uz': 2000}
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
    for cid, name, kind, n in CHANNELS:
        raw = yt_dlp(cid, n)
        got = 0
        for e in raw:
            vid, d = e.get('id') or '', e.get('duration')
            if not re.fullmatch(r'[\w-]{11}', vid) or vid in seen or d is None or not (DMIN <= d <= DMAX):
                continue
            p = parse(e.get('title') or '', kind)
            if not p:
                continue
            title = e.get('title') or ''
            cats = {kind}
            if NY_WORD.search(title):
                cats.add('ny')
            if kind != 'world' and kind != 'uz' and KIDS_WORD.search(title):
                cats.add('kids')
            seen.add(vid)
            songs.append({'id': vid, 's': p[0], 'a': p[1], 'd': int(d), 'v': int(e.get('views') or 0), 'c': cats, 'k': kind})
            got += 1
        print('канал', name, 'видео', len(raw), 'песен', got)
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
