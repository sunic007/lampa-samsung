// Отчёт о проблеме с ТВ (Lampa → Настройки → Sunic Apps → «Сообщить о проблеме», src/bsreport.js) → задача в
// sunic007/lampa-samsung. Приходит напрямую (POST /report) или через ntfy (ТВ не достучался до *.workers.dev — Worker
// забирает по расписанию, pollNtfy). Задача открытая — всё ещё раз чистим sanitize(), как сообщения из группы.
// Лимиты (бесплатный KV — 1000 записей в сутки): с одного ТВ — REPORT_PER_DEVICE в сутки, с одного IP — REPORT_PER_IP,
// всего — REPORT_PER_DAY, из них через ntfy (открытый топик, IP нет) — REPORT_PER_NTFY; тот же ТВ с той же проблемой за
// сутки — комментарий в ту же задачу, а не новая. Все лимиты сначала только читаем и пишем счётчики, лишь когда отчёт
// проходит все: отказ не тратит записи KV (ревью 2026-12-01, M7).
import { REPOS, sanitize, cut } from './bot.js';

export const REPORT_LABEL = 'from-tv';
export const REPORT_TOPIC = 'sunicapps-tv-report-v1';
export const REPORT_KINDS = {
    video: 'Видео не запускается', stall: 'Видео зависает или обрывается', missing: 'Нет фильма, серии или озвучки',
    bot: 'Не работает Telegram-бот', update: 'Не обновляется', other: 'Другое',
};
export const REPORT_PER_DEVICE = 3, REPORT_PER_IP = 6, REPORT_PER_DAY = 40, REPORT_PER_NTFY = 10;
const LOG_MAX = 24000;
const META = { tv: 'ТВ', tizen: 'Tizen', sunic: 'Sunic Apps', pkg: 'Пакет', lampa: 'Lampa', screen: 'Экран', player: 'Плеер', settings: 'Настройки', online: 'Сеть', net: 'Связь', uptime: 'Lampa работает' };

/** Разобрать и проверить отчёт. null — мусор. */
export function parseReport(raw) {
    let r;
    try { r = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return null; }
    if (!r || typeof r !== 'object' || !REPORT_KINDS[r.kind] || !/^[a-z0-9]{8,40}$/i.test(String(r.device || ''))) return null;
    const meta = {};
    for (const k of Object.keys(META)) {
        const v = r.meta && r.meta[k];
        if (v === undefined || v === null || v === '') continue;
        meta[k] = cut(sanitize(String(v)).replace(/[|\r\n]+/g, ' '), k === 'settings' ? 1500 : 300);
    }
    const log = sanitize(String(r.log || '')).slice(-LOG_MAX);
    return { kind: r.kind, device: String(r.device), meta, log };
}

async function devHash(device) {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('tv-report:' + device));
    return [...new Uint8Array(d)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Текст задачи. Журнал — в сворачиваемом блоке; ``` внутри журнала не даём закрыть блок. */
export function reportBody(rep, hash) {
    const rows = Object.keys(META).filter(k => rep.meta[k] !== undefined).map(k => `| ${META[k]} | ${rep.meta[k]} |`);
    const log = rep.log.replace(/```/g, 'ʼʼʼ') || '— пусто';
    return `Отчёт с ТВ — кнопка «Сообщить о проблеме».\n\n**Проблема:** ${REPORT_KINDS[rep.kind]}\n\n| | |\n|---|---|\n${rows.join('\n')}\n\n` +
        `<details><summary>Журнал (последние строки, без паролей и ключей)</summary>\n\n\`\`\`\n${log}\n\`\`\`\n</details>\n\n<!-- tv-report:${hash} -->`;
}
export function reportTitle(rep) {
    return cut(`[ТВ] ${REPORT_KINDS[rep.kind]}` + (rep.meta.tv ? ' — ' + rep.meta.tv : '') + (rep.meta.sunic ? ', Sunic Apps ' + rep.meta.sunic : ''), 120);
}

/** Счётчик без записи; KV не ответил — 0 (отчёт важнее счётчика). */
async function peek(store, key) {
    try { return +(await store.get(key) || 0); } catch (e) { return 0; }
}
async function bump(store, key, max, ttl) {
    let n = 0;
    try { n = +(await store.get(key) || 0); } catch (e) { return true; }   // KV не ответил — отчёт важнее счётчика
    if (n >= max) return false;
    try { await store.put(key, String(n + 1), ttl); } catch (e) { /* квота KV — пропускаем счёт */ }
    return true;
}

/**
 * Принять отчёт: {ok, number, url, dup} | {ok:false, error:'bad'|'limit'|'github'}.
 * deps: gh(method, path, body, ok), store {get, put(k, v, ttl)}, ip, log.
 */
export async function handleReport(raw, deps) {
    const rep = parseReport(raw);
    if (!rep) return { ok: false, error: 'bad' };
    const { gh, store } = deps, log = deps.log || (() => {});
    const day = new Date().toISOString().slice(0, 10), DAY = 86400, hash = await devHash(rep.device);
    const repo = REPOS['lampa-samsung'];
    // общий суточный предел — сначала и только чтением: после него запрос не тратит запись KV (пентест 2026-11-05:
    // поток отчётов с разных адресов съедал суточную квоту записей, и ломались лимиты и защита группы)
    try { if (+(await store.get(`rep:all:${day}`) || 0) >= REPORT_PER_DAY) return { ok: false, error: 'limit' }; } catch (e) { /* без KV — дальше */ }
    // тот же ТВ, та же проблема за сутки — дополняем прежнюю задачу (лимит ТВ не тратим, но IP — тратим)
    let prev = null;
    const dupKey = `rep:last:${hash}:${rep.kind}`;
    try { prev = await store.get(dupKey); } catch (e) { /* без KV — новая задача */ }
    // сначала все лимиты чтением: отчёт, которому откажет лимит ТВ, не должен тратить запись счётчика IP
    const ntfy = deps.via === 'ntfy';
    const ipK = deps.ip ? `rep:ip:${deps.ip}:${day}` : '', moreK = `rep:more:${hash}:${day}`, devK = `rep:dev:${hash}:${day}`, ntfyK = `rep:ntfy:${day}`;
    if (ipK && await peek(store, ipK) >= REPORT_PER_IP) return { ok: false, error: 'limit' };
    if (prev ? await peek(store, moreK) >= REPORT_PER_DEVICE * 2 : await peek(store, devK) >= REPORT_PER_DEVICE) return { ok: false, error: 'limit' };
    // через ntfy IP нет, а топик открыт любому — свой малый суточный предел, чтобы мусор оттуда не съел общий
    if (ntfy && await peek(store, ntfyK) >= REPORT_PER_NTFY) return { ok: false, error: 'limit' };
    if (ipK && !(await bump(store, ipK, REPORT_PER_IP, DAY))) return { ok: false, error: 'limit' };
    if (ntfy && !(await bump(store, ntfyK, REPORT_PER_NTFY, DAY))) return { ok: false, error: 'limit' };
    // дополнения тоже не бесконечны: свой лимит на ТВ в сутки
    if (prev && !(await bump(store, moreK, REPORT_PER_DEVICE * 2, DAY))) return { ok: false, error: 'limit' };
    if (prev) {
        try {
            const [number, url] = prev.split('|');
            await gh('POST', `/repos/${repo}/issues/${number}/comments`, { body: 'Ещё один отчёт с того же ТВ:\n\n' + reportBody(rep, hash) }, [201]);
            log(`report: дополнил #${number}`);
            return { ok: true, number: +number, url, dup: true };
        } catch (e) { log('report comment: ' + e.message); }
    }
    if (!(await bump(store, devK, REPORT_PER_DEVICE, DAY))) return { ok: false, error: 'limit' };
    if (!(await bump(store, `rep:all:${day}`, REPORT_PER_DAY, DAY))) return { ok: false, error: 'limit' };
    try { await gh('POST', `/repos/${repo}/labels`, { name: REPORT_LABEL, color: '1d76db', description: 'Отчёт с ТВ — кнопка «Сообщить о проблеме»' }, [201]); } catch (e) { /* 422 — уже есть */ }
    let issue;
    try {
        issue = await gh('POST', `/repos/${repo}/issues`, { title: reportTitle(rep), body: reportBody(rep, hash), labels: [REPORT_LABEL, 'bug'] }, [201]);
    } catch (e) { log('report issue: ' + e.message); return { ok: false, error: 'github' }; }
    try { await store.put(dupKey, `${issue.number}|${issue.html_url}`, DAY); } catch (e) { /* квота KV */ }
    log(`report: #${issue.number} ${rep.kind}`);
    return { ok: true, number: issue.number, url: issue.html_url };
}

/** Отчёты, пришедшие через ntfy (ТВ не достучался до Worker). since — в KV; за раз не больше max. */
export const NTFY_MAX = 60000;
export async function pollNtfy(deps, fetchText, max = 10) {
    const since = await deps.store.get('rep:since') || '12h';
    const text = await fetchText(`https://ntfy.sh/${REPORT_TOPIC}/json?poll=1&since=${encodeURIComponent(since)}`);
    let last = '', done = 0;
    // топик открытый: мусор и огромные вложения пропускаем и сдвигаем since дальше — иначе ими можно было забить очередь
    // (лимит в 10 тратился на мусор, а не скачавшееся вложение навсегда останавливало разбор)
    for (const line of String(text || '').split('\n')) {
        let ev;
        try { ev = JSON.parse(line); } catch (e) { continue; }
        if (!ev || ev.event !== 'message') continue;
        if (done >= max) break;                                  // остальное — в следующий раз (since не сдвигаем дальше)
        // больше 4 КБ ntfy хранит вложением — текст отчёта по ссылке
        let body = ev.message;
        if (ev.attachment) {
            const okUrl = /^https:\/\/ntfy\.sh\/file\//.test(String(ev.attachment.url || ''));
            if (!okUrl || !(+ev.attachment.size > 0) || +ev.attachment.size > NTFY_MAX) { last = ev.id; continue; }
            try { body = await fetchText(ev.attachment.url); } catch (e) { last = ev.id; continue; }
            if (String(body).length > NTFY_MAX) { last = ev.id; continue; }
        }
        if (!parseReport(body)) { last = ev.id; continue; }     // не отчёт — не считаем в лимит
        done++;
        const r = await handleReport(body, { ...deps, ip: '', via: 'ntfy' });
        if (r && r.error === 'github') break;                    // GitHub не принял — этот и дальше в следующий раз
        last = ev.id;
    }
    if (last && last !== since) await deps.store.put('rep:since', last, 3 * 86400);
    return done;
}
