# Онлайн-источники: проверка 2027-01-02

_Отчёт `tools/sources_scan.py`. Код плагинов не выполнялся — только прочитан. В Lampa ничего не добавлено:_
_новый источник подключается только после проверки на ТВ и «да» владельца._

## Наши источники

| Источник | Адреса | Итог |
|---|---|---|
| Z01 | ✅ https://z01.online/live (0.32 с), ✅ http://z01.online/live (0.21 с) | работает |
| Online Mod | ✅ https://nb557.github.io/plugins/online_mod.js (0.09 с), ✅ http://nb557.github.io/plugins/online_mod.js (0.09 с), ✅ https://nb557.surge.sh/online_mod.js (0.57 с), ✅ http://nb557.surge.sh/online_mod.js (0.54 с), ✅ https://cdn.jsdelivr.net/gh/nb557/plugins@main/online_mod.js (0.75 с) | работает |
| VOD (llpp.in) | ✅ https://llpp.in/v/vod.js (1.07 с), ✅ http://llpp.in/v/vod.js (0.92 с) | работает |
| Showy без регистрации | ✅ http://smotret24.ru/online.js (1.21 с), ✅ http://smotret24.com/online.js (1.13 с) | работает |
| MODS's | ✅ https://lampa.stream/modss (0.25 с), ✅ http://lampa.stream/modss (0.25 с), ✅ http://modss.tv (0.25 с) | работает |
| Lampac (akter-black) | ✅ https://lam.akter-black.com/online.js (0.95 с) | работает |
| Lordfilm | ✅ https://cdn.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js (0.04 с), ✅ https://fastly.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js (0.14 с), ✅ https://gcore.jsdelivr.net/gh/lenorio/lenorio@79710d2b24b5633265e9905684700e5bd4bf5724/plugins/lordfilm.js (0.1 с) | работает |
| Lampac (maxvol) | ✅ https://lam.maxvol.pro/online.js (0.71 с) | работает |
| Lampac (mitsu) | ✅ https://beta.mitsu.tv/api/online.js (0.78 с) | работает |
| Lampac (gorsovet26) | ✅ https://lampa.gorsovet26.ru/online.js (0.82 с) | работает |
| Lampac (3set) | ❌ https://kino.3set.online/online.js (0.54 с) | **не отвечает (12 раз подряд)** |
| Lampac (88.218.62.180:9118) | ✅ http://88.218.62.180:9118/online.js (0.66 с) | работает |

**Не отвечают:** Lampac (3set)

## Кандидаты с GitHub (лучшие)

Счёт: живые серверы, свежесть, звёзды; минус — запутанный код, вход, копия Online Mod, KinoPub/Filmix-аккаунт, реклама, украинские источники.

| Счёт | Новый | Плагин | Обновлён | Живые серверы | Пометки |
|---|---|---|---|---|---|
| 7 |  | [krrotofey77/krrotofey77.github.io/lordfilm.js](https://github.com/krrotofey77/krrotofey77.github.io/blob/HEAD/lordfilm.js) `https://krrotofey77.github.io/lordfilm.js` | 2026-12-30 | api.ipify.org, lampa.tv, lordfilm-baza.info, lordfilm26-kino66.lat | — |
| 6 |  | [GideonWhite1029/lampa-desktop/src/plugins/online.js](https://github.com/GideonWhite1029/lampa-desktop/blob/HEAD/src/plugins/online.js) `https://cdn.jsdelivr.net/gh/GideonWhite1029/lampa-desktop@main/src/plugins/online.js` | 2027-01-01 | api.delivembd.ws, cdnmovies.net, filmix.ac, filmixapp.cyou | вход/подписка, свой аккаунт Filmix |
| 5 |  | [a-nemilov/tvplugin/plugin.js](https://github.com/a-nemilov/tvplugin/blob/HEAD/plugin.js) `https://cdn.jsdelivr.net/gh/a-nemilov/tvplugin@main/plugin.js` | 2026-12-24 | anilibria.top, api.kinogram.best, api.tvmaze.com, app.bwa.ad | свой аккаунт Filmix |
| 5 |  | [imjamoe1/imjamoe1.github.io/online_pro.js](https://github.com/imjamoe1/imjamoe1.github.io/blob/HEAD/online_pro.js) `https://imjamoe1.github.io/online_pro.js` | 2026-12-31 | beta.mitsu.tv | — |
| 5 |  | [rrequi3m/lampa_plugins_store/rutube_movies.js](https://github.com/rrequi3m/lampa_plugins_store/blob/HEAD/rutube_movies.js) `https://cdn.jsdelivr.net/gh/rrequi3m/lampa_plugins_store@main/rutube_movies.js` | 2027-01-01 | rutube.ru | — |
| 5 |  | [zholty2011-droid/lampa-kinogo-online/kinogo_online.js](https://github.com/zholty2011-droid/lampa-kinogo-online/blob/HEAD/kinogo_online.js) `https://cdn.jsdelivr.net/gh/zholty2011-droid/lampa-kinogo-online@main/kinogo_online.js` | 2027-01-01 | api.datavex.ws | — |
| 3 |  | [GideonWhite1029/lampa-desktop/src/plugins/online_prestige.js](https://github.com/GideonWhite1029/lampa-desktop/blob/HEAD/src/plugins/online_prestige.js) `https://cdn.jsdelivr.net/gh/GideonWhite1029/lampa-desktop@main/src/plugins/online_prestige.js` | 2027-01-01 | api.delivembd.ws, filmix.ac, filmixapp.cyou, kinobase.org | вход/подписка, свой аккаунт Filmix, украинские источники |
| 2 |  | [VitaliyPA/Pages/filmix.js](https://github.com/VitaliyPA/Pages/blob/HEAD/filmix.js) `https://cdn.jsdelivr.net/gh/VitaliyPA/Pages@main/filmix.js` | 2026-10-28 | back.freebie.tom.ru, cf.freebie.tom.ru, filmix.ac, filmixapp.cyou | вход/подписка, KinoPub (платно), свой аккаунт Filmix |
| 2 |  | [war100ck/war100ck.github.io/Lampa/plugins/online.js](https://github.com/war100ck/war100ck.github.io/blob/HEAD/Lampa/plugins/online.js) `https://war100ck.github.io/Lampa/plugins/online.js` | 2026-11-30 | api.delivembd.ws, cdnmovies.net, filmix.ac, filmixapp.cyou | вход/подписка, свой аккаунт Filmix |
| 2 |  | [mpmobidev/lampa-online-plugin/lampa_online_bundle.js](https://github.com/mpmobidev/lampa-online-plugin/blob/HEAD/lampa_online_bundle.js) `https://cdn.jsdelivr.net/gh/mpmobidev/lampa-online-plugin@main/lampa_online_bundle.js` | 2026-12-03 | api.delivembd.ws, cdnmovies.net, filmix.ac, filmixapp.cyou | вход/подписка, свой аккаунт Filmix |
| 2 |  | [datalabMD/lampa-plugins/rezka2.js](https://github.com/datalabMD/lampa-plugins/blob/HEAD/rezka2.js) `https://cdn.jsdelivr.net/gh/datalabMD/lampa-plugins@main/rezka2.js` | 2026-12-24 | kvk.pub, lampa.datalab.md | вход/подписка |
| 2 |  | [Treamz/streamhub/adapters/lampa-adapter/static/online_mod.js](https://github.com/Treamz/streamhub/blob/HEAD/adapters/lampa-adapter/static/online_mod.js) `https://cdn.jsdelivr.net/gh/Treamz/streamhub@main/adapters/lampa-adapter/static/online_mod.js` | 2027-01-01 | streamhub.treamz.me, v3-cinemeta.strem.io | украинские источники |
| 1 |  | [Kirill9732/Alcopac_docker/app/wwwroot/plugins/prestige.js](https://github.com/Kirill9732/Alcopac_docker/blob/HEAD/app/wwwroot/plugins/prestige.js) `https://cdn.jsdelivr.net/gh/Kirill9732/Alcopac_docker@main/app/wwwroot/plugins/prestige.js` | 2026-05-12 | api.delivembd.ws, filmix.ac, filmixapp.cyou, kinopoiskapiunofficial.tech | вход/подписка, свой аккаунт Filmix, украинские источники |
| 1 |  | [cevamnelampaplagin/tytnemanichogodobrogo/smarton.js](https://github.com/cevamnelampaplagin/tytnemanichogodobrogo/blob/HEAD/smarton.js) `https://cdn.jsdelivr.net/gh/cevamnelampaplagin/tytnemanichogodobrogo@main/smarton.js` | 2026-11-05 | lampaua.mooo.com | реклама, украинские источники, загрузчик Lampac |
| 1 |  | [max-lampa/MAX/smartt.js](https://github.com/max-lampa/MAX/blob/HEAD/smartt.js) `https://cdn.jsdelivr.net/gh/max-lampa/MAX@main/smartt.js` | 2026-12-06 | beta.l-vid.online | реклама, украинские источники, загрузчик Lampac |
| 1 |  | [max-lampa/MAX/smartmod.js](https://github.com/max-lampa/MAX/blob/HEAD/smartmod.js) `https://cdn.jsdelivr.net/gh/max-lampa/MAX@main/smartmod.js` | 2026-12-06 | bwa.ad | реклама, украинские источники, загрузчик Lampac |
| 1 |  | [max-lampa/MAX/smartonline_modified.js](https://github.com/max-lampa/MAX/blob/HEAD/smartonline_modified.js) `https://cdn.jsdelivr.net/gh/max-lampa/MAX@main/smartonline_modified.js` | 2026-12-06 | bwa.ad | реклама, украинские источники, загрузчик Lampac |
| 1 |  | [you-oops-dev/lampa_plugins_mods_sync/o.js](https://github.com/you-oops-dev/lampa_plugins_mods_sync/blob/HEAD/o.js) `https://cdn.jsdelivr.net/gh/you-oops-dev/lampa_plugins_mods_sync@main/o.js` | 2026-12-07 | online3.skaz.tv, online4.skaz.tv, online5.skaz.tv, skaztv.top | реклама, KinoPub (платно), свой аккаунт Filmix, украинские источники |
| 1 |  | [open4k-tv/open4k-tv.github.io/site/p.js](https://github.com/open4k-tv/open4k-tv.github.io/blob/HEAD/site/p.js) `https://open4k-tv.github.io/site/p.js` | 2027-01-01 | aniliberty.top, api.kinogram.best, api.nextembed.ws, eneyida.tv | вход/подписка, украинские источники |
| 0 |  | [alexlulchak/alexlulchak/rezka.js](https://github.com/alexlulchak/alexlulchak/blob/HEAD/rezka.js) `https://cdn.jsdelivr.net/gh/alexlulchak/alexlulchak@main/rezka.js` | 2026-09-12 | rezka.fi, your-proxy.com | вход/подписка, копия Online Mod |
| 0 |  | [serg-kara/plugin/showy.js](https://github.com/serg-kara/plugin/blob/HEAD/showy.js) `https://cdn.jsdelivr.net/gh/serg-kara/plugin@main/showy.js` | 2026-11-13 | showy.online | KinoPub (платно), украинские источники |
| 0 |  | [mailinternetx-sudo/plugins1/4.js](https://github.com/mailinternetx-sudo/plugins1/blob/HEAD/4.js) `https://cdn.jsdelivr.net/gh/mailinternetx-sudo/plugins1@main/4.js` | 2026-12-07 | beta.mitsu.tv, my-proxy-worker.mail-internetx.workers.dev | свой аккаунт Filmix, украинские источники, загрузчик Lampac |
| 0 |  | [dzh5/dzh5.github.io/on/online.js](https://github.com/dzh5/dzh5.github.io/blob/HEAD/on/online.js) `https://dzh5.github.io/on/online.js` | 2026-12-22 | lampa.freepad.keenetic.link | KinoPub (платно), украинские источники |
| 0 |  | [lampaplugins/store/fx.js](https://github.com/lampaplugins/store/blob/HEAD/fx.js) `https://cdn.jsdelivr.net/gh/lampaplugins/store@main/fx.js` | 2026-12-23 | cors.jacred.stream, filmix.my, filmixapp.cyou, filmixapp.vip | вход/подписка, свой аккаунт Filmix, украинские источники |
| 0 |  | [Treamz/lampa-ua/online.js](https://github.com/Treamz/lampa-ua/blob/HEAD/online.js) `https://cdn.jsdelivr.net/gh/Treamz/lampa-ua@main/online.js` | 2027-01-01 | animeon.club, animeua.club, anitube.in.ua, ashdi.vip | вход/подписка, реклама, украинские источники |
