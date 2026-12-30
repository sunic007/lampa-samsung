#!/usr/bin/env python3
"""Каталог викторины «Новый год» (Sunic Apps): проверяет tools/quiz/ru.json и собирает OUT/quiz.json.

Запуск: python tools/quiz_build.py OUT        → OUT/quiz.json
        python tools/quiz_build.py --self-test

quiz.json: {"b": "UTC-метка сборки", "sets": {код: название}, "q": [{id, l, set, d, q, a[4], c, x}, ...]}
Любая ошибка в исходнике — код выхода 1 и файл не пишется (в ветке ny-data остаётся вчерашний каталог).
Только стандартная библиотека.
"""
import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'quiz', 'ru.json')
ID_RE = re.compile(r'^[a-z]{2}-[a-z]+-\d{3}$')
LANGS = ('ru', 'uz')
MAXQ, MAXA, MAXX = 120, 28, 160
BAD = re.compile(r'[<>&]')
KEYS = {'id', 'l', 'set', 'd', 'q', 'a', 'c', 'x'}


def norm(s):
    return re.sub(r'[^\w]+', ' ', s.lower().replace('ё', 'е')).strip()


def check(cat):
    """Возвращает список ошибок (пустой — каталог годен)."""
    err = []
    if not isinstance(cat, dict) or not isinstance(cat.get('sets'), dict) or not isinstance(cat.get('q'), list):
        return ['нужен объект {"sets": {...}, "q": [...]}']
    sets = cat['sets']
    if not sets:
        err.append('пустой sets')
    for k, v in sets.items():
        if not isinstance(k, str) or not re.match(r'^[a-z]+$', k) or not isinstance(v, str) or not v.strip() or BAD.search(v):
            err.append('набор %r: неверный код или название' % (k,))
    ids, qs = set(), {}
    for n, it in enumerate(cat['q'], 1):
        w = '#%d %s' % (n, it.get('id') if isinstance(it, dict) else '?')
        if not isinstance(it, dict):
            err.append(w + ': не объект')
            continue
        if set(it) != KEYS:
            err.append('%s: поля %s, нужны %s' % (w, sorted(it), sorted(KEYS)))
            continue
        i = it['id']
        if not isinstance(i, str) or not ID_RE.match(i):
            err.append(w + ': id вида ru-ny-001')
        elif i in ids:
            err.append(w + ': повторный id')
        ids.add(i)
        if it['l'] not in LANGS:
            err.append(w + ': язык l')
        if it['set'] not in sets:
            err.append(w + ': набор %r не описан в sets' % (it['set'],))
        if isinstance(i, str) and ID_RE.match(i) and (i.split('-')[0] != it['l'] or i.split('-')[1] != it['set']):
            err.append(w + ': id не совпадает с l/set')
        if not isinstance(it['d'], int) or isinstance(it['d'], bool) or not 1 <= it['d'] <= 3:
            err.append(w + ': d 1..3')
        for f, mx in (('q', MAXQ), ('x', MAXX)):
            v = it[f]
            if not isinstance(v, str) or not v.strip():
                err.append('%s: пустое поле %s' % (w, f))
            elif len(v) > mx:
                err.append('%s: %s длиннее %d (%d)' % (w, f, mx, len(v)))
            elif BAD.search(v) or v != v.strip() or '  ' in v or '\n' in v:
                err.append('%s: %s с HTML-знаками или лишними пробелами' % (w, f))
        a = it['a']
        if not isinstance(a, list) or len(a) != 4 or not all(isinstance(s, str) and s.strip() for s in a):
            err.append(w + ': нужно ровно 4 непустых ответа')
        else:
            for s in a:
                if len(s) > MAXA:
                    err.append('%s: ответ %r длиннее %d' % (w, s, MAXA))
                if BAD.search(s) or s != s.strip():
                    err.append('%s: ответ %r с HTML-знаками или пробелами по краям' % (w, s))
            if len(set(norm(s) for s in a)) != 4:
                err.append(w + ': ответы повторяются')
        c = it['c']
        if not isinstance(c, int) or isinstance(c, bool) or not isinstance(a, list) or not 0 <= c < len(a):
            err.append(w + ': c вне диапазона')
        if isinstance(it['q'], str):
            k = norm(it['q'])
            if k in qs:
                err.append('%s: тот же вопрос, что в %s' % (w, qs[k]))
            qs[k] = i
        # голос читает вопрос вслух: слова из одних заглавных букв (кроме коротких) и длинные цифровые записи читаются плохо
        for f in ('q', 'x'):
            if isinstance(it[f], str) and re.search(r'\b[А-ЯЁA-Z]{4,}\b', it[f]):
                err.append('%s: слово ЗАГЛАВНЫМИ в %s' % (w, f))
    return err


def build(out):
    with open(SRC, encoding='utf-8') as f:
        cat = json.load(f)
    err = check(cat)
    if err:
        for e in err:
            print('ОШИБКА:', e, file=sys.stderr)
        return 1
    res = {'b': time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime()), 'sets': cat['sets'], 'q': cat['q']}
    os.makedirs(out, exist_ok=True)
    p = os.path.join(out, 'quiz.json')
    with open(p, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(res, f, ensure_ascii=False, separators=(',', ':'))
    cnt = {}
    for it in cat['q']:
        cnt[it['set']] = cnt.get(it['set'], 0) + 1
    print('вопросов', len(cat['q']), cnt, '→', p)
    return 0


def self_test():
    ok = {'sets': {'ny': 'Новый год'}, 'q': [
        {'id': 'ru-ny-001', 'l': 'ru', 'set': 'ny', 'd': 1, 'q': 'Сколько месяцев в году?', 'a': ['12', '10', '7', '13'], 'c': 0, 'x': 'Двенадцать.'}]}
    assert check(ok) == [], check(ok)
    import copy

    def bad(fn):
        c = copy.deepcopy(ok)
        fn(c['q'][0], c)
        assert check(c), 'ожидалась ошибка'
    bad(lambda q, c: q.update(c=4))
    bad(lambda q, c: q.update(a=['1', '2', '3']))
    bad(lambda q, c: q.update(a=['1', '1', '2', '3']))
    bad(lambda q, c: q.update(a=['Ёж', 'еж', '2', '3']))
    bad(lambda q, c: q.update(d=0))
    bad(lambda q, c: q.update(q='<b>Вопрос</b>?'))
    bad(lambda q, c: q.update(q='д' * 121))
    bad(lambda q, c: q.update(a=['д' * 29, '2', '3', '4']))
    bad(lambda q, c: q.update(set='zz'))
    bad(lambda q, c: q.update(id='xx'))
    bad(lambda q, c: q.pop('x'))
    bad(lambda q, c: c['q'].append(dict(q, id='ru-ny-002')))      # тот же вопрос
    bad(lambda q, c: c['q'].append(dict(q, q='Другой?')))         # тот же id
    bad(lambda q, c: q.update(q='Это ВОПРОС капсом?'))
    # настоящий исходник годен
    with open(SRC, encoding='utf-8') as f:
        e = check(json.load(f))
    assert not e, e
    fb = os.path.join(HERE, 'quiz', 'fallback.json')   # запасной набор для ТВ без сети
    if os.path.exists(fb):
        with open(fb, encoding='utf-8') as f:
            e = check(json.load(f))
        assert not e, e
    print('self-test OK')
    return 0


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    sys.exit(build(sys.argv[1] if len(sys.argv) > 1 else 'out'))
