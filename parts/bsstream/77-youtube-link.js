//!part Часть 77 файла src/bsstream.js (2026-12-16): «YouTube» — перевод «по ссылке» (Lampa на Android; на ТВ Samsung — для пробы, bs_yt_mode = 'link').
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общее раздела «YouTube» (yt, ytSay, ytDuck, ytBus, ytKeyGet, ytLang, сеанс ytSession/ytTick) — в 76-youtube.js.
    /* ---------- «YouTube»: перевод по ссылке ----------
     * В Lampa на Android (и в браузере) звук ролика странице не прочитать: серверы видео YouTube не отдают CORS, а видео
     * играет мост ядра youtube.html (iframe). Поэтому Gemini сам смотрит ролик по ссылке (проба на «Офис тв» 2026-12-16):
     *  1) кусок видео → POST v1beta/interactions, слой «transcript» (≈5 с на 60 с видео, ≈80 токенов; пусто или не
     *     разобрать — один раз слоем «audio», ≈17 с, ≈1500 токенов) → JSON-список фраз [{s, e, t}]. Куски идут от места
     *     плеера: первый — короткий (20 с), начинается на 10 с впереди плеера (успеть перевести и озвучить; в самом начале видео — с 0), дальше по 60 с
     *     встык; включили перевод посреди видео или перемотали — снова от места плеера, не с начала;
     *  2) фразы подряд → блоки до ~18 с речи и 400 букв (паузу длиннее 2,5 с не склеиваем) → ОДИН запрос голоса Gemini TTS
     *     на блок (WAV 24 кГц), по одному разом (на ТВ 4 разом давали 429), только на 30 с вперёд. Было: запрос на каждую
     *     фразу — ~13 запросов на минуту видео и 429; стало ~5 (1 перевод + ~4 блока);
     *  3) раз в 200 мс (ytTick): время плеера дошло до начала блока и голос готов — играет через общую шину голоса
     *     (громкость — та же настройка), оригинал приглушён; не влезает до следующего блока — быстрее, до 1,25; опоздал —
     *     пропускаем (короткий — больше 1,5 с, длинный — больше 20 % его длины, не больше 4 с); два разом не звучат.
     * Сбои Google (503, 429, сеть, 25 с без ответа): перевод — сразу следующая модель, по кругу — пауза 2–4–8–16–30 с;
     * голос — пауза 2…30 с (или сколько просит Google). Остановка — только после 20 сбоев подряд или при ошибке ключа,
     * квоты, доступа. Кусок или блок, который плеер уже проехал, отменяется и не держит следующий. Голоса держим не
     * больше 6 минут (слабые устройства). Ключ — только в заголовке x-goog-api-key, не в адресе, не в журнале, не на
     * плашке. В журнал — строки «yt: …» на каждый ответ и каждый пропуск. Эфиры так не переводятся. */
    var YL_API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
    var YL_TR_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen'], YL_TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
    var YL_LEAD = 10, YL_FIRST = 20, YL_CHUNK = 60, YL_AHEAD = 40, YL_TTS_AHEAD = 30, YL_TTS_MAX = 1, YL_LATE = 1.5, YL_LATE_MAX = 4, YL_FAST = 1.25, YL_KEEP = 360;
    var YL_BLOCK = 18, YL_BLOCK_FIRST = 10, YL_BLOCK_CH = 400, YL_GAP = 2.5;
    var YL_WAIT_MAX = 30000, YL_FAILS = 20, YL_TR_MS = 25000, YL_TTS_MS = 30000, YL_TTS_EST = 3, YL_PH_MAX = 300, YL_PH_N = 60;
    var YL_LANG_EN = { uz: 'Uzbek (Latin script)', ru: 'Russian', en: 'English' };

    /* --- куски, ответ Gemini, фразы, блоки (чистые функции, tests/run.cjs) --- */
    /** Фразы → блоки для одного запроса голоса: подряд, пока блок не длиннее lim с (первый блок после включения — короче,
     *  чтобы голос пошёл быстрее) и 400 букв; пауза в речи длиннее 2,5 с — новый блок (голос не уезжает от картинки). */
    function ylBlocks(ph, first) {
        var out = [], b = null, i, p, lim;
        for (i = 0; i < ph.length; i++) {
            p = ph[i];
            lim = first && !out.length ? YL_BLOCK_FIRST : YL_BLOCK;
            if (b && (p.s - b.e > YL_GAP || p.e - b.s > lim || b.t.length + 1 + p.t.length > YL_BLOCK_CH)) { out.push(b); b = null; }
            if (!b) b = { s: p.s, e: p.e, t: p.t, k: 1 };
            else { b.e = p.e; b.t += ' ' + p.t; b.k++; }
        }
        if (b) out.push(b);
        return out;
    }
    /** Насколько блок может опоздать и всё же прозвучать: короткий — 1,5 с, длинный — 20 % длины, не больше 4 с. */
    function ylLateOk(b) { return Math.min(YL_LATE_MAX, Math.max(YL_LATE, (b.e - b.s) * 0.2)); }
    /** Сколько ждать после «подождите»: Retry-After (секунды) или RetryInfo.retryDelay «23s» в теле ошибки Google; нет — 0. */
    function ylRetryMs(header, body) {
        var s = parseFloat(header), d = null, l, i, m;
        if (s > 0) return Math.min(YL_WAIT_MAX, s * 1000);
        try { d = JSON.parse(body); } catch (e) { d = null; }
        l = d && d.error && isArr(d.error.details) ? d.error.details : [];
        for (i = 0; i < l.length && i < 10; i++) {
            m = l[i] && typeof l[i].retryDelay === 'string' ? /^(\d+(?:\.\d+)?)s$/.exec(l[i].retryDelay) : null;
            if (m) return Math.min(YL_WAIT_MAX, +m[1] * 1000);
        }
        return 0;
    }
    function ylLog(msg) { try { console.log('yt: ' + msg); } catch (e) {} }
    function ylSpan(x) { return Math.round(x.a !== undefined ? x.a : x.s) + '–' + Math.round(x.b !== undefined ? x.b : x.e) + ' с'; }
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
    /** Запрос к Gemini: ключ — только заголовком. cb(код, текст, сколько ждать мс, истёк срок) — один раз; stop() — без ответа. */
    function ylPost(body, ms, cb) {
        var x = null, done = false, t = 0;
        function fin(status, text, wait, late) {
            if (done) return;
            done = true; clearTimeout(t);
            try { if (x) x.onload = x.onerror = null; } catch (e) {}
            cb(status, text, wait || 0, !!late);
        }
        try {
            x = new XMLHttpRequest();
            x.open('POST', YL_API, true);
            x.setRequestHeader('Content-Type', 'application/json');
            x.setRequestHeader('x-goog-api-key', ytKeyGet());
            x.onload = function () {
                var st = +x.status || 0, txt = typeof x.responseText === 'string' ? x.responseText : typeof x.response === 'string' ? x.response : '', h = '';
                if (st !== 200) { try { h = typeof x.getResponseHeader === 'function' ? x.getResponseHeader('Retry-After') : ''; } catch (e) { h = ''; } }
                fin(st, txt, st === 200 ? 0 : ylRetryMs(h, txt));
            };
            x.onerror = function () { fin(0, ''); };
            t = setTimeout(function () { try { x.abort(); } catch (e) {} fin(0, '', 0, true); }, ms);
            x.send(JSON.stringify(body));
        } catch (e) { setTimeout(function () { fin(0, ''); }, 0); }
        return { stop: function () { if (done) return; done = true; clearTimeout(t); try { x.onload = x.onerror = null; x.abort(); } catch (e) {} } };
    }
    /** Текст ошибки для журнала: без ключа, коротко. */
    function ylLogText(status, body) {
        var k = ytKeyGet(), m = String(body || '');
        if (k) m = m.split(k).join('***');
        m = ytClean(m.slice(0, 400), 160);
        return status + (m ? ' ' + m : '');
    }
    function ylTokens(lk, d) { var n = d && d.usage ? Math.max(0, +d.usage.total_input_tokens || 0) + Math.max(0, +d.usage.total_output_tokens || 0) : 0; lk.use.t += n; return n; }
    function ylSec(t0) { return Math.round((Date.now() - t0) / 100) / 10 + ' с'; }

    /* --- сеанс перевода по ссылке: s.lk --- */
    function ylState(s) {
        return { lang: s.language, chunks: [], ph: [], tr: null, tts: [], cur: null, held: 0, dur: 0, tm: 0, sm: 0, trWait: 0, ttsWait: 0, trFail: 0, ttsFail: 0,
            badRun: 0, ttsBad: 0, played: false, unduckAt: 0, use: { k: 0, q: 0, t: 0 }, saved: { k: 0, q: 0, t: 0 } };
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
        ytSay('Перевод готовится… Голос начнётся через 10–20 секунд.', true);
    }
    /** Всё, что идёт сейчас, — остановить: запросы, голос; готовые фразы и голос остаются (в пределах YL_KEEP). */
    function ylStop(s) {
        var lk = s.lk, i, b;
        if (!lk) return;
        ylQuiet(s);
        if (lk.tr) { lk.tr.h.stop(); if (lk.tr.c.st === 'load') lk.tr.c.st = 'wait'; lk.tr = null; }
        for (i = 0; i < lk.tts.length; i++) { lk.tts[i].h.stop(); if (lk.tts[i].b.st === 'load') lk.tts[i].b.st = 'new'; }
        lk.tts = [];
        for (i = 0; i < lk.ph.length; i++) { b = lk.ph[i]; if (b.st === 'dec') b.st = 'new'; }
    }
    function ylOff(s, text) {
        if (!s) return;
        s.translating = false;
        ylStop(s); ytVoiceOff(s);
        ytSay(text || 'Перевод выключен. Включить — кнопка «Перевод» в плеере или зелёная на пульте.');
    }
    function ylFail(s, text) { ylLog('перевод остановлен: ' + text); ylOff(s, text); }
    /** Язык или голос сменили на ходу. Язык — переводим заново; голос — тот же текст, голос заново. */
    function ylRestart(s, text) {
        var lk = s && s.lk, i, b;
        if (!s || !s.translating) { if (text) ytSay(text); return; }
        ylStop(s); ytVoiceOff(s);
        s.language = ytLang();
        if (!lk || lk.lang !== s.language) s.lk = ylState(s);
        else for (i = 0; i < lk.ph.length; i++) { b = lk.ph[i]; ylFree(s, b); if (b.st !== 'done' && b.st !== 'skip') b.st = 'new'; }
        s.lk.played = false;
        ylReopen(s, ylClock(s));
        ytSay(text + '…', true);
    }
    /** Конец сеанса: всё остановить и отпустить, голос — из памяти. */
    function ylEnd(s) {
        var lk = s.lk, i;
        if (!lk) return;
        ylUseSave(s);
        ylStop(s);
        for (i = 0; i < lk.ph.length; i++) lk.ph[i].buf = null;
        lk.ph = []; lk.chunks = []; lk.held = 0;
        s.lk = null;
    }
    function ylFree(s, b) { if (b.buf) { s.lk.held = Math.max(0, s.lk.held - b.dur); b.buf = null; } }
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
    /** Кусок нужен с места now: ещё не проехан и не слишком далеко впереди. */
    function ylUseful(c, now) { return c.b > now + 1 && c.a <= now + YL_LEAD + YL_AHEAD; }
    /** Включение или перемотка: голос молчит; заказанный голос и перевод куска не отсюда — в мусор (не держат новый);
     *  готовое после нового места — снова к показу. Перевод пойдёт от места плеера (ylNext), не с начала видео. */
    function ylReopen(s, now) {
        var lk = s.lk, i, b, c, n = 0;
        ylQuiet(s);
        for (i = 0; i < lk.tts.length; i++) { lk.tts[i].h.stop(); if (lk.tts[i].b.st === 'load') lk.tts[i].b.st = 'new'; n++; }
        lk.tts = [];
        if (lk.tr && !ylUseful(lk.tr.c, now)) { lk.tr.h.stop(); lk.tr.c.st = 'wait'; lk.tr = null; n++; }
        for (i = lk.chunks.length - 1; i >= 0; i--) { c = lk.chunks[i]; if (c.st === 'wait' && !ylUseful(c, now)) lk.chunks.splice(i, 1); }   // не переведённое не отсюда — забыть
        for (i = 0; i < lk.ph.length; i++) {
            b = lk.ph[i];
            if (b.s >= now - 0.5 && (b.st === 'done' || b.st === 'skip')) b.st = b.buf ? 'ok' : 'new';
        }
        lk.trWait = Math.min(lk.trWait, Date.now()); lk.trFail = 0;
        if (n) ylLog('с места ' + Math.round(now) + ' с: отменено запросов — ' + n);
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
    /** Докуда от now перевод уже есть или готовится: идём по кускам встык (кусок, начинающийся в пределах YL_LEAD
     *  впереди, тоже считается — его готовим как раз к этому месту). Ничего — сам now. */
    function ylFront(lk, now) {
        var t = now, i, c, moved = true, n = 0;
        while (moved && n++ < 300) {
            moved = false;
            for (i = 0; i < lk.chunks.length; i++) { c = lk.chunks[i]; if (c.b > t + 0.5 && c.a <= t + YL_LEAD + 0.5) { t = c.b; moved = true; break; } }
        }
        return t;
    }
    /** Следующий кусок к переводу: сначала повтор (другой слой, сбой), потом продолжение встык, пока впереди меньше 40 с.
     *  Ничего не покрывает место плеера — короткий кусок с YL_LEAD впереди (включили посреди видео, перемотали). */
    function ylNext(s, now) {
        var lk = s.lk, i, c, f, a, b, fresh;
        for (i = 0; i < lk.chunks.length; i++) { c = lk.chunks[i]; if (c.st === 'wait' && ylUseful(c, now)) return c; }
        f = ylFront(lk, now);
        if (f - now >= YL_AHEAD) return null;
        fresh = f === now;
        a = !fresh ? f : now < 2 ? 0 : Math.ceil(now + YL_LEAD);                // в самом начале видео — с 0: плеер ещё грузится
        if (lk.dur > 0 && a >= lk.dur - 1) return null;
        b = a + (fresh ? YL_FIRST : YL_CHUNK);
        if (lk.dur > 0) b = Math.min(b, Math.ceil(lk.dur));
        for (i = 0; i < lk.chunks.length; i++) if (lk.chunks[i].a >= a && lk.chunks[i].a < b) b = lk.chunks[i].a;   // впереди уже есть — встык
        if (b - a < 2) return null;
        c = { a: a, b: b, st: 'wait', layer: 'transcript', first: fresh };
        lk.chunks.push(c);
        lk.chunks.sort(function (x, y) { return x.a - y.a; });
        if (lk.chunks.length > 150) lk.chunks.splice(0, 1);
        return c;
    }
    /** Сбой Google (503, 429, сеть, нет ответа). Перевод: сразу следующая модель; все модели подряд — пауза 2–4–8–16–30 с.
     *  Голос: пауза 2–4–8–16–30 с (или сколько просит Google) и другая модель голоса. Стоп — только после 20 сбоев подряд. */
    function ylBack(s, tts, status, ask) {
        var lk = s.lk, n, wait, L = tts ? YL_TTS_MODELS : YL_TR_MODELS;
        if (tts) { n = ++lk.ttsFail; lk.sm = (lk.sm + 1) % L.length; wait = Math.max(ask, Math.min(YL_WAIT_MAX, 2000 * Math.pow(2, n - 1))); lk.ttsWait = Date.now() + wait; }
        else { n = ++lk.trFail; lk.tm = (lk.tm + 1) % L.length; wait = n < L.length ? 0 : Math.max(ask, Math.min(YL_WAIT_MAX, 2000 * Math.pow(2, n - L.length))); lk.trWait = Date.now() + wait; }
        ylLog((tts ? 'голос' : 'перевод') + ': сбой ' + n + ' подряд — ' + (wait ? 'ждём ' + Math.round(wait / 1000) + ' с, ' : '') + 'дальше модель ' + L[tts ? lk.sm : lk.tm]);
        if (n >= YL_FAILS) return ylFail(s, status === 404 ? 'Модели перевода Google сейчас недоступны.' : status === 429 || status >= 500 ? 'Google сейчас перегружен. Перевод остановлен — включите его позже.' : 'Связь с Google прервана.');
        if (!lk.played) ytSay(wait ? 'Перевод: Google перегружен — ждём ' + Math.ceil(wait / 1000) + ' с и пробуем снова…' : 'Перевод: Google не ответил — пробуем другую модель…', true);
        else if (wait >= 4000) ytSay('Перевод: Google перегружен — голос продолжится через ' + Math.ceil(wait / 1000) + ' с.');
    }
    function ylTr(s, c) {
        var lk = s.lk, model = YL_TR_MODELS[lk.tm], layer = c.layer, job = { c: c, h: null }, t0 = Date.now();
        c.st = 'load';
        lk.tr = job; lk.use.q++;
        job.h = ylPost(ylTrBody(s.id, model, layer, c.a, c.b, lk.lang), YL_TR_MS, function (status, text, ask, late) {
            var d = null, arr, ph, bl, er, i, tok;
            if (yt().ses !== s || s.lk !== lk || lk.tr !== job) return;
            lk.tr = null;
            if (status !== 200) {
                er = ylErr(status, text);
                ylLog('перевод ' + ylSpan(c) + ' (' + model + ', ' + layer + '): ' + (late ? 'нет ответа за ' + YL_TR_MS / 1000 + ' с' : ylLogText(status, text)) + ' за ' + ylSec(t0));
                if (er.k === 'fatal') return ylFail(s, er.text);
                if (er.k === 'retry') { c.st = 'wait'; return ylBack(s, false, status, ask); }
                if (layer === 'transcript') { c.layer = 'audio'; c.st = 'wait'; return; }
                return ylBad(s, c);
            }
            lk.trFail = 0;
            try { d = JSON.parse(text); } catch (e) { d = null; }
            tok = ylTokens(lk, d);
            arr = d ? ylJson(ylText(d)) : null;
            ph = arr ? ylNorm(arr, c.a, c.b) : null;
            if ((!ph || !ph.length) && layer === 'transcript') {                // субтитров нет — слушает звук
                ylLog('перевод ' + ylSpan(c) + ' (' + model + ', transcript): ' + (ph ? 'пусто' : 'не разобрать') + ' за ' + ylSec(t0) + ' — ещё раз слоем audio');
                c.layer = 'audio'; c.st = 'wait'; return;
            }
            if (!ph) { ylLog('перевод ' + ylSpan(c) + ' (' + model + ', audio): ответ не разобрать за ' + ylSec(t0)); return ylBad(s, c); }
            c.st = 'ok'; lk.badRun = 0; lk.use.k += c.b - c.a;
            bl = ylBlocks(ph, c.first && !lk.played);
            for (i = 0; i < bl.length; i++) { bl[i].st = 'new'; bl[i].buf = null; bl[i].dur = 0; lk.ph.push(bl[i]); }
            lk.ph.sort(function (x, y) { return x.s - y.s; });
            ylLog('перевод ' + ylSpan(c) + ' (' + model + ', ' + layer + '): 200 за ' + ylSec(t0) + ', фраз ' + ph.length + ' → блоков ' + bl.length + ', токенов ' + tok);
            if (!ph.length && !lk.played) ytSay('В этой части видео речи нет — голос начнётся, когда заговорят.', true);
        });
    }
    function ylBad(s, c) {
        var lk = s.lk;
        c.st = 'bad'; lk.badRun++;
        if (lk.badRun >= 3) return ylFail(s, 'Gemini не смог разобрать это видео — перевод недоступен.');
        if (!lk.played) ytSay('Gemini не разобрал речь в этой части видео — переводим дальше…', true);
    }
    /** Голос блока — один запрос: WAV из ответа → decodeAudioData; не вышло — разбираем WAV / PCM 16 бит сами. */
    function ylTts(s, b) {
        var lk = s.lk, model = YL_TTS_MODELS[lk.sm], job = { b: b, h: null }, t0 = Date.now();
        b.st = 'load'; lk.use.q++;
        job.h = ylPost(ylTtsBody(model, b.t, s.voiceOff ? '' : ytVoice()), YL_TTS_MS, function (status, text, ask, late) {
            var d = null, au, er, bytes, tok;
            if (yt().ses !== s || s.lk !== lk) return;
            if (lk.tts.indexOf(job) >= 0) lk.tts.splice(lk.tts.indexOf(job), 1);
            if (b.st !== 'load') return;
            if (status !== 200) {
                er = ylErr(status, text);
                ylLog('голос блока ' + ylSpan(b) + ' (' + model + '): ' + (late ? 'нет ответа за ' + YL_TTS_MS / 1000 + ' с' : ylLogText(status, text)) + ' за ' + ylSec(t0));
                if (er.k === 'fatal') return ylFail(s, er.text);
                if (er.k === 'retry') { b.st = 'new'; return ylBack(s, true, status, ask); }
                b.st = 'bad';
                if (++lk.ttsBad >= 3 && !s.voiceOff && ytVoice()) { s.voiceOff = true; lk.ttsBad = 0; ylLog('выбранный голос не принят — обычный'); }
                return;
            }
            lk.ttsFail = 0; lk.ttsBad = 0;
            try { d = JSON.parse(text); } catch (e) { d = null; }
            tok = ylTokens(lk, d);
            au = d ? ylAudio(d) : null;
            bytes = au ? ylBytes(au.data) : null;
            if (!bytes || !bytes.length) { b.st = 'bad'; ylLog('голос блока ' + ylSpan(b) + ' (' + model + '): 200, но звука в ответе нет'); return; }
            b.st = 'dec';
            ylDecode(bytes, au.mime, function (ab) {
                if (yt().ses !== s || s.lk !== lk || b.st !== 'dec') return;
                if (!ab || !(ab.duration > 0)) { b.st = 'bad'; ylLog('голос блока ' + ylSpan(b) + ': звук не разобрать'); return; }
                b.buf = ab; b.dur = ab.duration; b.st = 'ok'; lk.held += ab.duration;
                ylLog('голос блока ' + ylSpan(b) + ' (' + model + '): 200 за ' + ylSec(t0) + ', звука ' + Math.round(ab.duration * 10) / 10 + ' с, токенов ' + tok);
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
    /** Блок зазвучал: не влезает до начала следующего блока — быстрее, до 1,25. */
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
        } catch (e) { ylLog('блок ' + ylSpan(p) + ': звук не запустить — ' + (e && e.message)); return; }
        lk.cur = { node: node, p: p, rate: rate, until: Date.now() + p.dur / rate * 1000 + 400 };
        lk.unduckAt = 0;
        ylLog('блок ' + ylSpan(p) + ': звучит' + (now - p.s > 0.3 ? ', опоздание ' + Math.round((now - p.s) * 10) / 10 + ' с' : '') + (rate > 1 ? ', скорость ' + Math.round(rate * 100) / 100 : ''));
        ytDuck(s);
        if (!lk.played) { lk.played = true; ytSay('Перевод идёт: ' + YT_LANG_NAME[s.language] + '. Настройки — кнопка «Перевод» в плеере (на пульте: зелёная — выключить, жёлтая — язык).'); }
    }
    function ylDrop(lk, c) { var i = lk.chunks.indexOf(c); if (i >= 0) lk.chunks.splice(i, 1); }
    /** Раз в 200 мс (ytTick): перемотка, отмена проеханного, следующий кусок, голос следующего блока, игра блока. */
    function ylTick(s, v) {
        var lk = s.lk, now, d, i, p, c, late;
        if (!lk || !s.translating || s.resume) return;              // «Продолжить просмотр»: ждём перехода на своё место
        d = +v.duration; if (d > 0 && isFinite(d)) lk.dur = d;
        now = ylClock(s);
        if (s.jumped) { s.jumped = false; ylLog('перемотка на ' + Math.round(now) + ' с — перевод с нового места'); ylReopen(s, now); }
        // перевод куска, который плеер уже проехал, — отменить: он не держит следующий
        if (lk.tr && lk.tr.c.b <= now + 1) { c = lk.tr.c; lk.tr.h.stop(); lk.tr = null; ylDrop(lk, c); ylLog('перевод ' + ylSpan(c) + ': плеер уже проехал — отменён'); }
        for (i = lk.chunks.length - 1; i >= 0; i--) { c = lk.chunks[i]; if (c.st === 'wait' && c.b <= now + 1) { lk.chunks.splice(i, 1); ylLog('перевод ' + ylSpan(c) + ': плеер уже проехал — не нужен'); } }
        if (!lk.tr && Date.now() >= lk.trWait) { c = ylNext(s, now); if (c) ylTr(s, c); }
        if (!s.translating) return;
        // голос, что не успеет к своему блоку, — отменить
        for (i = 0; i < lk.tts.length; i++) {
            p = lk.tts[i].b;
            if (now - p.s > ylLateOk(p)) { lk.tts[i].h.stop(); lk.tts.splice(i, 1); i--; p.st = 'skip'; ylLog('голос блока ' + ylSpan(p) + ': плеер уже проехал — отменён'); }
        }
        // голос: по одному запросу разом, блоки по порядку, только на YL_TTS_AHEAD с вперёд
        if (lk.tts.length < YL_TTS_MAX && Date.now() >= lk.ttsWait) {
            for (i = 0; i < lk.ph.length; i++) {
                p = lk.ph[i];
                if (p.s > now + YL_TTS_AHEAD) break;
                if (p.st !== 'new' || p.s <= now - 0.5) continue;
                if (!s.pausedNow && p.s + ylLateOk(p) < now + YL_TTS_EST) { p.st = 'skip'; ylLog('голос блока ' + ylSpan(p) + ': пропуск — к сроку не успеть, не заказываем'); continue; }
                ylTts(s, p); break;
            }
        }
        if (s.pausedNow || !s.translating) return;
        if (lk.cur && Date.now() >= lk.cur.until) { lk.cur.node.onended = null; try { lk.cur.node.disconnect(); } catch (e) {} lk.cur = null; lk.unduckAt = Date.now() + 700; }
        if (!lk.cur) {
            for (i = 0; i < lk.ph.length; i++) {
                p = lk.ph[i];
                if (p.st === 'done' || p.st === 'skip' || p.st === 'bad') continue;
                if (p.s > now + 0.05) break;
                late = now - p.s;
                if (late > ylLateOk(p)) {                                 // опоздал — мимо (и голос, что ещё в пути)
                    ylLog('блок ' + ylSpan(p) + ': пропуск — ' + (p.st === 'ok' ? 'голос готов, но опоздал на ' + Math.round(late * 10) / 10 + ' с' : 'голос не готов к сроку'));
                    p.st = 'skip'; ylFree(s, p); continue;
                }
                if (p.st === 'ok') ylStart(s, p, i, now);
                break;
            }
        }
        if (!lk.cur && lk.unduckAt && Date.now() >= lk.unduckAt) { lk.unduckAt = 0; ytUnduck(s); }   // пауза между блоками короче 0,7 с — оригинал не дёргаем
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
