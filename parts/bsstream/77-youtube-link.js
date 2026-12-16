//!part Часть 77 файла src/bsstream.js (2026-12-16): «YouTube» — перевод «по ссылке» (Lampa на Android; на ТВ Samsung — для пробы, bs_yt_mode = 'link').
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общее раздела «YouTube» (yt, ytSay, ytDuck, ytBus, ytKeyGet, ytLang, сеанс ytSession/ytTick) — в 76-youtube.js.
    /* ---------- «YouTube»: перевод по ссылке ----------
     * В Lampa на Android (и в браузере) звук ролика странице не прочитать: серверы видео YouTube не отдают CORS, а видео
     * играет мост ядра youtube.html (iframe). Поэтому Gemini сам смотрит ролик по ссылке (проба на «Офис тв» 2026-12-16):
     *  1) кусок видео (первый 30 с, дальше по 60 с) → POST v1beta/interactions, слой «transcript» (≈5 с, ≈80 токенов;
     *     пусто или не разобрать — один раз слоем «audio», ≈17 с, ≈1500 токенов) → JSON-список фраз [{s, e, t}];
     *  2) фраза → Gemini TTS (WAV 24 кГц), не больше двух разом (4 разом — 429), только на ~25 с вперёд;
     *  3) раз в 200 мс (ytTick): время плеера дошло до начала фразы и голос готов — играет через общую шину голоса
     *     (громкость — та же настройка), оригинал приглушён; длинная фраза — быстрее, до 1,25; опоздала больше чем
     *     на 1,5 с — пропускаем; две фразы разом не звучат никогда.
     * Готовим кусок под плеером и держим один кусок впереди; перемотка — голос замолкает, недоделанное выброшено, готовим
     * с нового места; голоса держим не больше 6 минут (слабые устройства). Ключ — только в заголовке x-goog-api-key, не в
     * адресе, не в журнале и не на плашке. Эфиры так не переводятся (у них нет конца куска). */
    var YL_API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
    var YL_TR_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'], YL_TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    var YL_FIRST = 30, YL_CHUNK = 60, YL_AHEAD = 40, YL_TTS_AHEAD = 25, YL_TTS_MAX = 2, YL_LATE = 1.5, YL_FAST = 1.25, YL_KEEP = 360;
    var YL_BACKOFF = [1000, 2000, 4000, 8000], YL_FAILS = 8, YL_TR_MS = 60000, YL_TTS_MS = 30000, YL_PH_MAX = 300, YL_PH_N = 60;
    var YL_LANG_EN = { uz: 'Uzbek (Latin script)', ru: 'Russian', en: 'English' };

    /* --- куски, ответ Gemini, фразы (чистые функции, tests/run.cjs) --- */
    /** Номер куска под временем t: [0–30 с] — 0, дальше по 60 с. */
    function ylChunkAt(t) { t = +t || 0; return t < YL_FIRST ? 0 : 1 + Math.floor((t - YL_FIRST) / YL_CHUNK); }
    /** Границы куска n (секунды от начала видео); длина видео известна — кусок за концом не нужен (null). */
    function ylBounds(n, dur) {
        var a = n ? YL_FIRST + (n - 1) * YL_CHUNK : 0, b = a + (n ? YL_CHUNK : YL_FIRST);
        if (n < 0) return null;
        if (dur > 0) { if (a >= dur - 0.5) return null; b = Math.min(b, Math.ceil(dur)); }
        return { a: a, b: b };
    }
    /** Просьба к Gemini: одна для всех трёх языков (просьба — по-английски, язык — словом). Время — от начала ВСЕГО видео. */
    function ylPrompt(lang, a, b) {
        var L = YL_LANG_EN[lang] || YL_LANG_EN.uz;
        return 'You get the part of the video from ' + a + ' s to ' + b + ' s. Translate everything said in it into ' + L + ' for a voice-over. ' +
            'Answer with ONLY a JSON array and nothing else: [{"s":start,"e":end,"t":"translated phrase"}]. ' +
            '"s" and "e" are seconds counted from the START OF THE WHOLE VIDEO (absolute time, between ' + a + ' and ' + b + '), not from the start of this part. ' +
            'Split the speech into phrases of 3 to 8 seconds that follow the speaker. Write natural spoken ' + L + ' that can be said in the same time as the original or faster: ' +
            'short words, no filler. Put only the words to say into "t": no speaker names, no timestamps, no sound descriptions, no notes. ' +
            'Leave out phrases that are already in ' + L + '. If nobody speaks, answer [].';
    }
    function ylTrBody(id, model, layer, a, b, lang) {
        return { model: model, input: [
            { type: 'video', uri: 'https://www.youtube.com/watch?v=' + id, processing: { type: 'static', content_layers: [layer], start_offset: a + 's', end_offset: b + 's' } },
            { type: 'text', text: ylPrompt(lang, a, b) }] };
    }
    function ylTtsBody(model, text, voice) {
        return { model: model, input: [{ type: 'user_input', content: [{ type: 'text', text: text }] }], response_format: { type: 'audio' },
            generation_config: { speech_config: [{ voice: voice || 'Kore' }] } };
    }
    /** Части ответа: steps[] (model_output) → content[]. Форма у новой точки Google может меняться — берём защитно. */
    function ylParts(d) {
        var out = [], st = d && isArr(d.steps) ? d.steps : [], i, c, j;
        for (i = 0; i < st.length && i < 50; i++) {
            if (!st[i] || typeof st[i] !== 'object' || (st[i].type && st[i].type !== 'model_output')) continue;
            c = isArr(st[i].content) ? st[i].content : [];
            for (j = 0; j < c.length && j < 50; j++) if (c[j] && typeof c[j] === 'object') out.push(c[j]);
        }
        if (!out.length && d && isArr(d.outputs)) for (i = 0; i < d.outputs.length && i < 50; i++) if (d.outputs[i] && typeof d.outputs[i] === 'object') out.push(d.outputs[i]);
        return out;
    }
    function ylText(d) { var p = ylParts(d), t = '', i; for (i = 0; i < p.length; i++) if (p[i].type === 'text' && typeof p[i].text === 'string') t += p[i].text; return t; }
    function ylAudio(d) {
        var p = ylParts(d), i;
        for (i = 0; i < p.length; i++) if (p[i].type === 'audio' && typeof p[i].data === 'string' && p[i].data.length < 8000000) return { data: p[i].data, mime: String(p[i].mime_type || p[i].mimeType || '') };
        return null;
    }
    /** JSON-список из ответа: без ```-ограждений, с текстом до и после; {phrases:[…]} — тоже. Не нашли — null. */
    function ylJson(text) {
        var t = String(text === null || text === undefined ? '' : text), i, j, v, k, n = 0;
        if (t.length > 200000) return null;
        t = t.replace(/```[a-z]*/gi, '').replace(/^\s+|\s+$/g, '');
        try { v = JSON.parse(t); } catch (e) { v = undefined; }
        if (isArr(v)) return v;
        if (v && typeof v === 'object') { for (k in v) if (v.hasOwnProperty(k) && isArr(v[k])) return v[k]; return null; }
        for (i = t.indexOf('['); i >= 0 && n < 40; i = t.indexOf('[', i + 1)) {
            for (j = t.lastIndexOf(']'); j > i && n < 40; j = t.lastIndexOf(']', j - 1)) {
                n++;
                try { v = JSON.parse(t.slice(i, j + 1)); } catch (e2) { continue; }
                if (isArr(v)) return v;
            }
        }
        return null;
    }
    /** Число секунд: 12, «12.5», «1:05», «0:01:05»; не время — NaN. */
    function ylNum(v) {
        var m;
        if (typeof v === 'number') return isFinite(v) ? v : NaN;
        if (typeof v !== 'string') return NaN;
        v = v.replace(/^\s+|\s+$|s$/g, '');
        if (/^\d+(\.\d+)?$/.test(v)) return +v;
        m = /^(?:(\d{1,2}):)?(\d{1,3}):(\d{2}(?:\.\d+)?)$/.exec(v);
        return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : NaN;
    }
    /** Фразы куска [a, b] → [{s, e, t}] по порядку, внутри куска, без пустых и наложений.
     *  Время в ответе бывает и от начала видео, и от начала куска (видели оба): что подходит большему числу фраз;
     *  поровну — от начала видео, как просили. */
    function ylNorm(list, a, b) {
        var raw = [], out = [], i, x, s, e, t, abs = 0, rel = 0, shift = 0, span = b - a, p;
        for (i = 0; isArr(list) && i < list.length && raw.length < 200; i++) {
            x = list[i];
            if (!x || typeof x !== 'object') continue;
            s = ylNum(x.s !== undefined ? x.s : x.start); e = ylNum(x.e !== undefined ? x.e : x.end);
            t = ytClean(typeof x.t === 'string' ? x.t : typeof x.text === 'string' ? x.text : '', YL_PH_MAX);
            if (!(s >= 0) || !t || /^[\s.,!?…-]*$/.test(t)) continue;
            raw.push({ s: s, e: e, t: t });
        }
        if (a > 0) {
            for (i = 0; i < raw.length; i++) { if (raw[i].s >= a - 1 && raw[i].s <= b + 1) abs++; if (raw[i].s <= span + 1) rel++; }
            if (rel > abs) shift = a;
        }
        for (i = 0; i < raw.length; i++) {
            s = raw[i].s + shift; e = raw[i].e + shift;
            if (s >= b - 0.2 || s < a - 3 || e <= a) continue;              // не из этого куска
            s = Math.max(a, s);
            if (!(e > s + 0.2)) e = s + 3;
            e = Math.min(b, e);
            out.push({ s: Math.round(s * 100) / 100, e: Math.round(e * 100) / 100, t: raw[i].t });
        }
        out.sort(function (x1, x2) { return x1.s - x2.s; });
        for (i = 1; i < out.length; i++) {
            p = out[i - 1];
            if (out[i].s - p.s < 0.05) { out.splice(i, 1); i--; continue; }   // повтор той же фразы
            if (out[i].s < p.e) p.e = out[i].s;                               // наложение — прежняя кончается, где началась новая
        }
        return out.slice(0, YL_PH_N);
    }
    /** Ответ с ошибкой → { k: 'fatal' | 'retry' | 'bad', text }. fatal — перевод остановить (ключ, квота, доступ);
     *  retry — подождать и спросить другую модель (503, 429, сеть, нет модели); bad — этот кусок или фраза не вышли. */
    function ylErr(status, body) {
        var m = '', d = null;
        try { d = JSON.parse(body); } catch (e) { d = null; }
        if (d && d.error && typeof d.error === 'object') m = String(d.error.message || '') + ' ' + String(d.error.status || '');
        else if (typeof body === 'string') m = body.slice(0, 300);
        if (!status || status === 429 || status >= 500 || status === 404) return { k: 'retry', text: '' };
        if (status === 400 || status === 401 || status === 403) {
            if (/api.?key|unauthenticated|not valid|API_KEY/i.test(m) || status === 401) return { k: 'fatal', text: 'Google не принял ключ Gemini.' };
            if (/quota|exceeded|resource.?exhausted|billing/i.test(m)) return { k: 'fatal', text: 'Google ограничил квоту. Проверьте проект в Google AI Studio.' };
            if (/permission|denied|not allowed|unsupported.*location|location.*not supported/i.test(m) || status === 403) return { k: 'fatal', text: 'Google не разрешил доступ к модели перевода.' };
        }
        return { k: 'bad', text: '' };
    }
    /** Запрос к Gemini: ключ — только заголовком. cb(код, текст ответа) — один раз; stop() — отменить без ответа. */
    function ylPost(body, ms, cb) {
        var x = null, done = false, t = 0;
        function fin(status, text) {
            if (done) return;
            done = true; clearTimeout(t);
            try { if (x) x.onload = x.onerror = null; } catch (e) {}
            cb(status, text);
        }
        try {
            x = new XMLHttpRequest();
            x.open('POST', YL_API, true);
            x.setRequestHeader('Content-Type', 'application/json');
            x.setRequestHeader('x-goog-api-key', ytKeyGet());
            x.onload = function () { fin(+x.status || 0, typeof x.responseText === 'string' ? x.responseText : typeof x.response === 'string' ? x.response : ''); };
            x.onerror = function () { fin(0, ''); };
            t = setTimeout(function () { try { x.abort(); } catch (e) {} fin(0, ''); }, ms);
            x.send(JSON.stringify(body));
        } catch (e) { setTimeout(function () { fin(0, ''); }, 0); }
        return { stop: function () { if (done) return; done = true; clearTimeout(t); try { x.onload = x.onerror = null; x.abort(); } catch (e) {} } };
    }
    /** Текст ошибки для журнала: без ключа, коротко. */
    function ylLogText(status, body) {
        var k = ytKeyGet(), m = ytClean(String(body || '').slice(0, 400), 160);
        if (k) m = m.split(k).join('***');
        return status + ' ' + m;
    }

    /* --- сеанс перевода по ссылке --- */
    function ylState(s) {
        return { lang: s.language, chunks: {}, ph: [], tr: null, tts: [], cur: null, held: 0, dur: 0, tm: 0, sm: 0, trWait: 0, ttsWait: 0, trFail: 0, ttsFail: 0,
            badRun: 0, ttsBad: 0, played: false, said: '', unduckAt: 0, epoch: 0, use: { k: 0, q: 0, t: 0 }, saved: { k: 0, q: 0, t: 0 } };
    }
    function ylOn(s) {
        var Y = yt(), AC;
        if (!s || s.translating) return;
        if (s.live) { ytSay('Перевод прямых эфиров на этом устройстве пока недоступен.'); return; }
        if (!ytHasKey()) { ytSay('Перевод не подключён. Откройте «YouTube» и нажмите «Перевод» вверху.'); return; }
        try {
            AC = window.AudioContext || window.webkitAudioContext;
            if (!Y.ac) { Y.ac = new AC(); Y.bus = null; Y.busGain = null; }
            if (Y.ac.resume) Y.ac.resume();
        } catch (e) { ytSay('Звук перевода на этом устройстве недоступен.'); return; }
        s.translating = true; s.language = ytLang(); s.jumped = false;
        if (!s.lk || s.lk.lang !== s.language) s.lk = ylState(s);         // выключили и включили на том же языке — готовое не выбрасываем
        s.lk.trFail = s.lk.ttsFail = 0; s.lk.trWait = s.lk.ttsWait = 0; s.lk.played = false;
        ylReopen(s, ylClock(s));
        ytSay('Перевод готовится…', true);
    }
    /** Всё, что идёт сейчас, — остановить: запросы, голос; готовые фразы и голос остаются (в пределах YL_KEEP). */
    function ylStop(s) {
        var lk = s.lk, i, p;
        if (!lk) return;
        lk.epoch++;
        ylQuiet(s);
        if (lk.tr) { lk.tr.h.stop(); if (lk.chunks[lk.tr.n] && lk.chunks[lk.tr.n].st === 'load') lk.chunks[lk.tr.n].st = 'wait'; lk.tr = null; }
        for (i = 0; i < lk.tts.length; i++) { lk.tts[i].h.stop(); if (lk.tts[i].p.st === 'load') lk.tts[i].p.st = 'new'; }
        lk.tts = [];
        for (i = 0; i < lk.ph.length; i++) { p = lk.ph[i]; if (p.st === 'dec') p.st = 'new'; }
    }
    function ylOff(s, text) {
        if (!s) return;
        s.translating = false;
        ylStop(s); ytVoiceOff(s);
        ytSay(text || 'Перевод выключен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
    }
    function ylFail(s, text) { log('yt: перевод по ссылке остановлен', text); ylOff(s, text); }
    /** Язык или голос сменили на ходу. Язык — переводим заново; голос — тот же текст, голос заново. */
    function ylRestart(s, text) {
        var lk = s && s.lk, i, p;
        if (!s || !s.translating) { if (text) ytSay(text); return; }
        ylStop(s); ytVoiceOff(s);
        s.language = ytLang();
        if (!lk || lk.lang !== s.language) s.lk = ylState(s);
        else for (i = 0; i < lk.ph.length; i++) { p = lk.ph[i]; ylFree(s, p); if (p.st !== 'done' && p.st !== 'skip') p.st = 'new'; }
        s.lk.played = false;
        ytSay(text + '…', true);
    }
    /** Конец сеанса: всё остановить и отпустить, голос — из памяти. */
    function ylEnd(s) {
        var lk = s.lk, i;
        if (!lk) return;
        ylUseSave(s);
        ylStop(s);
        for (i = 0; i < lk.ph.length; i++) lk.ph[i].buf = null;
        lk.ph = []; lk.chunks = {}; lk.held = 0;
        s.lk = null;
    }
    function ylFree(s, p) { if (p.buf) { s.lk.held = Math.max(0, s.lk.held - p.dur); p.buf = null; } }
    /** Голоса больше YL_KEEP секунд: сначала уже прозвучавшее (старое первым), потом то, что дальше всего впереди.
     *  Ближние YL_TTS_AHEAD секунд не трогаем — иначе голос тут же заказывался бы снова. */
    function ylTrim(s, now) {
        var lk = s.lk, i, p, list = [];
        if (lk.held <= YL_KEEP) return;
        for (i = 0; i < lk.ph.length; i++) { p = lk.ph[i]; if (p.buf && (!lk.cur || lk.cur.p !== p) && (p.e < now || p.s > now + YL_TTS_AHEAD)) list.push(p); }
        list.sort(function (x, y) { var bx = x.e < now, by = y.e < now; return bx !== by ? (bx ? -1 : 1) : bx ? x.s - y.s : y.s - x.s; });
        for (i = 0; i < list.length && lk.held > YL_KEEP; i++) { p = list[i]; ylFree(s, p); if (p.st === 'ok') p.st = 'new'; }
    }
    /** Время плеера. Мост YouTube сообщает время не каждые 200 мс — между сообщениями досчитываем сами (не больше 1,5 с). */
    function ylClock(s) {
        var v = ytVideo(), t = v ? +v.currentTime || 0 : 0;
        if (s.pausedNow || s.lastT < 0) return t;
        return Math.max(t, s.lastT + Math.min(1.5, Math.max(0, (Date.now() - s.lastTAt) / 1000)));
    }
    /** Пауза моста: стоит paused и время не идёт 0,4 с — пауза; время не идёт 2,5 с (буферизация) — тоже. */
    function ylPaused(s, v, nowMs) { return (v.paused === true && nowMs - s.lastTAt > 400) || nowMs - s.lastTAt > 2500; }
    function ylHold(s, on) { if (!on) return; ylQuiet(s); if (s.lk) s.lk.unduckAt = 0; ytUnduck(s); }
    /** Перемотка или включение: голос молчит, недоделанный голос — в мусор, фразы после нового места — снова к показу. */
    function ylReopen(s, now) {
        var lk = s.lk, i, p, cur = ylChunkAt(now);
        ylQuiet(s);
        for (i = 0; i < lk.tts.length; i++) { lk.tts[i].h.stop(); if (lk.tts[i].p.st === 'load') lk.tts[i].p.st = 'new'; }
        lk.tts = [];
        if (lk.tr && lk.tr.n !== cur) { lk.tr.h.stop(); if (lk.chunks[lk.tr.n]) lk.chunks[lk.tr.n].st = 'wait'; lk.tr = null; }
        for (i = 0; i < lk.ph.length; i++) {
            p = lk.ph[i];
            if (p.s >= now - 0.5 && (p.st === 'done' || p.st === 'skip')) p.st = p.buf ? 'ok' : 'new';
        }
        lk.epoch++;
    }
    function ylQuiet(s) {
        var lk = s.lk, c = lk && lk.cur;
        if (!c) return;
        lk.cur = null;
        c.node.onended = null;
        try { c.node.stop(); } catch (e) {}
        try { c.node.disconnect(); } catch (e2) {}
        lk.unduckAt = Date.now() + 700;
    }
    function ylChunk(s, n) {
        var lk = s.lk, b;
        if (lk.chunks.hasOwnProperty(n)) return lk.chunks[n];
        b = ylBounds(n, lk.dur);
        if (!b) return null;
        return (lk.chunks[n] = { n: n, a: b.a, b: b.b, st: 'wait', layer: 'transcript' });
    }
    /** Подождать после ошибки сети / перегрузки (1–2–4–8 с) и спросить следующую модель; подряд много раз — стоп. */
    function ylBack(s, tts, status) {
        var lk = s.lk, n;
        if (tts) { n = ++lk.ttsFail; lk.sm = (lk.sm + 1) % YL_TTS_MODELS.length; lk.ttsWait = Date.now() + YL_BACKOFF[Math.min(n - 1, YL_BACKOFF.length - 1)]; }
        else { n = ++lk.trFail; lk.tm = (lk.tm + 1) % YL_TR_MODELS.length; lk.trWait = Date.now() + YL_BACKOFF[Math.min(n - 1, YL_BACKOFF.length - 1)]; }
        if (n >= YL_FAILS) return ylFail(s, status === 404 ? 'Модели перевода Google сейчас недоступны.' : status === 429 || status >= 500 ? 'Google сейчас перегружен. Перевод остановлен — включите его позже.' : 'Связь с Google прервана.');
        if (n === 2 && !lk.played) ytSay('Перевод: Google отвечает медленно, пробуем ещё…', true);
    }
    function ylTr(s, c) {
        var lk = s.lk, model = YL_TR_MODELS[lk.tm], layer = c.layer, job = { n: c.n, h: null };
        c.st = 'load';
        lk.tr = job;
        job.h = ylPost(ylTrBody(s.id, model, layer, c.a, c.b, lk.lang), YL_TR_MS, function (status, text) {
            var d = null, arr, ph, er, i;
            if (yt().ses !== s || s.lk !== lk || lk.tr !== job) return;
            lk.tr = null;
            lk.use.q++;
            if (status !== 200) {
                er = ylErr(status, text);
                log('yt: перевод куска ' + c.n + ' (' + model + ', ' + layer + '):', ylLogText(status, er.k === 'retry' ? '' : text));
                if (er.k === 'fatal') return ylFail(s, er.text);
                if (er.k === 'retry') { c.st = 'wait'; return ylBack(s, false, status); }
                if (layer === 'transcript') { c.layer = 'audio'; c.st = 'wait'; return; }
                return ylBad(s, c);
            }
            lk.trFail = 0;
            try { d = JSON.parse(text); } catch (e) { d = null; }
            if (d && d.usage) lk.use.t += Math.max(0, +d.usage.total_input_tokens || 0) + Math.max(0, +d.usage.total_output_tokens || 0);
            arr = d ? ylJson(ylText(d)) : null;
            ph = arr ? ylNorm(arr, c.a, c.b) : null;
            if ((!ph || !ph.length) && layer === 'transcript') { c.layer = 'audio'; c.st = 'wait'; return; }   // субтитров нет — слушает звук
            if (!ph) return ylBad(s, c);
            c.st = 'ok'; lk.badRun = 0; lk.use.k += c.b - c.a;
            for (i = 0; i < ph.length; i++) { ph[i].st = 'new'; ph[i].buf = null; ph[i].dur = 0; ph[i].n = c.n; lk.ph.push(ph[i]); }
            lk.ph.sort(function (x, y) { return x.s - y.s; });
            if (!ph.length && !lk.played) ytSay('В этой части видео речи нет — голос начнётся, когда заговорят.', true);
        });
    }
    function ylBad(s, c) {
        var lk = s.lk;
        c.st = 'bad'; lk.badRun++;
        if (lk.badRun >= 3) return ylFail(s, 'Gemini не смог разобрать это видео — перевод недоступен.');
        if (!lk.played) ytSay('Gemini не разобрал речь в этой части видео — переводим дальше…', true);
    }
    /** Голос фразы: WAV из ответа → decodeAudioData; не вышло — разбираем WAV / PCM 16 бит сами. */
    function ylTts(s, p) {
        var lk = s.lk, model = YL_TTS_MODELS[lk.sm], job = { p: p, h: null };
        p.st = 'load';
        job.h = ylPost(ylTtsBody(model, p.t, s.voiceOff ? '' : ytVoice()), YL_TTS_MS, function (status, text) {
            var d = null, au, er, bytes;
            if (yt().ses !== s || s.lk !== lk) return;
            lk.tts.splice(lk.tts.indexOf(job), 1);
            lk.use.q++;
            if (p.st !== 'load') return;
            if (status !== 200) {
                er = ylErr(status, text);
                log('yt: голос фразы (' + model + '):', ylLogText(status, er.k === 'retry' ? '' : text));
                if (er.k === 'fatal') return ylFail(s, er.text);
                if (er.k === 'retry') { p.st = 'new'; return ylBack(s, true, status); }
                p.st = 'bad';
                if (++lk.ttsBad >= 3 && !s.voiceOff && ytVoice()) { s.voiceOff = true; lk.ttsBad = 0; log('yt: голос не принят — обычный'); }   // выбранный голос не принимают
                return;
            }
            lk.ttsFail = 0; lk.ttsBad = 0;
            try { d = JSON.parse(text); } catch (e) { d = null; }
            if (d && d.usage) lk.use.t += Math.max(0, +d.usage.total_input_tokens || 0) + Math.max(0, +d.usage.total_output_tokens || 0);
            au = d ? ylAudio(d) : null;
            bytes = au ? ylBytes(au.data) : null;
            if (!bytes || !bytes.length) { p.st = 'bad'; return; }
            p.st = 'dec';
            ylDecode(bytes, au.mime, function (ab) {
                if (yt().ses !== s || s.lk !== lk || p.st !== 'dec') return;
                if (!ab || !(ab.duration > 0)) { p.st = 'bad'; return; }
                p.buf = ab; p.dur = ab.duration; p.st = 'ok'; lk.held += ab.duration;
                ylTrim(s, ylClock(s));
            });
        });
        lk.tts.push(job);
    }
    function ylBytes(b64) {
        var raw, out, i;
        try { raw = atob(String(b64).replace(/\s+/g, '')); } catch (e) { return null; }
        out = new Uint8Array(raw.length);
        for (i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
        return out;
    }
    /** WAV (RIFF, PCM 16 бит) или голый PCM 16 бит → AudioBuffer; не похоже — null. */
    function ylPcm(bytes, mime) {
        var ac = yt().ac, rate = 24000, ch = 1, bits = 16, off = -1, len = 0, p = 12, id, n, dv, ab, i, c, k, out, m;
        if (!ac || !bytes || bytes.length < 4) return null;
        dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (bytes.length > 44 && String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF') {
            while (p + 8 <= bytes.length) {
                id = String.fromCharCode(bytes[p], bytes[p + 1], bytes[p + 2], bytes[p + 3]); n = dv.getUint32(p + 4, true);
                if (id === 'fmt ') { ch = dv.getUint16(p + 10, true) || 1; rate = dv.getUint32(p + 12, true) || 24000; bits = dv.getUint16(p + 22, true); }
                else if (id === 'data') { off = p + 8; len = Math.min(n, bytes.length - off); break; }
                p += 8 + n + (n % 2);
            }
        } else if (/pcm|l16/i.test(mime)) { off = 0; len = bytes.length; m = /rate=(\d+)/i.exec(mime); if (m) rate = +m[1]; }
        if (off < 0 || bits !== 16 || ch < 1 || ch > 2 || rate < 8000 || rate > 96000) return null;
        n = Math.floor(len / (2 * ch));
        if (!n) return null;
        try {
            ab = ac.createBuffer(ch, n, rate);
            for (c = 0; c < ch; c++) { out = ab.getChannelData(c); for (i = 0, k = off + c * 2; i < n; i++, k += 2 * ch) out[i] = dv.getInt16(k, true) / 32768; }
        } catch (e) { return null; }
        return ab;
    }
    function ylDecode(bytes, mime, cb) {
        var ac = yt().ac, done = false, buf;
        function fin(ab) { if (done) return; done = true; cb(ab); }
        if (!ac) return fin(null);
        if (/pcm|l16/i.test(mime) && !/wav/i.test(mime)) return fin(ylPcm(bytes, mime));
        try {
            buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
            ac.decodeAudioData(buf, function (ab) { fin(ab); }, function () { fin(ylPcm(bytes, mime)); });
        } catch (e) { fin(ylPcm(bytes, mime)); }
    }
    /** Фраза зазвучала: длинная для своего места (до начала следующей) — быстрее, до 1,25. */
    function ylStart(s, p, i, now) {
        var Y = yt(), lk = s.lk, next = null, k, slot, rate = 1, node;
        for (k = i + 1; k < lk.ph.length; k++) if (lk.ph[k].s > p.s + 0.05) { next = lk.ph[k].s; break; }
        slot = (next !== null ? next : Math.max(p.e, p.s + p.dur)) - now;
        if (p.dur > slot) rate = slot > 0 ? Math.min(YL_FAST, p.dur / slot) : YL_FAST;
        p.st = 'done';
        try {
            node = Y.ac.createBufferSource(); node.buffer = p.buf; node.connect(ytBus());
            node.playbackRate.value = rate;
            node.onended = function () { if (lk.cur && lk.cur.node === node) { lk.cur = null; lk.unduckAt = Date.now() + 700; } try { node.disconnect(); } catch (e) {} };
            node.start(0);
        } catch (e) { log('yt: голос', e && e.message); return; }
        lk.cur = { node: node, p: p, rate: rate, until: Date.now() + p.dur / rate * 1000 + 400 };
        lk.unduckAt = 0;
        ytDuck(s);
        if (!lk.played) { lk.played = true; ytSay('Перевод идёт: ' + YT_LANG_NAME[s.language] + '. Настройки — кнопка «Перевод» в плеере (на пульте: зелёная — выключить, жёлтая — язык).'); }
    }
    /** Раз в 200 мс (ytTick): перемотка, готовим куски и голос, играем фразу, когда плеер дошёл до неё. */
    function ylTick(s, v) {
        var lk = s.lk, now, d, i, p, c, cur, nb, late;
        if (!lk || !s.translating || s.resume) return;              // «Продолжить просмотр»: ждём перехода на своё место, кусок 0–30 с не нужен
        d = +v.duration; if (d > 0 && isFinite(d)) lk.dur = d;
        now = ylClock(s);
        if (s.jumped) { s.jumped = false; log('yt: перемотка — перевод с нового места', Math.round(now)); ylReopen(s, now); }
        // куски: под плеером, потом один впереди (за YL_AHEAD с до его начала); разом — один запрос
        if (!lk.tr && Date.now() >= lk.trWait) {
            cur = ylChunkAt(now); c = ylChunk(s, cur);
            if (c && c.st === 'wait') ylTr(s, c);
            else { nb = ylBounds(cur + 1, lk.dur); c = nb && nb.a - now <= YL_AHEAD ? ylChunk(s, cur + 1) : null; if (c && c.st === 'wait') ylTr(s, c); }
        }
        if (!s.translating) return;
        // голос: по порядку, не больше двух разом, только на YL_TTS_AHEAD с вперёд
        for (i = 0; i < lk.ph.length && lk.tts.length < YL_TTS_MAX && Date.now() >= lk.ttsWait; i++) {
            p = lk.ph[i];
            if (p.s > now + YL_TTS_AHEAD) break;
            if (p.st === 'new' && p.s > now - 0.5) ylTts(s, p);
        }
        if (s.pausedNow || !s.translating) return;
        if (lk.cur && Date.now() >= lk.cur.until) { lk.cur.node.onended = null; try { lk.cur.node.disconnect(); } catch (e) {} lk.cur = null; lk.unduckAt = Date.now() + 700; }
        if (!lk.cur) {
            for (i = 0; i < lk.ph.length; i++) {
                p = lk.ph[i];
                if (p.st === 'done' || p.st === 'skip' || p.st === 'bad') continue;
                if (p.s > now + 0.05) break;
                late = now - p.s;
                if (late > YL_LATE) { p.st = p.st === 'load' || p.st === 'dec' ? p.st : 'skip'; if (p.st === 'skip') ylFree(s, p); continue; }   // опоздала — мимо (голос, что уже в пути, тоже не нужен)
                if (p.st === 'ok') ylStart(s, p, i, now);
                break;
            }
            for (i = 0; i < lk.tts.length; i++) if (now - lk.tts[i].p.s > YL_LATE) { lk.tts[i].h.stop(); lk.tts[i].p.st = 'skip'; lk.tts.splice(i, 1); i--; }
        }
        if (!lk.cur && lk.unduckAt && Date.now() >= lk.unduckAt) { lk.unduckAt = 0; ytUnduck(s); }   // пауза между фразами короче 0,7 с — оригинал не дёргаем
        ylTrim(s, now);
    }
    /** Расход за день: минуты переведённого видео, запросы, токены (цены этих моделей неизвестны — без $). */
    function ylUseSave(s) {
        var lk = s.lk, u, dk, dq, dt;
        if (!lk) return;
        dk = lk.use.k - lk.saved.k; dq = lk.use.q - lk.saved.q; dt = lk.use.t - lk.saved.t;
        if (!(dk > 0) && !(dq > 0) && !(dt > 0)) return;
        u = ytUse(); u.k += dk; u.q += dq; u.t += dt;
        lsSet(YT_USE, JSON.stringify(u));
        lk.saved = { k: lk.use.k, q: lk.use.q, t: lk.use.t };
    }
