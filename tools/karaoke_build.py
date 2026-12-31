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
Можно ли её показывать, спрашиваем oEmbed по очереди — каждый день седьмую часть; уходит только при точном «нельзя» (401, 404).

Каталог не собирается (выход с кодом 2, OUT/karaoke.json нет — workflow оставляет вчерашний, а запуск красный: GitHub
пишет владельцу), если не прочитан каталог с ТВ, если сборка убрала бы с ТВ слишком много песен (что-то сломалось: канал
сменил названия, YouTube отвечает не так) или если песен с ТВ уже больше предела каталога (новые песни добавляются, пока
каталог не дошёл до предела пониже). Убрать много правильно (канал удалил видео) — ручной запуск workflow с числом
kar_drop_max: сколько песен можно убрать (его называет сводка отказа).

Запуск: python tools/karaoke_build.py OUT  → OUT/karaoke.json
        python tools/karaoke_build.py --self-test
Переменные (их ставит workflow ny-build.yml): KAR_PUB — копия каталога с ТВ из ветки ny-data (без неё — raw); KAR_MARK —
файл, куда при отказе пишем причину (последний шаг workflow красит запуск в красный); KAR_DROP_MAX — сколько песен с ТВ
можно убрать в этом запуске, если обычный предел не пускает.

karaoke.json: {"b": дата, "s": [[id, песня, исполнитель, секунды], ...], "c": {раздел: [номера в s], ...}}
Разделы: ny (новогодние), kids (детские), pop (популярное), ru (наши), world (зарубежные), uz (узбекские).
"""
import bisect
import collections
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import zlib

UA = 'Mozilla/5.0 (SunicApps karaoke-build)'
# каталог, который уже на ТВ: его песни остаются (ТВ хранит «Мои песни», «Пели недавно» и очередь по id видео). В workflow —
# только копия из ветки ny-data, которую шаг перед сборкой достаёт через git (KAR_PUB): ровно то, что на ТВ. У себя (без
# KAR_PUB) — raw, три попытки. jsDelivr не берём: его копия бывает старой, и песни, добавленные после неё, пропали бы мимо
# предела. Не прочитан или в нём меньше PUB_MIN песен — каталог не собираем: без него песни, сохранённые на ТВ, пропали бы
# насовсем (назавтра сборка читает уже новый каталог)
PUB_URL = 'https://raw.githubusercontent.com/sunic007/lampa-samsung/ny-data/karaoke.json'
PUB_MIN = 1000
# одна сборка убирает с ТВ не больше max(GONE_MIN, GONE_PART от каталога) песен и не больше SEC_PART песен раздела —
# больше значит, что-то сломалось: каталог не собираем (ручной запуск с KAR_DROP_MAX = N убирает до N песен)
GONE_MIN, GONE_PART, SEC_PART = 30, 0.02, 0.05
# песни с ТВ, которые есть в списках каналов (и песни раздела, канал которого не ответил), проверяем oEmbed по очереди:
# каждый день своя седьмая часть
RECHECK = 7
# предел каталога (ТВ качает его целиком): новые песни добавляем, пока каталог не дошёл до ADD_*; не собираем, только если
# песен с ТВ больше MAX_* — запас, чтобы каталог у предела не отказывал назавтра, когда названия чуть выросли
MAX_SONGS, MAX_BYTES = 8000, 700 * 1024
ADD_SONGS, ADD_BYTES = 7500, 650 * 1024
# oEmbed ответил 403 на все попытки: видео закрыто — или YouTube не пускает нас. «Нельзя», только если таких ответов меньше
# FORBID_PART всех ответов oEmbed сборки (о песнях с ТВ и о новых), иначе «не знаем»
FORBID, FORBID_PART = '403', 0.01
# id видео — как проверяет ТВ (KAR_ID в parts/bsstream/75-karaoke.js)
VID = re.compile(r'[A-Za-z0-9_-]{11}')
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
# «Новый Мерин» — нет; «qora» (узб. «чёрный»), «qorong'u» («тёмный») — не «qor» («снег»); «Santana», «Santa Esmeralda» —
# исполнители, не «Santa». Зарубежные с перепутанными полями — is_ny
NY_WORD = re.compile(r'(?<!\w)(нов(ый|ого|ом|ым)\s+год|новогод|рождеств|ёлк|елк|ёлоч|елоч|дед мороз|снегурочк|снежинк|зимн|'
                     r'снег|christmas|xmas|santa(?!na|\s+esmeralda)|jingle|snowman|new year|navidad|yangi yil|qor(?![ao]))', re.I)
# новогодние песни без новогоднего слова в названии; название — это или с него начинается («Три белых коня из к/ф …»)
NY_SONGS = ('Снежинка', 'Три белых коня', 'Пять минут', 'Кабы не было зимы', 'Потолок ледяной', 'Опять метель', 'Let It Snow',
            'Winter Wonderland', 'Sleigh Ride', 'Silent Night', 'Mistletoe')
# длиннее — сборник, а не песня: в «Новогодние» не идёт (сборники Stingray — 12–14 минут; «Новый год и Зверюшки» Кукутиков —
# 9 минут, песня)
NY_DMAX = 600
KIDS_WORD = re.compile(r'(детск|для детей|мультфильм|м/ф|из мультика|kids)', re.I)
# мультсериалы для взрослых: «Радуга и солнце есть у беса (из м/ф "Отель Хазбин")» — не детская
KIDS_NOT = re.compile(r'хазбин|hazbin|адский босс|helluva|18\+', re.I)
# пародии и песенки из рекламы — в «Наших» могут быть, в «Популярном» нет
NOPOP = re.compile(r'пароди|parody|реклам', re.I)
# пианино-каверы («ЛСП - МОНЕТКА ● на пианино | Piano Cover ● + КАРАОКЕ»), но не «● караоке на пианино» — так MnogoNotka
# подписывает и караоке; просто «cover» — нет: «Біля Тополі (Cover Гурт Enej) ● караоке» — караоке. «МИКС: "Хэй лейдис" +
# "Витаминка"» — не песня; «Ремикс», «Чармикс» — песни
BAD = re.compile(r'(#shorts|reaction|реакция|урок|tutorial|trailer|трейлер|live stream|трансляц|24/7|топ ?\d+|top ?\d+|'
                 r'сборник|подборк|(?<!little )\bmix\b|\bмикс\b|medley|non ?stop|нон ?стоп|\d+ ?час|\d+ ?hour|угадай|guess the|викторин|quiz|челлендж|challenge|\bdars\b|darslari|fle[sc]h ?mob|flash ?mob|'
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


def nfc(t):
    """«й», «ё» одним знаком: в названиях бывают «и» + «˘» и «е» + «¨» — тогда «Зимний сон» и «Зимний сон» — две песни,
    а поиск ТВ не находит «пёсика»."""
    return unicodedata.normalize('NFC', t or '')


def tidy(t):
    t = EMOJI.sub(' ', nfc(t))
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
    return re.sub(r'\W+', ' ', nfc(t).lower().replace('ё', 'е')).strip()


NY_KEYS = tuple(key(x) for x in NY_SONGS)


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


def embeddable(vid, opener=None, sleep=time.sleep):
    """oEmbed → True: можно показывать в приложении; False: 401 — владелец запретил, 404 — удалено; FORBID — 403 на все три
    попытки (видео закрыто или YouTube не пускает нас: «нельзя» или «не знаем» — решает gather по доле таких ответов);
    None — не знаем (429, 5xx, сеть: YouTube так и не ответил толком за три попытки). opener — для self-test."""
    u = 'https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=' + vid
    opener = opener or (lambda req: urllib.request.urlopen(req, timeout=15))
    forb = 0
    for n in range(3):
        if n:
            sleep(2 + 3 * n)                  # 429 / 5xx / 403 — YouTube просит подождать: ждём и спрашиваем снова
        try:
            with opener(urllib.request.Request(u, headers={'User-Agent': UA})):
                return True
        except urllib.error.HTTPError as e:
            if e.code in (401, 404):
                return False
            forb += e.code == 403
        except Exception:
            pass
    return FORBID if forb == 3 else None


def ny_title(s):
    """Название песни новогоднее: новогоднее слово (NY_WORD) или известная новогодняя песня (NY_SONGS)."""
    if NY_WORD.search(s or ''):
        return True
    k = key(s)
    return any(k == x or k.startswith(x + ' ') for x in NY_KEYS)


def is_ny(s, a, kind, d=0, was=False):
    """Новогодняя — по названию песни, не по исполнителю («Ёлка — Хочу» — нет) и не по хвостам названия видео; длиннее
    NY_DMAX — сборник («THE BEST NOSTALGIC CHRISTMAS SONGS», 13 минут), не песня. Stingray пишет и «Last Christmas - Wham! |
    KARAOKE WITH LYRICS» — песня у нас в поле исполнителя (песня и исполнитель местами — отложено). Тогда новогодняя и по
    полю исполнителя, но только если видно, что поля перепутаны: в поле названия «Traditional» (песни с таким названием нет)
    или песня уже в «Новогодних» на ТВ (was). Новых песен в «Новогодние» по исполнителю так не добавляем: «Santa Esmeralda —
    Don't Let Me Be Misunderstood» туда не попадёт."""
    if d and d > NY_DMAX:
        return False
    if ny_title(s):
        return True
    return kind == 'world' and (was or key(s) == 'traditional') and ny_title(a)


def take(title, kind, need=None, d=0, was=False):
    """Название видео канала → (песня, исполнитель, новогодняя ли) или None — не караоке по правилам канала (need), не песня
    (BAD) или не разбирается. d — длина, was — песня уже в «Новогодних» на ТВ (is_ny)."""
    if need and not need.search(title or ''):
        return None
    p = parse(title, kind)
    if not p:
        return None
    s, a = rename(*p)
    return s, a, is_ny(p[0], p[1], kind, d, was)


def song(e, kind, need=None):
    """Видео канала (id, title, duration, views) → песня каталога или None: длина DMIN–DMAX, название годится (take) и не
    пустое (строку без названия ТВ не показывает). Детская — по словам «мультфильм», «детская» в названии видео, кроме
    мультсериалов для взрослых (KIDS_NOT)."""
    vid, d, title = e.get('id') or '', e.get('duration'), e.get('title') or ''
    if not VID.fullmatch(vid) or d is None or not (DMIN <= d <= DMAX):
        return None
    p = take(title, kind, need, d)
    if not p or not p[0].strip():
        return None
    cats = {kind}
    if p[2]:
        cats.add('ny')
    if kind != 'world' and kind != 'uz' and KIDS_WORD.search(title) and not KIDS_NOT.search(title):
        cats.add('kids')
    return {'id': vid, 's': p[0], 'a': p[1], 'd': int(d), 'v': int(e.get('views') or 0), 'c': cats, 'k': kind}


def kind_of(c):
    """Раздел песни по её разделам в каталоге: наша детская песня — «ru», с канала детских песен — «kids»."""
    for k in ('ru', 'world', 'uz', 'kids'):
        if k in c:
            return k
    return 'ru'


class Refuse(Exception):
    """Каталог не собираем: OUT/karaoke.json не пишем, выходим с кодом 2 — workflow оставит вчерашний каталог."""


class TooMany(Refuse):
    """Сборка убрала бы с ТВ слишком много песен (guard). n — сколько хотела убрать, extra — сколько песен с ТВ сегодня не
    проверено, потому что канал их раздела не ответил (ручной запуск с kar_drop_max проверит и их)."""

    def __init__(self, msg, n=0, extra=0):
        Refuse.__init__(self, msg)
        self.n, self.extra = n, extra


def read_pub(j):
    """karaoke.json → ({id: {id, s, a, d, c — разделы ru/world/uz/kids, ny — была в «Новогодних», i — место в каталоге}},
    [(место, разделы) строк, которые ТВ не показывает]). Строку ТВ не показывает, если в ней нет id видео или названия
    (karPrep в 75-karaoke.js) — такие сборка считает убранными с ТВ (guard): иначе они пропадали бы мимо предела."""
    sec = collections.defaultdict(set)
    for c in ('ru', 'world', 'uz', 'kids', 'ny'):
        for i in j['c'].get(c) or []:
            sec[i].add(c)
    out, bad = {}, []
    for i, x in enumerate(j['s']):
        if not (isinstance(x, list) and len(x) >= 2 and isinstance(x[0], str) and VID.fullmatch(x[0]) and x[1]):
            bad.append((i, sec[i] - {'ny'}))
            continue
        try:
            d = int(x[3] or 0) if len(x) > 3 else 0
        except (TypeError, ValueError):
            d = 0                                     # ТВ так же: длина не число — 0
        out[x[0]] = {'id': x[0], 's': nfc(str(x[1])), 'a': nfc(str(x[2] or '')) if len(x) > 2 else '', 'd': d,
                     'c': sec[i] - {'ny'}, 'ny': 'ny' in sec[i], 'i': i}
    return out, bad


def fetch(url, timeout=30):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=timeout) as r:
        return r.read()


def published(path=None, get=fetch, sleep=time.sleep, log=print):
    """Каталог, который сейчас на ТВ → read_pub. path — копия из ветки ny-data (workflow достаёт её через git: ровно то, что
    на ТВ): только она, сеть не спрашиваем. Без path (запуск у себя) — raw, три попытки с паузами. Не прочитан или в нём
    меньше PUB_MIN песен — Refuse."""
    def read(data):
        pub, bad = read_pub(json.loads(data.decode('utf-8')))
        if len(pub) < PUB_MIN:
            raise ValueError('в нём %d песен' % len(pub))
        return pub, bad
    if path:
        try:
            with open(path, 'rb') as f:
                return read(f.read())
        except Exception as e:
            raise Refuse('каталог с ТВ из ветки ny-data не прочитан (%s: %s) — без него песни, сохранённые на ТВ, пропали бы'
                         % (path, str(e)[:80]))
    err = ''
    for pause in (0, 5, 15):
        if pause:
            sleep(pause)
        try:
            return read(get(PUB_URL))
        except Exception as e:
            err = str(e)[:80]
        log('каталог с ТВ', PUB_URL.split('/')[2], '—', err)
    raise Refuse('каталог с ТВ не скачался (%s) — без него песни, сохранённые на ТВ, пропали бы' % err)


def gather(chans, pub, emb=embeddable, day=0, log=print, full=False):
    """Видео каналов → (песни с ТВ, новые песни, убранные с ТВ [(id, почему)], сколько раз oEmbed не ответил, info).
    chans: [(канал, раздел, need, видео)], pub: каталог на ТВ (published()). Песня с ТВ остаётся со своими разделами
    («Новогодние» — по новым правилам), название — по сегодняшнему списку канала. Уходит, только если она мусор по новым
    правилам или oEmbed точно её не покажет (401, 404): у тех, что есть в списках каналов, спрашиваем по очереди (каждый
    день своя седьмая часть — RECHECK), у тех, что нет, — каждый раз; «не знаем» — остаётся. 403 решает build после
    вопросов о новых песнях (FORBID_PART): info['forb'] — [(песня, почему)], info['answered'] — сколько ответов oEmbed.
    Канал не ответил (пустой список) — ::warning:: в логе; песни с ТВ его раздела, которых нет в других списках, остаются
    как были, oEmbed спрашивает их тоже по очереди (раз в неделю), а при full (ручной запуск с kar_drop_max) — все:
    закрытый канал убирается одним ручным запуском. info['extra'] — сколько таких песен сегодня не спрошено.
    Песня, которой нет в списках, — на прежнем месте в каталоге (просмотры — как у соседей по каталогу на ТВ). В списке
    канала у песни с ТВ нет названия — она как не из списка. Название сегодня не разобралось (пусто) — прежнее: строку без
    названия ТВ не показывает."""
    pub = pub or {}
    old, new, gone, seen, silent, blank = collections.OrderedDict(), [], [], set(), set(), set()
    ask = []                                          # [(песня, почему уйдёт, если oEmbed скажет «нельзя»)]

    def week(vid):                                    # своя седьмая часть песен — сегодня
        return zlib.crc32(vid.encode()) % RECHECK == day % RECHECK
    for name, kind, need, raw in chans:
        if not raw:
            silent.add(kind)
            log('::warning::Караоке: канал «%s» не ответил (пустой список) — песни с ТВ раздела %s остаются, oEmbed проверяет '
                'их %s' % (name, kind, 'все (ручной запуск)' if full else 'раз в неделю'))
            continue
        n = m = 0
        for e in raw:
            vid = e.get('id') or ''
            if vid in seen:
                continue
            if vid in pub:
                y, title, d = pub[vid], e.get('title') or '', e.get('duration')
                if not title.strip():
                    blank.add(vid)                    # без названия — как не из списка (ниже)
                    continue
                seen.add(vid)
                d = int(d) if d else y['d']
                p = take(title, kind, need, d, y['ny'])
                if not p:
                    gone.append((vid, 'не караоке по новым правилам: ' + tidy(title)[:80]))
                    continue
                s, a, ny = p
                if not s.strip():
                    s, a = y['s'], y['a']
                    ny = is_ny(s, a, kind, d, y['ny'])
                old[vid] = {'id': vid, 's': s, 'a': a, 'd': d, 'v': int(e.get('views') or 0),
                            'c': (y['c'] or {kind}) | ({'ny'} if ny else set()), 'k': kind}
                if week(vid):
                    ask.append((old[vid], 'oEmbed (проверка раз в неделю): удалено или нельзя показывать'))
                m += 1
                continue
            x = song(e, kind, need)
            if x:
                seen.add(vid)
                new.append(x)
                n += 1
        log('канал', name, 'видео', len(raw), 'песен', n + m, '— из них уже на ТВ', m)
    listed = {pub[vid]['i']: x['v'] for vid, x in old.items()}
    at = sorted(listed)
    miss = quiet = extra = 0
    for vid, y in pub.items():
        if vid in seen:
            continue
        k = kind_of(y['c'])
        i = bisect.bisect_left(at, y['i'])            # соседи по каталогу на ТВ, которые есть в списках каналов
        up = listed[at[i - 1]] if i > 0 else None
        down = listed[at[i]] if i < len(at) else None
        v = (up + down) // 2 if up is not None and down is not None else (up if up is not None else down or 0)
        old[vid] = {'id': vid, 's': y['s'], 'a': y['a'], 'd': y['d'], 'v': v, 'k': k,
                    'c': (y['c'] or {k}) | ({'ny'} if is_ny(y['s'], y['a'], k, y['d'], y['ny']) else set())}
        if k in silent:
            quiet += 1
            if full or week(vid):
                ask.append((old[vid], 'канал раздела не ответил, oEmbed: удалено или нельзя показывать'))
            else:
                extra += 1
        else:
            miss += 1
            ask.append((old[vid], ('в списке канала без названия' if vid in blank else 'нет в списках каналов') +
                        ', oEmbed: удалено или нельзя показывать'))
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok = list(ex.map(lambda q: emb(q[0]['id']), ask))
    forb = [(x, why) for (x, why), o in zip(ask, ok) if o == FORBID]
    unk = 0
    for (x, why), o in zip(ask, ok):
        if o is False:
            del old[x['id']]
            gone.append((x['id'], why))
        elif o is None:
            unk += 1
    log('песен с ТВ нет в списках каналов:', miss + quiet, '— из них без названия в списке:', len(blank), '— канал не ответил:',
        quiet, '| oEmbed спросили:', len(ask), '— нельзя показывать:', ok.count(False), '— 403:', len(forb), '— не ответил:', unk)
    return list(old.values()), new, gone, unk, {'forb': forb, 'answered': sum(1 for o in ok if o is not None), 'extra': extra}


def guard(pub, gone, bad=(), drop_max=0, extra=0, log=print):
    """Сборка убирает с ТВ (gone и строки каталога, которые ТВ не показывает, — bad из read_pub) больше
    max(GONE_MIN, GONE_PART) песен или больше SEC_PART песен раздела — TooMany. drop_max (ручной запуск с kar_drop_max) —
    тогда можно убрать до drop_max песен всего, больше — тоже TooMany. extra — для сводки отказа (TooMany.extra)."""
    why = []
    n = len(gone) + len(bad)
    lim = max(GONE_MIN, int((len(pub) + len(bad)) * GONE_PART))
    if n > lim:
        why.append('убрать %d песен — предел %d' % (n, lim))
    for c in ('ru', 'world', 'uz', 'kids'):
        had = sum(1 for y in pub.values() if c in y['c']) + sum(1 for _, cs in bad if c in cs)
        lost = sum(1 for vid, _ in gone if c in pub[vid]['c']) + sum(1 for _, cs in bad if c in cs)
        if lost > SEC_PART * had:
            why.append('%s: убрать %d из %d (больше %d%%)' % (c, lost, had, round(SEC_PART * 100)))
    if not why:
        return
    if drop_max and n <= drop_max:
        log('::warning::Караоке: убираем с ТВ %d песен — вручную разрешено до %d (kar_drop_max): %s' % (n, drop_max, '; '.join(why)))
        return
    if drop_max:
        why.append('вручную разрешено убрать до %d' % drop_max)
    raise TooMany('сборка убрала бы с ТВ слишком много песен: ' + '; '.join(why), n, extra)


def check(songs, emb=embeddable):
    """Новые песни, которые точно можно показывать (oEmbed «да»). «Нельзя» или «не знаем» (и 403) — проверяем запасную копию
    той же песни (x['alt']) и ставим её. → (песни, «нельзя», «не знаем», сколько заменено другой копией, id с ответом 403,
    сколько ответов oEmbed — для правила 403 в build)."""
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok = list(ex.map(lambda x: emb(x['id']), songs))
    alt = [i for i, o in enumerate(ok) if o is not True and songs[i].get('alt')]
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok2 = list(ex.map(lambda i: emb(songs[i]['alt']['id']), alt))
    forb = [x['id'] for x, o in zip(songs, ok) if o == FORBID] + [songs[i]['alt']['id'] for i, o in zip(alt, ok2) if o == FORBID]
    no, unk = ok.count(False), sum(1 for o in ok + ok2 if o is None or o == FORBID)
    ans = sum(1 for o in ok + ok2 if o is not None)
    for i, o in zip(alt, ok2):
        if o is True:
            songs[i], ok[i] = songs[i]['alt'], True
    return [x for x, o in zip(songs, ok) if o is True], no, unk, ok2.count(True), forb, ans


def dumps(j):
    return json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


def assemble(songs):
    """Песни → karaoke.json: по просмотрам; «Популярное» — POP самых просматриваемых, кроме детских и пародий."""
    songs = sorted(songs, key=lambda x: -x['v'])
    pop = set(x['id'] for x in songs[:POP] if x['k'] != 'kids' and not NOPOP.search(x['s'] + ' ' + x['a']))
    cats = collections.OrderedDict((c, []) for c in ('ny', 'kids', 'pop', 'ru', 'world', 'uz'))
    for i, x in enumerate(songs):
        for c, l in cats.items():
            if c in x['c'] or (c == 'pop' and x['id'] in pop):
                l.append(i)
    return {'b': time.strftime('%Y-%m-%d'), 's': [[x['id'], x['s'], x['a'], x['d']] for x in songs], 'c': dict(cats)}


def build(get_pub=published, get_list=yt_dlp, emb=embeddable, day=None, channels=CHANNELS, log=print, drop_max=0,
          max_songs=MAX_SONGS, max_bytes=MAX_BYTES, add_songs=ADD_SONGS, add_bytes=ADD_BYTES):
    """Каталог → (karaoke.json, убранные с ТВ [(id, почему)]). Refuse — каталог не собираем (published; guard — TooMany;
    песен с ТВ больше max_songs / max_bytes). drop_max — ручной запуск с kar_drop_max: убрать можно до стольких песен, а песни
    с ТВ раздела, канал которого не ответил, oEmbed спрашивает все. Новые песни — пока каталог не дошёл до add_songs /
    add_bytes (запас до max_*): сначала новогодние, потом самые просматриваемые."""
    pub, bad = get_pub() or ({}, [])
    if not pub:
        raise Refuse('каталога с ТВ нет')
    log('песен в каталоге на ТВ:', len(pub))
    if bad:
        log('строк каталога с ТВ без id видео или названия (ТВ их не показывает):', len(bad), '— считаем убранными с ТВ')
    day = time.gmtime().tm_wday if day is None else day
    chans = []
    for ch in channels:
        t = time.time()
        chans.append((ch[1], ch[2], ch[4] if len(ch) > 4 else None, get_list(ch[0], ch[3])))
        log('список канала', ch[1], '— видео', len(chans[-1][3]), 'за %d с' % (time.time() - t))     # завис — виден по логу
    old, new, gone, unk, info = gather(chans, pub, emb, day, log, full=drop_max > 0)
    canon_artists(old + new)
    taken = collections.defaultdict(list)
    for y in old:
        if dkey(y):
            taken[dkey(y)].append(y)
    before = len(new)
    new = dedupe(new, taken)
    log('новых песен', before, '→', len(new), '(копии песен с ТВ не добавляем; одна песня с нескольких каналов — одна)')
    # песни с ТВ — все; новые — самые популярные в разделе, пока раздел не полон; новогодние — все
    keep = set(y['id'] for y in old)
    for kind, lim in PER_CAT.items():
        part = sorted((x for x in old + new if x['k'] == kind), key=lambda x: -x['v'])[:lim]
        keep.update(x['id'] for x in part)
    keep.update(x['id'] for x in new if 'ny' in x['c'])
    new, no, unk2, alt, forb, ans = check([x for x in new if x['id'] in keep], emb)
    log('новых нельзя показывать в приложении или удалены:', no, '— oEmbed не ответил:', unk2,
        '— вместо них другая копия той же песни:', alt)
    # 403 — «нельзя», только если таких ответов мало и среди всех ответов сборки (о песнях с ТВ и о новых), и среди ответов о
    # песнях с ТВ: много — значит, YouTube не пускает нас, а не видео закрыто (первая сборка спрашивает ~574 песни с ТВ и
    # ~2175 новых — по одному общему правилу короткий всплеск 403 убрал бы ~27 песен с ТВ)
    fp, n403, answered = info['forb'], len(info['forb']) + len(forb), info['answered'] + ans
    rare = 0 < n403 < FORBID_PART * answered and len(fp) < FORBID_PART * info['answered']
    if n403:
        log('oEmbed 403 (видео закрыто или YouTube не пускает нас):', n403, 'из', answered, 'ответов —',
            'меньше %d%%: песни с ТВ с 403 убираем' % round(FORBID_PART * 100) if rare else 'это много: «не знаем», песни с ТВ остаются',
            '| с ТВ:', len(fp), ' '.join(x['id'] for x, _ in fp[:20]), '| новые:', len(forb), ' '.join(forb[:20]))
    if fp and rare:
        drop = set(x['id'] for x, _ in fp)
        old = [y for y in old if y['id'] not in drop]
        gone += [(x['id'], why + ' (403)') for x, why in fp]
    elif fp:
        unk += len(fp)
    log('oEmbed не ответил всего:', unk + unk2, '(песни с ТВ с таким ответом остались, новые не добавлены)')
    for vid, why in gone:
        log('убрано с ТВ:', vid, pub[vid]['s'], '—', pub[vid]['a'], '|', why)
    guard(pub, gone, bad, drop_max, info['extra'], log)

    def size(j):
        return len(j['s']), len(dumps(j))
    j = assemble(old)
    ns, nb = size(j)
    if ns > max_songs or nb > max_bytes:
        raise Refuse('песен с ТВ уже больше предела каталога: %d песен, %d КБ (предел %d песен, %d КБ)'
                     % (ns, nb // 1024, max_songs, max_bytes // 1024))

    def fits(j):
        ns, nb = size(j)
        return ns <= add_songs and nb <= add_bytes
    # новые — пока каталог не дошёл до предела для новых: сначала новогодние, потом самые просматриваемые
    new.sort(key=lambda x: ('ny' not in x['c'], -x['v']))
    k = len(new)
    if not fits(assemble(old + new)):
        lo, hi = 0, len(new)                          # наибольшее k, при котором old + new[:k] влезает (и 0, если без новых нет)
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if fits(assemble(old + new[:mid])):
                lo = mid
            else:
                hi = mid - 1
        k = lo
        log('предел для новых (%d песен, %d КБ): новых добавили %d из %d' % (add_songs, add_bytes // 1024, k, len(new)))
    log('песен с ТВ осталось', len(old), '— убрано', len(gone) + len(bad), '| новых', k)
    return assemble(old + new[:k]), gone


def finish(j, max_songs=MAX_SONGS, max_bytes=MAX_BYTES):
    """karaoke.json → байты; больше max_songs песен или max_bytes — Refuse (build уже не даёт до этого дойти)."""
    data = dumps(j)
    if len(j['s']) > max_songs or len(data) > max_bytes:
        raise Refuse('каталог слишком большой: %d песен, %d КБ (предел %d песен, %d КБ)'
                     % (len(j['s']), len(data) // 1024, max_songs, max_bytes // 1024))
    return data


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
    # первую копию показывать нельзя или oEmbed не ответил — в каталог идёт запасная; нет запасной — песни нет
    t = [{'id': 'r', 's': 'Конь', 'a': 'ЛЮБЭ', 'd': 200, 'v': 900, 'c': {'ru'}, 'k': 'ru'},
         {'id': 's', 's': 'Конь', 'a': 'ЛЮБЭ', 'd': 210, 'v': 100, 'c': {'ru'}, 'k': 'ru'},
         {'id': 't', 's': 'Комбат', 'a': 'ЛЮБЭ', 'd': 200, 'v': 50, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'w', 's': 'Скоро', 'a': 'ЛЮБЭ', 'd': 200, 'v': 30, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'z', 's': 'Солдат', 'a': 'ЛЮБЭ', 'd': 200, 'v': 20, 'c': {'ru'}, 'k': 'ru'}]
    u, no, unk, alt, forb, ans = check(dedupe(t), lambda vid: {'r': False, 'w': False, 'z': None}.get(vid, True))
    assert [(x['id'], x['v']) for x in u] == [('s', 900), ('t', 50)] and (no, unk, alt, forb, ans) == (2, 1, 1, [], 4)
    u, no, unk, alt, forb, ans = check(dedupe(t), lambda vid: {'r': FORBID, 's': FORBID, 'w': FORBID}.get(vid, True))
    assert [x['id'] for x in u] == ['t', 'z'] and (no, unk, alt, forb, ans) == (0, 3, 0, ['r', 'w', 's'], 5)   # 403 — новую не добавляем

    # раунд 4. «й», «ё» одним знаком: иначе одна песня — две записи, а поиск ТВ не находит «пёсика»
    assert parse('Алсу - Зимнии\u0306 сон (Караоке)', 'ru') == ('Зимний сон', 'Алсу')
    assert key('Купи пе\u0308сика') == key('Купи пёсика') == 'купи песика'
    assert read_pub({'s': [['abcdefghijk', 'Купи пе\u0308сика', 'Милана Хаметова', 120]], 'c': {'ru': [0]}})[0]['abcdefghijk']['s'] == 'Купи пёсика'
    t = [{'id': 'a', 's': 'Косте\u0308р', 'a': 'HENSY', 'd': 279, 'v': 9, 'c': {'ru'}, 'k': 'ru'},
         {'id': 'b', 's': 'Костёр', 'a': 'HENSY', 'd': 200, 'v': 5, 'c': {'ru'}, 'k': 'ru'}]
    assert [x['id'] for x in dedupe(t)] == ['a']
    # «МИКС: …» — не песня; «Ремикс», «Чармикс» — песни. Мультсериал для взрослых — не детская
    assert parse('МИКС: "ХЭЙ ЛЕЙДИС" + "ВИТАМИНКА" ● караоке | PIANO_KARAOKE', 'ru') is None
    assert parse('Превращение Чармикс (м/с "Клуб Винкс") ● караоке | PIANO_KARAOKE', 'ru') == ('Превращение Чармикс (м/с "Клуб Винкс")', '')
    assert parse('Жители - Головы на завтрак (Ремикс) | @Compot ● караоке | PIANO_KARAOKE', 'ru') == ('Головы на завтрак (Ремикс)', 'Жители')
    assert song(e('Радуга и солнце есть у беса (из м/ф "Отель Хазбин") ● караоке | PIANO_KARAOKE'), 'ru', KARAOKE_WORD)['c'] == {'ru'}
    assert song(e('Отпусти и забудь (м/ф "Холодное сердце") ● караоке на пианино | PIANO_KARAOKE'), 'ru', KARAOKE_WORD)['c'] == {'ru', 'kids'}
    # известные новогодние без новогоднего слова и «снежинки» — новогодние; «5 минут», «Снежная Королева», «Зима в сердце» — нет;
    # сборник длиннее 10 минут — не новогодний; песня Кукутиков на 9 минут — новогодняя
    for x, k in (('Три белых коня из кинофильма "Чародеи" (Караоке)', 'ru'), ('Л.Гурченко - Пять минут (Караоке)', 'ru'),
                 ('Эдуард Хиль - Потолок ледяной (Караоке)', 'ru'), ('Let It Snow! Let It Snow! Let It Snow! (Караоке)', 'ru'),
                 ('Кабы не было зимы (Караоке) из мультфильма "Зима в Простоквашино"', 'kids'),
                 ('Белые снежинки кружатся с утра (детская песня) (Караоке)', 'ru'),
                 ('Justin Bieber - Mistletoe (Karaoke Version)', 'world'), ('Dolly Parton - Silent Night (Karaoke Version)', 'world')):
        assert 'ny' in song(e(x), k)['c'], x
    for x in ('Rauf Faik - 5 минут (Караоке)', 'GOODY - Снежная Королева (Караоке)', 'Моя Мишель - Зима в сердце (Караоке)'):
        assert 'ny' not in song(e(x), 'ru')['c'], x
    assert 'ny' in song(e('Кукутики  - Новый год и Зверюшки  - караоке для детей - песенки для детей', 536), 'kids')['c']
    assert 'ny' in song(e('Песни для новогоднего утренника (Караоке)', 505), 'kids')['c']
    assert 'ny' not in song(e('CHRISTMAS CROONERS KARAOKE SONGS WITH LYRICS FEAT. ELVIS, DEAN MARTIN & MORE', 718), 'world')['c']
    assert 'ny' not in song(e('Песни для новогоднего утренника (Караоке)', 601), 'kids')['c']
    # исполнитель с «Santa» — не новый год, ни в обычном виде, ни с перепутанными полями (Stingray); новая песня с перепутанными
    # полями в «Новогодние» по полю исполнителя не идёт, с «Traditional» в поле названия — идёт
    assert song(e("Santa Esmeralda - Don't Let Me Be Misunderstood (Karaoke Version)"), 'world')['c'] == {'world'}
    assert song(e("Don't Let Me Be Misunderstood - Santa Esmeralda | KARAOKE WITH LYRICS"), 'world')['c'] == {'world'}
    assert song(e('Last Christmas - Wham! | KARAOKE WITH LYRICS'), 'world')['c'] == {'world'}
    assert song(e('Silent Night - Traditional | KARAOKE WITH LYRICS'), 'world')['c'] == {'world', 'ny'}
    assert song(e('Ёлка - Прованс (Караоке)'), 'ru', KARAOKE_BR)['c'] == {'ru'}

    # песни, которые уже на ТВ (ТВ хранит «Мои песни», «Пели недавно» и очередь по id): остаются со своими разделами, кроме
    # мусора по новым правилам и удалённых; «Новогодние» — по новым правилам; новая копия такой песни не добавляется
    def p(s, a, c, d=200, ny=False):
        return {'s': s, 'a': a, 'd': d, 'c': set(c), 'ny': ny}

    def ids(pub):
        for i, (k, y) in enumerate(pub.items()):
            y['id'], y['i'] = k, i
        return pub
    pub = ids({'aaaaaaaaaaa': p('Около тебя', 'Ёлка', ['ru'], ny=True), 'bbbbbbbbbbb': p('Калинка', '', ['ru'], 432),
               'ccccccccccc': p('Голубой вагон', 'Караоке для детей', ['kids'], 131), 'ddddddddddd': p('Удалённая', 'Кто-то', ['ru']),
               'eeeeeeeeeee': p('Катюша (военная песня)', '', ['ru'], 172), 'iiiiiiiiiii': p('Последний снег', '', ['kids'], 99)})

    def v(vid, title, d=200, n=10):
        return {'id': vid, 'title': title, 'duration': d, 'views': n}
    chans = [('Калинка Караоке', 'ru', KARAOKE_BR, [
        v('aaaaaaaaaaa', 'Ёлка - Около тебя (Караоке)'), v('bbbbbbbbbbb', 'Калинка Караоке - Что будет дальше? #калинка', 432),
        v('fffffffffff', 'Катюша / Военные песни (Караоке)', 166, 900), v('ggggggggggg', 'ЛЮБЭ - Конь (Караоке)', 250, 50)]),
        ('MnogoNotka', 'ru', KARAOKE_WORD, [
            v('eeeeeeeeeee', '🎖️ Катюша (военная песня) ● караоке на пианино | PIANO_KARAOKE', 172, 70),
            v('hhhhhhhhhhh', 'ЛСП - МОНЕТКА ● на пианино | Piano Cover ● ᴴᴰ + КАРАОКЕ', 106)])]
    old, new, gone, unk, info = gather(chans, pub, emb=lambda vid: vid != 'ddddddddddd', log=lambda *a: None)
    o = {y['id']: y for y in old}
    assert sorted(o) == ['aaaaaaaaaaa', 'ccccccccccc', 'eeeeeeeeeee', 'iiiiiiiiiii'] and sorted(g[0] for g in gone) == ['bbbbbbbbbbb', 'ddddddddddd']
    assert o['aaaaaaaaaaa']['c'] == {'ru'} and (o['eeeeeeeeeee']['s'], o['eeeeeeeeeee']['a']) == ('Катюша', 'Военные песни')
    # песни нет в списках каналов — на прежнем месте: просмотры — как у соседей по каталогу на ТВ (10 и 70)
    assert (o['ccccccccccc']['s'], o['ccccccccccc']['k'], o['ccccccccccc']['c'], o['ccccccccccc']['v']) == ('Голубой вагон', 'kids', {'kids'}, 40)
    assert o['iiiiiiiiiii']['c'] == {'kids', 'ny'} and o['iiiiiiiiiii']['v'] == 70 and sorted(x['id'] for x in new) == ['fffffffffff', 'ggggggggggg']
    taken = collections.defaultdict(list)
    for y in old:
        if dkey(y):
            taken[dkey(y)].append(y)
    assert [x['id'] for x in dedupe(new, taken)] == ['ggggggggggg'] and o['eeeeeeeeeee']['v'] == 900
    # песня с ТВ без раздела (была только в «Новогодних») — в раздел канала; «Ёлка — Хочу» — не новогодняя; у зарубежных с
    # перепутанными полями (Stingray «Last Christmas - Wham! | KARAOKE WITH LYRICS») — новогодняя, если уже была в «Новогодних»
    # или в поле названия «Traditional», иначе — нет
    old = gather([('Калинка Караоке', 'ru', KARAOKE_BR, [v('kkkkkkkkkkk', 'Ёлка - Хочу (Караоке)')]),
                  ('Stingray Karaoke', 'world', None, [v('mmmmmmmmmmm', 'Last Christmas - Wham! | KARAOKE WITH LYRICS'),
                                                       v('ooooooooooo', 'Snowman - Sia | KARAOKE WITH LYRICS')])],
                 ids({'kkkkkkkkkkk': p('Хочу', 'Ёлка', []), 'lllllllllll': p('Снег идёт', '', []),
                      'mmmmmmmmmmm': p('Wham!', 'Last Christmas', ['world'], ny=True), 'ooooooooooo': p('Sia', 'Snowman', ['world']),
                      'nnnnnnnnnnn': p('Traditional', 'Here Comes Santa Claus', ['world'])}),
                 emb=lambda vid: True, log=lambda *a: None)[0]
    assert {y['id']: y['c'] for y in old} == {'kkkkkkkkkkk': {'ru'}, 'lllllllllll': {'ru', 'ny'}, 'mmmmmmmmmmm': {'world', 'ny'},
                                              'ooooooooooo': {'world'}, 'nnnnnnnnnnn': {'world', 'ny'}}
    # без исполнителя песня с ТВ «та же», только если и длина почти та же
    t = [{'id': 'x', 's': 'Последний снег', 'a': '', 'd': 99, 'v': 1, 'c': {'kids'}, 'k': 'kids'},
         {'id': 'y', 's': 'Последний снег', 'a': '', 'd': 250, 'v': 1, 'c': {'kids'}, 'k': 'kids'}]
    assert [x['id'] for x in dedupe(t, taken)] == ['y']

    # сборка целиком (build). Каталог с ТВ не скачался — не собираем; канал не ответил — его песни остаются, oEmbed спрашивает
    # их раз в неделю; песни с ТВ, кроме убранных, — в каталоге со своими разделами; убрать слишком много — не собираем
    def quiet(*a):
        return None

    def refused(f):
        try:
            f()
        except Refuse:
            return True
        return False
    rows = ([('r%010d' % i, 'Песня r%d' % i + (' (Пародия)' if i == 0 else ''), 'Исполнитель %d' % i, 'ru') for i in range(60)] +
            [('k%010d' % i, 'Песня k%d' % i, 'Детский хор', 'kids') for i in range(20)] +
            [('w%010d' % i, 'Song w%d' % i, 'Singer %d' % i, 'world') for i in range(30)])
    J = {'s': [[x[0], x[1], x[2], 200] for x in rows], 'c': {'ru': [], 'kids': [], 'world': []}}
    for i, x in enumerate(rows):
        J['c'][x[3]].append(i)
    P = read_pub(J)[0]
    CH = [('UCr', 'Калинка Караоке', 'ru', 100, KARAOKE_BR), ('UCk', 'Караоке для детей', 'kids', 100),
          ('UCw', 'Stingray Karaoke', 'world', 100)]
    KIND = {'UCr': 'ru', 'UCk': 'kids', 'UCw': 'world'}

    def lists(hide=(), silent=()):
        def get(cid, n):
            if cid in silent:
                return []
            out = [{'id': x[0], 'title': x[2] + ' - ' + x[1] + ' (Караоке)', 'duration': 200, 'views': 1000 - i}
                   for i, x in enumerate(rows) if KIND[cid] == x[3] and x[0] not in hide]
            if cid == 'UCr':
                out += [v('n0000000001', 'Новый - Песня раз (Караоке)', 200, 5), v('n0000000002', 'Новый - Песня два (Караоке)', 200, 5)]
            return out
        return get

    def secs(j):
        m = collections.defaultdict(set)
        for c, l in j['c'].items():
            for i in l:
                m[j['s'][i][0]].add(c)
        return m
    assert refused(lambda: build(get_pub=lambda: None, get_list=lists(), emb=lambda vid: True, channels=CH, log=quiet))
    w = 'w0000000003'
    day = zlib.crc32(w.encode()) % RECHECK
    week = set(vid for vid in P if zlib.crc32(vid.encode()) % RECHECK == day)          # седьмая часть песен с ТВ на сегодня
    assert w in week and 0 < len(week) < len(P) / 3 and any(vid.startswith('k') for vid in week)
    answers = {'r0000000020': False, 'r0000000030': None, w: False, 'n0000000001': None}
    asked = []

    def emb(vid):
        asked.append(vid)
        return answers.get(vid, True)
    hidden = {'r0000000010', 'r0000000020', 'r0000000030'}
    j, gone = build(get_pub=lambda: (P, []), get_list=lists(hide=hidden, silent=('UCk',)), emb=emb, day=day, channels=CH, log=quiet)
    s, order = secs(j), [x[0] for x in j['s']]
    assert sorted(g[0] for g in gone) == ['r0000000020', w]                  # удалена; не видна при проверке раз в неделю
    assert all(s[vid] & {'ru', 'world', 'uz', 'kids'} == P[vid]['c'] for vid in P if vid not in ('r0000000020', w))
    # есть в списках (и детские: канал не ответил) — только своя седьмая часть; нет в списках — каждый день
    assert set(asked) & set(P) == week | hidden
    assert order.index('r0000000009') < order.index('r0000000010') < order.index('r0000000011')
    assert 'n0000000002' in s and 'n0000000001' not in s                   # oEmbed не ответил — новую песню не добавляем
    assert 'pop' not in s['r0000000000'] and 'pop' in s['r0000000001']    # пародия — не в «Популярном»
    asked[:] = []
    j2, gone = build(get_pub=lambda: (P, []), get_list=lists(silent=('UCr', 'UCk', 'UCw')), emb=emb, day=day, channels=CH, log=quiet)
    assert set(asked) == week and sorted(g[0] for g in gone) == sorted(vid for vid in week if answers.get(vid) is False)
    assert sorted(x[0] for x in j2['s']) == sorted(set(P) - set(g[0] for g in gone))
    logs = []
    build(get_pub=lambda: (P, []), get_list=lists(silent=('UCk',)), emb=lambda vid: True, day=day, channels=CH,
          log=lambda *a: logs.append(' '.join(map(str, a))))
    warn = [x for x in logs if x.startswith('::warning::')]
    assert len(warn) == 1 and 'Караоке для детей' in warn[0]                   # пустой список канала — ::warning:: в логе
    assert refused(lambda: build(get_pub=lambda: (P, []), get_list=lists(hide=['r%010d' % i for i in range(40)]),
                                 emb=lambda vid: not vid.startswith('r'), day=day, channels=CH, log=quiet))
    assert refused(lambda: build(get_pub=lambda: (P, []), get_list=lists(hide=('w0000000001', 'w0000000002')),
                                 emb=lambda vid: vid not in ('w0000000001', 'w0000000002'), day=day, channels=CH, log=quiet))
    # ручной запуск с kar_drop_max: убирает не больше этого числа (и строки, которые ТВ не покажет), в логе ::warning::;
    # больше — отказ, как обычно, и отказ говорит, сколько песен сборка хотела убрать (какое число вписать)
    logs, h40 = [], set('r%010d' % i for i in range(40))
    j3, gone = build(get_pub=lambda: (P, []), get_list=lists(hide=h40), emb=lambda vid: vid not in h40, day=day, channels=CH,
                     log=lambda *a: logs.append(' '.join(map(str, a))), drop_max=40)
    assert set(g[0] for g in gone) == h40 and not h40 & set(x[0] for x in j3['s']) and any(x.startswith('::warning::') for x in logs)
    for dm in (0, 39):
        try:
            build(get_pub=lambda: (P, []), get_list=lists(hide=h40), emb=lambda vid: vid not in h40, day=day, channels=CH, log=quiet,
                  drop_max=dm)
            raise AssertionError('нет отказа при kar_drop_max=%d' % dm)
        except TooMany as x:
            assert x.n == 40
    assert refused(lambda: build(get_pub=lambda: (P, [(0, {'ru'})]), get_list=lists(hide=h40), emb=lambda vid: vid not in h40, day=day,
                                 channels=CH, log=quiet, drop_max=40))       # 40 и строка, которую ТВ не покажет, — уже 41
    # канал раздела не ответил: обычный запуск спрашивает oEmbed седьмую часть его песен с ТВ, ручной (kar_drop_max) — все:
    # закрытый канал убирается одним ручным запуском; отказ говорит, сколько песен раздела сегодня не проверено
    kids = sorted(vid for vid in P if vid.startswith('k'))
    d2 = max(range(RECHECK), key=lambda d: sum(1 for vid in kids if zlib.crc32(vid.encode()) % RECHECK == d))
    wk = [vid for vid in kids if zlib.crc32(vid.encode()) % RECHECK == d2]
    assert len(wk) >= 2

    def dead(vid):                                                            # канал детских закрыт: его видео — 404
        asked.append(vid)
        return not vid.startswith('k')
    asked[:] = []
    try:
        build(get_pub=lambda: (P, []), get_list=lists(silent=('UCk',)), emb=dead, day=d2, channels=CH, log=quiet)
        raise AssertionError('нет отказа')
    except TooMany as x:
        assert (x.n, x.extra) == (len(wk), len(kids) - len(wk)) and sorted(set(asked) & set(kids)) == wk
    asked[:] = []
    j6, gone = build(get_pub=lambda: (P, []), get_list=lists(silent=('UCk',)), emb=dead, day=d2, channels=CH, log=quiet,
                     drop_max=len(kids))
    assert sorted(set(asked) & set(kids)) == kids and sorted(g[0] for g in gone) == kids and not set(kids) & set(x[0] for x in j6['s'])
    assert refused(lambda: build(get_pub=lambda: (P, []), get_list=lists(silent=('UCk',)), emb=dead, day=d2, channels=CH, log=quiet,
                                 drop_max=len(wk)))
    assert finish(j) and refused(lambda: finish(j, max_songs=10)) and refused(lambda: finish(j, max_bytes=1000))

    # предел на весь каталог — и без предела раздела: 4 раздела по 250, убрать по 8 (3,2 % раздела) — 32 больше 30
    G = dict(('%s%010d' % (c[0], i), {'c': {c}}) for c in ('ru', 'world', 'uz', 'kids') for i in range(250))
    cut = [('%s%010d' % (c[0], i), '') for c in ('ru', 'world', 'uz', 'kids') for i in range(8)]
    assert refused(lambda: guard(G, cut, log=quiet)) and not refused(lambda: guard(G, cut[:30], log=quiet))
    # строки каталога, которые ТВ не показывает, — тоже убранные: и в общем пределе, и в пределе раздела
    assert refused(lambda: guard(G, cut[:30], bad=[(5, {'kids'})], log=quiet))
    assert refused(lambda: guard(G, [], bad=[(i, {'uz'}) for i in range(14)], log=quiet))
    assert not refused(lambda: guard(G, [], bad=[(i, {'uz'}) for i in range(13)], log=quiet))
    assert not refused(lambda: guard(G, cut, drop_max=32, log=quiet)) and refused(lambda: guard(G, cut, drop_max=31, log=quiet))
    assert not refused(lambda: guard(G, cut[:30], drop_max=5, log=quiet))        # в пределе — число из ручного запуска не мешает
    assert refused(lambda: guard(G, cut[:30], bad=[(5, {'kids'})], drop_max=30, log=quiet))
    assert not refused(lambda: guard(G, cut[:30], bad=[(5, {'kids'})], drop_max=31, log=quiet))
    pub, bad = read_pub({'s': [['abcdefghijk', 'Песня', 'Кто', 200], ['abcdefghijl', '', 'Кто', 200], ['абвгдежзийк', 'Песня', '', 1],
                               'мусор', ['abcdefghijm', 'Без длины'], ['abcdefghijn', 'Длина не число', None, 'x']],
                         'c': {'ru': [0, 1, 2, 3, 4, 5], 'kids': [1], 'ny': [4]}})
    assert sorted(pub) == ['abcdefghijk', 'abcdefghijm', 'abcdefghijn'] and bad == [(1, {'ru', 'kids'}), (2, {'ru'}), (3, {'ru'})]
    assert (pub['abcdefghijm']['d'], pub['abcdefghijm']['ny'], pub['abcdefghijn']['d'], pub['abcdefghijn']['a']) == (0, True, 0, '')

    # название песни с ТВ сегодня не разобралось (пусто) — остаётся прежнее (строку без названия ТВ не показывает); новая
    # песня без названия — не песня
    old = gather([('Party Tyme Karaoke', 'world', None, [v('ppppppppppp', '"" (Made Popular By X) [Karaoke Version]')])],
                 ids({'ppppppppppp': p('Real Song', 'X', ['world'])}), emb=lambda vid: True, log=quiet)[0]
    assert (old[0]['s'], old[0]['a'], old[0]['c']) == ('Real Song', 'X', {'world'})
    assert song(e('"" (Made Popular By X) [Karaoke Version]'), 'world') is None

    # 403: «нельзя», только если таких ответов меньше 1 % всех ответов oEmbed сборки — о песнях с ТВ и о новых вместе
    P4 = read_pub({'s': [['q%010d' % i, 'Песня %d' % i, 'Кто', 200] for i in range(150)], 'c': {'ru': list(range(150))}})[0]

    def b403(new403):
        logs = []
        listing = [v('m%010d' % i, 'Новый - Новая песня %d (Караоке)' % i, 200, 5) for i in range(50)]
        j, gone = build(get_pub=lambda: (P4, []), get_list=lambda cid, n: listing, day=0, log=lambda *a: logs.append(' '.join(map(str, a))),
                        emb=lambda vid: FORBID if vid == 'q0000000000' or vid in new403 else True,
                        channels=[('UCq', 'Калинка Караоке', 'ru', 100, KARAOKE_BR)])
        return j, gone, logs
    j4, gone, logs = b403(())                                                  # 1 из 200 — песня с ТВ уходит
    assert [g[0] for g in gone] == ['q0000000000'] and 'q0000000000' not in set(x[0] for x in j4['s'])
    assert any(x.startswith('oEmbed 403') and 'q0000000000' in x for x in logs) and len(j4['s']) == 199
    j4, gone, logs = b403(('m0000000000', 'm0000000001'))                     # 3 из 200 (2 — о новых) — «не знаем»: остаётся
    assert not gone and 'q0000000000' in set(x[0] for x in j4['s'])
    assert any(x.startswith('oEmbed 403') and 'q0000000000' in x and 'm0000000001' in x for x in logs)
    # и мало среди ответов о песнях с ТВ: первая сборка спрашивает ~574 песни с ТВ и ~2175 новых — по одному общему правилу
    # короткий всплеск 403 убрал бы ~27 песен с ТВ. 3000 песен с ТВ (спрошена седьмая часть), 20 из них — 403, 2500 новых —
    # «да»: все 20 остаются; 1 из 150 и новых нет — уходит
    uz = [('u%010d' % i, "Qo'shiq %d" % i, 'Ijrochi %d' % i) for i in range(3000)]
    P7 = read_pub({'s': [[x[0], x[1], x[2], 200] for x in uz], 'c': {'uz': list(range(3000))}})[0]
    f20 = set([x[0] for x in uz if zlib.crc32(x[0].encode()) % RECHECK == 0][:20])
    lst7 = {'UCu': [v(x[0], '%s - %s | Milliy Karaoke' % (x[2], x[1]), 200, 100) for x in uz],
            'UCn': [v('n%010d' % i, 'Новый - Новая песня %d (Караоке)' % i, 200, 5) for i in range(2500)]}
    asked7 = []

    def emb7(vid):
        asked7.append(vid)
        return FORBID if vid in f20 else True
    j7, gone = build(get_pub=lambda: (P7, []), get_list=lambda cid, n: lst7[cid], emb=emb7, day=0, log=quiet,
                     channels=[('UCu', 'Milliy Karaoke', 'uz', 100), ('UCn', 'Калинка Караоке', 'ru', 100, KARAOKE_BR)])
    pa = len(set(asked7) & set(P7))
    assert len(f20) == 20 and 20 < FORBID_PART * len(asked7) and 20 >= FORBID_PART * pa and len(asked7) - pa == 2500
    assert not gone and f20 <= set(x[0] for x in j7['s']) and len(j7['s']) == 5500
    P8 = read_pub({'s': [['p%010d' % i, 'Песня %d' % i, 'Кто', 200] for i in range(150)], 'c': {'ru': list(range(150))}})[0]
    j8, gone = build(get_pub=lambda: (P8, []), get_list=lambda cid, n: [v('zzzzzzzzzzz', 'Не песня, стрим')], day=0, log=quiet,
                     emb=lambda vid: FORBID if vid == 'p0000000000' else True, channels=[('UCq', 'Калинка Караоке', 'ru', 100, KARAOKE_BR)])
    assert [g[0] for g in gone] == ['p0000000000'] and len(j8['s']) == 149

    # в списке канала у песни с ТВ нет названия — как песня не из списка: остаётся строка с ТВ, oEmbed её спрашивает
    asked5 = []
    old, new, gone, unk, info = gather([('Калинка Караоке', 'ru', KARAOKE_BR, [v('ppppppppppp', None), v('qqqqqqqqqqq', '  '),
                                                                                v('zzzzzzzzzzz', 'Кто - Песня (Караоке)')])],
                                       ids({'ppppppppppp': p('Песня один', 'Кто', ['ru']), 'qqqqqqqqqqq': p('Песня два', 'Кто', ['ru'])}),
                                       emb=lambda vid: asked5.append(vid) or True, log=quiet)
    assert not gone and sorted((y['id'], y['s'], y['a']) for y in old) == [('ppppppppppp', 'Песня один', 'Кто'), ('qqqqqqqqqqq', 'Песня два', 'Кто')]
    assert sorted(asked5) == ['ppppppppppp', 'qqqqqqqqqqq']

    # oEmbed: 401/404 — «нельзя» сразу; 403 на все три попытки — FORBID; 429, 5xx, сеть — «не знаем»; паузы между попытками
    import io

    def opener(*codes):
        it = iter(codes)

        def f(req):
            c = next(it)
            if c == 200:
                return io.BytesIO(b'{}')
            if c == 'net':
                raise OSError('timed out')
            raise urllib.error.HTTPError(req.full_url, c, 'x', {}, None)
        return f
    for codes, want in (((401,), False), ((404,), False), ((403, 403, 403), FORBID), ((429, 429, 429), None),
                        ((500, 503, 502), None), (('net', 'net', 'net'), None), ((429, 'net', 200), True),
                        ((403, 429, 403), None), ((403, 404), False), ((200,), True)):
        pauses = []
        assert embeddable('abcdefghijk', opener(*codes), pauses.append) is want, codes
        assert pauses == [5, 8][:len(codes) - 1], codes

    # предел каталога: песни с ТВ — все, новые — пока не дошли до предела (сначала новогодние, потом по просмотрам); песен с
    # ТВ уже больше предела — не собираем
    def lists3(cid, n):
        return lists()(cid, n) + ([v('n0000000003', 'Новый - Новогодняя (Караоке)', 200, 1)] if cid == 'UCr' else [])

    def cap(**kw):
        return build(get_pub=lambda: (P, []), get_list=lists3, emb=lambda vid: True, day=day, channels=CH, log=quiet, **kw)[0]
    added = lambda j: sorted(set(x[0] for x in j['s']) - set(P))
    assert ADD_SONGS < MAX_SONGS and ADD_BYTES < MAX_BYTES                     # запас: названия меняются день ото дня
    assert added(cap()) == ['n0000000001', 'n0000000002', 'n0000000003']
    assert added(cap(add_songs=len(P) + 2)) == ['n0000000001', 'n0000000003'] and added(cap(add_songs=len(P))) == []
    nb = len(dumps(cap(add_songs=len(P))))
    assert added(cap(add_bytes=nb + 100)) == ['n0000000003'] and added(cap(add_bytes=nb)) == []
    # песен с ТВ больше предела для новых, но не больше жёсткого — новых не добавляем, каталог собирается; больше жёсткого — отказ
    assert added(cap(add_songs=len(P) - 1)) == [] and added(cap(add_bytes=nb - 1)) == []
    assert refused(lambda: cap(max_songs=len(P) - 1)) and refused(lambda: cap(max_bytes=nb - 1))

    # каталог с ТВ: копия из ветки ny-data (workflow, KAR_PUB) — только она, без сети; без неё — raw, три попытки с паузами
    # (jsDelivr не спрашиваем); не прочитан или мал — не собираем
    import contextlib
    import shutil
    import tempfile
    tmp = tempfile.mkdtemp()
    try:
        big = {'s': [['x%010d' % i, 'Песня %d' % i, '', 200] for i in range(PUB_MIN)], 'c': {'ru': list(range(PUB_MIN))}}
        f = os.path.join(tmp, 'pub.json')
        with open(f, 'wb') as fh:
            fh.write(json.dumps(big).encode('utf-8'))
        net = []

        def nonet(url):
            net.append(url)
            raise OSError('сеть не нужна')
        assert len(published(f, nonet, lambda sec: None, quiet)[0]) == PUB_MIN and not net
        assert refused(lambda: published(os.path.join(tmp, 'нет.json'), nonet, lambda sec: None, quiet)) and not net
        for data in (json.dumps({'s': big['s'][:10], 'c': {'ru': list(range(10))}}), '{"s": [', ''):
            with open(os.path.join(tmp, 'bad.json'), 'w', encoding='utf-8') as fh:
                fh.write(data)
            assert refused(lambda: published(os.path.join(tmp, 'bad.json'), nonet, lambda sec: None, quiet)) and not net
        pauses = []
        assert refused(lambda: published(None, nonet, pauses.append, quiet))
        assert net == [PUB_URL] * 3 and pauses == [5, 15]
        assert len(published(None, lambda url: json.dumps(big).encode('utf-8'), lambda sec: None, quiet)[0]) == PUB_MIN

        # main: отказ — выход 2, karaoke.json нет, причина — в KAR_MARK (последний шаг workflow красит запуск в красный) и в
        # сводке запуска (с числом для kar_drop_max); KAR_DROP_MAX — сколько песен можно убрать
        out = os.path.join(tmp, 'out')
        os.makedirs(out)
        res = os.path.join(out, 'karaoke.json')
        with open(res, 'w') as fh:
            fh.write('{}')
        env = {'KAR_PUB': f, 'KAR_MARK': os.path.join(tmp, 'mark.txt'), 'GITHUB_STEP_SUMMARY': os.path.join(tmp, 'sum.md')}

        def no(**kw):
            raise TooMany('проверка отказа', 16, 0)
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                main([out], env, no)
            raise AssertionError('main не вышел с кодом 2')
        except SystemExit as x:
            assert x.code == 2
        assert not os.path.exists(res)
        with open(env['KAR_MARK'], encoding='utf-8') as fh:
            assert 'проверка отказа' in fh.read()
        with open(env['GITHUB_STEP_SUMMARY'], encoding='utf-8') as fh:
            text = fh.read()
        assert 'проверка отказа' in text and 'kar_drop_max' in text and 'число 16' in text

        def no3(**kw):
            raise TooMany('проверка отказа', 16, 100)
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                main([out], dict(env, GITHUB_STEP_SUMMARY=os.path.join(tmp, 'sum3.md')), no3)
            raise AssertionError('main не вышел с кодом 2')
        except SystemExit as x:
            assert x.code == 2
        with open(os.path.join(tmp, 'sum3.md'), encoding='utf-8') as fh:
            text = fh.read()
        assert 'число 16' in text and 'впишите 116' in text                    # канал не ответил: ручной запуск проверит все

        def no2(**kw):
            raise Refuse('каталог с ТВ не прочитан')
        try:
            with contextlib.redirect_stdout(io.StringIO()):
                main([out], dict(env, GITHUB_STEP_SUMMARY=os.path.join(tmp, 'sum2.md')), no2)
            raise AssertionError('main не вышел с кодом 2')
        except SystemExit as x:
            assert x.code == 2
        with open(os.path.join(tmp, 'sum2.md'), encoding='utf-8') as fh:
            text = fh.read()
        assert 'не прочитан' in text and 'kar_drop_max' not in text           # число снимает только предел убранных
        got = {}

        def yes(get_pub, drop_max):
            got['max'], got['pub'] = drop_max, len(get_pub()[0])
            return j, [('r0000000020', 'проверка')]
        with contextlib.redirect_stdout(io.StringIO()):
            main([out], dict(env, KAR_DROP_MAX=' 40 '), yes)
        assert got == {'max': 40, 'pub': PUB_MIN} and os.path.exists(res) and not os.path.exists(env['KAR_MARK'])
        with open(res, 'rb') as fh:
            assert fh.read() == dumps(j)
        # KAR_DROP_MAX — только цифры ASCII, не больше 6; иначе ::warning:: и обычный предел, без падения
        for raw, want, warn in ((None, 0, False), ('', 0, False), (' 12 ', 12, False), ('123456', 123456, False), ('-5', 0, True),
                                ('abc', 0, True), ('116²', 0, True), ('9' * 5000, 0, True), ('1234567', 0, True)):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                main([out], dict(env, KAR_DROP_MAX=raw) if raw is not None else env, yes)
            assert got['max'] == want and ('::warning::' in buf.getvalue()) == warn, raw[:10] if raw else raw
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print('self-test OK')


def summary(env, text):
    """Сводка запуска GitHub Actions ($GITHUB_STEP_SUMMARY): её видно на странице запуска."""
    p = env.get('GITHUB_STEP_SUMMARY')
    if p:
        try:
            with open(p, 'a', encoding='utf-8') as f:
                f.write(text + '\n')
        except OSError as e:
            print('сводка запуска не записана:', e)


def main(argv=None, env=None, make=None):
    """argv, env, make (вместо build) — для self-test."""
    argv = sys.argv[1:] if argv is None else argv
    env = os.environ if env is None else env
    if '--self-test' in argv:
        return self_test()
    out = argv[0] if argv else 'out'
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, 'karaoke.json')
    mark = env.get('KAR_MARK')
    if mark and os.path.exists(mark):
        os.remove(mark)
    # только цифры ASCII, не больше 6 («116²» и 5000 девяток — не число: int() упал бы), иначе — обычный предел
    raw = (env.get('KAR_DROP_MAX') or '').strip()
    num = re.fullmatch(r'[0-9]{1,6}', raw)
    drop_max = int(raw) if num else 0
    if raw and not num:
        print('::warning::Караоке: kar_drop_max «%s» — не число до 6 цифр, предел убранных обычный' % raw[:20])
    try:
        j, gone = (make or build)(get_pub=lambda: published(env.get('KAR_PUB') or None), drop_max=drop_max)
        data = finish(j)
    except Refuse as e:
        # karaoke.json нет — workflow (ny-build.yml, «Check karaoke») кладёт вчерашний каталог, последний шаг по KAR_MARK
        # красит запуск в красный: GitHub пишет владельцу
        print('КАТАЛОГ НЕ СОБРАН:', e, '— остаётся вчерашний')
        if os.path.exists(path):
            os.remove(path)
        if mark:
            with open(mark, 'w', encoding='utf-8') as f:
                f.write(str(e) + '\n')
        hint = ''
        if isinstance(e, TooMany):
            hint = ('\n\nСборка хотела убрать с ТВ %d песен — список в логе шага «Build karaoke» (строки «убрано с ТВ»). Если их '
                    'правда надо убрать (канал удалил или закрыл видео), запустите workflow ny-build вручную (Run workflow) и '
                    'впишите в поле kar_drop_max число %d.' % (e.n, e.n))
            if e.extra:
                hint += (' Канал раздела не ответил: ручной запуск проверит и остальные %d песен с ТВ этого раздела (сегодня — '
                         'только седьмую часть); если канал закрыт, впишите %d.' % (e.extra, e.n + e.extra))
        summary(env, '### Караоке: каталог не собран, на ТВ остаётся вчерашний\n\n%s%s' % (e, hint))
        sys.exit(2)
    with open(path + '.tmp', 'wb') as f:
        f.write(data)
    os.replace(path + '.tmp', path)
    cats = {k: len(v) for k, v in j['c'].items()}
    print('итог: песен', len(j['s']), '— %d байт (%.1f КБ)' % (len(data), len(data) / 1024.0), cats)
    summary(env, '### Караоке: %d песен, %.1f КБ\n\n%s\n\nУбрано с ТВ: %d%s%s' % (
        len(j['s']), len(data) / 1024.0, ', '.join('%s %d' % kv for kv in cats.items()), len(gone),
        ' (вручную разрешено до %d: kar_drop_max)' % drop_max if drop_max else '',
        ''.join('\n- `%s` %s' % g for g in gone[:30]) + ('\n- …' if len(gone) > 30 else '')))


if __name__ == '__main__':
    main()
