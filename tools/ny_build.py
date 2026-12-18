#!/usr/bin/env python3
"""«Новый год» (src/bsstream.js, вкладка «Новый год»): данные для видов «Музыка» и «Клипы».

Раз в день (workflow ny-build.yml) собирает сам, без ручного списка:
  * клипы — поиск YouTube по новогодним запросам (русские и зарубежные): yt-dlp (ytsearch, без ключа), не вышло —
    открытые серверы Piped; берём песни 1,5–8 мин, без сборников, «часовых» миксов, караоке, текстов и трансляций;
    сортировка по просмотрам. ТВ играет их встроенным плеером YouTube в Lampa;
  * новогодние музыкальные телеканалы — из тех же списков IPTV, что берёт Lampa (iptv-org): название с Christmas /
    Xmas / Holiday / Новогод / Рождеств …, поток проверяется (отвечает плейлистом HLS). ТВ играет их плеером IPTV.
Результат: <out>/ny.json  { b: сборка, clips: { ru: [...], world: [...] }, ch: [...] } — в ветку ny-data.

  python3 tools/ny_build.py out        сборка
  python3 tools/ny_build.py --self-test   проверка разбора без сети
"""
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import time
import threading
import urllib.error
import urllib.parse
import urllib.request

UA = 'Mozilla/5.0 (SunicApps ny-build)'
QUERIES = {
    'ru': ['новогодние песни клип', 'новогодние хиты официальный клип', 'новогодняя песня клип премьера', 'песня про новый год клип'],
    'world': ['christmas song official music video', 'christmas hits official video', 'new christmas song official video'],
}
# «Музыка» (владелец 2026-12-11: «музыка открывается как фильмы — нужно как в клипах, с YouTube»): длинные сборники песен
# и концерты, тоже YouTube. мин / макс длина — в секундах; ru — название кириллицей, world — без неё.
MUSIC_ROWS = {
    'mix_ru': (['новогодние песни сборник', 'новогодние хиты сборник лучших песен', 'новогодняя дискотека песни'], 1200, 14400, 'ru'),
    'mix_world': (['christmas songs playlist mix', 'best christmas songs non stop', 'christmas music classic hits mix'], 1200, 14400, 'world'),
    'conc_ru': (['голубой огонёк новогодний', 'новогодний концерт полностью', 'песня года новогодний концерт'], 1800, 18000, 'ru'),
    'conc_world': (['christmas concert full show', 'christmas special concert live full'], 1800, 14400, 'world'),
}
# «Караоке» (владелец 2026-12-11: «ещё раздел — караоке, находить на YouTube»): новогодние песни с текстом на экране, по одной.
KARAOKE = {
    'ru': ['новогодние песни караоке', 'новогодняя песня караоке с текстом', 'детские новогодние песни караоке', 'караоке новый год'],
    'world': ['christmas karaoke songs with lyrics', 'christmas songs karaoke', 'sing king christmas karaoke'],
}
KAR_WORD = re.compile(r'(караоке|karaoke|sing ?along|sing ?king)', re.I)
KAR_BAD = re.compile(r'(reaction|реакция|урок|tutorial|asmr|#shorts|10 hours|10 часов|трейлер|trailer|live stream|трансляц|24/7)', re.I)
LONG_BAD = re.compile(r'(караоке|karaoke|минус|instrumental|asmr|lyrics|текст песни|reaction|реакция|урок|tutorial|#shorts|10 hours|10 часов|'
                      r'sleep|для сна|fireplace|камин|ambience|white noise|трейлер|trailer|анонс)', re.I)
PIPED = ['https://api.piped.private.coffee', 'https://pipedapi.kavin.rocks', 'https://pipedapi.adminforge.de', 'https://api.piped.yt']
IPTV = ['https://iptv-org.github.io/iptv/index.m3u']
BAD_TITLE = re.compile(r'(сборник|подборк|микс|mix\b|non ?stop|нон ?стоп|час[а ]|hour|hours|караоке|karaoke|lyrics|текст песни|'
                       r'full album|альбом|playlist|плейлист|top ?\d+|топ ?\d+|лучшие|best of|live stream|трансляц|#shorts|instrumental|'
                       r'минус|cover|кавер|reaction|реакция|урок|tutorial|asmr|1 ?hour|24/7)', re.I)
NY_WORD = re.compile(r'(нов(ый|ого|огод|огодн)|рождеств|ёлк|елк|ёлоч|елоч|дед мороз|снегурочк|зим|снег|christmas|xmas|santa|holiday|'
                     r'jingle|snow|winter|new year|navidad|noel)', re.I)
CH_WORD = re.compile(r'(christmas|xmas|holiday hits|greatest holiday|holidayscapes|новогод|рождеств|weihnacht|navidad|no[eë]l\b|yule)', re.I)
CH_BAD = re.compile(r'(parliament|országgyűlés|orszaggyules|news|новост)', re.I)
DMIN, DMAX, PER = 90, 480, 40


def get(url, t=20, limit=None):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=t) as r:
        return r.read() if limit is None else r.read(limit)


CYR = re.compile('[а-яё]', re.I)
MUSIC = re.compile(r'(music|hits|radio|songs|xmas)', re.I)


EMOJI = re.compile('[\U00010000-\U0010FFFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D\u2728\u2744\u2B50]+')


def tidy(t):
    """Название для экрана ТВ: без эмодзи и #хэштегов; хвост после « | » — только если до него хватает слов."""
    t = EMOJI.sub(' ', t)
    t = re.sub(r'#[\w-]+', ' ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if ' | ' in t and len(t.split(' | ')[0]) >= 15:
        t = t.split(' | ')[0]
    return t.strip(' -|•·,.:;')[:120]


def clean(e, lang=None):
    """Видео поиска → {id, t, ch, d, v} или None (не подходит). lang: ru — название кириллицей, world — без неё."""
    vid, title = e.get('id') or '', (e.get('title') or '').strip()
    d, v = e.get('duration'), e.get('views')
    if not re.fullmatch(r'[\w-]{11}', vid) or not title:
        return None
    if d is None or not (DMIN <= d <= DMAX):
        return None
    if BAD_TITLE.search(title) or not NY_WORD.search(title):
        return None
    if lang and bool(CYR.search(title)) != (lang == 'ru'):
        return None
    return {'id': vid, 't': tidy(title) or title[:120], 'ch': (e.get('ch') or '')[:60], 'd': int(d), 'v': int(v or 0)}


def clean_long(e, lang, dmin, dmax):
    """Сборник или концерт → {id, t, ch, d, v} или None."""
    vid, title = e.get('id') or '', (e.get('title') or '').strip()
    d = e.get('duration')
    if not re.fullmatch(r'[\w-]{11}', vid) or not title or d is None or not (dmin <= d <= dmax):
        return None
    if LONG_BAD.search(title) or not NY_WORD.search(title) or bool(CYR.search(title)) != (lang == 'ru'):
        return None
    return {'id': vid, 't': tidy(title) or title[:120], 'ch': (e.get('ch') or '')[:60], 'd': int(d), 'v': int(e.get('views') or 0)}


def clean_karaoke(e, lang):
    """Караоке одной песни (1–8 мин; сборники караоке до 1 ч тоже берём) → {id, t, ch, d, v} или None."""
    vid, title = e.get('id') or '', (e.get('title') or '').strip()
    d = e.get('duration')
    if not re.fullmatch(r'[\w-]{11}', vid) or not title or d is None or not (60 <= d <= 3600):
        return None
    if KAR_BAD.search(title) or not KAR_WORD.search(title) or not NY_WORD.search(title) or bool(CYR.search(title)) != (lang == 'ru'):
        return None
    return {'id': vid, 't': tidy(title) or title[:120], 'ch': (e.get('ch') or '')[:60], 'd': int(d), 'v': int(e.get('views') or 0)}


def karaoke(lang):
    seen, out = set(), []
    for q in KARAOKE[lang]:
        raw = yt_dlp(q) or piped(q)
        print('караоке', lang, q, '→', len(raw))
        for e in raw:
            c = clean_karaoke(e, lang)
            if c and c['id'] not in seen:
                seen.add(c['id'])
                out.append(c)
        time.sleep(1)
    out.sort(key=lambda c: -c['v'])
    return out[:PER]


def music():
    out = {}
    for key, (qs, dmin, dmax, lang) in MUSIC_ROWS.items():
        seen, res = set(), []
        for q in qs:
            raw = yt_dlp(q) or piped(q)
            print('музыка', key, q, '→', len(raw))
            for e in raw:
                c = clean_long(e, lang, dmin, dmax)
                if c and c['id'] not in seen:
                    seen.add(c['id'])
                    res.append(c)
            time.sleep(1)
        res.sort(key=lambda c: -c['v'])
        out[key] = res[:30]
    return out


def yt_dlp(q):
    try:
        out = subprocess.run([sys.executable, '-m', 'yt_dlp', '--flat-playlist', '-J', '--no-warnings', 'ytsearch80:' + q],
                             capture_output=True, text=True, timeout=180)
        j = json.loads(out.stdout)
    except Exception as e:  # нет yt-dlp или YouTube отказал — будет Piped
        print('yt-dlp', q, 'нет:', str(e)[:80])
        return []
    return [{'id': x.get('id'), 'title': x.get('title'), 'duration': x.get('duration'), 'views': x.get('view_count'),
             'ch': x.get('channel') or x.get('uploader')} for x in j.get('entries') or []]


def piped(q):
    for base in PIPED:
        try:
            j = json.loads(get(base + '/search?filter=videos&q=' + urllib.parse.quote(q)))
        except Exception as e:
            print('piped', base, 'нет:', str(e)[:60])
            continue
        res = []
        for x in j.get('items') or []:
            m = re.search(r'v=([\w-]{11})', x.get('url') or '')
            if m and x.get('type') == 'stream' and not x.get('isShort'):
                res.append({'id': m.group(1), 'title': x.get('title'), 'duration': x.get('duration'), 'views': x.get('views'),
                            'ch': x.get('uploaderName')})
        if res:
            return res
    return []


def clips(lang):
    seen, out = set(), []
    for q in QUERIES[lang]:
        raw = yt_dlp(q) or piped(q)
        print('клипы', lang, q, '→', len(raw))
        for e in raw:
            c = clean(e, lang)
            if c and c['id'] not in seen:
                seen.add(c['id'])
                out.append(c)
        time.sleep(1)
    out.sort(key=lambda c: -c['v'])
    return out[:PER]


def parse_m3u(text):
    """#EXTINF → [{n, u, l, g}]."""
    res, cur = [], None
    for line in text.splitlines():
        line = line.strip()
        if line.startswith('#EXTINF'):
            name = line.rsplit(',', 1)[-1].strip()
            logo = re.search(r'tvg-logo="([^"]*)"', line)
            grp = re.search(r'group-title="([^"]*)"', line)
            cur = {'n': re.sub(r'\s*\[[^\]]*\]|\s*\(\d+p\)', '', name).strip(), 'l': logo.group(1) if logo else '', 'g': grp.group(1) if grp else ''}
        elif line and not line.startswith('#') and cur:
            cur['u'] = line
            res.append(cur)
            cur = None
    return res


def pick_channels(items):
    seen, out = set(), []
    for c in items:
        if not CH_WORD.search(c['n']) or CH_BAD.search(c['n'] + ' ' + c['g']):
            continue
        if not (re.search(r'music', c['g'], re.I) or MUSIC.search(c['n'])):   # только музыкальные (не фильмы и не камин)
            continue
        if 'proxy' in c['u'] or not c['u'].startswith('http'):
            continue
        key = c['n'].lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(c)
    return out


def alive(u):
    result = [False]

    def probe():
        try:
            result[0] = get(u, 10, 7) == b'#EXTM3U'
        except Exception:
            pass

    # Общий предел ожидания, включая DNS, заголовки и медленное чтение тела.
    worker = threading.Thread(target=probe, daemon=True)
    worker.start()
    worker.join(10)
    return not worker.is_alive() and result[0]


def channels():
    items = []
    for u in IPTV:
        try:
            items += parse_m3u(get(u, 60).decode('utf-8', 'replace'))
        except Exception as e:
            print('iptv', u, 'нет:', e)
    res = [{'n': c['n'], 'u': c['u'], 'l': c['l']} for c in pick_channels(items) if alive(c['u'])]
    print('каналы', len(res), [c['n'] for c in res])
    return res[:20]


def self_test():
    ok = clean({'id': 'QCq8OajDvOk', 'title': 'Дима Билан — Новый год (официальный клип)', 'duration': 200, 'views': 5})
    assert ok and ok['id'] == 'QCq8OajDvOk'
    assert clean({'id': 'QCq8OajDvOk', 'title': 'Новогодние песни — сборник 2 часа', 'duration': 200}) is None
    assert clean({'id': 'QCq8OajDvOk', 'title': 'Christmas song', 'duration': 3600}) is None
    assert clean({'id': 'QCq8OajDvOk', 'title': 'Просто песня', 'duration': 200}) is None
    assert clean({'id': 'bad', 'title': 'Новый год', 'duration': 200}) is None
    assert clean({'id': 'E8gmARGvPlI', 'title': 'Wham! - Last Christmas (Official Video)', 'duration': 279}, 'ru') is None
    assert clean({'id': 'E8gmARGvPlI', 'title': 'Wham! - Last Christmas (Official Video)', 'duration': 279}, 'world')
    m = parse_m3u('#EXTM3U\n#EXTINF:-1 tvg-logo="https://l/x.png" group-title="Music",Stingray Holiday Hits (1080p)\nhttps://a/b.m3u8\n'
                  '#EXTINF:-1 group-title="Legislative",Orszaggyules: OGY TAB (720p) [Not 24/7]\nhttps://c/d.m3u8\n'
                  '#EXTINF:-1,Vantage Xmas\nhttps://rundle.tv/proxy5.php?src=x\n'
                  '#EXTINF:-1 group-title="Entertainment",Merry Christmas from Viafree\nhttps://e/f.m3u8\n')
    assert m[0] == {'n': 'Stingray Holiday Hits', 'l': 'https://l/x.png', 'g': 'Music', 'u': 'https://a/b.m3u8'}, m[0]
    assert [c['n'] for c in pick_channels(m)] == ['Stingray Holiday Hits']
    assert clean_long({'id': 'QCq8OajDvOk', 'title': 'Новогодние песни — сборник 2026', 'duration': 3600}, 'ru', 1200, 14400)
    assert clean_long({'id': 'QCq8OajDvOk', 'title': 'Новогодние песни караоке', 'duration': 3600}, 'ru', 1200, 14400) is None
    assert clean_long({'id': 'QCq8OajDvOk', 'title': 'Christmas fireplace 10 hours', 'duration': 3600}, 'world', 1200, 14400) is None
    assert clean_long({'id': 'QCq8OajDvOk', 'title': 'Christmas songs mix', 'duration': 600}, 'world', 1200, 14400) is None
    assert tidy('100 лучших песен🎄Лучшие🎄 #christmas #2024') == '100 лучших песен Лучшие', tidy('100 лучших песен🎄Лучшие🎄 #christmas #2024')
    assert tidy('Новогодние песни 2026 | Лучшие хиты | Новый год') == 'Новогодние песни 2026'
    assert clean_karaoke({'id': 'QCq8OajDvOk', 'title': 'В лесу родилась ёлочка — караоке', 'duration': 150}, 'ru')
    assert clean_karaoke({'id': 'QCq8OajDvOk', 'title': 'Jingle Bells (Karaoke Version)', 'duration': 150}, 'world')
    assert clean_karaoke({'id': 'QCq8OajDvOk', 'title': 'Jingle Bells (Official Video)', 'duration': 150}, 'world') is None
    assert clean_karaoke({'id': 'QCq8OajDvOk', 'title': 'Караоке хиты 90-х', 'duration': 150}, 'ru') is None
    print('self-test OK')


def embeddable(vid):
    """oEmbed: 200 — видео можно показывать в чужом приложении (плеер YouTube Lampa); 401/403/404 — нельзя или удалено
    (Sing King, например, запрещает — в Lampa такое не включится). Сеть упала — считаем можно."""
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


def only_embeddable(groups):
    """Во всех списках роликов оставить только те, что играют в приложении."""
    ids = sorted({x['id'] for g in groups for lst in g.values() for x in lst})
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        ok = dict(zip(ids, ex.map(embeddable, ids)))
    print('нельзя показывать в приложении:', sum(1 for v in ok.values() if not v), 'из', len(ids))
    for g in groups:
        for k in list(g):
            g[k] = [x for x in g[k] if ok.get(x['id'], True)]


def main():
    if '--self-test' in sys.argv:
        return self_test()
    out = sys.argv[1] if len(sys.argv) > 1 else 'out'
    os.makedirs(out, exist_ok=True)
    j = {'b': time.strftime('%Y-%m-%d'), 'clips': {'ru': clips('ru'), 'world': clips('world')}, 'music': music(), 'karaoke': {'ru': karaoke('ru'), 'world': karaoke('world')}, 'ch': channels()}
    only_embeddable([j['clips'], j['music'], j['karaoke']])
    with open(os.path.join(out, 'ny.json'), 'w', encoding='utf-8') as f:
        json.dump(j, f, ensure_ascii=False, separators=(',', ':'))
    print('итог: клипы ru', len(j['clips']['ru']), 'world', len(j['clips']['world']), 'музыка', {k: len(v) for k, v in j['music'].items()},
          'караоке', {k: len(v) for k, v in j['karaoke'].items()}, 'каналы', len(j['ch']))


if __name__ == '__main__':
    main()
