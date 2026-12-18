// Offline checks of the existing quality fallback; no streams, storage or TV access.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../src/playerguard.js', import.meta.url), 'utf8');
const begin = source.indexOf('    function qualityNum(');
const end = source.indexOf('    /* ---------- запасной плеер', begin);
assert.ok(begin >= 0 && end > begin);
const context = vm.createContext({ document: { querySelector: () => ({ videoWidth: 1920 }) }, s: { tried: [] } });
vm.runInContext(source.slice(begin, end), context);
assert.equal(context.qualityNum('4K'), 2160);
assert.equal(context.qualityNum('Full HD'), 1080);
const work = { url: 'master', quality: { '2160p': '4k', '1080p': 'fhd', '720p': 'hd', '480p': { url: 'sd' }, lazy: { call: true, url: 'deferred' } } };
assert.equal(context.qualities(work).length, 4, 'deferred URLs cannot be used by the fallback');
assert.equal(context.nextQuality(work).name, '720p', 'auto master uses measured width before lowering quality');
context.s.tried.push('hd');
assert.equal(context.nextQuality(work).name, '480p');
work.url = 'fhd';
assert.equal(context.nextQuality(work).name, '480p', 'skip already attempted URLs');
context.s.tried.push('sd', '4k');
assert.equal(context.nextQuality(work), null);
const player = fs.readFileSync(new URL('../src/bsplayer.js', import.meta.url), 'utf8');
assert.ok(!player.includes("['quality', 'Качество (AUTO)'"), 'settings label must not claim AUTO for a manually selected stream');
console.log('player audit: 7 assertions passed (offline quality fallback only)');
