import assert from 'node:assert/strict';

// Имена и доступность фиксированы: отсутствие входа и выключенный источник проверяются даже без плагинов.
export async function checkSourceHints(page, shot) {
    const root = '.activity--active .bs-sx';
    const hint = page.locator(root + ' .bs-se__hint');
    const focus = page.locator(root + ' .bs-sx__src.focus');
    const snapshots = [];
    for (const ready of [true, false]) {
        await page.evaluate(ready => {
            const saved = BSSources.sourcesInfo;
            BSSources.sourcesInfo = () => [
                { key: 'z01', name: 'Z01', on: ready, loaded: ready },
                { key: 'skaz', name: 'Skaz', on: true, loaded: true, skazLogin: true }
            ];
            try {
                Lampa.Activity.push({ component: 'bs_stream_source', title: 'Источник', url: '',
                    card: { id: 1396, name: 'Во все тяжкие', first_air_date: '2008-01-20' },
                    bs_s: 1, bs_e: 1, page: 1 });
            } finally {
                // Activity создаёт компонент после анимации перехода.
                window.__restoreHintSources = () => { BSSources.sourcesInfo = saved; };
            }
        }, ready);
        try {
            await focus.waitFor();
            if (ready) {
                assert.match(await hint.innerText(), /ОК.*смотреть/i);
                await shot('source-ready');
            }
            await page.keyboard.press('ArrowDown');
            await page.waitForFunction(() => /Skaz/.test(document.querySelector('.activity--active .bs-sx__src.focus')?.textContent));
            const text = await hint.innerText();
            assert.doesNotMatch(text, /ОК.*смотреть/i, 'недоступный источник обещает просмотр');
            assert.match(text, ready ? /↑↓/ : /Назад/);
            const detail = await page.locator(root + ' .bs-sx__right').innerText();
            assert.match(detail, /нужен вход/i);
            if (!ready) assert.match(text + detail, /Sunic Apps.*Онлайн-источники/);
            assert.equal(await page.locator(root + ' .bs-sx__voice.selector').count(), 0);
            await shot(ready ? 'source-denied' : 'source-all-denied');
            await page.keyboard.press('Enter');
            assert.match(await focus.innerText(), /Skaz/);
            await page.keyboard.press('ArrowUp');
            await page.waitForFunction(() => /Z01/.test(document.querySelector('.activity--active .bs-sx__src.focus')?.textContent));
            if (ready) assert.match(await hint.innerText(), /ОК.*смотреть/i);
            snapshots.push({ ready, hint: text, detail });
        } finally {
            await page.evaluate(() => { window.__restoreHintSources(); delete window.__restoreHintSources; });
            await page.keyboard.press('Escape');
            await page.locator(root).waitFor({ state: 'hidden' });
        }
    }
    return snapshots;
}
