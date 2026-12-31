//!part Часть 78 файла src/bsstream.js (2026-12-30): экран «Викторина» во вкладке «Новый год» (игроки — с телефонов по Wi-Fi).
//!part Правьте здесь, не в src/bsstream.js; затем соберите: python tools/join.py (сверка: --check).
//!part Общие имена (S, помощники, константы) — в 00-core.js. Строки //!part в склейку не попадают.
    /* ---------- «Викторина» ----------
     * Владелец 2026-12-30: «викторина типо джекбокс: все через телефон, имя на ТВ, вопрос, отвечают по телефону, кто быстро»,
     * «с голосом и интересный новогодний», «голос грамотный, идея от JARVIS, сами вставим ключ Gemini», «пока для теста русский».
     * Проект: _docs/quiz-design-2026-12-30.md («Спецификация v1»). Механика и тексты свои.
     *  • Игроки сканируют QR и играют с телефона в той же Wi-Fi: служба Lampa v7 (src/service/service.js, «викторина с
     *    телефонов по Wi-Fi») отдаёт страницу service/quiz.html и держит часы игры. ТВ ходит к ней через BSTelegram.quizSvc
     *    (ключ доступа к службе остаётся в bstg.js). Службы нет (не ТВ Samsung, старый пакет) — игра через интернет (ntfy,
     *    см. «игра через интернет» ниже); выключено bs_quiz_net=false — на экране так и сказано.
     *  • Ход: сбор игроков (QR, до 8) → вопрос: «3‑2‑1» (за это время вопрос уже на телефонах; кнопки открываются по часам
     *    службы), 15 с (детский набор — 20 с, «Ребёнок» — ещё +5 с) → ответ (верный, сколько выбрали каждый, пояснение,
     *    «Быстрее всех», очки) → каждые 5 вопросов таблица → пьедестал «Ещё раз / Другой набор / Выйти».
     *  • Очки: верно — 500 + 500·(1 − t/T), t — засчитанное службой время (честное, см. службу), T — своё время игрока.
     *  • Голос ведущего — Gemini по ключу человека (тот же, что у «YouTube» — ytKeyGet(); подключение — тем же QR): озвучка
     *    («…tts» модели из списка ключа, как SVApi.tts в Sunic Voice), фразы — наш вычитанный текст; имена склоняет текстовая
     *    модель при входе игрока (JSON с падежами и родом), не ответила — фраза без имени («Быстрее всех — красный игрок!»).
     *    Ключа нет или всё упало — игра идёт молча. Ключ и его части не пишем в журнал.
     *  • Вопросы — quiz.json ветки ny-data (адреса по очереди, как у «Нового года»; память — сутки, bs_quiz_data), нет сети и
     *    памяти — запасной набор в пакете. Ответы перемешивает ТВ; заданный вопрос не повторяется 30 дней (bs_quiz_seen).
     *  • «Бой курантов»: 31 декабря после 23:55 игра встаёт до полуночи по часам ТВ, «С Новым годом!», потом продолжается.
     *  • Бюджет ТВ (правило 25): одна страница без картинок, все узлы строятся один раз (≤ 200), анимация только transform/
     *    opacity (полоса времени — scaleX), опрос службы раз в 0,5 с во время вопроса и раз в 2 с в остальное время. */
    var C_QZ = 'bs_quiz', QZ_DATA = 'bs_quiz_data', QZ_SEEN = 'bs_quiz_seen', QZ_SET = 'bs_quiz_set', QZ_NUM = 'bs_quiz_n', QZ_VOICE = 'bs_quiz_voice', QZ_VOL = 'bs_quiz_vol', QZ_TTS = 'bs_quiz_tts';
    var QZ_DAY = 86400000, QZ_DATA_TTL = 3600000, QZ_KEEP = 30 * QZ_DAY, QZ_MAX = 8, QZ_GO = 3000, QZ_T = 15000, QZ_T_KIDS = 20000, QZ_KID = 5000, QZ_REV = 8000, QZ_BOARD = 6000, QZ_GRACE = 1300;
    // ведущий (владелец 2026-12-30: «сразу, не заканчивая, перебивает — нужна пауза 1–2 секунды»): пауза между фразами; пауза после
    // последней фразы, прежде чем игра идёт дальше; сколько игра ждёт ведущего сверх своего времени (голос завис — игра всё равно идёт)
    var QZ_GAP = 1000, QZ_AFTER = 1500, QZ_WAIT = 10000;
    // заставка Lampa (ревью мандарина B1, T2): ядро сбрасывает её таймер только кнопками пульта, а в «Викторине» отвечают с телефонов —
    // пока идёт игра (вопрос, ответ, таблица, перерыв, куранты), таймер заставки заново раз в 30 с; ОК, который её снял, в игру не идёт
    // 0,8 с (ядро снимает заставку на keydown, а ОК берёт на keyup — иначе он «Начать игру» или «молодцы, всем +200»)
    var QZ_SAVER_MS = 30000, QZ_SAVER_OK = 800;
    var QZ_COLORS = ['#FF5A5F', '#FF9F43', '#FFD43B', '#3DDC97', '#4FC3F7', '#4D7CFE', '#A66CFF', '#FF6FB1'];
    /* значки ответов (те же на телефоне, quiz.html): снежинка, звезда, ёлка, колокольчик — свои SVG, без картинок */
    var QZ_ICONS = ['<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="#0B1326" stroke-width="2" stroke-linecap="round"/>',
        '<path d="M12 2.5l2.9 6.2 6.6.6-5 4.5 1.5 6.7L12 17l-6 3.5 1.5-6.7-5-4.5 6.6-.6z" fill="#0B1326"/>',
        '<path d="M12 2l-5 7h3l-4.5 6H10l-4 5h12l-4-5h4.5L14 9h3zM10.8 20h2.4v2.5h-2.4z" fill="#0B1326"/>',
        '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l2 2H4zM9.8 20.5a2.2 2.2 0 0 0 4.4 0" fill="#0B1326"/>'];
    var QZ_CNAME = ['красный', 'оранжевый', 'жёлтый', 'зелёный', 'голубой', 'синий', 'фиолетовый', 'розовый'];
    var QZ_SETS = [{ id: 'ny', name: 'Новый год и зима' }, { id: 'kino', name: 'Кино и мультфильмы' }, { id: 'world', name: 'Традиции мира' }, { id: 'kids', name: 'Детская' }, { id: 'all', name: 'Обо всём' }];
    var QZ_NUMS = [10, 15, 20], QZ_VOLS = [40, 60, 80, 100];
    // склонение имён: gemini-3.5-flash-lite — «самая быстрая и дешёвая» по документации Gemini (aistudio.google.com/docs/models);
    // псевдонимы *-latest там не описаны (куда ведут — неизвестно), оставлен только последним запасным
    var QZ_TEXT = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest'], QZ_GEM = 'https://generativelanguage.googleapis.com/v1beta/';
    /* Запасной набор в пакете (нет сети и памяти): 40 вопросов из tools/quiz/fallback.json ветки каталога (feat/ny-quiz-data,
     * 019788d3b1) — простые, с проверенными ответами; ТВ перемешивает ответы. */
    var QZ_FALLBACK = { b: 'pkg', sets: {"ny": "Новый год и зима", "kino": "Кино и мультфильмы", "world": "Традиции мира", "kids": "Детская", "all": "Обо всём"}, q: [
        {"id": "ru-ny-001", "l": "ru", "set": "ny", "d": 1, "q": "Сколько раз бьют куранты в полночь?", "a": ["Двенадцать", "Десять", "Двадцать четыре", "Семь"], "c": 0, "x": "Двенадцать ударов, и под них принято загадывать желание."},
        {"id": "ru-ny-002", "l": "ru", "set": "ny", "d": 1, "q": "Как зовут внучку Деда Мороза?", "a": ["Метелица", "Вьюжка", "Льдинка", "Снегурочка"], "c": 3, "x": "Помощница Деда Мороза — его внучка Снегурочка."},
        {"id": "ru-ny-003", "l": "ru", "set": "ny", "d": 1, "q": "Какое дерево наряжают к Новому году в России?", "a": ["Ёлку", "Берёзу", "Липу", "Яблоню"], "c": 0, "x": "Нарядная ёлка — главный символ праздника."},
        {"id": "ru-ny-004", "l": "ru", "set": "ny", "d": 2, "q": "В каком городе находится резиденция российского Деда Мороза?", "a": ["Великий Устюг", "Кострома", "Мурманск", "Новгород"], "c": 0, "x": "Дед Мороз живёт в Великом Устюге, а Снегурочка родом из Костромы."},
        {"id": "ru-ny-020", "l": "ru", "set": "ny", "d": 2, "q": "Что такое иней?", "a": ["Замёрзший дождь", "Очень густой туман", "Холодный ветер", "Ледяные кристаллики"], "c": 3, "x": "Иней появляется, когда водяной пар из воздуха превращается в лёд."},
        {"id": "ru-ny-032", "l": "ru", "set": "ny", "d": 1, "q": "При какой температуре обычно замерзает вода?", "a": ["При плюс десяти", "При минус пятидесяти", "При нуле градусов", "При плюс тридцати"], "c": 2, "x": "Вода превращается в лёд при нуле градусов Цельсия."},
        {"id": "ru-ny-005", "l": "ru", "set": "ny", "d": 1, "q": "Какой салат с горошком и колбасой ставят на новогодний стол?", "a": ["Цезарь", "Греческий", "Оливье", "Капрезе"], "c": 2, "x": "Салат оливье давно стал главным блюдом новогоднего стола."},
        {"id": "ru-ny-006", "l": "ru", "set": "ny", "d": 1, "q": "Запах каких оранжевых фруктов многие связывают с Новым годом?", "a": ["Арбузов", "Дынь", "Абрикосов", "Мандаринов"], "c": 3, "x": "Мандарины появляются на столах зимой и пахнут праздником."},
        {"id": "ru-kino-001", "l": "ru", "set": "kino", "d": 2, "q": "Какой режиссёр снял фильм «Ирония судьбы, или С лёгким паром!»?", "a": ["Леонид Гайдай", "Эльдар Рязанов", "Георгий Данелия", "Марк Захаров"], "c": 1, "x": "Любимый новогодний фильм снял Эльдар Рязанов."},
        {"id": "ru-kino-002", "l": "ru", "set": "kino", "d": 2, "q": "В каком городе очутился Женя Лукашин после новогодней бани?", "a": ["В Киеве", "В Ленинграде", "В Минске", "В Риге"], "c": 1, "x": "Женя жил в Москве, а проснулся в Ленинграде."},
        {"id": "ru-kino-007", "l": "ru", "set": "kino", "d": 1, "q": "Как зовут добрую девушку из сказки «Морозко»?", "a": ["Настенька", "Марфушка", "Алёнушка", "Василиса"], "c": 0, "x": "Настенька добрая, а Марфушка — её капризная сводная сестра."},
        {"id": "ru-kino-008", "l": "ru", "set": "kino", "d": 1, "q": "Как зовут мальчика из фильма «Один дома»?", "a": ["Кевин", "Гарри", "Макс", "Том"], "c": 0, "x": "Кевин остался один дома на Рождество."},
        {"id": "ru-kino-010", "l": "ru", "set": "kino", "d": 1, "q": "Как зовут кота из Простоквашино?", "a": ["Бегемот", "Барсик", "Матроскин", "Леопольд"], "c": 2, "x": "Кот Матроскин — хозяйственный житель деревни."},
        {"id": "ru-kino-013", "l": "ru", "set": "kino", "d": 1, "q": "Кто в Простоквашино разносит письма?", "a": ["Матроскин", "Печкин", "Шарик", "Фёдор"], "c": 1, "x": "Почтальон Печкин знает всё про всех."},
        {"id": "ru-kino-014", "l": "ru", "set": "kino", "d": 1, "q": "Как зовут крокодила, друга Чебурашки?", "a": ["Гена", "Вася", "Миша", "Паша"], "c": 0, "x": "Крокодил Гена играет на гармошке."},
        {"id": "ru-kino-016", "l": "ru", "set": "kino", "d": 1, "q": "Кто гоняется за зайцем в мультфильме «Ну, погоди!»?", "a": ["Лиса", "Медведь", "Волк", "Пёс"], "c": 2, "x": "Волк никак не может поймать зайца."},
        {"id": "ru-world-001", "l": "ru", "set": "world", "d": 1, "q": "Что едят в Испании под бой часов, по одной штуке на каждый удар?", "a": ["Яблоки", "Виноград", "Мандарины", "Вишню"], "c": 1, "x": "Двенадцать виноградин — к счастью в двенадцати месяцах года."},
        {"id": "ru-world-002", "l": "ru", "set": "world", "d": 2, "q": "Сколько раз звонят в колокола в японских храмах в новогоднюю ночь?", "a": ["12", "100", "108", "365"], "c": 2, "x": "Сто восемь ударов прогоняют плохое из прошлого года."},
        {"id": "ru-world-003", "l": "ru", "set": "world", "d": 2, "q": "По какому календарю в Китае определяют дату традиционного Нового года?", "a": ["По юлианскому", "По римскому", "По египетскому", "По лунному"], "c": 3, "x": "Поэтому китайский Новый год каждый год попадает на разные даты, в январе или феврале."},
        {"id": "ru-world-004", "l": "ru", "set": "world", "d": 1, "q": "Какой цвет считают счастливым в китайский Новый год?", "a": ["Чёрный", "Красный", "Серый", "Белый"], "c": 1, "x": "Красный цвет приносит удачу и радость."},
        {"id": "ru-world-007", "l": "ru", "set": "world", "d": 1, "q": "Когда отмечают Навруз в Узбекистане?", "a": ["1 января", "1 сентября", "21 марта", "9 мая"], "c": 2, "x": "Навруз отмечают в дни весеннего равноденствия, в Узбекистане — двадцать первого марта."},
        {"id": "ru-world-011", "l": "ru", "set": "world", "d": 2, "q": "Как по-узбекски называется снег?", "a": ["Кор", "Ёмгир", "Шамол", "Куёш"], "c": 0, "x": "Кор значит снег, а Деда Мороза в Узбекистане зовут Корбобо."},
        {"id": "ru-world-016", "l": "ru", "set": "world", "d": 1, "q": "Какое время года в Австралии в новогодний вечер?", "a": ["Зима", "Лето", "Осень", "Весна"], "c": 1, "x": "В Южном полушарии декабрь, январь и февраль — это лето."},
        {"id": "ru-world-029", "l": "ru", "set": "world", "d": 1, "q": "Как называется столица Узбекистана?", "a": ["Ташкент", "Самарканд", "Бухара", "Хива"], "c": 0, "x": "Ташкент — самый большой город Узбекистана."},
        {"id": "ru-kids-001", "l": "ru", "set": "kids", "d": 1, "q": "Какого цвета снег?", "a": ["Красного", "Белого", "Зелёного", "Чёрного"], "c": 1, "x": "Снег белый и холодный."},
        {"id": "ru-kids-002", "l": "ru", "set": "kids", "d": 1, "q": "Что надевают на руки в мороз?", "a": ["Босоножки", "Очки", "Варежки", "Шорты"], "c": 2, "x": "В варежках тепло рукам."},
        {"id": "ru-kids-003", "l": "ru", "set": "kids", "d": 1, "q": "Из чего лепят снеговика?", "a": ["Из песка", "Из травы", "Из воды", "Из снега"], "c": 3, "x": "Из мокрого снега лепят снеговика."},
        {"id": "ru-kids-005", "l": "ru", "set": "kids", "d": 1, "q": "Где спит зимой медведь?", "a": ["В берлоге", "В гнезде", "В аквариуме", "На дереве"], "c": 0, "x": "Зимой медведь спит в берлоге."},
        {"id": "ru-kids-007", "l": "ru", "set": "kids", "d": 1, "q": "Кто приносит подарки на Новый год?", "a": ["Дед Мороз", "Лягушка", "Бегемот", "Крокодил"], "c": 0, "x": "Подарки приносит Дед Мороз."},
        {"id": "ru-kids-014", "l": "ru", "set": "kids", "d": 1, "q": "Сколько лап у собаки?", "a": ["Две", "Шесть", "Восемь", "Четыре"], "c": 3, "x": "У собаки четыре лапы."},
        {"id": "ru-kids-015", "l": "ru", "set": "kids", "d": 1, "q": "У какого большого животного есть хобот?", "a": ["Слон", "Заяц", "Мышь", "Курица"], "c": 0, "x": "У слона длинный хобот."},
        {"id": "ru-kids-023", "l": "ru", "set": "kids", "d": 1, "q": "Кто съел Колобка в сказке?", "a": ["Заяц", "Лиса", "Медведь", "Волк"], "c": 1, "x": "Хитрая лиса съела Колобка."},
        {"id": "ru-all-005", "l": "ru", "set": "all", "d": 2, "q": "Кто первым полетел в космос?", "a": ["Герман Титов", "Алексей Леонов", "Юрий Гагарин", "Нил Армстронг"], "c": 2, "x": "Юрий Гагарин полетел в космос двенадцатого апреля тысяча девятьсот шестьдесят первого года."},
        {"id": "ru-all-008", "l": "ru", "set": "all", "d": 1, "q": "Какой океан самый большой?", "a": ["Атлантический", "Тихий", "Индийский", "Северный Ледовитый"], "c": 1, "x": "Тихий океан занимает почти треть поверхности Земли."},
        {"id": "ru-all-009", "l": "ru", "set": "all", "d": 1, "q": "Как называется самая высокая гора мира?", "a": ["Эльбрус", "Монблан", "Казбек", "Эверест"], "c": 3, "x": "Эверест, или Джомолунгма, находится в Гималаях."},
        {"id": "ru-all-011", "l": "ru", "set": "all", "d": 1, "q": "Какая страна самая большая по площади?", "a": ["Китай", "Россия", "Канада", "Бразилия"], "c": 1, "x": "Россия — самая большая страна мира."},
        {"id": "ru-all-016", "l": "ru", "set": "all", "d": 2, "q": "Какое наземное животное бегает быстрее всех?", "a": ["Гепард", "Лев", "Лошадь", "Волк"], "c": 0, "x": "Гепард разгоняется быстрее любого другого зверя на суше."},
        {"id": "ru-all-019", "l": "ru", "set": "all", "d": 2, "q": "Сколько ног у паука?", "a": ["Шесть", "Восемь", "Десять", "Четыре"], "c": 1, "x": "У паука восемь ног."},
        {"id": "ru-all-033", "l": "ru", "set": "all", "d": 1, "q": "Какое животное Австралии прыгает и носит малыша в сумке?", "a": ["Слон", "Тигр", "Кенгуру", "Зебра"], "c": 2, "x": "Кенгуру носят детёнышей в сумке на животе."},
        {"id": "ru-all-039", "l": "ru", "set": "all", "d": 2, "q": "Какой материк самый холодный?", "a": ["Африка", "Антарктида", "Австралия", "Южная Америка"], "c": 1, "x": "В Антарктиде самые сильные морозы на Земле."}
    ] };

    /* --- чистые помощники (проверки — tests/run.cjs, BSStream._quiz) --- */
    function quizPoints(ok, t, T) { if (!ok || !(T > 0)) return 0; t = Math.min(Math.max(+t || 0, 0), T); return Math.round(500 + 500 * (1 - t / T)); }
    function quizStr(s, max) { return typeof s === 'string' && s.replace(/\s+/g, '').length > 0 && s.length <= max; }
    function quizOkQ(x) {
        var i, seen = {};
        if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[\w.-]{1,40}$/.test(x.id) || !quizStr(x.q, 120) || !isArr(x.a) || x.a.length !== 4) return false;
        if (typeof x.c !== 'number' || x.c !== Math.floor(x.c) || x.c < 0 || x.c > 3 || (x.x !== undefined && (typeof x.x !== 'string' || x.x.length > 160))) return false;   // длины — по экрану ТВ (каталог: вопрос ≤120, ответ ≤28, пояснение ≤160)
        for (i = 0; i < 4; i++) { if (!quizStr(x.a[i], 28) || seen['_' + x.a[i].toLowerCase()]) return false; seen['_' + x.a[i].toLowerCase()] = 1; }
        return true;
    }
    function quizOkData(d) { if (!d || typeof d !== 'object' || !isArr(d.q)) return false; for (var i = 0; i < d.q.length; i++) if (quizOkQ(d.q[i])) return true; return false; }
    function quizRnd(n) { var b = null; try { b = new Uint32Array(1); window.crypto.getRandomValues(b); return b[0] % n; } catch (e) { return Math.floor(Math.random() * n); } }
    function quizMix(l) { for (var i = l.length - 1; i > 0; i--) { var j = quizRnd(i + 1), t = l[i]; l[i] = l[j]; l[j] = t; } return l; }
    /** Ответы в случайном порядке: {a: 4 ответа, c: номер верного}; вопрос не меняется. */
    function quizShuffle(q) { var o = quizMix([0, 1, 2, 3]), a = [], c = 0, i; for (i = 0; i < 4; i++) { a.push(q.a[o[i]]); if (o[i] === q.c) c = i; } return { a: a, c: c }; }
    /** Заданные вопросы {id: когда} не старше 30 дней. */
    function quizSeen(now) {
        var o = null, k, out = {};
        try { o = JSON.parse(lsGet(QZ_SEEN) || '{}'); } catch (e) { o = null; }
        if (!o || typeof o !== 'object') return out;
        for (k in o) if (o.hasOwnProperty(k) && typeof o[k] === 'number' && now - o[k] < QZ_KEEP && o[k] <= now + QZ_DAY) out[k] = o[k];
        return out;
    }
    function quizSeenAdd(ids, at) {
        var now = Date.now(), o = quizSeen(now), k, l = [], i;
        for (i = 0; i < ids.length; i++) if (typeof ids[i] === 'string') o[ids[i]] = at;
        for (k in o) if (o.hasOwnProperty(k) && now - o[k] < QZ_KEEP) l.push([k, o[k]]);
        l.sort(function (a, b) { return b[1] - a[1]; });
        o = {}; for (i = 0; i < l.length && i < 3000; i++) o[l[i][0]] = l[i][1];
        lsSet(QZ_SEEN, JSON.stringify(o));
    }
    /** n вопросов набора set: сначала не заданные за 30 дней (в случайном порядке), не хватает — заданные раньше (самые старые
     *  первыми); «Обо всём» добирает из всех наборов. Только русские (v1). */
    function quizPick(d, set, n, seen, now) {
        var fresh = [], old = [], other = [], out, i, x, of = [], oo = [];
        var was = function (q) { return seen.hasOwnProperty(q.id) && now - seen[q.id] < QZ_KEEP; };
        for (i = 0; i < d.q.length; i++) {
            x = d.q[i];
            if (!quizOkQ(x) || (x.l && x.l !== 'ru')) continue;
            if (x.set === set) (was(x) ? old : fresh).push(x);
            else if (set === 'all') other.push(x);
        }
        old.sort(function (a, b) { return seen[a.id] - seen[b.id]; });
        out = quizMix(fresh).slice(0, n);
        for (i = 0; out.length < n && i < old.length; i++) out.push(old[i]);
        if (out.length < n && other.length) {
            for (i = 0; i < other.length; i++) (was(other[i]) ? oo : of).push(other[i]);
            oo.sort(function (a, b) { return seen[a.id] - seen[b.id]; });
            other = quizMix(of).concat(oo);
            for (i = 0; out.length < n && i < other.length; i++) out.push(other[i]);
        }
        return out;
    }
    /** Падежи имени от Gemini: {им, род, дат, вин, тв, пол: 'м'|'ж'} — только полный и чистый ответ. */
    function quizCasesOk(o) {
        var k = ['им', 'род', 'дат', 'вин', 'тв'], i;
        if (!o || typeof o !== 'object' || (o.пол !== 'м' && o.пол !== 'ж')) return false;
        for (i = 0; i < k.length; i++) if (typeof o[k[i]] !== 'string' || !/^[A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ' -]{1,30}$/.test(o[k[i]])) return false;
        return true;
    }
    /** Фраза ведущего про игрока p {n, c, cs}: с падежами — по имени, без них — по цвету. */
    function quizPhrase(kind, p) {
        var cs = p && quizCasesOk(p.cs) ? p.cs : null, w = !!cs && cs.пол === 'ж', col = QZ_CNAME[p && p.c] || 'новый';
        if (kind === 'fast') return cs ? 'Быстрее всех ответил' + (w ? 'а ' : ' ') + cs.им + '!' : 'Быстрее всех — ' + col + ' игрок!';
        if (kind === 'win') return cs ? 'Побеждает ' + cs.им + '! Поздравляю ' + cs.вин + ' с победой и с Новым годом!' : 'Побеждает ' + col + ' игрок! Поздравляю с победой и с Новым годом!';
        if (kind === 'lead') return cs ? 'Теперь впереди ' + cs.им + '!' : 'Теперь впереди ' + col + ' игрок!';
        if (kind === 'join') return cs ? 'К игре присоединил' + (w ? 'ась ' : 'ся ') + cs.им + '.' : 'К игре присоединился ' + col + ' игрок.';
        return '';
    }
    /** Места по очкам: равные очки — одно место (1, 1, 3 …); и на ТВ, и на телефонах (служба отдаёт их же). {pid: {s, pl}} */
    function quizPlaces(list) { var l = list.slice().sort(function (a, b) { return b.s - a.s; }), o = {}, i; for (i = 0; i < l.length; i++) o[l[i].pid] = { s: l[i].s, pl: i > 0 && l[i].s === l[i - 1].s ? o[l[i - 1].pid].pl : i + 1 }; return o; }
    /** Пьедестал: группы с одинаковыми очками на местах 1–3, только у кого очков больше 0 (тестер: с нулём на пьедестал не встают;
     *  ничья — все в одной группе). [{pl, s, ps: [игроки]}] */
    function quizPodium(list) {
        var pl = quizPlaces(list), l = list.filter(function (p) { return p.s > 0; }).sort(function (a, b) { return b.s - a.s; }), g = [], i, k;
        for (i = 0; i < l.length; i++) { k = pl[l[i].pid].pl; if (k > 3) break; if (!g.length || g[g.length - 1].pl !== k) g.push({ pl: k, s: l[i].s, ps: [] }); g[g.length - 1].ps.push(l[i]); }
        return g;
    }
    /** «Бой курантов»: 31 декабря после 23:55 по часам ТВ. */
    function quizChimes(d) { return d.getMonth() === 11 && d.getDate() === 31 && d.getHours() === 23 && d.getMinutes() >= 55; }
    function quizWord(n, one, few, many) { var m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many); }

    /* --- игра через интернет (координатор 2026-12-30: «должно работать на всех ТВ после обычного обновления») ---
     * Служба v7 приходит только с новым пакетом .wgt; на старых ТВ, в MSX, Android-плагине и браузере её нет. Тогда (и по
     * строке «Не открывается?» в лобби) телефоны играют через интернет — те же ntfy-серверы, что у «Караоке» (KAR_RELAYS):
     *  • Комната — тема 'lampa-qz-' + 24 случайных знака (karRnd). QR → sunic.stream/quiz/#<тема> (запасная ссылка —
     *    та же страница на GitHub Pages). Телефон → ТВ: тема <тема>; ТВ → телефоны: тема <тема>-tv.
     *  • Телефон → ТВ: {k:'qz1', e:'join'|'ans', p: номер игрока (8–16 [a-z0-9], придумывает телефон), s: его ключ
     *    (16–32 [a-z0-9]; ответ без того же ключа не засчитываем), n: имя (вход), c, kid, q, a, ms}. Проверяем строго (quizNetParse).
     *  • ТВ держит часы: ответ берём только на текущий вопрос, с открытия кнопок до конца времени игрока + 2,5 с (дорога
     *    через сервер), ms — время от показа кнопок на телефоне до нажатия, не больше времени вопроса. Игра семейная: время
     *    меряет телефон и мы ему верим (подделать можно, но только себе в плюс и только в своей семье).
     *  • ТВ → телефоны: {k:'qz1t', v: номер, st: то же состояние, что у службы в /st} — при смене фазы (вход, вопрос, ответ,
     *    таблица, итоги, пауза, конец); входы подряд в лобби — одной публикацией через 1,2 с. «Пульс» — только во время
     *    «Задания Деда Мороза» (таблица дольше минуты, а без вестей 60 с quiz.html пишет «Нет связи»): задание — 2 публикации
     *    (начало, конец) и по одной раз в 30 с, пока оно на экране (до 90 с — ещё 2; пауза и «Продолжить» — ещё 2).
     *    За игру: 10 вопросов — ~25 (с двумя заданиями ~29–33), 20 вопросов — ~47 (с четырьмя ~55–63): 2 на вопрос + таблицы +
     *    итоги + «closed» + лобби; лимит ntfy — 250 сообщений в сутки и 60 запросов разом с адреса, потом 1 в 5 с (проверка
     *    browser-smoke --quiz-net — 45 и 60 — идёт без заданий). Вопрос уходит сразу с go — через сколько мс
     *    открыть кнопки (считается в момент каждой попытки); на ТВ он и так виден во время «3‑2‑1».
     *  • Публикуем сначала на adminforge, hostux, envs, ntfy.sh последним (QZ_POST: ntfy.sh не берёт публикацию из браузера);
     *    403/429 — сервер отдыхает минуту; все отказали — ещё круг через 1,5, 4 и 8 с, только потом «связь потеряна».
     *  • Слушаем потоком (EventSource) все 4 сервера: один запрос на сервер, а не опрос раз в секунду (опросы четырёх
     *    телефонов из одной домашней сети быстро упёрлись бы в лимит адреса). Нет EventSource — опрос по очереди раз в 3 с.
     *    Слушаем, только пока открыт экран и только если комната через интернет (иначе в сеть ни слова).
     *  • Выключатель: localStorage bs_quiz_net = 'false' — интернета нет, как раньше. */
    var QZ_NET = 'bs_quiz_net', QZ_NET_GRACE = 2500, QZ_NET_LOST = 20000, QZ_PAGES = ['https://sunic.stream/quiz/#', 'https://sunic007.github.io/lampa-samsung/quiz.html#'];
    var QZ_PID_RE = /^[a-z0-9]{8,16}$/, QZ_TOK_RE = /^[a-z0-9]{16,32}$/, QZ_MSG_MAX = 3800, QZ_NET_RATE = 30, QZ_BACKOFF = [1500, 4000, 8000];
    /* порядок серверов для публикации (номера в KAR_RELAYS): adminforge, hostux, envs, ntfy.sh — ntfy.sh отвечает 403 «blocked»
     * на публикацию с заголовком Origin (браузер шлёт его всегда), envs иногда 429 «topics limit» (замер ревью 2026-12-30).
     * Читаем (поток) — со всех четырёх, ntfy.sh тоже. */
    var QZ_POST = [2, 3, 1, 0];   // 30 сообщений в минуту на игрока: ответ раз в 4–5 с с запасом на повторы
    function quizNetOn() { return lsGet(QZ_NET) !== 'false'; }
    /** Имя игрока через интернет: строка без управляющих и <>&"`, пробелы схлопнуты и убраны по краям, 1..20 знаков; иначе ''. */
    function quizNetName(n) {
        if (typeof n !== 'string' || n.length > 64) return '';
        n = n.replace(/[\u0000-\u001f\u007f-\u009f<>&"`\u2028\u2029\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\u00ad]/g, '').replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
        return n.length >= 1 && n.length <= 20 ? n : '';
    }
    /** Сообщение телефона (текст ntfy) → {e:'join', pid, tok, n, c (-1 — любой), kid} | {e:'ans', pid, tok, q, a, ms} | null. */
    function quizNetParse(text) {
        var m = null, n;
        if (typeof text !== 'string' || text.length > 1024) return null;
        try { m = JSON.parse(text); } catch (e) { return null; }
        if (!m || typeof m !== 'object' || isArr(m) || m.k !== 'qz1' || typeof m.p !== 'string' || !QZ_PID_RE.test(m.p) || typeof m.s !== 'string' || !QZ_TOK_RE.test(m.s)) return null;
        if (m.e === 'join') {
            n = quizNetName(m.n);
            if (!n || (m.c !== undefined && (typeof m.c !== 'number' || m.c !== Math.floor(m.c) || m.c < 0 || m.c > 7)) || (m.kid !== undefined && typeof m.kid !== 'boolean')) return null;
            return { e: 'join', pid: m.p, tok: m.s, n: n, c: m.c === undefined ? -1 : m.c, kid: m.kid === true };
        }
        if (m.e === 'ans') {
            if (typeof m.q !== 'number' || m.q !== Math.floor(m.q) || m.q < 1 || typeof m.a !== 'number' || m.a !== Math.floor(m.a) || m.a < 0 || m.a > 3 ||
                typeof m.ms !== 'number' || !(m.ms >= 0) || m.ms > 600000) return null;
            return { e: 'ans', pid: m.p, tok: m.s, q: m.q, a: m.a, ms: m.ms };
        }
        return null;
    }
    /** Засчитанное время ответа через интернет (мс) или -1 — не берём. c — вопрос {n, openL, endL, endKL, T, Tk} по часам ТВ. */
    function quizNetTime(c, kid, m, now) {
        if (!c || !c.openL || !m || m.q !== c.n) return -1;
        var end = kid ? c.endKL : c.endL, T = kid ? c.Tk : c.T;
        if (now < c.openL - 500 || now > end + QZ_NET_GRACE) return -1;
        return Math.round(Math.min(Math.max(m.ms, 0), T));
    }
    /** Не чаще max сообщений в минуту на ключ k (игрок, '*' — входы всех). true — можно (и отмечено). */
    function quizNetRate(o, k, now, max) {
        var l = (o[k] || []).filter(function (t) { return now - t < 60000; });
        o[k] = l;
        if (l.length >= max) return false;
        l.push(now);
        return true;
    }
    /** Снимок состояния → то, что уходит телефонам сейчас: goAt (часы ТВ) заменён на go — сколько мс осталось до кнопок. */
    function quizNetGo(snap, now) {
        var o = {}, k;
        for (k in snap) if (snap.hasOwnProperty(k) && k !== 'goAt') o[k] = snap[k];
        if (typeof snap.goAt === 'number') o.go = Math.max(0, Math.round(snap.goAt - now));
        return o;
    }
    function quizBytes(s) { try { return unescape(encodeURIComponent(s)).length; } catch (e) { return s.length * 3; } }
    /** Сообщение телефонам: не больше QZ_MSG_MAX байт (ntfy делает из больших — вложение): сначала без пояснения. */
    function quizNetMsg(v, st) {
        var s = JSON.stringify({ k: 'qz1t', v: v, st: st }), o, k;
        if (quizBytes(s) <= QZ_MSG_MAX || !st) return s;
        o = {}; for (k in st) if (st.hasOwnProperty(k) && k !== 'x') o[k] = st[k];
        return JSON.stringify({ k: 'qz1t', v: v, st: o });
    }

    /* --- вопросы: quiz.json ветки ny-data (как ny.json), свежая копия — час (новые вопросы к празднику выходят вечером), сети нет — старая копия, нет и её — запасной набор --- */
    function quizUrls() { var o = []; for (var i = 0; i < NY_URLS.length; i++) o.push(NY_URLS[i].replace(/ny\.json$/, 'quiz.json')); return o; }
    /** Каталог вопросов в cb. Копия старше часа — в cb сразу (лобби не ждёт сети: зависший адрес — до 4 × 12 с), свежая — вторым
     *  вызовом cb, когда придёт (и в память); копии нет — cb один раз: свежая, сети нет — набор из пакета. */
    function quizData(cb) {
        var c = null, old = null, now = Date.now(), wait = S.qzWait || (S.qzWait = []);
        try { c = JSON.parse(lsGet(QZ_DATA) || 'null'); } catch (e) { c = null; }
        if (c && quizOkData(c.d)) old = c.d;
        if (old && now - (+c.t || 0) < QZ_DATA_TTL && now >= (+c.t || 0)) return cb(old);
        if (old) { try { cb(old); } catch (e) { log('викторина', e && e.message); } }
        wait.push({ f: cb, got: !!old });
        if (wait.length > 1) return;
        var fin = function (d) {
            var l = S.qzWait || [], i; S.qzWait = [];
            if (d) lsSet(QZ_DATA, JSON.stringify({ t: Date.now(), d: d }));
            for (i = 0; i < l.length; i++) {
                if (!d && l[i].got) continue;                          // сети нет — старая копия уже у него
                try { l[i].f(d || old || QZ_FALLBACK); } catch (e) { log('викторина', e && e.message); }   // сети нет — старая копия, нет и её — набор из пакета
            }
        };
        var urls = quizUrls();
        var go = function (i) {
            if (i >= urls.length) return fin(null);
            var x = new XMLHttpRequest(), done = false, end = function (d) { if (done) return; done = true; clearTimeout(t); if (d) fin(d); else go(i + 1); };
            var t = setTimeout(function () { try { x.abort(); } catch (e) {} end(null); }, NET_MS * 2);
            try {
                x.open('GET', urls[i], true);
                x.onreadystatechange = function () {
                    if (x.readyState !== 4) return;
                    var d = null;
                    if (x.status === 200) { try { d = JSON.parse(x.responseText); } catch (e) { d = null; } }
                    end(quizOkData(d) ? d : null);
                };
                x.send();
            } catch (e) { end(null); }
        };
        go(0);
    }

    /* --- голос ведущего (Gemini по ключу человека) --- */
    function qz() { return S.qz || (S.qz = { tq: [], tqT: 0, fly: 0, win: '', winOld: false, noInt: false, txtBad: {}, txtPlain: {}, paused: false, tts: {}, ttsOut: {}, models: null, audio: null, playing: null, queue: [], gapUntil: 0, gapT: 0, quietAt: 0, wdT: 0, cases: {}, sayN: 0, fails: 0, offUntil: 0, keyAt: 0 }); }
    function quizKey() { var k = ''; try { k = ytKeyGet(); } catch (e) { k = ''; } return k; }
    /** Голос выключен на 10 минут после 3 неудач подряд (ключ не принят, нет сети) — ревью ТВ. */
    function quizVoiceDown() { return qz().offUntil > Date.now(); }
    /** Новый ключ: голос сразу, без 10 минут простоя; неудачные фразы и модели прежнего ключа забыты. */
    function quizKeyNew() { var Z = qz(), k; Z.keyAt = Date.now(); Z.offUntil = 0; Z.fails = 0; Z.models = null; Z.ttsOut = {}; Z.win = ''; Z.winOld = false; Z.noInt = false; Z.txtBad = {}; Z.txtPlain = {}; clearTimeout(Z.tqT); Z.tqT = 0; quizTqKick(); for (k in Z.cases) if (Z.cases.hasOwnProperty(k) && !Z.cases[k]) delete Z.cases[k]; for (k in Z.tts) if (Z.tts.hasOwnProperty(k) && Z.tts[k].st === 'bad' && Z.playing !== Z.tts[k] && Z.queue.indexOf(Z.tts[k]) < 0) delete Z.tts[k]; }
    /** Ключ только что пришёл по QR. Новый ключ AI Studio включается до минуты и сперва отвечает 401 (документация Gemini
     *  «Using Gemini API keys», aistudio.google.com/docs/api-key). 2 минуты после QR отказ ключа — не приговор: голос не
     *  выключаем, фразу и падежи повторим. Позже отказ — как прежде: «Голос недоступен — ОК: новый ключ». */
    function quizKeyFresh() { var d = Date.now() - (qz().keyAt || 0); return d >= 0 && d < 120000; }   // часы ТВ отвели назад — окно не тянется
    function quizVoiceOn() { return lsGet(QZ_VOICE) !== '0' && !!quizKey() && !quizVoiceDown(); }
    /** «Простой» запрос к Gemini (ключ в адресе, тело text/plain — без CORS-предзапроса). cb(код, JSON или null). */
    function quizGem(method, path, body, ms, cb) {
        var key = quizKey(), x, done = false, t = 0;
        var fin = function (st, j) { if (done) return; done = true; clearTimeout(t); cb(st, j); };
        if (!key) return fin(0, null);
        try {
            x = new XMLHttpRequest();
            x.open(method, QZ_GEM + path + (path.indexOf('?') < 0 ? '?' : '&') + 'key=' + encodeURIComponent(key), true);
            if (body) x.setRequestHeader('Content-Type', 'text/plain;charset=UTF-8');
            x.onload = function () { var j = null; try { j = JSON.parse(x.responseText); } catch (e) {} fin(x.status, j); };
            x.onerror = function () { fin(0, null); };
            t = setTimeout(function () { try { x.abort(); } catch (e) {} fin(0, null); }, ms || 20000);
            x.send(body ? JSON.stringify(body) : null);
        } catch (e) { fin(0, null); }
    }
    /** «…tts» модели, которые этому ключу можно (из GET models), быстрые первыми. Только в памяти на запуск: в localStorage
     *  ничего от ключа (даже отпечатка) не пишем — ревью ТВ; прежний bs_quiz_tts (с отпечатком) затираем. */
    function quizTtsModels(cb) {
        var Z = qz(), k = quizKey();
        if (Z.models && Z.models.k === k) return cb(Z.models.m);
        if (lsGet(QZ_TTS)) lsSet(QZ_TTS, '');
        quizGem('GET', 'models?pageSize=1000', null, 15000, function (st, j) {
            var m = [], i, x, rank = function (s) { return /lite/.test(s) ? 0 : /flash/.test(s) ? 1 : 2; };
            for (i = 0; st === 200 && j && isArr(j.models) && i < j.models.length; i++) {
                x = j.models[i];
                if (x && typeof x.name === 'string' && /tts/i.test(x.name) && (!isArr(x.supportedGenerationMethods) || /generateContent|nteraction/i.test(x.supportedGenerationMethods.join(',')))) m.push(x.name.replace(/^models\//, ''));
            }
            m.sort(function (a, b) { return (rank(a) - rank(b)) || (a < b ? 1 : a > b ? -1 : 0); });
            log('викторина: голос — моделей ' + m.length + (st === 200 ? '' : ' (список не получен: ' + st + ')'));
            if (!m.length) m = YL_TTS_MODELS.slice(0);
            else Z.models = { k: k, m: m };
            cb(m);
        });
    }
    /** Звук из ответа Gemini → WAV (готовый WAV — как есть, PCM 16 бит — с заголовком) → адрес blob: для <audio>. */
    function quizWav(b64, mime) {
        var raw, n, i, buf, v, u, rate = /rate=(\d+)/.exec(mime || '');
        var w = function (o, s) { for (var q = 0; q < s.length; q++) v.setUint8(o + q, s.charCodeAt(q)); };
        try { raw = atob(String(b64)); } catch (e) { return ''; }
        if (raw.slice(0, 4) === 'RIFF' && raw.slice(8, 12) === 'WAVE') { u = new Uint8Array(raw.length); for (i = 0; i < raw.length; i++) u[i] = raw.charCodeAt(i); }
        else {
            rate = rate ? +rate[1] : 24000; n = raw.length; buf = new ArrayBuffer(44 + n); v = new DataView(buf);
            w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
            v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n, true);
            u = new Uint8Array(buf); for (i = 0; i < n; i++) u[44 + i] = raw.charCodeAt(i);
        }
        try { return URL.createObjectURL(new Blob([u], { type: 'audio/wav' })); } catch (e) { return ''; }
    }
    /** Адрес blob: больше не нужен — отпустить; играет сейчас — отпустит конец звука. */
    function quizFree(e) {
        var Z = qz();
        e.dropped = true;
        if (e.url && Z.playing !== e) { try { URL.revokeObjectURL(e.url); } catch (x) {} e.url = ''; }
    }
    /** Неудача фразы: 3 подряд (или ключ не принят) — голос выключен на 10 минут, на экране — «голос недоступен». */
    function quizFail(hard) {
        var Z = qz(), now = Date.now();
        if (!hard && now - (Z.failAt || 0) < 10000) return;         // одна заминка сети — одна неудача, сколько бы фраз ни упало
        Z.failAt = now;
        if (++Z.fails < 3 && !hard) return;
        Z.fails = 0; Z.offUntil = Date.now() + 600000;
        log('викторина: голос недоступен — 10 минут молча');
        quizVoiceOff();
        if (!Z.screen) return;                                     // экран закрыт — не мешаем другим экранам
        try { Lampa.Noty.show('Голос ведущего недоступен — играем без него'); } catch (e) {}
        if (Z.screen.bs && Z.screen.bs.voiceDown) Z.screen.bs.voiceDown();
    }
    /** Озвучить заранее: text → {st: 'load'|'ok'|'bad', url}. Модель упёрлась в лимит — следующая (и час её не трогаем). */
    /** Озвучить фразу (или заранее). o.pin — держать до конца игры (не вытесняется); o.low — «впрок»: ждёт, пока нет других
     *  запросов (бесплатные ключи Gemini дают мало запросов в минуту — пачка «впрок» не должна съесть лимит нужной фразы).
     *  Текст уходит как есть: модели TTS читают его дословно (владелец 2026-12-30: указание «Скажи по-русски…» звучало вслух). */
    function quizTtsPre(text, o) {
        var Z = qz(), e = Z.tts[text], keys, i, x;
        o = o || {};
        if (!text || !quizVoiceOn()) return null;
        if (e && !(e.st === 'bad' && Date.now() >= (e.retryAt || (e.badAt || 0) + 60000))) {   // неудачную — заново через минуту, после лимита — когда модель вернётся
            if (o.pin) e.pin = true;
            if (!o.low) e.low = false;
            if (o.first && e.lowQ) { Z.tq.splice(Z.tq.indexOf(e), 1); Z.tq.unshift(e); }
            if (!o.low && e.lowQ) quizTtsGo(e);                                // нужна сейчас — без очереди
            return e;
        }
        keys = Object.keys(Z.tts);
        if (keys.length >= 8) for (i = 0; i < keys.length - 4; i++) {           // старые — вон, кроме звучащего, ждущих и закреплённых
            x = Z.tts[keys[i]];
            if (Z.playing === x || Z.queue.indexOf(x) >= 0 || x.pin || x.lowQ) continue;
            quizFree(x); delete Z.tts[keys[i]];
        }
        e = Z.tts[text] = { st: 'load', url: '', wait: [], dropped: false, pin: !!o.pin, text: text, low: !!o.low };
        // «впрок» — по одному и только когда нет других запросов; o.first — срочное «впрок» (ответ, следующий вопрос) — в начало очереди
        if (o.low && (Z.fly > 0 || Z.tqT)) { e.lowQ = true; if (o.first) Z.tq.unshift(e); else Z.tq.push(e); return e; }
        quizTtsGo(e);
        return e;
    }
    /** Фраза больше не нужна (ведущий перешёл к другому заданию): ещё не озвучена — запросов по ней больше нет: из очереди «впрок» —
     *  вон, запасной моделью после 429 её не просят, пришедший звук выбрасывается (ревью logic-1). Готовые и закреплённые остаются. */
    function quizTtsForget(text) {
        var Z = qz(), e = text && Z.tts[text], i;
        if (!e || e.pin || e.st !== 'load') return;
        i = Z.tq.indexOf(e); if (i >= 0) Z.tq.splice(i, 1);
        e.lowQ = false;
        quizFree(e);                                                  // dropped: цепочка моделей встанет (quizTtsGo → next)
        delete Z.tts[text];                                           // понадобится снова — свежий запрос, а не «неудачная» на минуту
    }
    /** 429: на сколько отложить модель. Дневная квота (quotaId …PerDay…) — на час (сбросится в полночь по Тихоокеанскому
     *  времени), минутная — сколько сказал сервер (RetryInfo.retryDelay «34s»), без него — минута. */
    function quizRetryMs(j) {
        var s = '', m;
        try { s = JSON.stringify(j || ''); } catch (e) {}
        if (/PerDay|quota_exceeded|daily quota/i.test(s)) return 3600000;   // Interactions пишет квоту строкой: quota_exceeded, «daily quota» (документация api-errors)
        m = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(s);
        return m ? Math.min(120000, Math.max(5000, Math.round(+m[1] * 1000) + 500)) : 60000;
    }
    /** TTS 3.8 и новее — Interactions API, как в документации Gemini (aistudio.google.com/docs/speech-generation): текст читается
     *  дословно, стиль — отдельным полем speech_metadata.style (вслух не звучит), голос — generation_config.speech_config.
     *  Старые модели — generateContent со speechConfig. Модель, что уже ответила по-старому, сразу спрашиваем по-старому. */
    var QZ_STYLE = 'warm, jolly and festive';   // коротко и только подача (документация: без возраста и пола, лишний текст — дрейф голоса)
    function quizTtsV38(m) { var v = /gemini-(\d+)(?:\.(\d+))?-/.exec(m); return !!v && (+v[1] > 3 || (+v[1] === 3 && +(v[2] || 0) >= 8)); }
    function quizTtsInt(m) { var Z = qz(); return quizTtsV38(m) && !Z.noInt && !(m === Z.win && Z.winOld); }
    /** cb(код, JSON, {b64, mime} | null). */
    function quizTtsCall(m, text, viaInt, cb) {
        var voice = quizFrost() ? 'Algenib' : 'Charon', t;
        if (viaInt) {
            t = { type: 'text', text: text };
            if (quizFrost()) t.annotations = [{ type: 'speech_metadata', style: QZ_STYLE }];
            return quizGem('POST', 'interactions', { model: m, input: [{ type: 'user_input', content: [t] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: voice }] }, store: false }, 20000, function (st, j) {   // store:false — фразы с именами игроков Google не хранит
                cb(st, j, st === 200 ? quizIntAudio(j) : null);
            });
        }
        // 3.8 через generateContent (запасной путь, страница документации «(generateContent)»): голос — voiceConfig.voice, стиль — полем части;
        // старые модели (2.5, 3.1-preview; Google отключает их 30.01.2027) — prebuiltVoiceConfig.voiceName, без стиля
        var v38 = quizTtsV38(m), part = { text: text };
        if (v38 && quizFrost()) part.speechMetadata = { style: QZ_STYLE };
        quizGem('POST', 'models/' + m + ':generateContent', { contents: [{ role: 'user', parts: [part] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: v38 ? { voice: voice } : { prebuiltVoiceConfig: { voiceName: voice } } } } }, 30000, function (st, j) {
            var parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [], p;
            for (p = 0; st === 200 && p < parts.length; p++) if (parts[p] && parts[p].inlineData && parts[p].inlineData.data) return cb(st, j, { b64: parts[p].inlineData.data, mime: parts[p].inlineData.mimeType });
            cb(st, j, null);
        });
    }
    /** Звук из ответа Interactions: steps[] → type model_output → content[] → type audio (последний) → data (WAV, base64); или output_audio. */
    function quizIntAudio(j) {
        var s = j && j.steps, i, k, c, a = null;
        // ответ может прийти массивом: так Interactions отдаёт ошибки ([{error}] — проверено живым запросом 2026-12-30) — ищем в каждом элементе
        if (isArr(j)) { for (i = 0; i < j.length; i++) a = quizIntAudio(j[i]) || a; return a; }
        if (j && j.output_audio && j.output_audio.data) return { b64: j.output_audio.data, mime: j.output_audio.mime_type || j.output_audio.mimeType || '' };
        for (i = 0; isArr(s) && i < s.length; i++) if (s[i] && s[i].type === 'model_output' && isArr(s[i].content))
            for (k = 0; k < s[i].content.length; k++) { c = s[i].content[k]; if (c && c.type === 'audio' && c.data) a = { b64: c.data, mime: c.mime_type || c.mimeType || '' }; }
        return a;
    }
    function quizTtsGo(e) {
        var Z = qz(), i = Z.tq.indexOf(e), text = e.text;
        if (i >= 0) Z.tq.splice(i, 1);
        e.lowQ = false;
        if (e.fly || e.st !== 'load') return;
        e.fly = true; Z.fly++;
        quizTtsModels(function (all) {
            var now = Date.now(), list = [], q, soon = 0;
            for (q = 0; q < all.length; q++) if (!(Z.ttsOut[all[q]] > now)) list.push(all[q]); else if (!soon || Z.ttsOut[all[q]] < soon) soon = Z.ttsOut[all[q]];
            if (!list.length) {                                                  // все модели ключа на паузе (лимит) — без запросов
                if (soon - now > 600000) { e.st = 'bad'; log('викторина: голос — дневной лимит ключа'); if (!e.dropped) quizFail(true); return quizTtsDone(e); }   // голос выключен, в лобби — «ОК: новый ключ»
                if (e.low && !e.dropped) {                                       // «впрок» — ждём модель, а не сжигаем очередь (ревью P2)
                    e.fly = false; Z.fly = Math.max(0, Z.fly - 1); e.lowQ = true; Z.tq.unshift(e);
                    clearTimeout(Z.tqT); Z.tqT = setTimeout(quizTqKick, soon - now + 100);
                    return;
                }
                e.st = 'bad'; e.retryAt = soon; log('викторина: голос — лимит запросов ключа, фраза пропущена');   // нужна сейчас — молча; снова, когда модель вернётся
                return quizTtsDone(e);
            }
            if (Z.win && list.indexOf(Z.win) > 0) { list.splice(list.indexOf(Z.win), 1); list.unshift(Z.win); }   // сперва модель, что уже озвучивала
            // ist — чем кончился запрос Interactions этой фразы к этой модели (число): тогда это повтор прежним запросом
            (function next(k, ist) {
                if (e.dropped) { e.st = 'bad'; return quizTtsDone(e); }
                if (k >= list.length) { e.st = 'bad'; log('викторина: фраза не озвучена'); if (!e.dropped) quizFail(false); return quizTtsDone(e); }
                var m = list[k], viaInt = ist === undefined && quizTtsInt(m), trans = typeof ist === 'number' && (ist >= 500 || ist === 200);
                quizTtsCall(m, text, viaInt, function (st, j, a) {
                    var js = '', keyBad;
                    try { js = st === 200 ? '' : JSON.stringify(j || ''); } catch (x) {}
                    keyBad = (st === 400 || st === 401 || st === 403) && /API_KEY_INVALID|API key not valid/.test(js);
                    // ключ не принят: прежний запрос — любой 401/403; новый — только явное «ключ неверный», иначе пробуем прежний (ревью: 403 на Interactions не глушит голос)
                    if (keyBad || (!viaInt && (st === 401 || st === 403))) {
                        e.st = 'bad';
                        if (quizKeyFresh()) {                                   // новый ключ ещё включается — голос не глушим, повтор через 15 с
                            e.retryAt = Date.now() + 15000; log('викторина: голос — ключ ещё не включился (' + st + '), повтор через 15 с');
                            if (e.low && !e.dropped) setTimeout(function () { if (qz().tts[text] === e && !e.dropped) quizTtsPre(text, { pin: e.pin, low: true }); }, 15500);   // «впрок» — сама
                            return quizTtsDone(e);
                        }
                        log('викторина: голос — ключ не принят (' + st + ')'); if (!e.dropped) quizFail(true); return quizTtsDone(e);
                    }
                    if (st === 429) { Z.ttsOut[m] = Date.now() + quizRetryMs(j); return next(k + 1); }
                    if (a) {
                        e.url = quizWav(a.b64, a.mime);
                        if (e.url && e.dropped) { quizFree(e); e.st = 'bad'; return quizTtsDone(e); }   // пока озвучивалась, её уже выбросили
                        if (e.url) {
                            e.st = 'ok'; Z.fails = 0; Z.win = m;
                            if (!viaInt && ist === 0) Z.noInt = true;           // новый молчал, прежний озвучил — Interactions недоступен с устройства (CORS); ошибка прежнего — не довод
                            // новый путь у модели отвергнут (4xx) — дальше сразу прежним; разовый сбой (5xx, без звука, тайм-аут) — в следующий раз снова новым
                            Z.winOld = !viaInt && (ist === 400 || ist === 404);   // отказ ключа (401/403) и квота (429) — не про форму запроса
                            return quizTtsDone(e);
                        }
                    }
                    if (viaInt) { log('викторина: голос — Interactions не принят (' + st + '), прежний запрос'); return next(k, st); }
                    if (st === 0) { e.st = 'bad'; if (!e.dropped) quizFail(false); return quizTtsDone(e); }   // нет сети — другие модели не помогут
                    // модель не принимает такой запрос — 6 часов её не пробуем (иначе каждая фраза платила лишний круг);
                    // а если новый путь у неё сбоил разово — только минуту: через Interactions она, может быть, работает (ревью)
                    if (st === 404 || (st === 400 && /Unknown name|not supported|response_?modalit|speech_?config/i.test(js))) Z.ttsOut[m] = Date.now() + (trans ? 60000 : 21600000);
                    next(k + 1);
                });
            })(0);
        });
    }
    /** Голос Деда Мороза (владелец 2026-12-30: «как дед мороз с эффектами ого-го»): низкий хрипловатый голос Algenib и «Ого-го!»
     *  в начале и в конце игры. Никаких указаний в тексте: модели читают их вслух («Скажи по-русски…» — владелец: «лишнего не нужно»).
     *  Выключатель: localStorage bs_quiz_frost = 'false' — прежний ровный голос Charon. */
    function quizFrost() { return lsGet('bs_quiz_frost') !== 'false'; }
    function quizHo(t) { return quizFrost() ? 'Ого-го! ' + t : t; }
    var QZ_SAY_END = 'Время вышло!', QZ_SAY_NONE = 'Ой, никто не угадал!', QZ_SAY_X2 = 'Последний вопрос! Очки удваиваются!', QZ_SAY_BOARD = 'Промежуточные итоги! Кто же впереди?';
    function quizHello(again) { return quizHo(again ? 'Ещё одна игра! Поехали!' : 'Здравствуйте, ребята! Начинаем новогоднюю викторину!'); }
    /** Звуки игры и музыка (владелец 2026-12-30: «чуть-чуть фоновой музыки», «медленная, не сочетается», «сделай интереснее»).
     *  Всё — синтез Web Audio на самом ТВ: без файлов и сети, работает и без ключа Gemini.
     *  • Музыка — «Jingle Bells» (1857, общественное достояние) в бодром темпе: колокольчики, бас, бубенцы; тихо. Говорит ведущий —
     *    мелодия молчит, бас и бубенцы тише; последние 5 секунд вопроса — только тиканье.
     *  • Звуки — новый вопрос, тиканье 5…1, «время вышло», правильный ответ, фанфары победителю, вход игрока.
     *  Выключатель: localStorage bs_quiz_music = 'false' — ни музыки, ни звуков. */
    var QA = null, QM_VOL = 0.07, QS_VOL = 0.22, QM_BEAT = 0.24;
    var QM_MEL = [64,1,64,1,64,2,64,1,64,1,64,2,64,1,67,1,60,1.5,62,.5,64,4,65,1,65,1,65,1.5,65,.5,65,1,64,1,64,1,64,.5,64,.5,64,1,62,1,62,1,64,1,62,2,67,2,
        64,1,64,1,64,2,64,1,64,1,64,2,64,1,67,1,60,1.5,62,.5,64,4,65,1,65,1,65,1.5,65,.5,65,1,64,1,64,1,64,.5,64,.5,67,1,67,1,65,1,62,1,60,4];   // 64 доли
    var QM_BAR = [48,48,48,48,53,48,50,43,48,48,48,48,53,48,43,48];      // бас такта: до, фа, ре, соль (16 тактов = 64 доли)
    function quizHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    /* --- «Что это за мелодия?» (владелец 2026-12-30: «добавь самую интересную [игру]»; эта — потому что дети 6+ играют без чтения) ---
     * В игре из 10 вопросов 2 — мелодии (15 и 20 — 3): поровну, не первый и не последний (последний — ×2). Мотив играет сам ТВ
     * (Web Audio, без файлов и сети), фоновая музыка в это время молчит совсем; ведущий говорит только «Слушайте мелодию!». Телефонам
     * уходит обычный вопрос: «Что это за мелодия?» и 4 названия (quiz.html и служба не меняются). Без звука (bs_quiz_music=false,
     * нет Web Audio) мелодий нет. Только общественное достояние: народные мелодии и композиторы, умершие больше 70 лет назад; без
     * «Jingle Bells» (это фоновая музыка — была бы подсказкой) и без советских и новых песен. Ноты — [MIDI, доли, …], доля —
     * четверть при bpm; b — бас по сильным долям той же длины; bar — долей в такте, up — затакт (проверка: ноты не через
     * тактовую черту). Первые фразы — по нотам этих мелодий (тональность своя); «Ёлочка», «Берёза» и 3-й такт «Танненбаума» —
     * по ревью 6183c41. */
    var QZ_MEL_Q = 'Что это за мелодия?', QZ_SAY_MEL = 'Слушайте мелодию!', QZ_MEL_WAIT = 1500, QT_VOL = 0.32;
    var QZ_MEL = [
        // музыка Л. Бекмана (1872–1939), 1905; только мелодия — слов (Р. Кудашева) на экране нет. До мажор, 2/4, затакт
        { id: 'elka', t: 'В лесу родилась ёлочка', bpm: 100, bar: 2, up: .5, n: [67,.5, 76,.5,76,.5,74,.5,76,.5, 72,.5,67,.5,67,.5,67,.5, 76,.5,76,.5,77,.5,74,.5, 79,2], b: [48,2.5, 48,2, 48,1,43,1, 48,2] },
        // М. Леонтович (1877–1921), «Щедрик», 1916: остинато, соль минор, 3/4
        { id: 'shchedryk', t: 'Щедрик', bpm: 168, bar: 3, up: 0, n: [70,1,69,.5,70,.5,67,1, 70,1,69,.5,70,.5,67,1, 70,1,69,.5,70,.5,67,1, 70,1,69,.5,70,.5,67,1, 70,1,69,.5,70,.5,67,1, 70,1,69,.5,70,.5,67,1], b: [43,3,43,3,43,3,43,3,43,3,43,3] },
        // немецкая народная «O Tannenbaum» (слова Э. Аншюца, 1824): си-бемоль мажор, 3/4, затакт
        { id: 'tannenbaum', t: 'О, Танненбаум', bpm: 100, bar: 3, up: 1, n: [65,1, 70,.75,70,.25,70,1.5,72,.5, 74,.75,74,.25,74,1.5,74,.5, 72,.5,74,.5,75,1.5,69,.5, 72,1,70,2], b: [41,1,46,3,46,3,41,3,41,1,46,2] },
        // английская народная «We Wish You a Merry Christmas»: до мажор, 3/4, затакт
        { id: 'merry', t: 'Желаем счастливого Рождества', bpm: 168, bar: 3, up: 1, n: [67,1, 72,1,72,.5,74,.5,72,.5,71,.5, 69,1,69,1,69,1, 74,1,74,.5,76,.5,74,.5,72,.5, 71,1,67,1,67,1,
            76,1,76,.5,77,.5,76,.5,74,.5, 72,1,69,1,67,.5,67,.5, 69,1,74,1,71,1, 72,3], b: [43,1,48,3,41,3,38,3,43,3,40,3,45,3,41,1,43,2,48,3] },
        // Л. ван Бетховен (1770–1827), «Ода к радости» из Девятой симфонии (1824): соль мажор, 4/4
        { id: 'oda', t: 'Ода к радости', bpm: 132, bar: 4, up: 0, n: [71,1,71,1,72,1,74,1, 74,1,72,1,71,1,69,1, 67,1,67,1,69,1,71,1, 71,1.5,69,.5,69,2], b: [43,4,38,4,43,4,43,2,38,2] },
        // русская народная «Во поле берёза стояла»: ля минор, 2/4
        { id: 'bereza', t: 'Во поле берёза стояла', bpm: 104, bar: 2, up: 0, n: [76,.5,76,.5,76,.5,76,.5, 74,1,72,.5,72,.5, 71,1,69,1, 76,.5,76,.5,79,.5,76,.5, 74,.5,74,.5,72,.5,72,.5, 71,1,69,1], b: [45,2, 45,2, 40,1,45,1, 45,2, 45,2, 40,1,45,1] }
    ];
    function quizMelDur(m) { var b = 0, i; for (i = 1; i < m.n.length; i += 2) b += m.n[i]; return b * 60 / m.bpm; }
    /** Сколько мелодий в игре из n вопросов: меньше 6 — ни одной, до 14 — 2, 15 и больше — 3. */
    function quizMelN(n) { return n < 6 ? 0 : n < 15 ? 2 : 3; }
    /** Места k мелодий в игре из n вопросов: поровну ±1 (ревью: семья не выучит «всегда 4-й и 7-й»), никогда не первый и не
     *  последний (последний — ×2) и не рядом друг с другом. rnd(3) — 0..2 (сдвиг −1..+1); по умолчанию quizRnd. */
    function quizMelPos(n, k, rnd) {
        var b = [], o, i, r, ok;
        rnd = rnd || quizRnd;
        for (i = 1; i <= k; i++) b.push(Math.round(i * (n - 1) / (k + 1)));
        for (r = 0; r < 20; r++) {
            o = []; ok = true;
            for (i = 0; i < k; i++) { o.push(b[i] + rnd(3) - 1); if (o[i] < 1 || o[i] > n - 2 || (i && o[i] - o[i - 1] < 2)) ok = false; }
            if (ok) return o;
        }
        for (o = [], i = 0; i < k; i++) o.push(1 + 2 * i);             // не вышло (игра из 6: «поровну» — рядом) — 2-й, 4-й, 6-й
        return o;
    }
    /** Вопрос-мелодия m: ответы — название и 3 других из таблицы (перемешает ask, как у всех); id «mel-…» в bs_quiz_seen не пишем. */
    function quizMelQ(m) {
        var o = [], i;
        for (i = 0; i < QZ_MEL.length; i++) if (QZ_MEL[i] !== m) o.push(QZ_MEL[i].t);
        return { id: 'mel-' + m.id, l: 'ru', set: 'mel', d: 1, q: QZ_MEL_Q, a: [m.t].concat(quizMix(o).slice(0, 3)), c: 0, mel: m };
    }
    /** Вопросы игры с мелодиями на местах quizMelPos; on — звук есть. Мотив за игру не повторяется. */
    function quizMelQs(qs, on) {
        var k = on ? Math.min(quizMelN(qs.length), QZ_MEL.length) : 0, pos = quizMelPos(qs.length, k), pool = quizMix(QZ_MEL.slice(0)), out = qs.slice(0), i;
        for (i = 0; i < k; i++) out[pos[i]] = quizMelQ(pool[i]);
        return out;
    }
    /* --- «Задание Деда Мороза» (владелец 2026-12-31: «Надо еще в викторину добавить идеи для гостей») ---
     * Между вопросами — игра для гостей: в игре из 10 вопросов перед 4-м и 8-м (QZ_TASK_AT; не на таблице и не перед последним ×2)
     * рулетка с именами (~2 с, тиканье) выбирает гостя, Дед Мороз голосом даёт ему весёлое задание («Тимур, прочитай Деду Морозу
     * стишок!»). Кому — тихо по очереди: у кого меньше заданий и пропусков за вечер; первое задание игры — ребёнку («Ребёнок» на
     * телефоне; первое детское задание вечера — стишок, раз за вечер); потом у кого меньше очков (вслух не говорим). При 1–4
     * телефонах 2-е задание — для всех («Дорогие гости!», и для гостей без телефона). ОК — справился: ему +500, всем — по +200: очки
     * за смелость, без оценки (отказ тоже считается); вправо — другое задание, влево — другой гость (ушёл на кухню, играет из другого
     * дома, стесняется — пропуск, в следующий раз он не первый); голос — задание, на котором ведущий остановился; «Назад» — пауза;
     * само кончается через 90 с. Телефоны в это время видят таблицу (фаза board: quiz.html и служба не меняются). Тексты свои:
     * повелительное наклонение, без рода, сидя или на месте за 30–60 с, без реквизита и «взрослого»; в каждом списке треть —
     * пожелания и комплименты для стеснительных; «изобрази» — загаданное в уме, слово на ТВ не показываем.
     * Строка лобби «Задания гостям» (localStorage bs_quiz_task): «Выкл» — 'false', «Рулетка» — '1' или пусто (по умолчанию, как было),
     * «Мандарин» — 'mand' («Горячий мандарин» вместо рулетки, ниже: QZ_MAND). */
    var QZ_TASK = 'bs_quiz_task', QZ_TASK_AT = [3, 7, 12, 17], QZ_TASK_PTS = 500, QZ_TASK_ALL = 200, QZ_TASK_MAX = 90000, QZ_TASK_GUARD = 1500, QZ_TASK_BEAT = 30000;
    // ревью 2026-12-31: голос нового задания — через 0,6 с после последнего «вправо/влево» (бесплатный ключ Gemini даёт мало запросов
    // в минуту); «+500 очков за смелость!» — не меньше 3,5 с и без голоса; после конца задания ОК 1,2 с не принимается (дребезг пульта)
    var QZ_TASK_SAY_MS = 600, QZ_TASK_SHOW = 3500, QZ_TASK_DONE_GUARD = 1200;
    var QZ_TASK_WHO_ALL = 'Дорогие гости!';   // задание для всех — на экране вместо имени и в голосе одно обращение (правило 15)
    var QZ_POEM = 'bs_quiz_poem';             // вечер, когда стишок уже был: 'ГГГГ-ММ-ДД' (вечер кончается в 6 утра)
    var QZ_SPIN = [70, 70, 80, 90, 100, 120, 140, 170, 210, 260, 330, 420];   // шаги рулетки, мс: ~2 с, всё медленнее
    var QZ_SAY_DONE_ALL = 'Все молодцы! Дед Мороз дарит всем по двести очков!';
    var QZ_TASKS = {
        kid: ['Прочитай Деду Морозу стишок!',
            'Покажи, как зайчик прыгает по сугробам!',
            'Покажи, как пингвин ходит по скользкому льду!',
            'Покажи, как медведь просыпается после зимней спячки!',
            'Покажи, как котёнок играет с ёлочной игрушкой!',
            'Изобрази снеговика, который тает на солнышке!',
            'Изобрази без слов любое животное — пусть все угадают!',
            'Посмейся, как Дед Мороз: ого-го-го!',
            'Спой любую зимнюю песенку — хотя бы чуть-чуть!',
            'Похлопай в ладоши столько раз, сколько тебе лет!',
            'Сделай самую смешную рожицу и замри на три секунды!',
            'Назови подарок, о котором мечтаешь больше всего!',
            'Пожелай чего-нибудь доброго тому, кто сидит рядом!',
            'Пожелай Деду Морозу доброго пути — ему ещё всем подарки развозить!',
            'Подари всем свою самую широкую улыбку!',
            'Похвали чей-нибудь праздничный наряд!',
            'Помаши всем рукой и пожелай счастья в новом году!'],
        adult: ['Пожелай тому, кто сидит рядом, всего самого доброго в новом году!',
            'Сделай комплимент каждому, кто сидит рядом!',
            'Поблагодари кого-нибудь в этой комнате и объясни, за что!',
            'Поделись мечтой, которая обязательно сбудется в новом году!',
            'Пожелай всем чего-нибудь в рифму — хотя бы две строчки!',
            'Поздравь всех на любом языке, кроме русского!',
            'Поздравь всех с праздником голосом робота!',
            'Поздравь всех с Новым годом, как диктор в новостях!',
            'Вспомни вслух, какой новогодний подарок в детстве был самым любимым!',
            'Вспомни вслух, какой костюм у тебя был на детском утреннике!',
            'Вспомни вслух, какие игрушки висели на ёлке в твоём детстве!',
            'Изобрази без слов любую профессию — пусть все угадают!',
            'Изобрази без слов любого сказочного героя — пусть все угадают!',
            'Назови пять новогодних фильмов за пятнадцать секунд!',
            'Загадай всем зимнюю загадку!',
            'Покажи без слов, как ты утром находишь подарок под ёлкой!',
            'Покажи без слов, как ты готовишь оливье!'],
        all: ['Крикните хором «С Новым годом!» на счёт три!',
            'Замрите, как ледяные фигуры, и не шевелитесь пять секунд!',
            'Похлопайте в ладоши так громко, чтобы услышал Дед Мороз!',
            'Пусть кто-нибудь из старших вспомнит, чем украшали ёлку в его детстве!',
            'Пусть самый младший загадает желание, а все дружно крикнут: «Сбудется!»',
            'Покажите все вместе, как падают снежинки!',
            'Изобразите хором зимнюю вьюгу: у-у-у!',
            'Пусть каждый по очереди скажет соседу одно доброе слово!',
            'Улыбнитесь друг другу и пожелайте здоровья в новом году!',
            'Пусть тот, кто сидит ближе всего к телевизору, пожелает всем счастья!',
            'Нарисуйте пальцем в воздухе цифры нового года!']
    };
    function quizTaskOn() { return lsGet(QZ_TASK) !== 'false'; }
    /** Вид перерыва гостям: 'off' — выкл, 'mand' — «Горячий мандарин», иначе 'roul' — рулетка (пусто и '1' — как было всегда). */
    function quizTaskMode() { var v = lsGet(QZ_TASK); return v === 'false' ? 'off' : v === QZ_MAND ? 'mand' : 'roul'; }
    /** Строка лобби: следующее значение по кругу Выкл → Рулетка → Мандарин (d > 0) или обратно (d < 0); прочее — как рулетка. */
    function quizTaskNext(v, d) { var l = ['false', '1', QZ_MAND], i = v === 'false' ? 0 : v === QZ_MAND ? 2 : 1; return l[(i + (d < 0 ? 2 : 1)) % 3]; }
    /** Задание — перед вопросом номер i (с 0) игры из n: в игре из 10 — перед 4-м и 8-м; не на таблице (i % 5 = 0) и не перед последним (×2). */
    function quizTaskAt(i, n) { return QZ_TASK_AT.indexOf(i) >= 0 && i % 5 !== 0 && i < n - 1; }
    /** k-е задание игры (с 0) при n игроках — для всех: 2-е при 1–4 телефонах; при 5–8 — каждому своё (выйдет больше людей). */
    function quizTaskGroup(k, n) { return k === 1 && n <= 4; }
    /** Кому задание: из не исключённых (ex) — у кого меньше ходов за вечер: заданий (p.tk) и пропусков (p.sk — «влево — другой
     *  игрок»: пропущенного не зовут первым и в следующий раз, ревью spec-2); из них — кого реже пропускали; первое задание игры
     *  (first) — ребёнку, если такие есть среди них; дальше — у кого меньше очков (тихо подтягиваем отстающего); равные — rnd(n),
     *  по умолчанию quizRnd. pid или ''. */
    function quizTaskWho(pl, first, ex, rnd) {
        var c = [], m = Infinity, i, k, hod = function (p) { return (p.tk || 0) + (p.sk || 0); };
        ex = ex || []; rnd = rnd || quizRnd;
        for (i = 0; i < pl.length; i++) if (pl[i] && ex.indexOf(pl[i].pid) < 0) { c.push(pl[i]); m = Math.min(m, hod(pl[i])); }
        c = c.filter(function (p) { return hod(p) === m; });
        m = Infinity; for (i = 0; i < c.length; i++) m = Math.min(m, c[i].sk || 0);
        c = c.filter(function (p) { return (p.sk || 0) === m; });
        if (first) { k = c.filter(function (p) { return !!p.kid; }); if (k.length) c = k; }
        m = Infinity; for (i = 0; i < c.length; i++) m = Math.min(m, +c[i].s || 0);
        c = c.filter(function (p) { return (+p.s || 0) === m; });
        if (!c.length) return '';
        k = c.length > 1 ? rnd(c.length) | 0 : 0;
        return c[k >= 0 && k < c.length ? k : 0].pid;
    }
    /** Номер текста из list — случайный из ещё не бывших за вечер (used — {номер: 1}). Выбор не отмечает: отмечает показ (taskSeen),
     *  иначе задание, которое так и не показали (куранты, «Закончить»), сгорало бы (ревью logic-3). kid — детский список: стишок (0)
     *  случайно не выпадает, он раз за вечер (quizPoemDue); avoid — номер, что сейчас на экране («вправо» — не то же). Все были —
     *  память этого списка с нуля (стишок она не возвращает). */
    function quizTaskText(list, used, rnd, kid, avoid) {
        var free = [], i, k, n0 = kid ? 1 : 0;
        rnd = rnd || quizRnd;
        for (i = n0; i < list.length; i++) if (!used[i] && i !== avoid) free.push(i);
        if (!free.length) { for (k in used) if (used.hasOwnProperty(k)) delete used[k]; for (i = n0; i < list.length; i++) if (i !== avoid) free.push(i); }
        if (!free.length) return avoid >= n0 ? avoid : n0;                  // в списке один текст
        k = rnd(free.length) | 0;
        return free[k >= 0 && k < free.length ? k : 0];
    }
    /** Вечер по часам ТВ — дата 'ГГГГ-ММ-ДД'; до 6 утра — вчерашняя (праздник после полуночи — тот же вечер). */
    function quizEvening(ms) { var d = new Date(ms - 21600000), z = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); }
    /** Стишок — первому детскому заданию вечера, один раз (ревью spec-1, ui-3): память в localStorage — вторая игра того же вечера и
     *  новое открытие экрана его не повторяют, следующий вечер — снова. */
    function quizPoemDue(ms) { return lsGet(QZ_POEM) !== quizEvening(ms); }
    function quizPoemSeen(ms) { lsSet(QZ_POEM, quizEvening(ms)); }
    /** Задание голосом: «Тимур, прочитай Деду Морозу стишок!»; без падежей — по цвету («Фиолетовый игрок, покажи…»): имя с телефона
     *  в речь не идёт, как в quizPhrase. p = null — для всех: «Дорогие гости! …» — то же обращение, что на экране; не «Задание для
     *  всех!»: следом за «Задание от Деда Мороза!» слово звучало дважды подряд (ревью spec-3, правило 15). */
    function quizTaskSay(p, text) {
        var who;
        if (!p) return QZ_TASK_WHO_ALL + ' ' + text;
        who = quizCasesOk(p.cs) ? p.cs.им : (QZ_CNAME[p.c] || 'новый') + ' игрок';
        return who.charAt(0).toUpperCase() + who.slice(1) + ', ' + text.charAt(0).toLowerCase() + text.slice(1);
    }
    /** Аплодисменты: «Аплодисменты Тимуру! Дед Мороз дарит пятьсот очков!»; без падежей — без имени; p = null — всем, по двести. */
    function quizTaskDoneSay(p) { return p ? 'Аплодисменты' + (quizCasesOk(p.cs) ? ' ' + p.cs.дат : '') + '! Дед Мороз дарит пятьсот очков!' : QZ_SAY_DONE_ALL; }
    function quizTaskHi() { return quizHo('Задание от Деда Мороза!'); }
    /* --- «Горячий мандарин» (владелец 2026-12-31: «Нужно больше идей для игр кроме викторины — что ещё для гостей») ---
     * Второй вид перерыва гостям, вместо рулетки (строка лобби «Задания гостям» → «Мандарин», bs_quiz_task = 'mand'); те же места
     * в игре (QZ_TASK_AT). Вступление → гости передают по кругу мандарин (или что угодно), пока играет весёлый мотив из QZ_MEL (по
     * кругу, 6–20 с наугад, без отсчёта) → мотив обрывается — «Стоп! У кого мандарин?» → задание тому, у кого он в руках: влево —
     * малышу, вправо — взрослому, вниз (и вверх) и ОК — для всех (20 с без нажатий — для всех). В задании те же стрелки: влево —
     * малышу, вправо — взрослому, вниз — для всех, та же стрелка ещё раз — другое задание того же вида (ревью U:gap1, B:gap1, B:gap2).
     * Кто держит мандарин, ТВ не знает: ОК — всем по +200. Тексты — те же списки и та же память вечера, что у рулетки; стишок засчитан
     * за вечер только по ОК (ревью B2, B5: автоповтор «влево» и проба днём его не тратят). Фоновая музыка весь перерыв молчит; без звука —
     * тот же ход: «Передавайте мандарин!» с анимацией и «Стоп!» по часам ТВ крупно, со вспышкой. Телефоны видят таблицу. */
    var QZ_MAND = 'mand', QZ_MAND_MIN = 6000, QZ_MAND_MAX = 20000, QZ_MAND_STOP = 20000, QZ_MAND_GUARD = 1000;
    // вступление: прочитать — не меньше 3 с; голос держит музыку не дольше 4 с от начала (вступление игру не держит). Первый перерыв
    // игры — с правилом гостям (ревью U:gap3, U:gap2): прочесть его и взять мандарин — не меньше 7 с, голос держит не дольше 12 с
    var QZ_MAND_READ = 3000, QZ_MAND_INTRO = 4000, QZ_MAND_READ1 = 7000, QZ_MAND_INTRO1 = 12000;
    var QZ_MAND_TUNES = ['merry', 'elka', 'oda'];   // весёлые и бодрые («Щедрик» и «Берёза» — минор, «Танненбаум» — медленный)
    var QZ_SAY_MSTOP = 'Стоп! У кого мандарин?', QZ_MAND_WHO = 'У кого мандарин —';
    var QZ_SAY_MRULE = 'Музыка стихнет — у кого мандарин, тому и задание!';
    // ведущий говорит поверх мотива (вступление длиннее 4 с) — мотив тише, договорил — снова громко (ревью B:gap4, U:gap4, T:gap1)
    var QZ_MAND_DUCK = 0.3;
    /** Сколько играет мотив, мс: 6–20 с наугад (rnd(n) — 0..n−1, по умолчанию quizRnd). */
    function quizMandMs(rnd) { return QZ_MAND_MIN + ((rnd || quizRnd)(QZ_MAND_MAX - QZ_MAND_MIN + 1) | 0); }
    /** Фраза задания: малышу и взрослому — «У кого мандарин — прочитай…» (кто держит, ТВ не знает), для всех — «Дорогие гости! …». */
    function quizMandSay(kind, text) { return kind === 'all' ? QZ_TASK_WHO_ALL + ' ' + text : QZ_MAND_WHO + ' ' + text.charAt(0).toLowerCase() + text.slice(1); }
    function quizMandHi() { return quizHo('Горячий мандарин! Передавайте мандарин по кругу!'); }
    /** Мотив перерыва: весёлый из QZ_MAND_TUNES, кроме мелодий-вопросов этой игры (был бы подсказкой или повтором); заняты все —
     *  любой свободный; свободных нет — любой. qs — вопросы игры (у вопросов-мелодий — mel). */
    function quizMandTune(qs, rnd) {
        var used = {}, a = [], b = [], i, m;
        rnd = rnd || quizRnd;
        for (i = 0; qs && i < qs.length; i++) if (qs[i] && qs[i].mel) used[qs[i].mel.id] = 1;
        for (i = 0; i < QZ_MEL.length; i++) { m = QZ_MEL[i]; if (!used[m.id]) (QZ_MAND_TUNES.indexOf(m.id) >= 0 ? a : b).push(m); }
        if (!a.length) a = b.length ? b : QZ_MEL;
        return a[rnd(a.length) | 0] || a[0];
    }
    /** Мотив m по кругу не короче sec секунд; своё имя «mand-…» (журнал не путает его с вопросом). Последний повтор — мотив целиком;
     *  в повторах до него (ревью U2, T5) последняя нота мелодии и баса короче на затакт: следующий повтор начинается затактом, такт —
     *  целый (без спотыкания), а долгая последняя нота мелодии — ударами не длиннее доли того же звука: колокольчик гаснет за долю, и
     *  тишины «как на стоп» между повторами нет. Последние ноты не длиннее затакта (так в таблице не бывает) — повторы целиком. */
    function quizMelLoop(m, sec) {
        var up = m.up || 0, n = m.n, b = m.b, d = quizMelDur(m), sp = 60 / m.bpm, ln = n[n.length - 1], lb = b ? b[b.length - 1] : Infinity;
        var cut = ln > up && lb > up, d1 = cut ? d - up * sp : d, k = d >= sec ? 0 : Math.ceil((sec - d) / d1), o = { id: 'mand-' + m.id, t: m.t, bpm: m.bpm, bar: m.bar, up: m.up, n: [] }, rep = n, repB = b, i, r;
        if (cut) {
            rep = n.slice(0, -1); r = ln - up;
            while (r > 1e-9) { if (rep.length % 2 === 0) rep.push(n[n.length - 2]); rep.push(Math.min(1, r)); r -= Math.min(1, r); }   // ноты [MIDI, доли, …]: удар — тот же MIDI
            if (b) { repB = b.slice(0); repB[repB.length - 1] = lb - up; }
        }
        if (b) o.b = [];
        for (i = 0; i < k; i++) { o.n = o.n.concat(rep); if (b) o.b = o.b.concat(repB); }
        o.n = o.n.concat(n); if (b) o.b = o.b.concat(b);
        return o;
    }
    /** Мотив перерыва на ms миллисекунд (с запасом в секунду — обрывает его quizMelStop по часам игры). 0 — звука нет. Ведущий ещё
     *  говорит — мотив сразу тише (quizMusicLevel держит его тише, пока ведущий говорит). */
    function quizMandPlay(m, ms) {
        var o, d, T;
        if (!m) return 0;
        o = quizMelLoop(m, ms / 1000 + 1);
        d = quizMelPlay(o);
        T = QA && QA.tg;
        if (d > 0 && T && T.m === o) { T.duck = true; try { T.g.gain.value = quizTalk() ? QT_VOL * QZ_MAND_DUCK : QT_VOL; } catch (e) {} quizMusicLevel(); }
        return d;
    }
    /** Мотив «Горячего мандарина» звучит сейчас (не доиграл, не оборван, звук не уснул — quizMelTick его уже снял бы). */
    function quizMandOn() { var A = QA; return !!(A && A.tg && A.tg.duck); }
    /** Фоновая музыка — в тишину на весь «Горячий мандарин» (мотив и «Стоп!» — без неё) или обратно (снимает clearAll). */
    function quizQuiet(on) { var Z = qz(); if (!!Z.quiet === !!on) return; Z.quiet = !!on; quizMusicLevel(); }
    /** Звук экрана: один AudioContext на открытый экран — создаётся по надобности, закрывается с экраном (quizMusicOff). */
    function quizAc() {
        var AC = window.AudioContext || window.webkitAudioContext, c, d, i, A;
        if (qz().paused) return null;                                          // экран закрыт другой активностью — тишина (ревью P3)
        if (QA) { try { if (QA.c.state === 'suspended' && QA.c.resume) QA.c.resume(); } catch (e) {} return QA; }
        if (!AC || lsGet('bs_quiz_music') === 'false') return null;
        try {
            c = new AC();
            // mu — вся фоновая музыка (мелодия и бас с бубенцами): звучит мотив вопроса — 0; tg — шина этого мотива
            A = { c: c, out: c.createGain(), mu: c.createGain(), mel: c.createGain(), bed: c.createGain(), sfx: c.createGain(), hp: c.createBiquadFilter(), hps: c.createBiquadFilter(),
                nz: c.createBuffer(1, Math.round(c.sampleRate * 0.08), c.sampleRate), on: false, tick: false, t0: 0, mi: 0, mb: 0, ge: 0, tm: 0, tg: null };
            A.out.connect(c.destination); A.mu.connect(A.out); A.mel.connect(A.mu); A.bed.connect(A.mu); A.sfx.connect(A.out);
            A.mu.gain.value = 1; A.mel.gain.value = 0; A.bed.gain.value = 0; A.sfx.gain.value = QS_VOL;
            A.hp.type = A.hps.type = 'highpass'; A.hp.frequency.value = A.hps.frequency.value = 7000;   // бубенцы: шум выше 7 кГц
            A.hp.connect(A.bed); A.hps.connect(A.sfx);
            d = A.nz.getChannelData(0); for (i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        } catch (e) { try { if (c && c.close) c.close(); } catch (x) {} return null; }
        return (QA = A);
    }
    function quizTone(A, t, f, type, peak, dur, bus) {
        var o = A.c.createOscillator(), g = A.c.createGain();
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.03);
        return o;
    }
    function quizJingle(A, t, v, hp) {
        var s = A.c.createBufferSource(), g = A.c.createGain();
        s.buffer = A.nz;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        s.connect(g); g.connect(hp); s.start(t); s.stop(t + 0.08);
    }
    function quizMusicOn() {
        var A = quizAc();
        if (!A || A.on) return;
        A.on = true; A.tick = false; A.t0 = A.c.currentTime + 0.2; A.mi = 0; A.mb = 0; A.ge = 0;
        quizMusicLevel();
        quizMusicTick();
    }
    /** Ноты — на 2,5 с вперёд по часам звука, раз в 0,4 с: заминка кадра на ТВ не сбивает ритм. */
    function quizMusicTick() {
        var A = QA, c, now, end, t, m, d, k, r, late;
        if (!A || !A.on) return;
        clearTimeout(A.tm);
        try {
            c = A.c; now = c.currentTime; end = now + 2.5;
            late = now - (A.t0 + Math.min(A.mb, A.ge / 2) * QM_BEAT);
            if (late > 0.2) A.t0 += Math.ceil(late / QM_BEAT) * QM_BEAT;   // ТВ не успевал (вкладка спала) — дальше в такт, без пачки нот разом
            while ((t = A.t0 + A.mb * QM_BEAT) < end) {
                m = QM_MEL[A.mi]; d = QM_MEL[A.mi + 1];
                quizTone(A, t, quizHz(m + 12), 'sine', 0.6, Math.min(1.1, d * QM_BEAT + 0.35), A.mel);   // колокольчик: тон + обертон
                quizTone(A, t, quizHz(m + 24), 'sine', 0.12, 0.3, A.mel);
                A.mb += d; A.mi = (A.mi + 2) % QM_MEL.length;
            }
            while ((t = A.t0 + A.ge * QM_BEAT / 2) < end) {
                k = A.ge % 128; r = QM_BAR[k >> 3];
                if (!(k & 1)) quizTone(A, t, quizHz((k >> 1) & 1 ? r + 7 : r), 'triangle', 0.5, 0.2, A.bed);   // бас на долю: тоника — квинта
                quizJingle(A, t, k & 1 ? 0.25 : 0.5, A.hp);                       // бубенцы восьмыми
                A.ge++;
            }
        } catch (x) { A.on = false; return; }
        A.tm = setTimeout(quizMusicTick, 400);
    }
    /** Ведущий говорит, скоро скажет или пауза между фразами — музыка не подскакивает. */
    function quizTalk() { var Z = qz(); return !!Z.audio || quizBusy() || Date.now() < (Z.gapUntil || 0); }
    /** Громкость музыки: говорит ведущий — мелодия молчит, бас и бубенцы тише; тиканье (последние 5 с) — почти тишина;
     *  «Горячий мандарин» (Z.quiet) — тишина, а его мотив под голосом ведущего — тише (QZ_MAND_DUCK). */
    function quizMusicLevel() {
        var A = QA, v, mel, bed, t, Z = qz();
        if (!A) return;
        v = quizTalk();
        mel = A.on && !v && !A.tick && !Z.quiet ? QM_VOL : 0;
        bed = !A.on || Z.quiet ? 0 : A.tick ? QM_VOL * 0.2 : v ? QM_VOL * 0.35 : QM_VOL;
        try {
            t = A.c.currentTime; A.mel.gain.setTargetAtTime(mel, t, mel ? 0.4 : 0.05); A.bed.gain.setTargetAtTime(bed, t, 0.15);
            if (A.tg && A.tg.duck) A.tg.g.gain.setTargetAtTime(v ? QT_VOL * QZ_MAND_DUCK : QT_VOL, t, 0.12);
        } catch (e) {}
    }
    /** Музыку — стоп (звуки игры остаются): игра кончилась, вернулись к игрокам. */
    function quizMusicStop() { quizMelStop(); var A = QA; if (!A || !A.on) return; A.on = false; A.tick = false; clearTimeout(A.tm); quizMusicLevel(); }
    /** Вопросы игры с мелодиями — только со звуком: музыка не выключена (bs_quiz_music) и Web Audio работает. */
    function quizMelMix(qs) { return quizMelQs(qs, !!quizAc()); }
    /** Фоновую музыку — в тишину (сразу) или обратно (за 0,5 с). */
    function quizMute(A, on) { var p = A.mu.gain, t = A.c.currentTime; try { p.cancelScheduledValues(t); p.setValueAtTime(on ? 0 : 0.0001, t); if (!on) p.linearRampToValueAtTime(1, t + 0.5); } catch (e) {} }
    /** Мотив вопроса-мелодии: своя шина tg → out (мимо mu: фон в это время 0). Ноты — по мере игры (quizMelTick). Длина в
     *  секундах; 0 — звука нет. */
    function quizMelPlay(m) {
        var A = quizAc(), g, T;
        if (!A || !m) return 0;
        quizMelStop();
        try { g = A.c.createGain(); g.gain.value = QT_VOL; g.connect(A.out); } catch (e) { return 0; }
        T = A.tg = { g: g, m: m, sp: 60 / m.bpm, t0: A.c.currentTime + 0.12, end: 0, ni: 0, nb: 0, bi: 0, bb: 0, osc: [], tm: 0, k: 0 };
        T.end = T.t0 + quizMelDur(m);
        quizMute(A, true);
        quizMelTick(A, T);
        if (A.tg !== T) return 0;                                  // не вышло заказать ноты — звука нет
        quizTrace('mel', m.id);
        return quizMelDur(m);
    }
    /** Ноты мотива — на 2,5 с вперёд по часам звука, раз в 0,4 с, как фоновая музыка (ревью: всё разом — долгий кадр на слабом ТВ
     *  в момент открытия ответов). Звук приостановлен (ТВ его усыпил) — мотив стоп: позже поверх фоновой музыки он не заиграет.
     *  Доиграл — шину и источники прочь, фон обратно. */
    function quizMelTick(A, T) {
        var c = A.c, m = T.m, now, end, t, d, sh;
        if (QA !== A || A.tg !== T) return;
        try {
            now = c.currentTime;
            if (T.k++ && c.state && c.state !== 'running') return quizMelEnd(A, T, true);
            if (T.ni >= m.n.length && (!m.b || T.bi >= m.b.length) && now >= T.end + 0.25) return quizMelEnd(A, T, false);
            t = Infinity;                                          // ближняя незаказанная нота — только у голосов, где ноты ещё есть (без баса — по мелодии)
            if (T.ni < m.n.length) t = T.t0 + T.nb * T.sp;
            if (m.b && T.bi < m.b.length) t = Math.min(t, T.t0 + T.bb * T.sp);
            if (t < now - 0.05) { sh = now + 0.05 - t; T.t0 += sh; T.end += sh; }   // ТВ не успевал — дальше в такт, без пачки нот разом
            end = now + 2.5;
            for (; T.ni < m.n.length && (t = T.t0 + T.nb * T.sp) < end; T.ni += 2) {
                d = m.n[T.ni + 1] * T.sp;
                T.osc.push(quizTone(A, t, quizHz(m.n[T.ni]), 'triangle', 0.55, Math.min(1.6, d + 0.1), T.g), quizTone(A, t, quizHz(m.n[T.ni] + 12), 'sine', 0.12, Math.min(0.5, d), T.g));
                T.nb += m.n[T.ni + 1];
            }
            for (; m.b && T.bi < m.b.length && (t = T.t0 + T.bb * T.sp) < end; T.bi += 2) {
                d = m.b[T.bi + 1] * T.sp;
                T.osc.push(quizTone(A, t, quizHz(m.b[T.bi]), 'triangle', 0.32, Math.min(1.8, d), T.g));
                T.bb += m.b[T.bi + 1];
            }
        } catch (x) { return quizMelEnd(A, T, true); }
        T.tm = setTimeout(function () { quizMelTick(A, T); }, 400);
    }
    /** Мотив кончился. cut — оборвать (пауза, «Назад», выход, ответ): шина гаснет (setTarget 0, ~15 мс), источники — stop после
     *  угасания (без щелчка; ещё не начавшиеся так и не начнутся) и через 0,1 с отключены вместе с шиной (не копятся от игры к игре).
     *  Доиграл сам — источники уже молчат: сразу отключить. Фоновая музыка — обратно. */
    function quizMelEnd(A, T, cut) {
        var l = T.osc, t = 0, i;
        if (A.tg === T) A.tg = null;
        clearTimeout(T.tm);
        try {
            t = A.c.currentTime;
            if (cut) { T.g.gain.cancelScheduledValues(t); T.g.gain.setTargetAtTime(0, t, 0.015); for (i = 0; i < l.length; i++) { try { l[i].stop(t + 0.08); } catch (e) {} } }
        } catch (e) {}
        quizMute(A, false);
        setTimeout(function () { for (var i = 0; i < l.length; i++) { try { l[i].disconnect(); } catch (e) {} } try { T.g.disconnect(); } catch (e) {} T.osc = []; }, cut ? 100 : 0);
        quizTrace(cut ? 'melStop' : 'melEnd', T.m.id);
    }
    /** Мотив — стоп сразу (пауза, «Назад», выход, ОК «дальше»); фоновая музыка возвращается. */
    function quizMelStop() { var A = QA; if (A && A.tg) quizMelEnd(A, A.tg, true); }
    /** Мотив m звучит сейчас: шина его, не доиграл, не оборван (звук уснул, сбой — quizMelTick его уже снял). */
    function quizMelOn(m) { var A = QA; return !!(m && A && A.tg && A.tg.m === m); }
    /** Все ответили — сколько ещё ждать с показом ответа, мс (0 — не ждать: как раньше, через 0,4 с). Вопрос-мелодия (владелец
     *  2026-12-30: «На 8.8 нет мелодии» — быстрые ответы показывали ответ и обрывали мотив): мотив ещё не начался (ведущий
     *  договаривает) — проверить через 0,25 с, не дольше ожидания ведущего + длины мотива + 1 с от открытия; начался — пока он
     *  правда звучит (quizMelOn, раз в 0,25 с: доиграл, оборван, звук уснул — сразу). Всё — не позже конца времени (endMax);
     *  звука нет (melNo: quizMelPlay вернул 0, пауза активности) — не ждать. c — вопрос {mel, openL, endMax, melAt, melNo}. */
    function quizMelHold(c, now) {
        var lim;
        if (!c || !c.mel || c.melNo) return 0;
        lim = c.endMax || Infinity;
        if (!c.melAt) lim = Math.min(lim, (c.openL || now) + QZ_MEL_WAIT + Math.round(quizMelDur(c.mel) * 1000) + 1000);
        else if (!quizMelOn(c.mel)) return 0;
        return now < lim ? Math.min(250, lim - now) : 0;
    }
    function quizTickMode(on) { if (QA && QA.tick !== !!on) { QA.tick = !!on; quizMusicLevel(); } }
    /** Звук игры: new — новый вопрос, tick — секунда (hi — последние три), end — время вышло, ok — правильный ответ,
     *  win — фанфары, join — вход игрока. Короткие и тише голоса. */
    function quizSfx(kind, hi) {
        var A = quizAc(), t, s, i, n;
        if (!A) return;
        try {
            t = A.c.currentTime + 0.02; s = A.sfx;
            if (kind === 'new') { n = [84, 88, 91, 96]; for (i = 0; i < 4; i++) quizTone(A, t + i * 0.06, quizHz(n[i]), 'sine', 0.45, 0.35, s); }
            else if (kind === 'tick') quizTone(A, t, hi ? 1760 : 1320, 'square', 0.16, 0.05, s);
            else if (kind === 'end') { quizTone(A, t, quizHz(67), 'triangle', 0.6, 0.25, s); quizTone(A, t + 0.22, quizHz(60), 'triangle', 0.6, 0.5, s); }
            else if (kind === 'ok') { n = [84, 88, 91]; for (i = 0; i < 3; i++) quizTone(A, t + i * 0.08, quizHz(n[i]), 'sine', 0.5, 0.6, s); }
            else if (kind === 'win') {
                n = [67, 72, 76, 79];
                for (i = 0; i < 4; i++) { quizTone(A, t + i * 0.16, quizHz(n[i]), 'triangle', 0.5, i === 3 ? 1.2 : 0.2, s); quizTone(A, t + i * 0.16, quizHz(n[i] + 12), 'sine', 0.3, i === 3 ? 1.2 : 0.2, s); }
                for (i = 0; i < 10; i++) quizJingle(A, t + 0.64 + i * 0.06, 0.6, A.hps);
            }
            else if (kind === 'join') { t = Math.max(t, (A.jt || 0) + 0.12); A.jt = t; quizTone(A, t, quizHz(88), 'sine', 0.45, 0.5, s); }   // несколько входов разом — по очереди, не в одну громкую ноту
        } catch (e) {}
    }
    function quizMusicOff() { var A = QA; QA = null; if (!A) return; A.on = false; if (A.tg) clearTimeout(A.tg.tm); A.tg = null; clearTimeout(A.tm); try { if (A.c.close) A.c.close(); } catch (e) {} }
    function quizTtsDone(e) {
        var Z = qz(), w = e.wait, i, n;
        if (e.fly) { e.fly = false; Z.fly = Math.max(0, Z.fly - 1); }
        if (e.st === 'bad') e.badAt = Date.now();
        e.wait = []; for (i = 0; i < w.length; i++) w[i]();
        if (!Z.tqT) quizTqKick();                                          // модели на паузе — очередь «впрок» ждёт свой таймер
    }
    /** Следующая фраза «впрок» — когда нет других запросов. */
    function quizTqKick() {
        var Z = qz(), n;
        Z.tqT = 0;
        while (!Z.fly && Z.tq.length) { n = Z.tq.shift(); n.lowQ = false; if (!n.dropped && n.st === 'load' && Z.tts[n.text] === n) { quizTtsGo(n); break; } }
    }
    /** Сказать. after = false — вместо ждущих (ещё не начатых) фраз: они устарели; звучащая ДОГОВАРИВАЕТСЯ (владелец 2026-12-30:
     *  «сразу, не заканчивая, перебивает — нужна пауза 1–2 секунды»); after = true — в очередь за звучащей и ждущими.
     *  Между фразами — пауза QZ_GAP. Обрывает только quizHush (пауза, выход). Запросов, которые потом выбросят, нет. */
    function quizSay(text, after) {
        var Z = qz(), e;
        if (Z.paused) return;                                      // экран закрыт другой активностью — ведущий молчит
        e = quizTtsPre(text);
        if (!e) return;
        if (!after) Z.queue = [];
        if (Z.queue.indexOf(e) < 0) Z.queue.push(e);
        Z.sayN++;
        quizPump();
    }
    function quizPump() {
        var Z = qz(), e = Z.queue[0], a, vol, pr, fin, wd, now = Date.now();
        while (e && (e.st === 'bad' || e.dropped)) { Z.queue.shift(); e = Z.queue[0]; }
        if (!e) { quizMusicLevel(); return; }
        if (Z.audio) return;                                          // звучит — следующая после конца: на полуслове не обрываем
        if ((Z.gapUntil || 0) - now > QZ_GAP) Z.gapUntil = now;          // часы ТВ отвели назад — пауза не растягивается
        if (now < (Z.gapUntil || 0)) { if (!Z.gapT) Z.gapT = setTimeout(function () { Z.gapT = 0; quizPump(); }, Z.gapUntil - now); return; }   // пауза между фразами
        if (e.st === 'load') { if (!e.pw) { e.pw = 1; e.wait.push(function () { e.pw = 0; quizPump(); }); } return; }
        Z.queue.shift();
        quizStop();
        try {
            a = Z.audio = new Audio(e.url); vol = parseInt(lsGet(QZ_VOL), 10);
            a.volume = (QZ_VOLS.indexOf(vol) >= 0 ? vol : 100) / 100;
            Z.playing = e;
            quizTrace('play', e.text);
            quizMusicLevel();
            // договорила — пауза QZ_GAP и следующая; stuck — «ended» так и не пришёл или играть не дали: глушим её сами и дальше
            fin = function (stuck) {
                if (Z.audio !== a) return;
                clearTimeout(Z.wdT); Z.wdT = 0;
                Z.audio = null; Z.playing = null; Z.quietAt = Date.now(); Z.gapUntil = Z.quietAt + QZ_GAP;
                if (stuck) { try { a.onended = a.onerror = a.onloadedmetadata = null; a.pause(); a.removeAttribute('src'); } catch (x) {} }
                quizTrace(stuck ? 'stuck' : 'end', e.text);
                if (!Z.queue.length) setTimeout(quizMusicLevel, QZ_GAP + 20);   // музыка поднимется после паузы, если ведущий молчит
                if (e.dropped) quizFree(e);
                quizPump();
            };
            a.onended = a.onerror = function () { fin(false); };
            // сторож: «ended» не пришёл. Звук ещё идёт (на слабом ТВ фраза началась поздно) — ждём ещё 2 с, обрываем только застрявшую
            wd = function () {
                var ct;
                if (Z.audio !== a) return;
                ct = +a.currentTime || 0;
                if (!a.paused && !a.ended && ct > (a.bsCt || 0) + 0.05 && (a.bsN = (a.bsN || 0) + 1) < 30) { a.bsCt = ct; Z.wdT = setTimeout(wd, 2000); return; }
                fin(true);
            };
            a.onloadedmetadata = function () { if (Z.audio === a && a.duration > 0 && a.duration < 120) { clearTimeout(Z.wdT); Z.wdT = setTimeout(wd, a.duration * 1000 + 3000); } };
            Z.wdT = setTimeout(wd, 30000);                                // длина ещё не известна — 30 с хватит любой фразе
            pr = a.play();
            if (pr && pr.then) pr.then(null, function () { fin(true); });   // автозапуск запрещён (браузер) — дальше, а не тишина навсегда
        } catch (x) { Z.audio = null; Z.playing = null; Z.gapUntil = Date.now() + QZ_GAP; quizMusicLevel(); if (Z.queue.length) quizPump(); }   // не вышло — следующая после паузы, очередь не стоит
    }
    /** Оборвать звучащее (очередь не трогает). */
    function quizStop() { var Z = qz(), a = Z.audio, e = Z.playing; Z.audio = null; Z.playing = null; clearTimeout(Z.wdT); Z.wdT = 0; if (a) { quizTrace('cut', e && e.text); try { a.pause(); a.onended = a.onerror = null; a.removeAttribute('src'); } catch (x) {} } if (e && e.dropped) quizFree(e); }
    /** Ведущий говорит или скажет: звучит или в очереди есть фраза (готовая или ещё озвучивается). */
    function quizBusy() { var Z = qz(), i; if (Z.audio) return true; for (i = 0; i < Z.queue.length; i++) if (!Z.queue[i].dropped && Z.queue[i].st !== 'bad') return true; return false; }
    /** Для проверок (browser-smoke, run.cjs): что ведущий начал, договорил, что оборвано. Пишет, только если проверка включила S.qzTrace. */
    function quizTrace(ev, x) { var T = S.qzTrace; if (T && T.length < 400) T.push({ t: Date.now(), ev: ev, x: String(x || '').slice(0, 60) }); }
    /** Замолчать: звучащее и очередь. */
    /** Ведущий — замолчать сразу (очередь, паузы, фраза). Мотив вопроса-мелодии не трогает: сбой голоса (квота, сеть) мелодию не обрывает. */
    function quizHushVoice() { var Z = qz(); quizTrace('hush'); Z.queue = []; clearTimeout(Z.gapT); Z.gapT = 0; Z.gapUntil = 0; Z.sayN++; quizStop(); quizMusicLevel(); }
    function quizHush() { quizHushVoice(); quizMelStop(); }   // и мотив вопроса-мелодии (пауза, «Назад», выход)
    /** Фразы, что ещё не начались, — не нужны (звучащая договаривает): начинается мотив вопроса-мелодии. */
    function quizDrop() { qz().queue = []; quizMusicLevel(); }
    function quizVoiceOff() { var Z = qz(), k; Z.tq = []; clearTimeout(Z.tqT); Z.tqT = 0; quizHushVoice(); for (k in Z.tts) if (Z.tts.hasOwnProperty(k)) quizFree(Z.tts[k]); Z.tts = {}; }
    /** Падежи имени игрока — один запрос к текстовой модели при входе; cb(падежи или null). Память — на запуск. */
    function quizCases(name, cb) {
        var Z = qz(), k = name.toLowerCase(), plain = function (s) { return s.toLowerCase().replace(/ё/g, 'е'); };
        if (Z.cases.hasOwnProperty(k)) return cb(Z.cases[k]);
        if (!quizKey()) return cb(null);
        var base = name.replace(/\s+\d+$/, '');                    // «Мадина 2» — склоняем «Мадина»
        var prompt = 'Имя игрока: «' + base + '». Это имя человека (русское, узбекское или другое). Просклоняй его по-русски и определи род. ' +
            'Верни только JSON без пояснений: {"им": "именительный", "род": "родительный", "дат": "дательный", "вин": "винительный", "тв": "творительный", "пол": "м" или "ж"}. ' +
            'Если это не имя или род не понять — верни {"пол": "?"}.';
        var ka = Z.keyAt;                                          // ключ сменился (новый QR) — старая цепочка молча кончается, новую начал QR
        (function next(i, plainCfg) {
            while (i < QZ_TEXT.length && Z.txtBad[QZ_TEXT[i]]) i++;
            if (i >= QZ_TEXT.length) { Z.cases[k] = null; return cb(null); }
            plainCfg = plainCfg || !!Z.txtPlain[QZ_TEXT[i]];             // модель уже не приняла поля — сразу без них (не два запроса на имя)
            // модели 3.x думают по умолчанию, а мысли входят в maxOutputTokens (документация Gemini: thinking): думать минимально, токенов с запасом —
            // иначе при 200 ответ обрывался и игрок звучал «красным игроком». Поле не принято (400) — та же модель без temperature/thinkingConfig.
            var cfg = plainCfg ? { maxOutputTokens: 1024, responseMimeType: 'application/json' } : { temperature: 0, maxOutputTokens: 1024, responseMimeType: 'application/json', thinkingConfig: { thinkingLevel: 'minimal' } };
            quizGem('POST', 'models/' + QZ_TEXT[i] + ':generateContent', { contents: [{ parts: [{ text: prompt }] }], generationConfig: cfg }, 12000, function (st, j) {
                var o = null, t = '', ps, q, js = '', keyErr;
                try { js = st === 200 ? '' : JSON.stringify(j || ''); } catch (x) {}
                keyErr = st === 401 || st === 403 || (st === 400 && /API_KEY_INVALID|API key not valid/.test(js));   // дело в ключе, а не в модели — их не помечаем
                if ((st === 401 || (keyErr && st === 400)) && quizKeyFresh()) return setTimeout(function () { if (qz().keyAt === ka && quizVoiceOn()) next(i, plainCfg); }, 20000);   // новый ключ ещё включается (до минуты) — та же модель позже
                if (st === 400 && !plainCfg && !keyErr) { Z.txtPlain[QZ_TEXT[i]] = 1; return next(i, true); }
                if ((st === 404 || st === 400) && !keyErr) Z.txtBad[QZ_TEXT[i]] = 1;     // нет такой модели у ключа — дальше её не спрашиваем
                if (st !== 200) return next(i + 1);
                ps = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [];
                for (q = 0; q < ps.length; q++) if (ps[q] && typeof ps[q].text === 'string' && !ps[q].thought) t += ps[q].text;   // мысли модели (thought) — не ответ
                try { o = JSON.parse(t); } catch (e) { return next(i + 1); }   // ответ оборван или не JSON — следующая модель
                if (!quizCasesOk(o) || plain(o.им) !== plain(base)) o = null;      // модель сказала «не имя» — так и запомним
                Z.cases[k] = o;
                cb(o);
            });
        })(0, false);
    }

    /** Игра с телефонов есть только в приложении .wgt на ТВ Samsung (служба Tizen): на Android, в браузере и MSX — так и сказать (правило 17). */
    function quizSamsung() {
        if (S.qzForce !== undefined) return !!S.qzForce;           // для проверок (browser-smoke)
        try { return window.BSDevice && fn(window.BSDevice, 'samsungApp') ? !!window.BSDevice.samsungApp() : typeof tizen !== 'undefined' && !!tizen.application; } catch (e) { return false; }
    }
    function quizOpen() {
        var a = null;
        try { a = Lampa.Activity.active(); } catch (e) {}
        if (a && a.component === C_QZ) return;
        Lampa.Activity.push({ url: '', title: 'Викторина', component: C_QZ, page: 1 });
    }
    function quizApi() { var B = window.BSTelegram; return B && fn(B, 'quizSvc') && fn(B, 'quizReady') ? B : null; }
    function quizGet(k, list, def) { var v = lsGet(k); for (var i = 0; i < list.length; i++) if (String(list[i]) === v) return list[i]; return def; }

    /* --- экран --- */
    function QuizScreen(object) {
        var self = this, html = div('bs-qz'), dead = false;
        var E = {}, G = { ph: 'boot', pl: [], seq: 0, gen: '', secret: karRnd(24), port: 0, ip: '', lan: false, off: 0, rtt: 1e9, qs: [], i: 0, n: 0, cur: null, kick: [], pushN: 0, pollBad: 0, lost: false, chimed: false, set: 'ny', N: 10, plAt: 0, fb: 0,
            topic: 'lampa-qz-' + karRnd(24), net: null, mode: '', page: 0, wait: false, lanOk: false, netV: 0, pubN: 0, netKick: {}, netRate: {}, why: '',
            task: null, taskN: 0, taskNext: null, taskUsed: { kid: {}, adult: {}, all: {} }, taskBeat: 0, poem: false,   // «Задание Деда Мороза»: текущее, номер в игре, выбранное заранее, показанные тексты за вечер, стишок уже был
            saverOn: false, saverAt: 0 };                          // заставка Lampa показана; когда её сняли (ОК следом в игру не идёт)
        var timers = { poll: 0, step: 0, next: 0, cnt: 0, fit: 0, lob: 0, mel: 0, tk: 0, tv: 0, md: 0, sv: 0 }, area = 'set', fEl = null, dataD = null, menuOpen = false, menuAct = null, setsC = null, fitQr = true;
        this.create = function () { try { build(); } catch (e) { log('викторина:', e && e.message); } return this.render(); };
        this.render = function (js) { return js ? html : $(html); };
        function flip(el, c, on) { if (!el) return; var has = (' ' + el.className + ' ').indexOf(' ' + c + ' ') >= 0; if (has === !!on) return; el.className = on ? el.className + ' ' + c : (' ' + el.className + ' ').replace(' ' + c + ' ', ' ').replace(/^\s+|\s+$/g, ''); }
        function txt(el, t) { t = String(t); if (el && el.textContent !== t) el.textContent = t; }
        function chip(parent) { var c = div('bs-qz__pc hide', parent); c.bsD = div('bs-qz__dot', c); c.bsN = div('bs-qz__pn', c); c.bsS = div('bs-qz__ps', c); return c; }
        function build() {
            var top, lob, left, right, play, i, a, b, row, fin;
            quizCss();
            qz().screen = self;
            div('bs-qz-gar', html);   // гирлянда сверху (владелец 2026-12-30: «сделай праздничнее»): один узел, огоньки — фоном ::before/::after (бюджет DOM ≤200, правило 25)
            html.style.fontSize = ytEm() + 'px';                     // размер — от экрана (1em = ширина / 120), как у «YouTube»; fit() — при смене размера
            for (i = 0; i < 3; i++) div('bs-qz__sn bs-qz__sn' + i, html);   // три снежинки (::before), во время вопроса их нет
            top = div('bs-qz__top', html);
            div('bs-qz__name', top, 'Викторина');
            E.sub = div('bs-qz__sub', top);
            /* сбор игроков */
            lob = E.lobby = div('bs-qz__lobby', html);
            left = E.left = div('bs-qz__left', lob);
            E.qr = div('bs-qz__qr', left);
            E.url = div('bs-qz__url', left);
            E.how = div('bs-qz__how', left);
            right = div('bs-qz__right', lob);
            E.plT = div('bs-qz__h', right, 'Игроки');
            E.plBox = div('bs-qz__pls', right);
            E.lc = []; for (i = 0; i < QZ_MAX; i++) E.lc.push(chip(E.plBox));
            E.rows = {};
            b = div('bs-qz__rows', right);                        // строки настроек — растут по высоте экрана
            ['way', 'set', 'num', 'task', 'voice', 'vol'].forEach(function (k) { row = E.rows[k] = div('bs-qz__row', b); row.bsK = div('bs-qz__rk', row); row.bsV = div('bs-qz__rv', row); });
            E.start = div('bs-qz__btn bs-qz__start', right, 'Начать игру');
            /* вопрос и ответ */
            play = E.play = div('bs-qz__play', html);
            row = div('bs-qz__ph', play);
            E.prog = div('bs-qz__prog', row);
            E.sec = div('bs-qz__secs', row);
            E.bar = div('bs-qz__bar', play); E.fill = div('bs-qz__fill', E.bar);
            E.count = div('bs-qz__count', play);
            E.q = div('bs-qz__q', play);
            E.ans = div('bs-qz__ans', play);
            E.a = [];
            for (i = 0; i < 4; i++) { a = div('bs-qz__a bs-qz__a' + i, E.ans); a.bsL = div('bs-qz__al bs-qz__al' + i, a); a.bsT = div('bs-qz__at', a); a.bsC = div('bs-qz__ac', a); E.a.push(a); }
            E.x = div('bs-qz__x', play);
            b = div('bs-qz__foot', play);                         // кто ответил — внизу экрана, не сразу под ответами
            E.got = div('bs-qz__got', b);
            E.pc = []; b = div('bs-qz__pcs', b); for (i = 0; i < QZ_MAX; i++) E.pc.push(chip(b));
            /* таблица */
            E.board = div('bs-qz__board', html);
            E.bT = div('bs-qz__h', E.board, 'Таблица');
            E.br = [];
            for (i = 0; i < QZ_MAX; i++) { row = div('bs-qz__br hide', E.board); row.bsP = div('bs-qz__bp', row); row.bsD = div('bs-qz__dot', row); row.bsN = div('bs-qz__bn', row); row.bsS = div('bs-qz__bs', row); E.br.push(row); }
            /* итоги: пьедестал на троих */
            fin = E.final = div('bs-qz__final', html);
            div('bs-qz__h', fin, 'Итоги игры');
            b = div('bs-qz__pod', fin);
            E.pod = [];
            [1, 0, 2].forEach(function (k) { var p = div('bs-qz__pd bs-qz__pd' + k, b); p.bsD = div('bs-qz__dot', p); p.bsN = div('bs-qz__pn', p); p.bsS = div('bs-qz__ps', p); p.bsB = div('bs-qz__pb', p, String(k + 1)); E.pod[k] = p; });
            E.podB = b;
            E.draw = div('bs-qz__draw hide', fin, 'Ничья: верных ответов не было');
            b = div('bs-qz__fb', fin);
            E.fb = [div('bs-qz__btn', b, 'Ещё раз'), div('bs-qz__btn', b, 'Другой набор'), div('bs-qz__btn', b, 'Выйти')];
            /* «Бой курантов» */
            E.pause = div('bs-qz__pause', html);
            E.pauseT = div('bs-qz__pt', E.pause);
            E.tk = div('bs-qz__tk', E.pause);                     // «Задание Деда Мороза»: текст задания под именем (тот же блок — бюджет DOM ≤200)
            E.hint = div('bs-qz__hint', html);
            G.set = quizGet(QZ_SET, ['ny', 'kino', 'world', 'kids', 'all'], 'ny');
            G.N = quizGet(QZ_NUM, QZ_NUMS, 10);
            setPh('lobby');
            paintLobby();
            quizData(function (d) { if (dead) return; dataD = d; setsC = null; if (G.ph === 'lobby') paintLobby(); });   // свежая копия может прийти посреди игры — следующей игре
            try { var sv = saver(); if (sv && sv.listener) { sv.listener.follow('start', saverStart); sv.listener.follow('stop', saverStop); } } catch (e) {}
            room();
        }
        /** Заставка Lampa (Lampa.Screensaver ядра; на старом ядре и вне Lampa её может не быть). */
        function saver() { try { return Lampa.Screensaver || null; } catch (e) { return null; } }
        /** Раз в 30 с, пока идёт игра: таймер заставки — заново (ядро сбрасывает его только кнопками пульта, а отвечают с телефонов). */
        function saverKeep() {
            var sv;
            if (dead || qz().paused || !/^(q|rev|board|task|pause)$/.test(G.ph)) return;
            sv = saver();
            try { if (sv && sv.resetTimer) sv.resetTimer(); } catch (e) {}
        }
        /** Вошёл телефон — экран просыпается, как wakeScreen бота (bstg.js): заставка показана — снять, нет — её таймер заново. */
        function saverWake() {
            var sv = saver();
            if (dead || qz().paused || !sv) return;
            try { if (sv.isWorked && sv.isWorked()) sv.stopSlideshow(); else if (sv.resetTimer) sv.resetTimer(); } catch (e) {}
        }
        /** Заставку сняли. Событие stop ядро шлёт и без заставки (Controller.toggle('content') → toContent → stopSlideshow) — ОК
         *  не принимаем, только если заставка правда была (её start). */
        function saverStart() { G.saverOn = true; }
        function saverStop() { if (G.saverOn) G.saverAt = Date.now(); G.saverOn = false; }
        function setPh(ph) {
            G.ph = ph;
            html.className = 'bs-qz bs-qz--' + (ph === 'q' || ph === 'rev' ? 'play' : ph) + (ph === 'rev' ? ' bs-qz--rev' : '');
            if (ph !== 'task' && E.pauseT) E.pauseT.style.color = '';   // пауза и куранты — снова золотом (имя в задании — цветом игрока)
            if (ph === 'lobby' && fitQr) fit();                   // экран меняли во время игры — QR по новому размеру
        }
        /** Размеры от экрана (владелец 2026-12-30): 1em — от ширины и высоты окна, всё остальное растягивают flex-колонки;
         *  QR в лобби — квадрат по свободной высоте (CSS без aspect-ratio на Chromium 47 этого не умеет). Только при открытии,
         *  смене размера окна и входе в лобби после такой смены — не на кнопках пульта (правило 25). */
        function fit() {
            var em = ytEm(), h, w, side, next, txtH, i;
            html.style.fontSize = em + 'px';
            fitQr = true;
            if (dead || G.ph !== 'lobby' || !html.parentNode) return;
            h = E.lobby.clientHeight; w = E.lobby.clientWidth;
            if (!h || !w) return;
            fitQr = false;
            side = Math.round(Math.min(w * 0.3, h * 0.7));
            // запись — замер — новый размер; последний записанный размер всегда замерен: меньше (влезает) — стоп, больше — ещё круг
            for (i = 0; i < 4; i++) {
                E.qr.style.width = E.qr.style.height = side + 'px';
                E.left.style.width = Math.round(Math.max(side, 22 * em)) + 'px';
                txtH = E.how.offsetTop + E.how.offsetHeight - (E.qr.offsetTop + E.qr.offsetHeight);   // адрес и подсказка под QR
                next = Math.round(Math.max(14 * em, Math.min(w * 0.3, h - txtH - em)));
                if (next >= side && next - side < 8) break;           // влезает, почти впритык — оставить замеренный
                side = next;
            }
        }
        function onResize() { clearTimeout(timers.fit); timers.fit = setTimeout(fit, 150); }
        function setName(id) { var d = dataD && dataD.sets, i; if (d && typeof d[id] === 'string' && d[id] && d[id].length < 40) return d[id]; for (i = 0; i < QZ_SETS.length; i++) if (QZ_SETS[i].id === id) return QZ_SETS[i].name; return id; }
        /** Наборы, в которых есть вопросы: считаются один раз, когда пришёл каталог (не на каждую кнопку пульта — правило 25). */
        function sets() {
            var o = [], i, n = {}, q, all = 0;
            if (!dataD) { for (i = 0; i < QZ_SETS.length; i++) o.push(QZ_SETS[i].id); return o; }
            if (setsC) return setsC;
            for (i = 0; i < dataD.q.length; i++) { q = dataD.q[i]; if (quizOkQ(q) && (!q.l || q.l === 'ru')) { n['_' + q.set] = (n['_' + q.set] || 0) + 1; all++; } }
            for (i = 0; i < QZ_SETS.length; i++) if (QZ_SETS[i].id === 'all' ? all > 0 : n['_' + QZ_SETS[i].id] > 0) o.push(QZ_SETS[i].id);
            return (setsC = o.length ? o : ['all']);
        }

        /* --- связь со службой --- */
        function svc(method, p, body, cb) {
            var B = quizApi(), t0 = Date.now();
            if (!B) return cb(0, null);
            B.quizSvc(method, p, body, function (st, j) {
                var t1 = Date.now();
                // часы службы: смещение по половине задержки, берём самый быстрый ответ
                if (st === 200 && j && typeof j.now === 'number' && t1 - t0 <= G.rtt + 30 && t1 - t0 < 2000) { G.rtt = Math.min(G.rtt, t1 - t0); G.off = j.now - (t0 + t1) / 2; }
                if (!dead) cb(st, j);
            });
        }
        function local(sv) { return sv - G.off; }               // часы службы → часы ТВ
        /** Комната: служба v7 есть — по Wi‑Fi (как раньше); нет её, старая или не открыла сервер — через интернет (если не
         *  выключено bs_quiz_net). Где службы не бывает (MSX, Android, браузер — нет BSTelegram.quizSvc или не ТВ Samsung) —
         *  сразу через интернет, без ожидания службы. */
        function room() {
            var B = quizApi(), again = G.again, net = quizNetOn();
            G.again = false;
            // «Начать заново», а служба всё ещё молчит: честно сказать и оставить кнопку (не «обновите приложение»)
            var fail = function (t) { G.wait = false; if (net) return netRoom(); if (again) { G.lost = true; area = 'start'; return noRoom('Связь со службой ТВ не восстановилась — попробуйте ещё раз через минуту.'); } noRoom(t); };
            if (!B || !quizSamsung()) { if (net) return netRoom(); return noRoom('Викторина пока работает только в приложении Sunic Apps для телевизора Samsung.'); }
            txt(E.url, 'Готовим QR-код…');
            G.wait = true; paintLobby();                         // служба может подниматься до 20 с — «Не открывается?» уже работает
            var sec = G.secret;
            B.quizReady(function (ok) {
                if (dead || sec !== G.secret) return;
                if (!ok) return fail('Нужно обновить приложение Sunic Apps на телевизоре (новый пакет): старая версия не умеет игру с телефонов.');
                svc('POST', '/quiz/start', { secret: G.secret }, function (st, j) {
                    if (sec !== G.secret) return;
                    var ok2 = st === 200 && j && j.ok && (j.port | 0) > 0 && /^\d{1,3}(\.\d{1,3}){3}$/.test(typeof j.ip === 'string' ? j.ip : '');
                    if (!ok2) {
                        if (st === 200 && j && j.ok) svc('POST', '/quiz/stop', { secret: G.secret }, function () {});
                        return fail(st === 200 ? 'Телевизор не подключён к домашней сети: телефонам некуда подключиться.' : 'Служба Sunic Apps не ответила. Закройте и откройте «Викторину» ещё раз.');
                    }
                    G.port = j.port | 0; G.ip = j.ip; G.gen = String(j.gen || ''); G.seq = 0; G.lan = true; G.lanOk = true; G.wait = false;
                    if (G.mode !== 'net') G.mode = 'lan';           // пока ждали, выбрали «через интернет» — QR не меняем
                    paintQr(); paintLobby();
                    push();
                    pollSoon(0);
                });
            });
        }
        /** Комната через интернет: QR на sunic.stream, слушаем телефоны (уже через интернет — QR не трогаем). */
        function netRoom() { if (dead) return; G.wait = false; if (G.mode === 'net') return paintLobby(); toNet(0); }
        function toNet(pg) { G.mode = 'net'; G.page = pg; netOn(); paintQr(); paintLobby(); }
        /** «Не открывается?»: Wi‑Fi → интернет (sunic.stream) → интернет (GitHub Pages) → снова Wi‑Fi, если он есть (как у «Караоке»). */
        function wayNext() {
            if (G.mode !== 'net') return toNet(0);              // ждём службу или по Wi‑Fi — в интернет; дальше — по ссылкам (ревью P3-1)
            if (G.page === 0) return toNet(1);
            if (G.lan) { G.mode = 'lan'; paintQr(); return paintLobby(); }
            toNet(0);
        }
        function hasRoom() { return G.lan || !!G.net; }
        function lanPlayers() { for (var i = 0; i < G.pl.length; i++) if (!G.pl[i].net) return true; return false; }
        /** Служба пропала, а игроки все — через интернет: Wi‑Fi закрываем молча, игра идёт. */
        function lanDrop() { G.lan = false; G.lanOk = false; clearTimeout(timers.poll); if (G.mode === 'lan') toNet(0); else { paintQr(); paintLobby(); } }
        /** Связь пропала посреди игры (тестер): игроков и QR больше нет — честно сказать и предложить начать заново.
         *  why = 'net' — нет интернета (комната через интернет), иначе — молчит служба. */
        function lost(why) {
            if (dead) return;
            var B = quizApi();
            clearAll(); clearTimeout(timers.poll); quizHush(); quizMusicStop();
            if (G.lan && B) B.quizSvc('POST', '/quiz/stop', { secret: G.secret }, function () {});   // служба жива (медленная) — старую комнату закрыть
            netClose();                                           // телефонам через интернет — «игра закончилась» (ревью P2-3)
            G.cur = null; G.qs = []; G.pl = []; G.lost = true; G.pollBad = 0; G.mode = ''; G.task = null; G.taskNext = null;
            setPh('lobby'); area = 'start';
            noRoom(why === 'net' ? 'Связь с игроками потеряна: у телевизора нет связи с интернетом. «Начать заново» — новый QR-код, игроки входят снова.' :
                'Связь с игроками потеряна: служба Sunic Apps на телевизоре не отвечает. «Начать заново» — новый QR-код, игроки входят снова.');
            try { Lampa.Noty.show('Связь с игроками потеряна'); } catch (e) {}
        }
        function restart() {
            G.lost = false; G.again = true; G.pl = []; G.secret = karRnd(24); G.gen = ''; G.seq = 0; G.rtt = 1e9; area = 'set';
            netClose(); G.topic = 'lampa-qz-' + karRnd(24); G.mode = ''; G.page = 0; G.lanOk = false; G.netKick = {}; G.netRate = {}; G.netV = 0;
            paintLobby();
            room();
        }
        function noRoom(t) { G.lan = false; G.wait = false; txt(E.url, ''); while (E.qr.firstChild) E.qr.removeChild(E.qr.firstChild); flip(E.qr, 'hide', true); txt(E.how, t); paintLobby(); fit(); }
        function lanUrl() { return 'http://' + G.ip + ':' + G.port + '/q/' + G.secret; }
        function qrUrl() { return G.mode === 'net' ? QZ_PAGES[G.page] + G.topic : G.mode === 'lan' && G.lan ? lanUrl() : ''; }
        function paintQr() {
            var u = qrUrl();
            while (E.qr.firstChild) E.qr.removeChild(E.qr.firstChild);
            flip(E.qr, 'hide', !u);
            if (!u) return;
            try { Lampa.Utils.qrcode(u, E.qr); } catch (e) { log('викторина qr', e && e.message); }
            txt(E.url, u.replace(/^https?:\/\//, '').replace(/#.*$/, ''));   // тема комнаты — только в QR
            // подсказка правдива для устройства (правило 17): про Wi‑Fi — только когда он и правда есть
            txt(E.how, G.mode === 'lan' ? 'Наведите камеру телефона на QR-код. Телефон — в той же Wi‑Fi, что и телевизор.' :
                G.lanOk ? 'Наведите камеру телефона на QR-код, впишите имя и нажмите «Играть». Подойдёт любой интернет на телефоне: Wi‑Fi или мобильный.' :
                'Наведите камеру телефона на QR-код, впишите имя и нажмите «Играть». На телефоне нужен интернет.');
            fit();                                                // подпись под QR сменилась — QR по свободной высоте
        }

        /* --- через интернет (ntfy, как у «Караоке») --- */
        function netOn() {
            if (G.net || dead) return;
            var N = G.net = { t: G.topic, es: [], esAt: [], since: {}, seen: {}, seenN: 0, okAt: Date.now(), ri: 0, pi: 0, timer: 0, cool: {}, bt: {} };   // тема новая и случайная — читаем с начала (since=all), без часов ТВ (ревью P3-5)
            if (window.EventSource) for (var i = 0; i < KAR_RELAYS.length; i++) netEs(N, i);
            N.timer = setInterval(function () { netTick(N); }, 3000);
        }
        function netEs(N, i) {
            var es;
            N.esAt[i] = Date.now();
            try { es = new EventSource(KAR_RELAYS[i] + N.t + '/sse?since=' + encodeURIComponent(N.since[i] || 'all')); } catch (e) { return; }
            N.es[i] = es;
            es.onopen = function () { if (G.net === N) N.okAt = Date.now(); };
            es.onmessage = function (e) { if (G.net !== N || dead) return; N.okAt = Date.now(); netEv(N, i, e.data); };
            es.onerror = function () {};                          // закрылся насовсем (например, 429) — netTick откроет снова через 15 с
        }
        function netTick(N) {
            var i, es, open = false;
            if (G.net !== N || dead) return;
            for (i = 0; i < KAR_RELAYS.length; i++) {
                es = N.es[i];
                if (es && es.readyState === 1) open = true;
                if (window.EventSource && (!es || es.readyState === 2) && Date.now() - (N.esAt[i] || 0) > 15000) { try { if (es) es.close(); } catch (e) {} netEs(N, i); }
            }
            if (open) N.okAt = Date.now();
            if (!window.EventSource) { netPoll(N, N.ri); N.ri = (N.ri + 1) % KAR_RELAYS.length; }
            // игроки только через интернет, а его нет 20 с посреди игры — честно сказать (как со службой)
            if (Date.now() - N.okAt > QZ_NET_LOST && G.ph !== 'lobby' && G.ph !== 'final' && !lanPlayers()) lost('net');
        }
        function netPoll(N, i) {
            var x;
            try {
                x = new XMLHttpRequest();
                x.open('GET', KAR_RELAYS[i] + N.t + '/json?poll=1&since=' + encodeURIComponent(N.since[i] || 'all'), true);
                x.timeout = 8000;
                x.onload = function () {
                    if (G.net !== N || dead || x.status !== 200) return;
                    N.okAt = Date.now();
                    String(x.responseText || '').split('\n').forEach(function (l) { if (l) netEv(N, i, l); });
                };
                x.send();
            } catch (e) {}
        }
        /** Строка ntfy от телефона: вход или ответ. Повтор того же сообщения (поток открылся заново) — не второй раз. */
        function netEv(N, i, line) {
            var ev = null, m;
            try { ev = JSON.parse(line); } catch (e) { return; }
            if (!ev || ev.event !== 'message' || typeof ev.id !== 'string') return;
            N.since[i] = ev.id;
            if (N.seen[ev.id]) return;
            if (++N.seenN > 3000) { N.seen = {}; N.seenN = 0; }
            N.seen[ev.id] = 1;
            m = quizNetParse(ev.message);
            if (!m) return;
            if (m.e === 'join') netJoin(m); else netAns(m);
        }
        function netJoin(m) {
            var p = byPid(m.pid), now = Date.now(), used = {}, names = {}, i, n = m.n, base, c = m.c;
            if (G.netKick[m.pid]) return;
            if (p) {                                              // телефон не увидел себя в списке и вошёл ещё раз — состояние ещё раз (не чаще раза в 10 с)
                if (p.net && p.tok === m.tok && G.ph !== 'q' && now - (p.rep || 0) > 10000 && quizNetRate(G.netRate, m.pid, now, QZ_NET_RATE)) { p.rep = now; push(); }
                return;
            }
            if (!quizNetRate(G.netRate, '*', now, 20)) return;
            if (G.pl.length >= QZ_MAX) { if (now - (G.fullAt || 0) > 10000) { G.fullAt = now; push(); } return; }   // телефон увидит полный список без себя — «уже 8 игроков»
            for (i = 0; i < G.pl.length; i++) { used[G.pl[i].c] = 1; names['_' + G.pl[i].n.toLowerCase()] = 1; }
            for (base = n.slice(0, 18).replace(/\s+$/, ''), i = 2; names.hasOwnProperty('_' + n.toLowerCase()); i++) n = base + ' ' + i;
            if (c < 0 || used[c]) for (c = 0; c < 8 && used[c]; c++) {}
            onJoin({ pid: m.pid, n: n, c: c, kid: m.kid, tok: m.tok, net: true });
        }
        function netAns(m) {
            var p = byPid(m.pid), c = G.cur, now = Date.now(), t;
            if (!p || !p.net || p.tok !== m.tok || !quizNetRate(G.netRate, m.pid, now, QZ_NET_RATE)) return;
            if (!c || G.ph !== 'q') return;
            t = quizNetTime(c, p.kid, m, now);
            if (t >= 0) onAns({ pid: m.pid, q: m.q, a: m.a, t: t });
        }
        /** Состояние телефонам через интернет. Порядок серверов для публикации — QZ_POST (ntfy.sh последним: публикацию из
         *  браузера он не берёт — 403 «blocked», ревью P2-2); первым — тот, что сработал в прошлый раз. 403/429 — «позже»: этот
         *  сервер минуту не трогаем. Не вышло ни с одним — ещё круг через 1,5, 4 и 8 с, потом cb(false). mk() — состояние на
         *  момент попытки (go — сколько осталось до открытия кнопок именно сейчас, ревью P3-4). */
        function netPub(snap, cb, keep) {
            var N = G.net, v;
            if (!N) { if (cb) cb(false); return; }
            v = ++G.netV;
            (function go(k, round) {
                var i, x, done = false, now = Date.now(), j, all = true;
                // уже есть состояние новее (или комнату закрыли) — эта цепочка не нужна: старое телефоны всё равно не возьмут
                // (ревью P3-1); «closed» (keep) дойдёт и после закрытия — одна цепочка, с теми же тремя повторами
                if (!keep && (G.net !== N || v !== G.netV)) return;
                if (k >= QZ_POST.length) {
                    if (round < QZ_BACKOFF.length) { var t = setTimeout(function () { delete N.bt[v]; go(0, round + 1); }, QZ_BACKOFF[round]); if (!keep) N.bt[v] = t; return; }
                    if (cb) cb(false); return;
                }
                for (j = 0; j < QZ_POST.length; j++) if (!(N.cool[QZ_POST[j]] > now)) all = false;
                i = QZ_POST[(N.pi + k) % QZ_POST.length];
                if (N.cool[i] > now && !all) return go(k + 1, round);   // отдыхает — следующий (все отдыхают — пробуем всё равно)
                var next = function (st) { if (done) return; done = true; if (st === 403 || st === 429) N.cool[i] = Date.now() + 60000; go(k + 1, round); };
                try {
                    x = new XMLHttpRequest();
                    x.open('POST', KAR_RELAYS[i] + N.t + '-tv', true);
                    x.timeout = 6000;
                    x.onload = function () { if (done) return; if (x.status !== 200) return next(x.status); done = true; N.pi = QZ_POST.indexOf(i); G.pubN++; if (cb) cb(true); };
                    x.onerror = x.ontimeout = function () { next(0); };
                    x.send(quizNetMsg(v, quizNetGo(snap, Date.now())));
                } catch (e) { next(0); }
            })(0, 0);
        }
        /** Закрыть комнату через интернет: телефонам — «игра закончилась», потом перестать слушать. */
        function netClose() { if (G.net) netPub({ ph: 'closed', pl: [] }, null, true); netOff(); }
        function netOff() {
            var N = G.net, i;
            if (!N) return;
            G.net = null;
            clearInterval(N.timer);
            for (i in N.bt) if (N.bt.hasOwnProperty(i)) clearTimeout(N.bt[i]);   // повторы публикаций — отменить (кроме «closed», ревью P3-2)
            N.bt = {};
            for (i = 0; i < N.es.length; i++) { try { if (N.es[i]) N.es[i].close(); } catch (e) {} }
        }
        /** Что публиковать — снимок на момент смены фазы: состояние, как у службы; во время вопроса — сразу вопрос, ответы и
         *  goAt (когда открыть кнопки по часам ТВ; go из него считает quizNetGo при каждой попытке). */
        function netSt(st) {
            var o = {}, k, c = G.cur, ko = [];
            for (k in st) if (st.hasOwnProperty(k)) o[k] = st[k];
            for (k in G.netKick) if (G.netKick.hasOwnProperty(k)) ko.push(k);
            if (ko.length) o.ko = ko;
            if (c && G.ph === 'q') { o.n = c.n; o.goAt = c.openL || c.goAt; o.T = c.T; o.Tk = c.Tk; o.q = c.q.q; o.a = c.a.slice(); }
            return o;
        }
        function pollSoon(ms) { clearTimeout(timers.poll); if (!dead && G.lan) timers.poll = setTimeout(poll, ms); }
        function eat(j) {
            var items = isArr(j.items) ? j.items.slice() : [], i, x, g = String(j.gen || '');
            if (g !== G.gen) { G.gen = g; G.seq = 0; G.rtt = 1e9; }   // служба перезапустилась — её часы с нуля
            items.sort(function (a, b) { return (a && +a.s || 0) - (b && +b.s || 0); });
            for (i = 0; i < items.length; i++) {
                x = items[i];
                if (!x || typeof x.s !== 'number' || x.s <= G.seq || !x.m) continue;
                G.seq = x.s;
                if (x.m.e === 'join') onJoin(x.m); else if (x.m.e === 'ans') onAns(x.m);
            }
        }
        function poll() {
            svc('GET', '/quiz/poll?after=' + G.seq + '&gen=' + encodeURIComponent(G.gen), undefined, function (st, j) {
                if (st !== 200 || !j || j.ok !== true) { if (++G.pollBad >= 3 && G.lan) { if (G.net && !lanPlayers()) return lanDrop(); return lost(); } return pollSoon(G.ph === 'q' ? 500 : 2000); }
                G.pollBad = 0;
                pollSoon(G.ph === 'q' ? 500 : 2000);
                if (!j.open) {                                       // служба перезапустилась или закрыла комнату — открыть снова тем же кодом
                    if (G.lost) return;
                    svc('POST', '/quiz/start', { secret: G.secret }, function (s2, j2) {
                        if (G.lost) return;                            // пока ждали, связь объявлена потерянной
                        if (s2 === 200 && j2 && j2.ok && (j2.port | 0) > 0) { G.rtt = 1e9; G.port = j2.port | 0; G.ip = j2.ip || G.ip; G.gen = String(j2.gen || ''); G.seq = 0; G.pl = G.pl.filter(function (p) { return p.net; }); paintQr(); toLobby(); }   // игроки через интернет остаются
                    });
                    return;
                }
                eat(j);
            });
        }
        function places() { return quizPlaces(G.pl); }
        function stOut() {
            // «Задание Деда Мороза» телефонам — таблица (board): места и очки, «Ждём вопрос»; служба ответы не берёт (не «q»)
            var o = { ph: G.ph === 'boot' ? 'lobby' : G.ph === 'task' ? 'board' : G.ph, pl: [], N: G.qs.length || G.N }, i, p, c = G.cur;
            for (i = 0; i < G.pl.length; i++) { p = G.pl[i]; o.pl.push({ id: p.pid, n: p.n, c: p.c, s: p.s }); }
            if (c && (G.ph === 'q' || G.ph === 'rev')) o.i = G.i;
            if (c && G.ph === 'rev') { o.q = c.q.q; o.a = c.a; }   // во время вопроса текст несёт ask: служба покажет его телефонам в момент открытия
            if (c && G.ph === 'rev') { o.c = c.c; o.cnt = c.cnt; o.x = c.q.x || ''; o.res = c.res; o.fast = c.fast || ''; }   // верный — только после конца вопроса
            if (G.ph === 'board' || G.ph === 'final' || G.ph === 'task') o.res = places();
            return o;
        }
        /** Состояние телефонам; ask — открыть вопрос; cb(ответ службы или null). */
        /** lanOnly — повтор для службы: через интернет второй раз не публикуем. Комната только через интернет — cb({local: true}):
         *  часы — свои (ТВ). */
        function push(ask, cb, lanOnly) {
            var body = { secret: G.secret, seq: ++G.pushN, st: stOut() }, k = G.kick.slice();
            if (ask) body.ask = ask;
            if (k.length) body.kick = k;
            var N0 = G.net, st0 = body.st;
            // ответ про прежнюю комнату (её уже закрыли или начали заново) — не наш (ревью P3-3)
            var bad = function (ok) { if (!ok && !dead && G.net === N0 && G.ph !== 'lobby' && G.ph !== 'final' && !lanPlayers()) lost('net'); };
            clearTimeout(timers.lob);
            // сбор игроков: входы подряд — одна публикация через 1,2 с (свежее состояние на момент отправки), бюджет ntfy
            if (N0 && !lanOnly && !ask && G.ph === 'lobby') timers.lob = setTimeout(function () { if (!dead && G.net === N0 && G.ph === 'lobby') netPub(netSt(stOut()), bad); }, 1200);
            else if (N0 && !lanOnly) netPub(netSt(st0), bad);   // снимок на момент смены фазы: повтор не возьмёт следующий вопрос
            if (!G.lan) { if (cb) cb(G.net ? { local: true } : null); return; }
            svc('POST', '/quiz/state', body, function (st, j) {
                var ok = st === 200 && j && j.ok;
                if (ok && k.length) G.kick = G.kick.filter(function (x) { return k.indexOf(x) < 0; });   // забываем, только когда служба приняла
                if (cb) cb(ok ? j : null);
            });
        }
        /** «Быстрее всех …» — заранее, со входа игрока (имя уже известно). «Теперь впереди …» — во время вопроса, двоим, кто может обойти лидера. */
        function quizWarm(p) { if (!dead && p) quizTtsPre(quizPhrase('fast', p), { pin: true, low: true }); }
        function byPid(pid) { for (var i = 0; i < G.pl.length; i++) if (G.pl[i].pid === pid) return G.pl[i]; return null; }
        function onJoin(m) {
            var n = typeof m.n === 'string' ? m.n.replace(/[\u0000-\u001f<>&"`]/g, '').slice(0, 20) : '', p, c = m.c | 0;   // апостроф остаётся (O'tkir)
            if (typeof m.pid !== 'string' || !n || byPid(m.pid) || G.pl.length >= QZ_MAX) return;
            if (c < 0 || c >= QZ_COLORS.length) c = 0;
            p = { pid: m.pid, n: n, c: c, kid: m.kid === true, s: 0, cs: null, net: m.net === true, tok: m.net === true ? m.tok : '', tk: 0, sk: 0 };   // tk — заданий Деда Мороза за вечер, sk — пропусков («влево»)
            G.pl.push(p);
            saverWake();
            try { Lampa.Noty.show(karEsc(n + ' — в игре')); } catch (e) {}
            quizSfx('join');
            if (quizVoiceOn()) { quizTtsPre(quizHello(false), { pin: true, low: true }); quizCases(n, function (cs) { p.cs = cs; quizWarm(p); }); }
            if (G.ph === 'lobby') paintLobby();
            if (G.ph !== 'q') push();
        }
        function onAns(m) {
            var c = G.cur, p = byPid(m.pid);
            if (!c || G.ph !== 'q' || !p || c.who.indexOf(m.pid) < 0 || m.q !== c.n || c.ans.hasOwnProperty(m.pid) || typeof m.a !== 'number' || m.a < 0 || m.a > 3) return;
            c.ans[m.pid] = { a: m.a, t: Math.max(0, +m.t || 0) };
            paintGot();
            if (allIn()) { quizTrace('all', c.mel ? c.mel.id : String(c.n)); revealSoon(); }   // все ответили — сразу дальше (мелодию — дослушать)
        }
        /** Все ответили — ответ через 0,4 с; вопрос-мелодия — когда доиграет мотив (quizMelHold: быстрые ответы его не обрывают). */
        function revealSoon() {
            var c = G.cur, w = quizMelHold(c, Date.now());
            clearTimeout(timers.next);
            timers.next = setTimeout(function () { if (dead || G.cur !== c || G.ph !== 'q') return; if (quizMelHold(c, Date.now()) > 0) return revealSoon(); reveal(); }, w > 0 ? w : 400);
        }
        function allIn() { var c = G.cur, i, n = 0; for (i = 0; i < c.who.length; i++) if (c.ans.hasOwnProperty(c.who[i]) || !byPid(c.who[i])) n++; return c.who.length > 0 && n >= c.who.length; }

        /* --- ход игры --- */
        function startGame(again) {
            var d = dataD || QZ_FALLBACK, seen = quizSeen(Date.now()), i;
            if (!G.pl.length || !hasRoom()) return;
            G.qs = quizPick(d, G.set, G.N, seen, Date.now());
            if (!G.qs.length && d !== QZ_FALLBACK) G.qs = quizPick(QZ_FALLBACK, G.set, G.N, seen, Date.now());
            if (!G.qs.length) { try { Lampa.Noty.show('В этом наборе пока нет вопросов'); } catch (e) {} return; }
            for (i = 0; i < G.pl.length; i++) G.pl[i].s = 0;
            G.i = 0; G.chimed = false; G.lead = '';
            G.task = null; G.taskN = 0; G.taskNext = null;         // задания Деда Мороза — с первого (кто сколько сделал за вечер — p.tk остаётся)
            quizMusicOn();
            G.qs = quizMelMix(G.qs);                               // «Что это за мелодия?» — 2–3 вопроса, только со звуком
            quizSay(quizHello(again));
            [QZ_SAY_END, QZ_SAY_NONE].concat(G.qs.length > 1 ? [QZ_SAY_X2] : [], G.qs.some(function (q) { return !!q.mel; }) ? [QZ_SAY_MEL] : [],
                quizTaskOn() && quizTaskAt(3, G.qs.length) ? (quizTaskMode() === 'mand' ? [quizMandHi(), QZ_SAY_MRULE, QZ_SAY_MSTOP] : [quizTaskHi()]).concat(QZ_SAY_DONE_ALL) : []).forEach(function (t) { quizTtsPre(t, { pin: true, low: true }); });
            G.sayAfter = true;                                     // вопрос — после вступления, не вместо него
            ask();
            saverKeep();                                           // таймер заставки — с начала игры (дальше раз в 30 с)
        }
        function ask() {
            var q = G.qs[G.i], s = quizShuffle(q), T = G.set === 'kids' ? QZ_T_KIDS : QZ_T;
            clearAll();
            if (dead) return;
            if (!G.chimed && quizChimes(new Date())) return chimes();
            G.cur = { x2: G.qs.length > 1 && G.i === G.qs.length - 1, q: q, a: s.a, c: s.c, T: T, Tk: T + QZ_KID, n: ++G.n, ans: {}, who: G.pl.map(function (p) { return p.pid; }), res: {}, cnt: [0, 0, 0, 0], fast: '', openL: 0, endL: 0, endMax: 0, mel: q.mel || null };
            setPh('q');
            area = 'play';
            paintQ();
            quizTickMode(false); quizSfx('new');
            if (G.cur.x2) { quizSay(QZ_SAY_X2, !!G.sayAfter); G.sayAfter = true; }   // последний вопрос — очки ×2 (владелец: «сделай интереснее»)
            quizSay(q.mel ? QZ_SAY_MEL : q.q, !!G.sayAfter); G.sayAfter = false;   // мелодия: вопрос не читаем — «Слушайте мелодию!»
            G.cur.revT = 'Правильный ответ — ' + (q.mel ? '«' + s.a[s.c] + '»' : s.a[s.c]) + '.';
            quizTtsPre(G.cur.revT, { low: true, first: true });
            if (G.i > 0) G.pl.slice().sort(function (a, b) { return b.s - a.s; }).filter(function (p) { return p.pid !== G.lead; }).slice(0, 2).forEach(function (p) { quizTtsPre(quizPhrase('lead', p), { low: true }); });                              // ответ озвучиваем заранее, пока идёт вопрос
            var c0 = G.cur;
            // after — последнее событие, которое ТВ уже прочёл: вошедшие позже (ТВ их ещё не знает) — со следующего вопроса (ревью P2-1)
            var askB = { n: G.cur.n, go: QZ_GO, T: T, Tk: T + QZ_KID, q: q.q, a: s.a, after: G.seq }, tries = 0;
            c0.goAt = Date.now() + QZ_GO;                          // через интернет кнопки открываются по часам ТВ
            if (!G.lan) { c0.openL = c0.goAt; c0.endL = c0.openL + T; c0.endKL = c0.openL + c0.Tk; }   // ответ, пришедший сразу, уже засчитывается
            push(askB, function onAsk(j) {
                var c = G.cur, kids = false, i;
                if (dead || !c || c !== c0 || G.ph !== 'q') return;
                if (!j && ++tries < 2) return push(askB, onAsk, true);    // ещё раз (тот же n — служба не сбросит); снова нет — без службы вопрос не открыть
                if (!j && G.net && !lanPlayers()) { lanDrop(); j = { local: true }; }   // служба пропала, а все игроки через интернет — играем дальше
                if (!j) return lost();
                for (i = 0; i < G.pl.length; i++) if (G.pl[i].kid) kids = true;
                if (j.local) { c.openL = c.goAt; c.endL = c.openL + T; c.endKL = c.openL + c.Tk; }
                else { c.openL = local(j.open); c.endL = local(j.end); c.endKL = local(j.endK || j.end); }
                c.endMax = kids ? c.endKL : c.endL;
                step();
            });
        }
        function step() {
            var c = G.cur, now = Date.now(), left;
            clearTimeout(timers.step);
            if (dead || !c || G.ph !== 'q' || !c.openL) return;
            if (now < c.openL) { txt(E.count, Math.ceil((c.openL - now) / 1000)); flip(E.count, 'hide', false); timers.step = setTimeout(step, Math.min(250, c.openL - now + 5)); return; }
            if (!c.opened) {
                c.opened = true;
                flip(E.count, 'hide', !c.mel); flip(E.ans, 'bs-qz__ans--off', false);
                if (c.mel) { txt(E.count, ''); flip(E.count, 'bs-qz__eq', true); melGo(c, now + QZ_MEL_WAIT); }   // вместо «3‑2‑1» — эквалайзер, мотив
                // полоса времени — одна анимация transform на всё время вопроса (правило 25: только transform/opacity)
                E.fill.style.webkitTransition = E.fill.style.transition = 'none';
                E.fill.style.webkitTransform = E.fill.style.transform = 'scaleX(' + Math.min(1, Math.max(0, (c.endL - now) / c.T)) + ')';
                void E.fill.offsetWidth;
                E.fill.style.webkitTransition = E.fill.style.transition = '-webkit-transform ' + Math.max(0, c.endL - now) + 'ms linear, transform ' + Math.max(0, c.endL - now) + 'ms linear';
                E.fill.style.webkitTransform = E.fill.style.transform = 'scaleX(0)';
            }
            left = Math.max(0, Math.ceil((c.endL - now) / 1000));
            txt(E.sec, left + ' с');
            if (left >= 1 && left <= 5 && c.tk !== left) { c.tk = left; quizTickMode(true); quizSfx('tick', left <= 3); }   // последние 5 секунд — тиканье
            if (!left) quizTickMode(false);                              // время на табло вышло (у «Ребёнка» ещё 5 с) — тиканье кончилось
            if (now >= c.endMax + (G.net ? QZ_NET_GRACE : QZ_GRACE)) return lastPoll();
            if (now >= c.endMax && !c.timeSaid) { c.timeSaid = true; quizSfx('end'); quizSay(QZ_SAY_END); }   // когда вышло время у всех, и у «Ребёнка»
            timers.step = setTimeout(step, now < c.endL ? Math.min(1000, (c.endL - now) % 1000 + 10) : Math.min(500, c.endMax + (G.net ? QZ_NET_GRACE : QZ_GRACE) - now + 5));
        }
        /** Мотив вопроса-мелодии — как открылись ответы; ведущий ещё говорит — когда договорит, но не позже until (+1,5 с).
         *  Фраза, что так и не началась (озвучка опоздала), поверх мотива не звучит. Эквалайзер ходит, пока звучит мотив. */
        function melGo(c, until) {
            var d;
            clearTimeout(timers.mel);
            if (dead || G.cur !== c || G.ph !== 'q') return;
            if (quizBusy() && Date.now() < until) { timers.mel = setTimeout(function () { melGo(c, until); }, 100); return; }
            quizDrop();
            d = quizMelPlay(c.mel);
            c.melAt = Date.now(); c.melEnd = d > 0 ? c.melAt + Math.round(d * 1000) : 0; c.melNo = !(d > 0);   // для quizMelHold: начат (дальше — звучит ли), конец по плану, звука нет
            flip(E.count, 'bs-qz__eq--on', d > 0);
            if (d > 0) melEq(c);
        }
        /** Эквалайзер — пока мотив правда звучит: кончился сам (доиграл, звук уснул, сбой) — стоп, не пляшет в тишине. */
        function melEq(c) {
            clearTimeout(timers.mel);
            if (dead || G.cur !== c) return;
            if (!quizMelOn(c.mel)) return flip(E.count, 'bs-qz__eq--on', false);
            timers.mel = setTimeout(function () { melEq(c); }, 250);
        }
        function eqOff() { flip(E.count, 'bs-qz__eq', false); flip(E.count, 'bs-qz__eq--on', false); }
        /** Конец времени + запас: последний опрос (ответы, пришедшие в последнюю секунду) — и показать ответ. */
        function lastPoll() {
            var c = G.cur;
            clearTimeout(timers.poll);
            if (!G.lan) return reveal();                           // только через интернет — ответы приходят потоком, опрашивать некого
            svc('GET', '/quiz/poll?after=' + G.seq + '&gen=' + encodeURIComponent(G.gen), undefined, function (st, j) {
                if (st === 200 && j && j.ok && j.open && String(j.gen || '') === G.gen) eat(j);
                if (G.cur === c && G.ph === 'q') reveal();
                pollSoon(2000);
            });
        }
        /** Единственный лидер (очков больше 0 и больше, чем у второго) — его pid, иначе ''. */
        function quizLeader() { var l = G.pl.slice().sort(function (a, b) { return b.s - a.s; }); return l[0] && l[0].s > 0 && (!l[1] || l[1].s < l[0].s) ? l[0].pid : ''; }
        function finalText() { var l = G.pl.slice().sort(function (a, b) { return b.s - a.s; }); return quizHo('Вот и конец игры! ') + (l[0] && l[0].s > 0 ? quizPhrase('win', l[0]) : 'Спасибо всем за игру!'); }
        function reveal() {
            var c = G.cur, i, p, r, ok, pts, best = null, l, lead;
            if (!c || G.ph !== 'q') return;
            clearTimeout(timers.step); clearTimeout(timers.next); clearTimeout(timers.mel);
            quizMelStop();                                         // мотив — стоп (на конце времени он уже доиграл; все ответили — ждали его конца)
            quizTrace('rev', c.mel ? c.mel.id : String(c.n));
            for (i = 0; i < G.pl.length; i++) {
                p = G.pl[i]; r = c.ans[p.pid];
                if (c.who.indexOf(p.pid) < 0) continue;            // вошёл во время вопроса — играет со следующего, «не успел» ему не пишем
                ok = !!r && r.a === c.c; pts = ok ? quizPoints(true, r.t, p.kid ? c.Tk : c.T) * (c.x2 ? 2 : 1) : 0;
                p.s += pts;
                if (r) c.cnt[r.a]++;
                c.res[p.pid] = { ok: ok, p: pts, s: p.s };
                if (r) c.res[p.pid].a = r.a;
                if (ok && (!best || r.t < c.ans[best.pid].t)) best = p;
            }
            l = places();
            for (i = 0; i < G.pl.length; i++) if (c.res[G.pl[i].pid]) c.res[G.pl[i].pid].pl = l[G.pl[i].pid].pl;
            c.fast = best ? best.pid : '';
            setPh('rev');
            paintRev();
            push();
            if (!c.q.mel) quizSeenAdd([c.q.id], Date.now());     // мелодия — не из каталога: в заданные не пишем
            quizTickMode(false); if (best) quizSfx('ok');                   // звон — только когда кто-то угадал
            lead = quizLeader();
            quizSay(c.revT, !!c.timeSaid);                         // готова заранее (ask); «Время вышло!» не обрываем — следом
            // своей фразой следом: сменился лидер — «Теперь впереди …», иначе — кто быстрее всех (обе — заранее, со входа игрока)
            quizSay(lead && G.lead && lead !== G.lead ? quizPhrase('lead', byPid(lead)) : best ? quizPhrase('fast', best) : QZ_SAY_NONE, true);
            if (lead) G.lead = lead;
            if (G.i + 1 >= G.qs.length) quizTtsPre(finalText(), { low: true, first: true });   // последний — итог игры заранее
            else { quizTtsPre(G.qs[G.i + 1].mel ? QZ_SAY_MEL : G.qs[G.i + 1].q, { low: true, first: true }); if ((G.i + 1) % 5 === 0) quizTtsPre(QZ_SAY_BOARD, { low: true, first: true }); }   // таблица (нужна раньше — встаёт первой) и следующий вопрос — заранее
            taskPrep();                                            // перед следующим вопросом задание гостям — выбрать и озвучить заранее
            afterVoice(next, QZ_REV);                              // ведущий договорит ответ и «быстрее всех» — тогда дальше
        }
        function next() {
            clearAll();
            if (dead) return;
            if (G.i + 1 >= G.qs.length) return final();
            G.i++;
            if (G.i % 5 === 0) { setPh('board'); paintBoard(); push(); quizSay(QZ_SAY_BOARD); G.sayAfter = true; G.boardEnd = Date.now() + QZ_BOARD; afterVoice(ask, QZ_BOARD); boardTick(); return; }
            if (quizTaskOn() && quizTaskAt(G.i, G.qs.length)) return task();
            ask();
        }
        /** Таблица: подсказка «через N с» обновляется раз в секунду. */
        function boardTick() { clearTimeout(timers.step); if (dead || G.ph !== 'board') return; paint(); timers.step = setTimeout(boardTick, 1000); }

        /* --- «Задание Деда Мороза» между вопросами --- */
        /** k-е задание игры (с 0): для всех или игроку (quizTaskWho: меньше ходов за вечер → реже пропускали → первое — ребёнку → меньше очков). */
        function taskPick(k) {
            var w = quizTaskGroup(k, G.pl.length) ? '*' : quizTaskWho(G.pl, k === 0, [], quizRnd);
            return taskFor({ ex: [], landed: false, done: false, at: 0 }, w || '*');
        }
        /** Задание t — игроку pid ('*' — для всех): список по игроку, текст, фраза ведущего. Стишок — первому детскому заданию вечера (раз
         *  за вечер, и через «влево» тоже; память — quizPoemDue); иначе случайный из ещё не показанных, не тот, что на экране. */
        function taskFor(t, pid) {
            var p = pid === '*' ? null : byPid(pid), kind = p ? (p.kid ? 'kid' : 'adult') : 'all', list = QZ_TASKS[kind], i;
            i = kind === 'kid' && !G.poem && quizPoemDue(Date.now()) && t.text !== list[0] ? 0 : quizTaskText(list, G.taskUsed[kind], quizRnd, kind === 'kid', list.indexOf(t.text));
            t.pid = p ? p.pid : '*'; t.kind = kind; t.text = list[i]; t.say = quizTaskSay(p, t.text);
            return t;
        }
        /** Задание показано: текст — в память вечера (не повторится, пока список не кончится); стишок — раз за вечер (G.poem — если
         *  localStorage не пишется). Выбор заранее (taskPrep) не отмечает ничего: задание, которое так и не показали, не сгорает. */
        function taskSeen(t) {
            var list = QZ_TASKS[t.kind], i = list ? list.indexOf(t.text) : -1;
            if (i < 0) return;
            G.taskUsed[t.kind][i] = 1;
            if (t.kind === 'kid' && i === 0) { G.poem = true; quizPoemSeen(Date.now()); }
        }
        /** Перед следующим вопросом задание — выбрать и озвучить заранее (очки за ответ уже посчитаны; показом это не считается). */
        function taskPrep() {
            if (!quizTaskOn() || !quizTaskAt(G.i + 1, G.qs.length)) return;
            // «Горячий мандарин»: кто — решит мандарин. Каждая фраза встаёт в начало очереди — поэтому с конца: первым встанет вступление
            // (ревью B7b), за ним правило (первый перерыв игры), потом «Стоп!»
            if (quizTaskMode() === 'mand') { (G.taskN ? [QZ_SAY_MSTOP, quizMandHi()] : [QZ_SAY_MSTOP, QZ_SAY_MRULE, quizMandHi()]).forEach(function (s) { quizTtsPre(s, { pin: true, low: true, first: true }); }); return; }
            G.taskNext = taskPick(G.taskN);
            quizTtsPre(G.taskNext.say, { low: true, first: true });
        }
        /** Задание перед вопросом G.i (сам вопрос — следом). Телефоны видят таблицу; 31 декабря после 23:55 — куранты (их покажет ask). */
        function task() {
            var k, t;
            clearAll();
            if (dead) return;
            if (!G.chimed && quizChimes(new Date())) return ask();
            k = G.taskN++;
            if (quizTaskMode() === 'mand') return mandGo(k);      // «Горячий мандарин» вместо рулетки (k = 0 — первый перерыв игры: с правилом)
            t = G.taskNext && (G.taskNext.pid === '*' || byPid(G.taskNext.pid)) ? G.taskNext : taskPick(k);
            G.taskNext = null; G.task = t;
            setPh('task');
            txt(E.sub, 'Задание Деда Мороза'); txt(E.tk, '');
            push(); G.taskBeat = Date.now();                       // телефоны: «Таблица»
            quizTickMode(false); quizSay(quizTaskHi());
            taskSpin(t, 0);
            paint();
        }
        /** Рулетка имён (~2 с, тиканье на каждом шаге): имя — цветом игрока, последний шаг — на выбранном. Круг — игроки на старте
         *  рулетки (t.sp): телефон, вошедший во время неё, последнее имя не сдвигает (ревью logic-4, ui-2). Для всех или один игрок —
         *  без рулетки. Имена — только текстом (txt): они приходят с телефонов. */
        function taskSpin(t, k) {
            var i, p;
            clearTimeout(timers.tk);
            if (dead || G.task !== t || G.ph !== 'task' || t.landed) return;
            if (!k) {
                t.sp = G.pl.slice();
                for (i = 0; i < t.sp.length && t.sp[i].pid !== t.pid; i++) {}
                if (t.pid === '*' || t.sp.length < 2 || i >= t.sp.length) return taskLand(t);
                t.si = ((i - (QZ_SPIN.length - 1)) % t.sp.length + t.sp.length) % t.sp.length;
            }
            p = t.sp[(t.si + k) % t.sp.length];
            if (!p) return taskLand(t);
            txt(E.pauseT, p.n); E.pauseT.style.color = QZ_COLORS[p.c] || QZ_COLORS[0];
            quizSfx('tick', k === QZ_SPIN.length - 1);
            timers.tk = setTimeout(function () { if (k + 1 < QZ_SPIN.length) taskSpin(t, k + 1); else taskLand(t); }, QZ_SPIN[k]);
        }
        /** Рулетка встала: имя (или «Дорогие гости!») и задание на экране — оно показано (taskSeen); ведущий читает его следом за
         *  «Задание от Деда Мороза!»; музыка тише, пока гость выступает; аплодисменты — озвучить заранее. */
        function taskLand(t) {
            var p = t.pid === '*' ? null : byPid(t.pid);
            clearTimeout(timers.tk);
            if (dead || G.task !== t || G.ph !== 'task' || t.landed || t.done) return;
            t.landed = true; t.at = Date.now(); t.sp = null;
            taskSeen(t);
            taskPaint(t);
            appear(E.pause);
            quizSfx('ok');
            quizTickMode(true);
            quizSay(t.say, true);
            if (p) quizTtsPre(quizTaskDoneSay(p), { low: true, first: true });
            taskTick(t);
        }
        function taskPaint(t) {
            var p = t.pid === '*' ? null : byPid(t.pid);
            txt(E.pauseT, p ? p.n : QZ_TASK_WHO_ALL);
            E.pauseT.style.color = p ? QZ_COLORS[p.c] || QZ_COLORS[0] : '';
            txt(E.tk, t.text);
        }
        /** Раз в секунду: подсказка («дальше через N с»); через 90 с — дальше само; то же состояние телефонам через интернет раз в 30 с
         *  (без вестей от ТВ 60 с quiz.html пишет «Нет связи с телевизором»; по Wi‑Fi телефоны ждут сами). Сперва 90 с, потом пульс; ближе
         *  5 с к концу пульса нет — публикация конца задания уйдёт и так (ревью ui-4: лишняя публикация на 90-й с). */
        function taskTick(t) {
            var now = Date.now();
            clearTimeout(timers.tk);
            if (dead || G.task !== t || G.ph !== 'task' || !t.landed || t.done) return;
            if (now < t.at) t.at = now;                                       // часы ТВ отвели назад — 90 с не растягиваются
            if (now < G.taskBeat) G.taskBeat = now;
            if (now - t.at >= QZ_TASK_MAX) return taskDone(t);
            if (G.net && now - G.taskBeat > QZ_TASK_BEAT && QZ_TASK_MAX - (now - t.at) > 5000) { G.taskBeat = now; netPub(netSt(stOut())); }
            paint();
            timers.tk = setTimeout(function () { taskTick(t); }, 1000);
        }
        /** Справился (ОК) или вышло время: очки за смелость, без оценки (отказ тоже) — игроку +500, для всех — каждому по +200;
         *  аплодисменты, телефоны видят новые очки. «+500 очков за смелость!» видно не меньше QZ_TASK_SHOW — и без голоса (у большинства
         *  ключа нет, ревью logic-2); дальше — тот же вопрос, когда ведущий договорит. */
        function taskDone(t) {
            var p = t.pid === '*' ? null : byPid(t.pid), i;
            clearTimeout(timers.tk); clearTimeout(timers.tv);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            t.done = true; t.doneAt = Date.now();
            if (p) { p.s += QZ_TASK_PTS; p.tk = (p.tk || 0) + 1; }
            else if (t.pid === '*') for (i = 0; i < G.pl.length; i++) G.pl[i].s += QZ_TASK_ALL;
            txt(E.tk, p ? '+' + QZ_TASK_PTS + ' очков за смелость!' : 'Всем по +' + QZ_TASK_ALL + ' очков!');
            quizHush(); quizTtsForget(t.say); quizTickMode(false); quizSfx('win');
            quizSay(quizTaskDoneSay(p));
            push();
            G.taskBeat = Date.now(); G.sayAfter = true;
            afterVoice(ask, QZ_TASK_SHOW);
            paint();
        }
        /** ОК: во время рулетки — сразу к заданию; задание на экране — «справился», но не раньше 1,5 с после показа или смены (двойное
         *  нажатие не засчитывает задание раньше времени); после — следующий вопрос сразу, но не раньше QZ_TASK_DONE_GUARD после конца:
         *  дребезг пульта не съедает «+500 очков за смелость!» и аплодисменты (ревью ui-1). */
        function taskEnter() {
            var t = G.task, now = Date.now();
            if (!t) return ask();
            if (t.done) { if (now >= t.doneAt && now - t.doneAt < QZ_TASK_DONE_GUARD) return; clearAll(); quizHush(); return ask(); }
            if (t.mand) return mandEnter(t);
            if (!t.landed) return taskLand(t);
            if (now >= t.at && now - t.at < QZ_TASK_GUARD) return;
            taskDone(t);
        }
        /** Вправо — другое задание тому же игроку (или всем). */
        function taskSwap() { var t = G.task, was; if (!t || !t.landed || t.done) return; was = taskWas(t); taskFor(t, t.pid); taskRedo(t, was); }
        /** Влево — другой игрок (ушёл на кухню, играет из другого дома, стесняется): по тем же правилам, кроме уже пропущенных в этом
         *  задании; пропущены все — снова по кругу. Пропущенному — пропуск (p.sk): в следующий раз его не зовут первым (ревью spec-2). */
        function taskOther() {
            var t = G.task, w, was, p0;
            if (!t || !t.landed || t.done || t.pid === '*' || G.pl.length < 2) return;
            was = taskWas(t);
            t.ex.push(t.pid);
            w = quizTaskWho(G.pl, false, t.ex);
            if (!w) { t.ex = [t.pid]; w = quizTaskWho(G.pl, false, t.ex); }
            if (!w) return;
            p0 = byPid(t.pid);
            if (p0) p0.sk = (p0.sk || 0) + 1;
            taskFor(t, w);
            taskRedo(t, was);
        }
        /** Что было на экране до «вправо/влево»: эти фразы, если ещё не озвучены, больше не запрашиваются (ревью logic-1). */
        function taskWas(t) { var p = t.pid === '*' ? null : byPid(t.pid); return { say: t.say, done: p ? quizTaskDoneSay(p) : '' }; }
        /** Новое задание на экране сразу: 90 с и защита ОК — заново, прежнее ведущий не дочитывает. Голос — только задание, на котором
         *  ведущий остановился: через QZ_TASK_SAY_MS после последнего нажатия (бесплатный ключ Gemini даёт мало запросов в минуту, лишние
         *  оборачиваются тишиной в нужной фразе — ревью logic-1); прежние фразы, ещё не озвученные, больше не запрашиваются. */
        function taskRedo(t, was) {
            var p = t.pid === '*' ? null : byPid(t.pid);
            t.at = Date.now();
            taskSeen(t);
            taskPaint(t);
            appear(E.pause);
            quizHush();
            if (was) { quizTtsForget(was.say); if (was.done !== (p ? quizTaskDoneSay(p) : '')) quizTtsForget(was.done); }
            clearTimeout(timers.tv);
            timers.tv = setTimeout(function () { taskVoice(t); }, QZ_TASK_SAY_MS);
            paint();
        }
        /** Голос задания после «вправо/влево» — ведущий остановился на нём; аплодисменты этому игроку — заранее. */
        function taskVoice(t) {
            var p;
            if (dead || qz().paused || G.task !== t || G.ph !== 'task' || !t.landed || t.done) return;
            p = t.pid === '*' ? null : byPid(t.pid);
            quizSay(t.say);
            if (p) quizTtsPre(quizTaskDoneSay(p), { low: true, first: true });
        }
        /** «Продолжить игру» после паузы: то же задание тому же игроку, без рулетки; ведущий читает его снова, 90 с — заново. */
        function taskShow() {
            var t = G.task;
            if (!t || t.done) return ask();
            if (t.mand) return mandShow(t, t.st === 'intro' ? 'music' : t.st);   // вступление и музыка — музыка заново (новые 6–20 с)
            setPh('task');
            txt(E.sub, 'Задание Деда Мороза');
            push(); G.taskBeat = Date.now();                       // телефоны: из «Пауза» — снова таблица
            t.landed = false;
            taskLand(t);
            paint();
        }
        function taskHint() {
            var t = G.task, h, left;
            if (!t) return '';
            if (t.mand) return mandHint(t);
            if (t.done) return 'ОК — следующий вопрос';
            if (!t.landed) return 'ОК — сразу к заданию';
            h = t.pid === '*' ? 'ОК — молодцы, всем +' + QZ_TASK_ALL + ' · вправо — другое задание' : 'ОК — молодец, +' + QZ_TASK_PTS + (G.pl.length > 1 ? ' · влево — другой игрок' : '') + ' · вправо — другое задание';
            left = Math.ceil((QZ_TASK_MAX - (Date.now() - t.at)) / 1000);
            return left <= 30 ? h + ' · дальше через ' + Math.max(0, left) + ' с' : h;
        }

        /* --- «Горячий мандарин» (вместо рулетки, bs_quiz_task = 'mand') ---
         * Фаза та же — task: телефоны видят таблицу; пауза, куранты, «Закончить» и выход — как у рулетки. Шаг перерыва — t.st:
         * intro → music → stop → task. Таймеры: timers.md — шаг (ожидание вступления, конец музыки, 20 с «Стоп!»), timers.tk — раз в
         * секунду (куранты, 90 с задания, пульс телефонам, подсказка), timers.tv — голос задания после нажатий; все снимает clearAll,
         * а экран, закрытый другой активностью, их останавливает (this.pause) и запускает заново (this.start → mandShow; ревью B4).
         * Новых узлов нет: заголовок — E.pauseT, текст — E.tk, мандарин и вспышка — ::before/::after (бюджет DOM ≤200). */
        function mandGo(k) {
            var t = G.task = { mand: true, st: 'intro', first: !k, kind: '', text: '', say: '', pre: '', poem: false, landed: false, done: false, at: 0, t0: 0, ms: 0, snd: false, tune: null };
            G.taskNext = null;
            mandShow(t, 'intro');
            mandPre(t);
        }
        /** Впрок, с начала перерыва (ревью T:gap6, B7a): задание для всех — выбрано заранее (его берут ОК в «Стоп!» и 20 с без нажатий),
         *  его фраза и стишок (ещё не прочитан за вечер, в игре есть «Ребёнок») озвучиваются, пока идут вступление и музыка; голос
         *  задания не отстаёт от экрана. Выбор не отмечает: отмечает показ (mandSeen). */
        function mandPre(t) {
            var A = QZ_TASKS.all;
            t.pre = A[quizTaskText(A, G.taskUsed.all, quizRnd, false, -1)];
            quizTtsPre(quizMandSay('all', t.pre), { low: true });
            if (!G.poem && quizPoemDue(Date.now()) && G.pl.some(function (p) { return !!p.kid; })) quizTtsPre(quizMandSay('kid', QZ_TASKS.kid[0]), { low: true });
        }
        /** Шаг st на экран: с вопроса — вступление; после паузы — музыка заново, «Стоп!» и задание — те же, их часы — заново. */
        function mandShow(t, st) {
            clearTimeout(timers.md); clearTimeout(timers.tv);
            if (dead || G.task !== t || t.done) return;
            setPh('task');
            txt(E.sub, 'Горячий мандарин');
            push(); G.taskBeat = Date.now();                       // телефоны: таблица (и из «Паузы»)
            quizTickMode(false); quizQuiet(true);                  // фоновая музыка молчит весь перерыв (снимает clearAll)
            if (st === 'intro') mandIntro(t);
            else if (st === 'music') mandMusic(t);
            else if (st === 'stop') mandStop(t, true);
            else mandTask(t, t.kind || 'all', true);
            mandTick(t);
        }
        /** Вступление: «Горячий мандарин!» и голос; музыка — когда ведущий договорит, но не раньше 3 с и не позже 4 с от начала. Первый
         *  перерыв игры — с правилом (на экране и голосом), не раньше 7 с и не позже 12 с: прочесть и взять мандарин (ревью U:gap2, U:gap3). */
        function mandIntro(t) {
            t.st = 'intro'; t.t0 = Date.now();
            mandPaint(t);
            appear(E.pause);
            quizSfx('new');
            quizSay(quizMandHi());
            if (t.first) quizSay(QZ_SAY_MRULE, true);
            timers.md = setTimeout(function () { mandWait(t); }, t.first ? QZ_MAND_READ1 : QZ_MAND_READ);
            paint();
        }
        function mandWait(t) {
            var d = Date.now() - t.t0, R = t.first ? QZ_MAND_READ1 : QZ_MAND_READ, I = t.first ? QZ_MAND_INTRO1 : QZ_MAND_INTRO;
            clearTimeout(timers.md);
            if (dead || G.task !== t || G.ph !== 'task' || t.st !== 'intro' || t.done) return;
            if (d < 0) { t.t0 = Date.now(); d = 0; }                    // часы ТВ отвели назад — ждём заново, а не на размер скачка
            if (d >= I || (d >= R && !quizBusy())) return mandMusic(t);
            timers.md = setTimeout(function () { mandWait(t); }, Math.max(50, Math.min(200, I - d)));
        }
        /** Музыка: весёлый мотив по кругу 6–20 с наугад (без отсчёта), потом — резкий «Стоп!». Звука нет — то же по часам ТВ. */
        function mandMusic(t) {
            clearTimeout(timers.md);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            quizDrop();                                            // вступление ещё не зазвучало — уже не нужно (звучащее договорит, мотив под ним тише)
            t.st = 'music'; t.t0 = Date.now(); t.ms = quizMandMs();
            if (!t.tune) t.tune = quizMandTune(G.qs);
            t.snd = quizMandPlay(t.tune, t.ms) > 0;
            mandPaint(t);
            timers.md = setTimeout(function () { mandStop(t); }, t.ms);
            paint();
        }
        /** «Стоп! У кого мандарин?»: мотив оборван, короткий звук, крупно и со вспышкой; 20 с без нажатий — задание для всех.
         *  again — снова после паузы: без звука «стоп», 20 с — заново. */
        function mandStop(t, again) {
            clearTimeout(timers.md);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            quizMelStop();
            t.st = 'stop'; t.t0 = Date.now();
            quizHushVoice();
            if (!again) quizSfx('end');
            mandPaint(t);
            quizSay(QZ_SAY_MSTOP);
            timers.md = setTimeout(function () { mandTask(t, 'all'); }, QZ_MAND_STOP);
            paint();
        }
        /** Задание тому, у кого мандарин: kind — kid (малышу), adult (взрослому), all (для всех); тот же вид ещё раз — другое задание;
         *  keep — то же снова (после паузы). Текст — те же списки и память вечера, что у рулетки; для всех — сперва выбранное заранее
         *  (mandPre); малышу — стишок, пока он не прочитан за вечер (один раз за перерыв: «влево» ещё раз — другое детское). 90 с и
         *  защита ОК — заново; голос — через QZ_TASK_SAY_MS одному заданию, на котором остановились (бесплатный ключ Gemini — ревью logic-1). */
        function mandTask(t, kind, keep) {
            var was = t.say, list, i;
            clearTimeout(timers.md); clearTimeout(timers.tv);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            if (!keep || !t.text) {
                list = QZ_TASKS[kind];
                if (kind === 'all' && t.pre && t.pre !== t.text) i = list.indexOf(t.pre);
                else i = kind === 'kid' && !t.poem && !G.poem && quizPoemDue(Date.now()) ? 0 : quizTaskText(list, G.taskUsed[kind], quizRnd, kind === 'kid', t.kind === kind ? list.indexOf(t.text) : -1);
                if (kind === 'all') t.pre = '';
                t.kind = kind; t.text = list[i]; t.say = quizMandSay(kind, t.text);
                mandSeen(t);
            }
            t.st = 'task'; t.at = Date.now();
            mandPaint(t);
            appear(E.pause);
            quizHushVoice();
            if (was && was !== t.say) quizTtsForget(was);
            timers.tv = setTimeout(function () { mandVoice(t); }, keep ? 0 : QZ_TASK_SAY_MS);
            paint();
        }
        /** Задание показано: текст — в память вечера (как у рулетки); стишок — нет (засчитает ОК — mandDone), только в этом перерыве он
         *  больше не выпадает (ревью B2, B5: автоповтор «влево» и проба днём не тратят стишок вечера). */
        function mandSeen(t) { if (t.kind === 'kid' && t.text === QZ_TASKS.kid[0]) t.poem = true; else taskSeen(t); }
        function mandVoice(t) { if (!dead && !qz().paused && G.task === t && G.ph === 'task' && t.st === 'task' && !t.done) quizSay(t.say); }
        /** Задание для всех, выбранное заранее и так и не показанное, — его фраза больше не нужна (если ещё озвучивается). */
        function mandPreDrop(t) { if (t.pre) { quizTtsForget(quizMandSay('all', t.pre)); t.pre = ''; } }
        /** ОК — молодцы: каждому по +200 (кто держал мандарин, ТВ не знает), аплодисменты; «Всем по +200 очков!» — не меньше 3,5 с.
         *  Стишок — прочитан: засчитан за вечер. */
        function mandDone(t) {
            var i;
            clearTimeout(timers.md); clearTimeout(timers.tv); clearTimeout(timers.tk);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            t.done = true; t.doneAt = Date.now();
            if (t.kind === 'kid' && t.text === QZ_TASKS.kid[0]) taskSeen(t);
            for (i = 0; i < G.pl.length; i++) G.pl[i].s += QZ_TASK_ALL;
            mandPaint(t);
            quizHush(); quizTtsForget(t.say); mandPreDrop(t); quizSfx('win');
            quizSay(QZ_SAY_DONE_ALL);
            push();
            G.taskBeat = Date.now(); G.sayAfter = true;
            afterVoice(ask, QZ_TASK_SHOW);
            paint();
        }
        /** 90 с задание без ОК (гости заняты или ушли) — дальше вопрос, без очков. */
        function mandEnd(t) {
            clearTimeout(timers.md); clearTimeout(timers.tv); clearTimeout(timers.tk);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            t.done = true; t.doneAt = Date.now();
            quizHush(); quizTtsForget(t.say); mandPreDrop(t);
            ask();
        }
        /** Раз в секунду: 31 декабря после 23:55 — куранты (мотив и часы перерыва — стоп); 90 с задания; через интернет — то же
         *  состояние телефонам не реже раза в 30 с (без вестей 60 с quiz.html пишет «Нет связи с телевизором»); подсказка. */
        function mandTick(t) {
            var now = Date.now();
            clearTimeout(timers.tk);
            if (dead || G.task !== t || G.ph !== 'task' || t.done) return;
            if (!G.chimed && quizChimes(new Date())) { t.done = true; quizHush(); mandPreDrop(t); return ask(); }   // куранты покажет ask
            if (now < t.t0) t.t0 = now;                                        // часы ТВ отвели назад — шаги не растягиваются
            if (now < t.at) t.at = now;
            if (now < G.taskBeat) G.taskBeat = now;
            if (t.st === 'task' && now - t.at >= QZ_TASK_MAX) return mandEnd(t);
            if (G.net && now - G.taskBeat >= QZ_TASK_BEAT - 1000) { G.taskBeat = now; netPub(netSt(stOut())); }
            paint();
            timers.tk = setTimeout(function () { mandTick(t); }, 1000);
        }
        /** ОК: вступление — музыка сразу, ведущий замолкает (ведущий сам начал игру — вступление поверх мотива не звучит); музыка —
         *  «Стоп!» сразу; «Стоп!» — задание для всех; задание — молодцы (+200 всем). Первую секунду вступления, музыки и «Стоп!» и
         *  1,5 с после показа задания ОК не берём: двойное нажатие и дребезг пульта не съедают шаг (ревью B3, U1, T1). */
        function mandEnter(t) {
            var now = Date.now();
            if (t.st === 'intro' || t.st === 'music' || t.st === 'stop') {
                if (now >= t.t0 && now - t.t0 < QZ_MAND_GUARD) return;
                if (t.st === 'intro') { quizHushVoice(); return mandMusic(t); }
                return t.st === 'music' ? mandStop(t) : mandTask(t, 'all');
            }
            if (now >= t.at && now - t.at < QZ_TASK_GUARD) return;
            mandDone(t);
        }
        /** «Стоп!» и задание — одни и те же стрелки (ревью U:gap1, B:gap1, B:gap2): влево — малышу, вправо — взрослому, вниз и вверх — для
         *  всех; в задании та же стрелка ещё раз — другое задание того же вида. Стрелки в «Стоп!» — сразу (ревью B:gap3; ОК — через 1 с:
         *  дребезг ОК, остановившего музыку, не выбирает задание сам); автоповтор стрелки — задания того же вида. */
        function mandMove(t, dir) {
            if (t.done || (t.st !== 'stop' && t.st !== 'task')) return;
            mandTask(t, dir === 'left' ? 'kid' : dir === 'right' ? 'adult' : 'all');
        }
        /** Экран шага: заголовок (E.pauseT, золотом) и текст (E.tk); классы корня — мандарин (::before блока), он ходит под музыку,
         *  «Стоп!» — крупно со вспышкой (::after корня). Задание малышу и взрослому — «У кого мандарин —» / «прочитай…». */
        function mandPaint(t) {
            var st = t.done ? 'done' : t.st;
            txt(E.pauseT, st === 'stop' ? 'Стоп!' : st === 'done' ? 'Молодцы!' : st === 'task' ? (t.kind === 'all' ? QZ_TASK_WHO_ALL : QZ_MAND_WHO) : 'Горячий мандарин!');
            E.pauseT.style.color = '';
            txt(E.tk, st === 'intro' ? 'Передавайте мандарин по кругу!' + (t.first ? ' ' + QZ_SAY_MRULE : '') : st === 'music' ? 'Передавайте мандарин!' : st === 'stop' ? 'У кого мандарин?' : st === 'done' ? 'Всем по +' + QZ_TASK_ALL + ' очков!' :
                t.kind === 'all' ? t.text : t.text.charAt(0).toLowerCase() + t.text.slice(1));
            flip(html, 'bs-qz--mand', true); flip(html, 'bs-qz--mpass', st === 'music'); flip(html, 'bs-qz--mstop', st === 'stop');
        }
        /** Подсказка шага; в музыке «остановить музыку» — только пока мотив правда звучит (звук уснул — «„Стоп!“ сразу», ревью B7c). */
        function mandHint(t) {
            var h, left;
            if (t.done) return 'ОК — следующий вопрос';
            if (t.st === 'intro') return QA ? 'ОК — включить музыку сразу' : 'ОК — начать сразу';
            if (t.st === 'music') return t.snd && quizMandOn() ? 'ОК — остановить музыку' : 'ОК — «Стоп!» сразу';
            if (t.st === 'stop') return 'Влево — задание малышу · вправо — задание взрослому · ОК — задание для всех';
            h = 'ОК — молодцы, всем +' + QZ_TASK_ALL + ' · влево — малышу · вправо — взрослому · вниз — для всех';
            left = Math.ceil((QZ_TASK_MAX - (Date.now() - t.at)) / 1000);
            return left <= 30 ? h + ' · дальше через ' + Math.max(0, left) + ' с' : h;
        }
        function final() {
            var l = G.pl.slice().sort(function (a, b) { return b.s - a.s; });
            clearAll();
            G.cur = null;
            setPh('final');
            area = 'fin'; G.fb = 0;
            paintFinal();
            appear(E.final);
            push();
            quizTickMode(false); if (l[0] && l[0].s > 0) quizSfx('win');      // фанфары — когда есть победитель
            quizSay(finalText());
            quizTtsPre(quizHello(true), { low: true });   // «Ещё одна игра!» — заранее
            paint();
        }
        /* «Бой курантов»: 31 декабря после 23:55 игра встаёт, на экране отсчёт до полуночи по часам ТВ, в полночь — «С Новым годом!» */
        function chimes() {
            G.chimed = true;
            setPh('pause');
            txt(E.sub, subQ());                                    // наверху — набор, а не «Горячий мандарин» или «Задание Деда Мороза» (тестер T3)
            push();
            var tick = function () {
                var d = new Date(), mid = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0).getTime(), left = mid - d.getTime(), m, s;
                if (dead || G.ph !== 'pause') return;
                if (d.getMonth() === 0 && d.getDate() === 1) { txt(E.pauseT, 'С Новым годом!'); quizSay(quizHo('С Новым годом! Счастья, здоровья и чудес! А теперь продолжаем игру.')); G.sayAfter = true; afterVoice(ask, 12000); return; }
                m = Math.floor(left / 60000); s = Math.floor(left / 1000) % 60;
                txt(E.pauseT, 'До Нового года ' + m + ':' + (s < 10 ? '0' : '') + s);
                timers.next = setTimeout(tick, 1000 - (d.getTime() % 1000) + 5);
            };
            quizSay('Внимание! Скоро полночь. Остановим игру и встретим Новый год вместе!');
            tick();
            paint();
        }
        function toLobby() {
            clearAll(); quizHush(); quizMusicStop();
            G.cur = null; G.qs = []; G.task = null; G.taskNext = null;
            for (var i = 0; i < G.pl.length; i++) G.pl[i].s = 0;
            setPh('lobby'); area = G.pl.length ? 'start' : 'set';
            paintLobby(); push();
        }
        function clearAll() { clearTimeout(timers.step); clearTimeout(timers.next); clearTimeout(timers.cnt); clearTimeout(timers.mel); clearTimeout(timers.tk); clearTimeout(timers.tv); clearTimeout(timers.md); quizQuiet(false); }   // и «Горячий мандарин»: его часы, тишина фона
        /** Дальше по игре — не раньше min; ведущий ещё говорит — когда договорит (+ QZ_AFTER), но не позже min + QZ_WAIT
         *  (владелец 2026-12-30: «перебивает, не заканчивая — нужна пауза»). Голоса нет — как раньше, через min. */
        function afterVoice(fn, min) {
            var t0 = Date.now();
            clearTimeout(timers.next);
            (function chk() {
                var d = Date.now() - t0, rest;
                if (dead) return;
                if (d < 0) { t0 = Date.now(); d = 0; }                      // часы ТВ отвели назад — ждём заново, а не на размер скачка
                if (d < min) { timers.next = setTimeout(chk, min - d); return; }
                if (d < min + QZ_WAIT) {
                    if (quizBusy()) { timers.next = setTimeout(chk, 250); return; }
                    rest = (qz().quietAt || 0) + QZ_AFTER - Date.now();
                    if (rest > 0) { timers.next = setTimeout(chk, Math.min(rest, min + QZ_WAIT - d)); return; }
                }
                fn();
            })();
        }

        /* --- рисование --- */
        function paintChip(c, p, sub) {
            flip(c, 'hide', !p);
            if (!p) return;
            c.bsD.style.background = c.style.borderColor = QZ_COLORS[p.c] || QZ_COLORS[0];
            txt(c.bsD, (p.n.charAt(0) || '?').toUpperCase());
            txt(c.bsN, p.n);
            flip(c, 'bs-qz__pc--kid', !!p.kid);                  // «Ребёнок» — значок «+5 с» (CSS), без эмодзи
            txt(c.bsS, sub || '');
        }
        function paintLobby() {
            var i, v = !!quizKey(), on = lsGet(QZ_VOICE) !== '0', vol = quizGet(QZ_VOL, QZ_VOLS, 100), ss = sets();
            if (ss.indexOf(G.set) < 0) G.set = ss[0];
            txt(E.sub, setName(G.set) + ' · ' + quizWord(G.N, 'вопрос', 'вопроса', 'вопросов'));
            for (i = 0; i < QZ_MAX; i++) paintChip(E.lc[i], G.pl[i]);
            txt(E.plT, G.pl.length ? 'Игроки · ' + G.pl.length + ' из ' + QZ_MAX : 'Игроки — ждём первого');
            txt(E.rows.set.bsK, 'Набор'); txt(E.rows.set.bsV, '‹ ' + setName(G.set) + ' ›');
            txt(E.rows.num.bsK, 'Вопросов'); txt(E.rows.num.bsV, '‹ ' + G.N + ' ›');
            txt(E.rows.task.bsK, 'Задания гостям'); txt(E.rows.task.bsV, { off: '‹ Выкл ›', roul: '‹ Рулетка ›', mand: '‹ Мандарин ›' }[quizTaskMode()]);   // 14 знаков: «Задания для гостей» не влезло бы в 9,5em
            txt(E.rows.voice.bsK, 'Голос ведущего'); txt(E.rows.voice.bsV, !v ? 'Включить голос ведущего (QR)' : quizVoiceDown() ? 'Голос недоступен — ОК: новый ключ' : on ? '‹ Вкл ›' : '‹ Выкл ›');
            txt(E.rows.vol.bsK, 'Громкость голоса'); txt(E.rows.vol.bsV, '‹ ' + vol + '% ›');
            flip(E.rows.vol, 'hide', !v || !on);
            // «Не открывается?» — другой способ (Wi‑Fi ↔ интернет) или другая ссылка, где Wi‑Fi нет (правило 17)
            txt(E.rows.way.bsK, 'Не открывается?'); txt(E.rows.way.bsV, G.lanOk || G.wait ? 'Другой способ' : 'Другая ссылка');
            flip(E.rows.way, 'hide', !wayOn());
            txt(E.start, G.lost ? 'Начать заново' : 'Начать игру');
            flip(E.start, 'bs-qz__btn--off', !G.lost && (!G.pl.length || !hasRoom()));
            flip(E.plBox, 'bs-qz__pls--many', G.pl.length > 4);   // 5–8 игроков с длинными именами — плашки мельче, «Начать игру» остаётся на экране (ревью)
            if (rowsList().indexOf(area) < 0) area = G.pl.length ? 'start' : 'set';
            if (G.plAt >= G.pl.length) G.plAt = Math.max(0, G.pl.length - 1);
            paint();
        }
        function paintQ() {
            var c = G.cur, i, N = G.qs.length;
            txt(E.prog, 'Вопрос ' + (G.i + 1) + ' из ' + N + (c.x2 ? ' · очки ×2' : ''));
            txt(E.sec, Math.round(c.T / 1000) + ' с');
            txt(E.q, c.q.q);
            appear(E.play);
            for (i = 0; i < 4; i++) { txt(E.a[i].bsT, c.a[i]); txt(E.a[i].bsC, ''); flip(E.a[i], 'bs-qz__a--ok', false); flip(E.a[i], 'bs-qz__a--no', false); }
            flip(E.ans, 'bs-qz__ans--off', true);
            eqOff(); txt(E.count, Math.round(QZ_GO / 1000)); flip(E.count, 'hide', false);
            E.fill.style.webkitTransition = E.fill.style.transition = 'none';
            E.fill.style.webkitTransform = E.fill.style.transform = 'scaleX(1)';
            txt(E.x, '');
            paintGot();
            txt(E.sub, subQ());
            paint();
        }
        /** Подпись наверху во время игры: набор и сколько вопросов. */
        function subQ() { return setName(G.set) + ' · ' + quizWord(G.qs.length, 'вопрос', 'вопроса', 'вопросов'); }
        function paintGot() {
            var c = G.cur, i, n = 0, p;
            if (!c) return;
            for (i = 0; i < c.who.length; i++) if (c.ans.hasOwnProperty(c.who[i])) n++;
            txt(E.got, 'Ответили ' + n + ' из ' + c.who.length);
            for (i = 0; i < QZ_MAX; i++) { p = G.pl[i]; paintChip(E.pc[i], p, ''); flip(E.pc[i], 'bs-qz__pc--on', !!p && c.ans.hasOwnProperty(p.pid)); }
        }
        function paintRev() {
            var c = G.cur, i, p, r, fast = byPid(c.fast);
            for (i = 0; i < 4; i++) { flip(E.a[i], 'bs-qz__a--ok', i === c.c); flip(E.a[i], 'bs-qz__a--no', i !== c.c); txt(E.a[i].bsC, String(c.cnt[i])); }
            eqOff(); flip(E.count, 'hide', true); flip(E.ans, 'bs-qz__ans--off', false);
            txt(E.sec, '');
            E.fill.style.webkitTransition = E.fill.style.transition = 'none';
            E.fill.style.webkitTransform = E.fill.style.transform = 'scaleX(0)';
            txt(E.x, c.q.x || '');
            txt(E.got, fast ? 'Быстрее всех: ' + fast.n + ' · ' + String(Math.round(c.ans[fast.pid].t / 100) / 10).replace('.', ',') + ' с' : 'Никто не ответил верно');
            for (i = 0; i < QZ_MAX; i++) { p = G.pl[i]; r = p && c.res[p.pid]; paintChip(E.pc[i], p, r ? (r.ok ? '+0' : '0') : ''); flip(E.pc[i], 'bs-qz__pc--on', !!(r && r.ok)); }   // за вопрос; всего — в таблице и на телефонах
            countUp(c, 0);
            paint();
        }
        /** Очки на фишках растут за ~0,8 с (12 шагов; меняется только текст фишек). */
        function countUp(c, k) {
            var i, p, r, f = Math.min(1, k / 12);
            clearTimeout(timers.cnt);
            if (dead || G.cur !== c || G.ph !== 'rev') return;
            for (i = 0; i < QZ_MAX; i++) { p = G.pl[i]; r = p && c.res[p.pid]; if (r && r.ok) txt(E.pc[i].bsS, '+' + Math.round(r.p * f)); }
            if (f < 1) timers.cnt = setTimeout(function () { countUp(c, k + 1); }, 66);
        }
        /** Перезапустить появление (CSS-анимация только transform/opacity). */
        function appear(el) { flip(el, 'bs-qz--in', false); void el.offsetWidth; flip(el, 'bs-qz--in', true); }
        function paintBoard() {
            var l = G.pl.slice().sort(function (a, b) { return b.s - a.s; }), pl = places(), i, row, p;
            txt(E.bT, 'Таблица после ' + quizWord(G.i, 'вопроса', 'вопросов', 'вопросов'));
            for (i = 0; i < QZ_MAX; i++) {
                row = E.br[i]; p = l[i];
                flip(row, 'hide', !p);
                if (!p) continue;
                txt(row.bsP, pl[p.pid].pl); row.bsD.style.background = QZ_COLORS[p.c]; txt(row.bsD, (p.n.charAt(0) || '?').toUpperCase()); txt(row.bsN, p.n); txt(row.bsS, p.s);
            }
        }
        function paintFinal() {
            var g = quizPodium(G.pl), i, x, p, e;
            flip(E.podB, 'hide', !g.length); flip(E.draw, 'hide', !!g.length);
            for (i = 0; i < 3; i++) {
                e = E.pod[i]; x = g[i]; p = x ? x.ps[0] : null;
                flip(e, 'bs-qz__pd--empty', !x);
                e.bsD.style.background = p ? QZ_COLORS[p.c] : 'transparent';
                txt(e.bsD, p ? (x.ps.length > 1 ? String(x.pl) : (p.n.charAt(0) || '?').toUpperCase()) : '');   // ничья на месте — номер места (тестер)
                txt(e.bsN, x ? x.ps.map(function (q) { return q.n; }).join(', ') : '');
                txt(e.bsS, x ? quizWord(x.s, 'очко', 'очка', 'очков') : '');
                txt(e.bsB, x ? String(x.pl) : '');
            }
        }
        /* фокус: свой (без Navigator) — один элемент с классом focus */
        function wayOn() { return quizNetOn() && !G.lost && (G.wait || hasRoom()); }
        function rowsList() { var o = []; if (G.pl.length) o.push('pl'); if (wayOn()) o.push('way'); o.push('set', 'num', 'task', 'voice'); if (quizKey() && lsGet(QZ_VOICE) !== '0') o.push('vol'); o.push('start'); return o; }
        function focusEl() {
            if (G.ph === 'lobby') {
                if (area === 'pl') return E.lc[Math.min(G.plAt, G.pl.length - 1)] || null;
                if (area === 'start') return E.start;
                return E.rows[area] || null;
            }
            if (G.ph === 'final') return E.fb[G.fb];
            return null;
        }
        function paint() {
            var el = focusEl(), h;
            if (fEl && fEl !== el) flip(fEl, 'focus', false);
            fEl = el;
            if (el) flip(el, 'focus', true);
            h = G.ph === 'lobby' ? (area === 'pl' ? 'ОК на игроке — убрать его из игры' : area === 'start' ? (G.lost ? 'ОК — начать заново: появится новый QR-код' : !hasRoom() ? (G.wait ? 'Готовим QR-код для телефонов…' : 'Телефонам некуда подключиться — игру не начать') : G.pl.length ? 'ОК — начать игру' : 'Ждём игроков: отсканируйте QR-код телефоном') :
                area === 'task' ? { off: 'Без заданий — вопросы идут подряд', roul: 'Рулетка выбирает гостя, Дед Мороз даёт ему задание', mand: 'Мандарин по кругу под музыку, на «Стоп!» — задание' }[quizTaskMode()] + ' · влево и вправо — выбрать' :
                area === 'voice' ? (!quizKey() ? 'ОК — подключить свой ключ Gemini с телефона' : 'ОК — сменить ключ Gemini · влево и вправо — вкл/выкл') : area === 'way' ? (G.lanOk || G.wait ? 'ОК — другой способ: через интернет или по Wi‑Fi' : 'ОК — другая ссылка на ту же игру') : 'Влево и вправо — изменить')
                : G.ph === 'task' ? taskHint() : G.ph === 'board' ? ((G.boardEnd || 0) > Date.now() ? 'ОК — дальше · следующий вопрос через ' + Math.ceil(((G.boardEnd || 0) - Date.now()) / 1000) + ' с' : 'ОК — дальше') : G.ph === 'q' ? '«Назад» — пауза' : G.ph === 'rev' ? 'ОК — следующий вопрос' : G.ph === 'final' ? 'Влево, вправо и ОК — что дальше' : G.ph === 'pause' ? '«Назад» — пауза' : '';
            txt(E.hint, h);
        }
        function move(dir) {
            var l, i;
            if (menuOpen) return;
            if (G.ph === 'task') { if (G.task && G.task.mand) return mandMove(G.task, dir); if (dir === 'right') taskSwap(); else if (dir === 'left') taskOther(); return; }   // вправо — другое задание, влево — другой игрок (мандарин: малышу / взрослому)
            if (G.ph === 'final') { if (dir === 'left') G.fb = Math.max(0, G.fb - 1); if (dir === 'right') G.fb = Math.min(2, G.fb + 1); return paint(); }
            if (G.ph !== 'lobby') return;
            l = rowsList(); i = l.indexOf(area); if (i < 0) i = l.length - 1;
            if (dir === 'up' && i > 0) area = l[i - 1];
            else if (dir === 'down' && i < l.length - 1) area = l[i + 1];
            else if (dir === 'left' || dir === 'right') return change(dir === 'right' ? 1 : -1);
            paint();
        }
        function change(d) {
            var ss = sets(), i, v;
            if (area === 'pl') { G.plAt = Math.max(0, Math.min(G.pl.length - 1, G.plAt + d)); return paint(); }
            if (area === 'way') return wayNext();
            if (area === 'set') { i = (ss.indexOf(G.set) + d + ss.length) % ss.length; G.set = ss[i]; lsSet(QZ_SET, G.set); }
            else if (area === 'num') { i = (QZ_NUMS.indexOf(G.N) + d + QZ_NUMS.length) % QZ_NUMS.length; G.N = QZ_NUMS[i]; lsSet(QZ_NUM, String(G.N)); }
            else if (area === 'task') lsSet(QZ_TASK, quizTaskNext(lsGet(QZ_TASK), d));   // Выкл → Рулетка → Мандарин по кругу
            else if (area === 'voice' && quizKey() && !quizVoiceDown()) { lsSet(QZ_VOICE, lsGet(QZ_VOICE) === '0' ? '1' : '0'); if (lsGet(QZ_VOICE) === '0') quizVoiceOff(); }
            else if (area === 'vol') { v = quizGet(QZ_VOL, QZ_VOLS, 100); i = Math.max(0, Math.min(QZ_VOLS.length - 1, QZ_VOLS.indexOf(v) + d)); lsSet(QZ_VOL, String(QZ_VOLS[i])); quizHush(); quizSay('Так звучит голос ведущего.'); }
            else if (area === 'start') return;
            paintLobby();
        }
        function enter() {
            var now = Date.now();
            if (menuOpen) return;
            if (now >= G.saverAt && now - G.saverAt < QZ_SAVER_OK) return;   // этот ОК снял заставку Lampa — в игру он не идёт (ревью B1)
            if (G.ph === 'lobby') {
                if (area === 'start') return G.lost ? restart() : startGame(false);
                if (area === 'pl') return kickAsk(G.pl[G.plAt]);
                if (area === 'voice') return pairShow();   // ОК — подключить или сменить ключ (владелец 2026-12-30: ключ было не сменить)
                if (area === 'way') return wayNext();
                return change(1);
            }
            if (G.ph === 'task') return taskEnter();
            // ОК — «дальше»: человек сам пропускает — ведущий замолкает сразу (ревью: иначе отстаёт от экрана и теряет вопрос)
            if (G.ph === 'rev') { clearTimeout(timers.next); quizHush(); return next(); }
            if (G.ph === 'board') { clearAll(); quizHush(); return ask(); }
            if (G.ph === 'final') {
                if (G.fb === 0) { area = 'start'; quizHush(); return startGame(true); }   // «Ещё одна игра» — итог не дочитываем
                if (G.fb === 1) { toLobby(); area = 'set'; return paint(); }   // «Другой набор» — фокус на «Набор»
                return quizLeave();
            }
        }
        function kickAsk(p) {
            if (!p) return;
            menuOpen = true;
            Lampa.Select.show({ title: p.n, items: [{ title: 'Убрать из игры', v: 'kick' }, { title: 'Оставить', v: 'keep' }],
                onBack: function () { menuOpen = false; Lampa.Controller.toggle('content'); },
                onSelect: function (it) {
                    menuOpen = false;
                    Lampa.Controller.toggle('content');
                    if (it.v !== 'kick') return;
                    G.pl = G.pl.filter(function (x) { return x !== p; });
                    if (p.net) G.netKick[p.pid] = 1; else G.kick.push(p.pid);   // через интернет — телефон увидит себя в ko
                    paintLobby(); push();
                } });
        }
        /** Голос ведущего: ключ Gemini с телефона тем же QR, что у «YouTube» (sunic.stream/voice/pair.html). */
        function pairShow() {
            var root = div('bs-qz-pair'), q = div('bs-qz-pair__qr', root), note = div('bs-qz-pair__t', root), url;
            var close = function () { ytPairStop(); menuOpen = false; try { Lampa.Modal.close(); } catch (e) {} try { Lampa.Controller.toggle('content'); } catch (e) {} };
            url = ytPairStart({ note: function (t) { txt(note, t); },
                done: function () {
                    close(); lsSet(QZ_VOICE, '1'); quizKeyNew();   // новый ключ — пробуем голос сразу
                    try { Lampa.Noty.show('Голос ведущего включён'); } catch (e) {}
                    quizTtsPre(quizHello(false), { pin: true, low: true });
                    G.pl.forEach(function (p) { quizCases(p.n, function (cs) { p.cs = cs; quizWarm(p); }); });
                    paintLobby();
                },
                old: function () { txt(note, 'Код устарел — откройте окно ещё раз.'); } });
            if (!url) { try { Lampa.Noty.show('Подключение ключа на этом устройстве недоступно'); } catch (e) {} return; }
            txt(note, 'Наведите камеру телефона на QR-код и вставьте свой ключ Gemini из Google AI Studio. Ключ останется только на этом телевизоре.');
            try { Lampa.Utils.qrcode(url, q); } catch (e) {}
            menuOpen = true;
            try { Lampa.Modal.open({ title: 'Голос ведущего', html: $(root), size: 'medium', onBack: close, buttons: [{ name: 'Готово', onSelect: close }] }); } catch (e) { menuOpen = false; log('викторина: окно ключа', e && e.message); }
            // текст и кнопка окна — не меньше 28/19 px (правило 25; общее окно ядра не трогаем — только это)
            try { var px = Math.max(19, Math.round(ytEm() * 1.8 * 10) / 10) + 'px', m = $(root).closest('.modal')[0]; note.style.fontSize = px; if (m) [].forEach.call(m.querySelectorAll('.modal__button'), function (x) { x.style.fontSize = px; }); } catch (e) {}
        }
        function back() {
            if (menuOpen) return;
            if (G.ph === 'lobby') return quizLeave();
            if (G.ph === 'final') return toLobby();
            hold();
            menuOpen = true;
            menuAct = function (v) {
                menuOpen = false; menuAct = null;
                Lampa.Controller.toggle('content');
                if (v === 'lobby') return toLobby();
                if (v === 'exit') return quizLeave();
                resume();
            };
            Lampa.Select.show({ title: 'Пауза', items: [{ title: 'Продолжить игру', v: 'go' }, { title: 'Закончить и вернуться к игрокам', v: 'lobby' }, { title: 'Выйти из викторины', v: 'exit' }],
                onBack: function () { if (menuAct) menuAct('go'); },
                onSelect: function (it) { if (menuAct) menuAct(it.v); } });
        }
        /** Настоящая пауза (ревью ТВ): таймеры стоят, голос молчит, телефоны видят «Пауза», служба не принимает ответы
         *  (состояние не «q» — вопрос закрыт). Вопрос, на котором встали, после паузы задаётся заново со свежими «3‑2‑1». */
        function hold() {
            if (G.ph === 'hold') return;
            G.held = G.ph;
            clearAll(); quizHush(); quizTickMode(false);
            if (G.ph === 'q') G.cur = null;
            setPh('hold');
            txt(E.pauseT, 'Пауза');
            push(); paint();
        }
        function resume() {
            var h = G.held;
            G.held = '';
            if (dead || G.ph !== 'hold') return;
            if (h === 'rev') return next();
            if (h === 'pause') return chimes();
            if (h === 'task') return taskShow();                  // то же задание тому же игроку
            ask();                                                 // q — тот же вопрос заново; board — следующий
        }
        this.start = function () {
            var was;
            if (dead) return;
            was = !!qz().paused;
            qz().paused = false;
            var C = Lampa.Controller;
            C.add('content', {
                link: self,
                toggle: function () { paint(); },
                up: function () { move('up'); }, down: function () { move('down'); },
                left: function () { move('left'); }, right: function () { move('right'); },
                enter: enter, back: back
            });
            C.toggle('content');
            quizUnder(true);
            window.removeEventListener('resize', onResize); window.addEventListener('resize', onResize);
            fit();
            if (/^(q|rev|board|hold|pause|final|task)$/.test(G.ph)) quizMusicOn();   // вернулись в идущую игру — музыка снова
            if (G.ph === 'task' && G.task && G.task.landed && !G.task.done) quizTickMode(true);   // гость выступает — музыка тише
            // мандарин, экран был закрыт другим: вступление и музыка — музыка заново (новые 6–20 с), «Стоп!» и задание — те же, их часы заново (ревью B4)
            if (was && G.ph === 'task' && G.task && G.task.mand && !G.task.done) mandShow(G.task, G.task.st === 'intro' ? 'music' : G.task.st);
            clearInterval(timers.sv); timers.sv = setInterval(saverKeep, QZ_SAVER_MS);   // заставка Lampa не закрывает идущую игру
            // меню закрыли снаружи (поверх открыли другой экран): пульт не должен остаться мёртвым (ревью P3-6)
            if (menuOpen) { menuOpen = false; menuAct = null; if (G.ph === 'hold') back(); }
        };
        this.pause = function () { var c = G.cur; qz().paused = true; quizUnder(false); quizHush(); quizMusicOff(); clearTimeout(timers.mel); flip(E.count, 'bs-qz__eq--on', false); if (c && c.mel) c.melNo = true; if (G.task && G.task.mand && !G.task.done) { clearTimeout(timers.md); clearTimeout(timers.tk); clearTimeout(timers.tv); } clearInterval(timers.sv); };   // экран закрыла другая активность — голос, музыка и мотив молчат, эквалайзер стоит (мотив не повторяем); «Горячий мандарин» — часы перерыва стоят (за чужим экраном ни «Стоп!», ни задания для всех, ни конца 90 с, ни пульса), вернулись — this.start; таймер заставки — не наш
        this.stop = function () {};
        this.destroy = function () {
            var B = quizApi();
            dead = true;
            quizMusicOff();
            (function () { var Z = qz(), k; Z.tq = []; clearTimeout(Z.tqT); Z.tqT = 0; for (k in Z.tts) if (Z.tts.hasOwnProperty(k)) Z.tts[k].pin = false; })();   // закреплённые фразы — до следующей игры не держим
            clearAll(); clearTimeout(timers.poll); clearTimeout(timers.fit); clearTimeout(timers.lob); clearInterval(timers.sv);
            try { var sv = saver(); if (sv && sv.listener) { sv.listener.remove('start', saverStart); sv.listener.remove('stop', saverStop); } } catch (e) {}
            window.removeEventListener('resize', onResize);
            quizVoiceOff(); ytPairStop();
            // телефонам — «игра закончилась» (иначе они ждут до «нет связи»), потом комната закрыта: новая игра — новый код
            if (G.lan && B) { var sec = G.secret; B.quizSvc('POST', '/quiz/state', { secret: sec, seq: ++G.pushN, st: { ph: 'closed', pl: [] } }, function () { setTimeout(function () { B.quizSvc('POST', '/quiz/stop', { secret: sec }, function () {}); }, 400); }); }   // 0,4 с — телефоны между запросами успеют получить «closed»
            else if (G.lost && B) B.quizSvc('POST', '/quiz/stop', { secret: G.secret }, function () {});
            netClose();                                           // телефонам через интернет — тоже «игра закончилась»
            quizUnder(false);
            if (qz().screen === self) qz().screen = null;
            if (html.parentNode) html.parentNode.removeChild(html);
        };
        // для проверок (tests/browser-smoke.mjs --quiz-only)
        this.bs = { move: move, enter: enter, back: back, voiceDown: function () { if (G.ph === 'lobby') paintLobby(); },
            final: function (sc) { G.pl.forEach(function (p) { p.s = sc[p.pid] || 0; }); final(); },   // итоги с заданными очками (раскладка пьедестала)
            // задание Деда Мороза сейчас (с вопроса или ответа; дальше — следующий вопрос, не последний ×2)
            task: function () { if ((G.ph !== 'q' && G.ph !== 'rev') || G.i + 2 >= G.qs.length) return false; clearAll(); quizHush(); if (G.ph === 'q') G.cur = null; G.i++; task(); return true; },
            join: function (m) { onJoin(m || {}); return !!(m && byPid(m.pid)); },   // вход телефона в любой момент (например, во время рулетки)
            pick: function (v) { var f = menuAct; if (!menuOpen || !f) return false; menuAct = null; try { Lampa.Select.close(); } catch (e) {} f(v); return true; }, state: function () { var c = G.cur; return { ph: G.ph, area: area, pl: G.pl.length, i: G.i, n: G.qs.length, lan: G.lan, net: !!G.net, mode: G.mode, wait: G.wait, url: qrUrl(), pubN: G.pubN, fb: G.fb,
            cur: c ? { n: c.n, c: c.c, q: c.q.q, a: c.a.slice(), opened: !!c.opened, res: c.res, fast: c.fast, x2: !!c.x2, mel: c.mel ? c.mel.id : '' } : null, scores: G.pl.map(function (p) { return { n: p.n, s: p.s, pid: p.pid, tk: p.tk || 0, sk: p.sk || 0 }; }),
            task: G.task ? { pid: G.task.pid, kind: G.task.kind, text: G.task.text, landed: !!G.task.landed, done: !!G.task.done, mand: !!G.task.mand, st: G.task.st || '', ms: G.task.ms || 0 } : null }; } };
    }
    /** Уйти с экрана: Lampa восстановила «Викторину» одну (перезапуск) — «Назад» на главную «Стрима», а не «Выход» (тестер). */
    function quizLeave() {
        var n = 0;
        try { n = (Lampa.Activity.all() || []).length; } catch (e) {}
        if (n <= 1) { try { goHome(); return; } catch (e) {} }
        Lampa.Activity.backward();
    }
    function quizUnder(on) { try { document.body.classList[on ? 'add' : 'remove']('bs-qz-on'); } catch (e) {} }
    function quizCss() {
        if (document.getElementById('bs-qz-css')) return;
        var NIGHT = '#0B1326', DUSK = 'rgba(23,33,61,.82)', EVE = '#26345A', SCR = '#F3F5FA', FOG = '#A9B3CB', SUN = '#FFD43B';
        var flex = 'display:-webkit-box;display:-webkit-flex;display:flex', mid = '-webkit-box-align:center;-webkit-align-items:center;align-items:center';
        var grow = '-webkit-box-flex:1;-webkit-flex:1;flex:1;min-width:0', ell = 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
        var wrap = '-webkit-flex-wrap:wrap;flex-wrap:wrap', center = '-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center';
        // колонка, которая растягивает детей по высоте экрана (владелец 2026-12-30: «размеры должны быть динамичные исходя от экрана»)
        var col = flex + ';-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column', fill = '-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto;min-height:0';
        var keep = '-webkit-flex-shrink:0;flex-shrink:0';
        // кольцо фокуса внутри (предки с overflow его не срежут): 4 px жёлтое на тёмном — контраст больше 10:1 (правило 25)
        var RING = 'box-shadow:inset 0 0 0 4px ' + SUN;
        // огонёк гирлянды: лампочка и мягкое свечение того же цвета (прозрачный край — тем же цветом: без серой каймы в старом Chromium)
        // столбики эквалайзера одним фоном: [цвет, где (0–100 %), высота %] — ширина 12 %, стоят на нижнем крае
        var eqBars = function (l) { return 'background-image:' + l.map(function (b) { return 'linear-gradient(' + b[0] + ',' + b[0] + ')'; }).join(',') + ';background-size:' + l.map(function (b) { return '12% ' + b[2] + '%'; }).join(',') + ';background-position:' + l.map(function (b) { return b[1] + '% 100%'; }).join(','); };
        var bulb = function (rgb, x) { var at = ' at ' + x + 'em 1.15em,'; return 'radial-gradient(.38em .52em' + at + 'rgba(' + rgb + ',1) 0,rgba(' + rgb + ',1) 75%,rgba(' + rgb + ',0) 100%),radial-gradient(1.1em 1.1em' + at + 'rgba(' + rgb + ',.45) 0,rgba(' + rgb + ',0) 100%)'; };
        // «Горячий мандарин»: мандарин одним фоном (::before — без картинок и узлов): блик, хвостик, листик, плод; прозрачный край — тем же цветом
        var MAND = 'radial-gradient(.9em .55em at 37% 34%,rgba(255,236,190,.9) 0,rgba(255,236,190,0) 100%),radial-gradient(.32em .32em at 50% 8%,#6D4C2F 0,#6D4C2F 70%,rgba(109,76,47,0) 100%),' +
            'radial-gradient(1.25em .5em at 66% 9%,#3FA34D 0,#3FA34D 72%,rgba(63,163,77,0) 100%),radial-gradient(2.75em 2.6em at 50% 56%,#FFB13B 0,#FF9A1F 45%,#F07C12 94%,rgba(240,124,18,0) 100%)';
        var c = '.bs-qz{position:relative;height:100%;box-sizing:border-box;' + col + ';padding:3.4em 6.4em;padding-top:-webkit-calc(5vh + .4em);padding-top:calc(5vh + .4em);padding-bottom:-webkit-calc(5vh + 3.4em);padding-bottom:calc(5vh + 3.4em);' +
            // по бокам — не меньше 5 % ширины и на широком (21:9) экране, где 1em взят от высоты (на 16:9 — те же 6,4em)
            'padding-left:-webkit-calc(5vw + .4em);padding-left:calc(5vw + .4em);padding-right:-webkit-calc(5vw + .4em);padding-right:calc(5vw + .4em);color:' + SCR + ';background:' + NIGHT + ' radial-gradient(ellipse at 88% 100%,rgba(140,24,40,.45) 0,rgba(140,24,40,0) 45%) no-repeat,radial-gradient(ellipse at 18% 0,#14513A 0,#0C2233 42%,#081020 78%) no-repeat;overflow:hidden;line-height:1.25}' +
            // появление: вопрос и ответы по очереди, пьедестал растёт — только transform/opacity (правило 25)
            '.bs-qz-gar{position:absolute;left:0;right:0;top:0;height:2.6em;pointer-events:none;z-index:0;border-top:.18em solid rgba(20,60,40,.9)}' +
            '.bs-qz-gar:before,.bs-qz-gar:after{content:"";position:absolute;left:0;right:0;top:0;bottom:0;background-repeat:repeat-x;background-size:16em 2.6em;-webkit-animation:qzTw 1.6s steps(2,end) infinite;animation:qzTw 1.6s steps(2,end) infinite}' +
            '.bs-qz-gar:before{background-image:' + bulb('255,77,94', 2) + ',' + bulb('77,227,138', 10) + '}' +
            '.bs-qz-gar:after{background-image:' + bulb('255,210,74', 6) + ',' + bulb('90,184,255', 14) + ';-webkit-animation-delay:.8s;animation-delay:.8s}' +
            '@-webkit-keyframes qzTw{from{opacity:1}to{opacity:.35}}@keyframes qzTw{from{opacity:1}to{opacity:.35}}' +
            '@-webkit-keyframes qzIn{from{opacity:0;-webkit-transform:translateY(.8em)}to{opacity:1;-webkit-transform:none}}@keyframes qzIn{from{opacity:0;transform:translateY(.8em)}to{opacity:1;transform:none}}' +
            '@-webkit-keyframes qzUp{from{-webkit-transform:scaleY(0)}to{-webkit-transform:none}}@keyframes qzUp{from{transform:scaleY(0)}to{transform:none}}' +
            '@-webkit-keyframes qzSn{from{-webkit-transform:translateY(-12vh)}to{-webkit-transform:translateY(112vh)}}@keyframes qzSn{from{transform:translateY(-12vh)}to{transform:translateY(112vh)}}' +
            '.bs-qz--in .bs-qz__q,.bs-qz--in .bs-qz__a,.bs-qz--in .bs-qz__pd,.bs-qz--in .bs-qz__fb,.bs-qz--in .bs-qz__pt,.bs-qz--in .bs-qz__tk{-webkit-animation:qzIn .45s cubic-bezier(.2,.8,.2,1) backwards;animation:qzIn .45s cubic-bezier(.2,.8,.2,1) backwards}' +
            '.bs-qz--in .bs-qz__a0{-webkit-animation-delay:.12s;animation-delay:.12s}.bs-qz--in .bs-qz__a1{-webkit-animation-delay:.2s;animation-delay:.2s}' +
            '.bs-qz--in .bs-qz__a2{-webkit-animation-delay:.28s;animation-delay:.28s}.bs-qz--in .bs-qz__a3{-webkit-animation-delay:.36s;animation-delay:.36s}' +
            '.bs-qz--in .bs-qz__pb{-webkit-transform-origin:50% 100%;transform-origin:50% 100%;-webkit-animation:qzUp .7s cubic-bezier(.2,.8,.2,1) backwards;animation:qzUp .7s cubic-bezier(.2,.8,.2,1) backwards}' +
            '.bs-qz--in .bs-qz__pd2,.bs-qz--in .bs-qz__pd2 .bs-qz__pb{-webkit-animation-delay:.1s;animation-delay:.1s}.bs-qz--in .bs-qz__pd1,.bs-qz--in .bs-qz__pd1 .bs-qz__pb{-webkit-animation-delay:.5s;animation-delay:.5s}' +
            '.bs-qz--in .bs-qz__pd0,.bs-qz--in .bs-qz__pd0 .bs-qz__pb{-webkit-animation-delay:.9s;animation-delay:.9s}.bs-qz--in .bs-qz__fb{-webkit-animation-delay:1.3s;animation-delay:1.3s}' +
            '.bs-qz__sn{position:absolute;top:0;width:2em;height:2em;pointer-events:none;opacity:.35;-webkit-animation:qzSn 16s linear infinite;animation:qzSn 16s linear infinite}' +
            '.bs-qz__sn{background:url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + QZ_ICONS[0].replace(/#0B1326/g, '#fff') + '</svg>') + '") no-repeat 50% 50%;background-size:100% 100%}' +   // своя SVG-снежинка, не знак шрифта
            '.bs-qz__sn0{left:3%}.bs-qz__sn1{left:52%;-webkit-animation-delay:-6s;animation-delay:-6s;-webkit-animation-duration:20s;animation-duration:20s}.bs-qz__sn2{left:90%;-webkit-animation-delay:-11s;animation-delay:-11s}' +
            '.bs-qz--play:not(.bs-qz--rev) .bs-qz__sn{display:none}' +
            'body.bs-qz-on .activity:not(.activity--active),body.bs-qz-on .bs-tn{visibility:hidden}' +
            // шапка ядра — в безопасной зоне, как у «Караоке»; её «Викторина» прячем (своя крупная — на экране)
            'body.bs-stream.bs-qz-on:not(.bs-tn-web) .head__body{padding:5vh 5vw 0}body.bs-stream.bs-qz-on:not(.bs-tn-web) .head__time{margin-top:0}' +
            'body.bs-qz-on .head__title{visibility:hidden}' +
            '.bs-qz .hide{display:none!important}' +
            '.bs-qz__top{' + flex + ';' + mid + ';' + keep + ';margin-bottom:1em}' +
            '.bs-qz__name:before{content:"";display:inline-block;width:1em;height:1em;margin-right:.3em;vertical-align:-.12em;background:url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2l-5 7h3l-4.5 6H10l-4 5h12l-4-5h4.5L14 9h3zM10.8 20h2.4v2.5h-2.4z" fill="#7FD1AE"/></svg>') + '") no-repeat 50% 50%;background-size:100% 100%}' +
            '.bs-qz__name{font-size:2.8em;font-weight:900;margin-right:.6em;white-space:nowrap}' +
            '.bs-qz__sub{font-size:1.8em;color:' + FOG + ';' + ell + '}' +
            '.bs-qz__lobby,.bs-qz__play,.bs-qz__board,.bs-qz__final,.bs-qz__pause{display:none;' + fill + '}' +
            '.bs-qz--hold .bs-qz__pause{display:block}' +
            '.bs-qz--lobby .bs-qz__lobby{' + flex + '}.bs-qz--play .bs-qz__play,.bs-qz--board .bs-qz__board,.bs-qz--final .bs-qz__final{' + col + '}.bs-qz--pause .bs-qz__pause{display:block}' +
            '.bs-qz__left{width:22em;margin-right:3em;text-align:center;' + keep + ';' + col + ';' + center + '}' +   // ширина и QR — fit()
            '.bs-qz__qr{width:20em;height:20em;margin:0 auto;background:#fff;border-radius:1em;overflow:hidden;' + keep + '}' +
            '.bs-qz__qr svg{width:100%;height:100%;display:block}' +
            '.bs-qz__url{font-size:1.8em;margin-top:.5em;word-break:break-all}' +
            '.bs-qz__how{font-size:1.8em;color:' + FOG + ';margin-top:.4em;line-height:1.3}' +
            '.bs-qz__right{' + grow + ';' + col + '}' +
            '.bs-qz__h{font-size:2.6em;font-weight:800;margin-bottom:.4em;' + keep + '}' +
            '.bs-qz__pls{' + flex + ';' + wrap + ';min-height:3.4em;margin-bottom:.4em;font-size:1.4em;' + keep + '}.bs-qz__pls--many{font-size:1em}' +   // игроки в лобби крупнее (до 4)
            '.bs-qz__rows{' + col + ';' + fill + ';' + center + ';margin:.6em 0;font-size:1.2em}' +
            '.bs-qz__pc{' + flex + ';' + mid + ';background:' + DUSK + ';border:.15em solid transparent;border-radius:2em;padding:.2em .9em .2em .2em;margin:0 .6em .6em 0;max-width:26em;-webkit-transition:opacity .3s;transition:opacity .3s}' +
            '.bs-qz__pc.focus{' + RING + '}' +
            '.bs-qz--lobby .bs-qz__pc--kid:after{content:"+5\\00a0с";font-size:1.8em;font-weight:800;color:' + SUN + ';margin-left:.4em;white-space:nowrap}' +
            '.bs-qz__dot{width:1.5em;height:1.5em;border-radius:50%;' + flex + ';' + mid + ';' + center + ';font-size:1.8em;font-weight:800;color:#0B1326;-webkit-flex-shrink:0;flex-shrink:0}' +
            '.bs-qz__pn{font-size:1.8em;margin-left:.4em;' + ell + '}' +
            '.bs-qz__ps{font-size:1.8em;margin-left:.6em;color:' + SUN + ';font-weight:700;white-space:nowrap}' +
            '.bs-qz__row{' + flex + ';' + mid + ';' + fill + ';min-height:3em;max-height:5.5em;padding:0 1em;border-radius:1em;margin-bottom:.3em;background:' + DUSK + '}' +
            '.bs-qz__row.focus{' + RING + '}' +
            '.bs-qz__rk{font-size:1.8em;color:' + FOG + ';width:9.5em;white-space:nowrap;overflow:hidden;-webkit-flex-shrink:0;flex-shrink:0}' +
            '.bs-qz__rv{font-size:1.8em;font-weight:700;' + ell + '}' +
            '.bs-qz__btn{display:inline-block;height:2.2em;line-height:2.2em;padding:0 1.2em;border-radius:1.1em;font-size:1.9em;font-weight:900;background:#D83A44;color:#fff;margin-top:.5em;margin-right:.5em}' +
            '.bs-qz__btn.focus{' + RING + '}' +
            '.bs-qz__lobby .bs-qz__btn{font-size:2.6em;-webkit-align-self:flex-start;align-self:flex-start;' + keep + '}.bs-qz__final .bs-qz__btn{font-size:2.4em}' +
            '.bs-qz__btn--off{background:' + EVE + ';color:' + FOG + '}' +
            '.bs-qz__ph,.bs-qz__bar,.bs-qz__q,.bs-qz__x,.bs-qz__foot{' + keep + '}' +
            '.bs-qz__ph{' + flex + ';' + mid + ';-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between}' +
            '.bs-qz__prog,.bs-qz__secs{font-size:1.8em;color:' + FOG + '}.bs-qz__secs{font-weight:800;color:' + SCR + '}' +
            '.bs-qz__bar{height:.6em;border-radius:.3em;background:' + EVE + ';overflow:hidden;margin:.5em 0 1em}' +
            '.bs-qz__fill{height:100%;background:' + SUN + ';-webkit-transform-origin:0 50%;transform-origin:0 50%}' +
            '.bs-qz__count{position:absolute;right:-webkit-calc(5vw + .08em);right:calc(5vw + .08em);top:2.5em;font-size:5em;line-height:1;font-weight:900;color:' + SUN + '}' +   // справа от вопроса, выше ответов
            // «Что это за мелодия?»: на месте «3‑2‑1» — эквалайзер: два слоя по 3 столбика (::before/::after того же узла — бюджет DOM ≤200);
            // пока звучит мотив, слои ходят вразнобой (только transform: scaleY — правило 25), до и после — стоят
            '.bs-qz__count.bs-qz__eq{width:2em;height:1.4em}' +
            '.bs-qz__eq:before,.bs-qz__eq:after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;background-repeat:no-repeat;-webkit-transform-origin:50% 100%;transform-origin:50% 100%;-webkit-transform:scaleY(.4);transform:scaleY(.4)}' +
            '.bs-qz__eq:before{' + eqBars([['#FF8A7A', 0, 70], ['#F6C86B', 40, 100], ['#7FD1AE', 80, 80]]) + '}.bs-qz__eq:after{' + eqBars([['#8FB8FF', 20, 90], ['#FF8A7A', 60, 60], ['#F6C86B', 100, 85]]) + '}' +
            '.bs-qz__eq--on:before{-webkit-animation:qzEq .42s ease-in-out infinite alternate;animation:qzEq .42s ease-in-out infinite alternate}' +
            '.bs-qz__eq--on:after{-webkit-animation:qzEq .58s ease-in-out -.25s infinite alternate;animation:qzEq .58s ease-in-out -.25s infinite alternate}' +
            '@-webkit-keyframes qzEq{from{-webkit-transform:scaleY(.25)}to{-webkit-transform:scaleY(1)}}@keyframes qzEq{from{transform:scaleY(.25)}to{transform:scaleY(1)}}' +
            '.bs-qz__q{font-size:2.8em;font-weight:900;line-height:1.25;min-height:2.5em;max-height:2.5em;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;margin-bottom:.6em;padding-right:2.4em}' +
            // ответы занимают всё место между вопросом и игроками внизу: две строки карточек растягиваются (align-content: stretch)
            '.bs-qz__ans{' + flex + ';' + wrap + ';' + fill + ';-webkit-align-content:stretch;align-content:stretch;-webkit-box-pack:justify;-webkit-justify-content:space-between;justify-content:space-between}' +
            '.bs-qz__a{width:49%;box-sizing:border-box;' + flex + ';' + mid + ';min-height:6em;border-radius:1.2em;margin-bottom:1em;padding:0 1.4em;color:#0B1326;-webkit-transition:opacity .3s;transition:opacity .3s}' +
            // свои цвета (не красный/синий/жёлтый/зелёный — это узнаваемый вид чужой игры): коралл, мята, золото, небо; тёмный текст #0B1326 — контраст 8–11:1
            '.bs-qz__a0{background:#FF8A7A;background:-webkit-linear-gradient(135deg,#FF9A8C,#FF8A7A);background:linear-gradient(135deg,#FF9A8C,#FF8A7A)}.bs-qz__a1{background:#7FD1AE;background:-webkit-linear-gradient(135deg,#8FDDBB,#7FD1AE);background:linear-gradient(135deg,#8FDDBB,#7FD1AE)}' +
            '.bs-qz__a2{background:#F6C86B;background:-webkit-linear-gradient(135deg,#F8D27E,#F6C86B);background:linear-gradient(135deg,#F8D27E,#F6C86B)}.bs-qz__a3{background:#8FB8FF;background:-webkit-linear-gradient(135deg,#A0C3FF,#8FB8FF);background:linear-gradient(135deg,#A0C3FF,#8FB8FF)}' +
            '.bs-qz__ans--off .bs-qz__a>div{opacity:.3}' +
            '.bs-qz__a--no{opacity:.35}.bs-qz__a--ok{box-shadow:0 0 0 .35em #fff}' +
            '.bs-qz__al{width:5em;height:5em;border-radius:50%;background:rgba(11,19,38,.14) no-repeat 50% 50%;background-size:3em 3em;margin-right:1.2em;-webkit-flex-shrink:0;flex-shrink:0}' +
            QZ_ICONS.map(function (d, i) { return '.bs-qz__al' + i + '{background-image:url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + d + '</svg>') + '")}'; }).join('') +
            '.bs-qz__at{font-size:2.8em;font-weight:800;line-height:1.2;max-height:2.4em;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;' + grow + '}' +   // ответ — до 2 строк, верный читается целиком
            '.bs-qz__ac{font-size:2.2em;font-weight:800;white-space:nowrap;margin-left:.4em}' +
            '.bs-qz__x{font-size:1.8em;color:' + FOG + ';line-height:1.3;max-height:2.6em;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;margin:.1em 0 .4em}' +
            '.bs-qz__got{font-size:1.9em;font-weight:700;margin-bottom:.4em}' +
            '.bs-qz__foot{padding-top:.4em}' +
            '.bs-qz__pcs{' + flex + ';' + wrap + '}' +
            '.bs-qz--play .bs-qz__pc{opacity:.4}.bs-qz--play .bs-qz__pc--on{opacity:1}' +
            '.bs-qz--board .bs-qz__board{' + center + '}.bs-qz__board .bs-qz__h{text-align:center}' +
            // строки таблицы растут по свободной высоте (мало игроков — крупнее), 8 игроков помещаются
            '.bs-qz__br{' + flex + ';' + mid + ';' + fill + ';box-sizing:border-box;width:100%;min-height:3.2em;max-height:7em;padding:0 1.4em;margin:0 auto .5em;border-radius:1em;background:' + DUSK + ';max-width:56em;font-size:1.25em}' +
            '.bs-qz__bp{font-size:2em;font-weight:800;width:2em;color:' + SUN + '}' +
            '.bs-qz__bn{font-size:1.9em;margin-left:.5em;' + grow + ';' + ell + '}' +
            '.bs-qz__bs{font-size:1.9em;font-weight:800}' +
            '.bs-qz__final .bs-qz__h,.bs-qz__fb,.bs-qz__draw{text-align:center}.bs-qz__fb{' + keep + '}' +
            '.bs-qz__draw{font-size:3em;font-weight:900;color:' + SUN + ';' + fill + ';' + flex + ';' + mid + ';' + center + '}' +
            // пьедестал — вся свободная высота: колонки тянутся (stretch), тумба растёт за счёт свободного места (flex-grow),
            // 1 место — выше всех (сверху над ним меньше пустоты: ::before)
            '.bs-qz__pod{' + flex + ';' + center + ';' + fill + ';margin:.5em 0 1.5em}' +
            '.bs-qz__pd{width:32em;margin:0 1.5em;text-align:center;' + col + '}' +
            '.bs-qz__pd:before{content:"";display:block;-webkit-box-flex:.6;-webkit-flex:.6 1 0px;flex:.6 1 0px}.bs-qz__pd1:before{-webkit-box-flex:.4;-webkit-flex:.4 1 0px;flex:.4 1 0px}.bs-qz__pd0:before{-webkit-box-flex:.12;-webkit-flex:.12 1 0px;flex:.12 1 0px}' +
            '.bs-qz__pd>div{' + keep + '}.bs-qz__pd>.bs-qz__pb{-webkit-box-flex:.4;-webkit-flex:.4 0 auto;flex:.4 0 auto}.bs-qz__pd1>.bs-qz__pb{-webkit-box-flex:.6;-webkit-flex:.6 0 auto;flex:.6 0 auto}.bs-qz__pd0>.bs-qz__pb{-webkit-box-flex:.88;-webkit-flex:.88 0 auto;flex:.88 0 auto}' +
            '.bs-qz__pd .bs-qz__dot{margin:0 auto .2em;font-size:3em}' +
            '.bs-qz__pd .bs-qz__pn,.bs-qz__pd .bs-qz__ps{font-size:2.2em}' +
            '.bs-qz__pd .bs-qz__pn{display:block;margin:0;' + ell + '}.bs-qz__pd .bs-qz__ps{display:block;margin:0 0 .3em}' +
            '.bs-qz__pb{background:' + EVE + ';background:-webkit-linear-gradient(top,#3A4C80,#26345A);background:linear-gradient(to bottom,#3A4C80,#26345A);border-radius:.4em .4em 0 0;font-size:2.6em;font-weight:800;color:' + SUN + ';padding-top:.2em}' +
            '.bs-qz__pd0 .bs-qz__pb{height:4.4em}.bs-qz__pd1 .bs-qz__pb{height:3.2em}.bs-qz__pd2 .bs-qz__pb{height:2.2em}' +
            '.bs-qz__pd--empty{display:none}' +   // пустое место не занимает ширину — пьедестал из 1–2 игроков по центру (ревью)
            '.bs-qz__pause{padding-top:6em;text-align:center}.bs-qz__pt{font-size:4em;font-weight:800;color:' + SUN + '}' +
            // «Задание Деда Мороза»: тот же блок — по центру поля: имя (цветом игрока, в одну строку) и задание (до 3 строк);
            // 80/64 px при 1920 и 53/43 px при 1280 (правило 25: не меньше 28/19)
            '.bs-qz__tk{display:none}.bs-qz--task .bs-qz__pause{' + col + ';' + center + ';padding-top:0}' +
            '.bs-qz--task .bs-qz__pt{font-size:5em;line-height:1.2;' + ell + '}' +
            '.bs-qz--task .bs-qz__tk{display:block;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:4em;font-weight:800;line-height:1.25;max-height:3.75em;margin-top:.35em;color:' + SCR + '}' +
            // «Горячий мандарин»: мандарин над текстом (::before того же блока — бюджет DOM ≤200); под музыку он ходит из стороны в сторону,
            // текст пульсирует; «Стоп!» — крупно (112/75 px при 1920/1280) со вспышкой во весь экран (::after корня) — заметно и без звука.
            // Только transform/opacity (правило 25); текст в анимации — по ширине букв (align-self), за безопасную зону не выходит
            '.bs-qz--mand .bs-qz__pause:before{content:"";display:block;width:6em;height:6em;margin:0 auto .5em;' + keep + ';background-image:' + MAND + ';background-repeat:no-repeat}' +
            '.bs-qz--mpass .bs-qz__pause:before{-webkit-animation:qzMandGo .5s ease-in-out infinite alternate;animation:qzMandGo .5s ease-in-out infinite alternate}' +
            '.bs-qz--mpass .bs-qz__tk{-webkit-align-self:center;align-self:center;-webkit-animation:qzPass .5s ease-in-out infinite alternate;animation:qzPass .5s ease-in-out infinite alternate}' +
            '.bs-qz--mstop .bs-qz__pt{font-size:7em;-webkit-align-self:center;align-self:center;-webkit-animation:qzStop .6s cubic-bezier(.2,.8,.2,1) backwards;animation:qzStop .6s cubic-bezier(.2,.8,.2,1) backwards}' +
            '.bs-qz--mstop:after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;background:' + SUN + ';opacity:0;pointer-events:none;-webkit-animation:qzFlash .8s ease-out;animation:qzFlash .8s ease-out}' +
            '@-webkit-keyframes qzMandGo{from{-webkit-transform:translateX(-2.2em) rotate(-14deg)}to{-webkit-transform:translateX(2.2em) rotate(14deg)}}@keyframes qzMandGo{from{transform:translateX(-2.2em) rotate(-14deg)}to{transform:translateX(2.2em) rotate(14deg)}}' +
            '@-webkit-keyframes qzPass{from{-webkit-transform:scale(1)}to{-webkit-transform:scale(1.06)}}@keyframes qzPass{from{transform:scale(1)}to{transform:scale(1.06)}}' +
            '@-webkit-keyframes qzStop{0%{opacity:0;-webkit-transform:scale(.6)}60%{opacity:1;-webkit-transform:scale(1.08)}to{opacity:1;-webkit-transform:none}}@keyframes qzStop{0%{opacity:0;transform:scale(.6)}60%{opacity:1;transform:scale(1.08)}to{opacity:1;transform:none}}' +
            '@-webkit-keyframes qzFlash{from{opacity:.55}to{opacity:0}}@keyframes qzFlash{from{opacity:.55}to{opacity:0}}' +
            '.bs-qz__hint{position:absolute;left:-webkit-calc(5vw + .22em);left:calc(5vw + .22em);right:-webkit-calc(5vw + .22em);right:calc(5vw + .22em);bottom:5vh;font-size:1.8em;color:' + FOG + ';' + ell + '}' +
            '.bs-qz-pair{text-align:center}.bs-qz-pair__qr{width:16em;height:16em;margin:0 auto 1em;background:#fff;border-radius:1em;overflow:hidden}.bs-qz-pair__qr svg{width:100%;height:100%;display:block}' +
            '.bs-qz-pair__t{font-size:1.2em;line-height:1.35}';
        var st = document.createElement('style');
        st.id = 'bs-qz-css';
        st.textContent = c;
        (document.head || document.body).appendChild(st);
    }
