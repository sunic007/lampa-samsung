// Offline regression for BUG-004. Run: node tests/rating-audit.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../parts/bsstream/00-core.js', import.meta.url), 'utf8');
const start = source.indexOf('    var VOTES =');
const end = source.indexOf('    /** Текст, который можно показать:', start);
assert.ok(start > 0 && end > start, 'rating block is present');
function create() {
    const ctx = vm.createContext({
        kid: c => (c.media_type === 'tv' ? 't' : 'm') + c.id,
        fn: (o, k) => typeof o[k] === 'function',
        document: { querySelectorAll: () => [] }
    });
    vm.runInContext(source.slice(start, end), ctx);
    return ctx;
}
const samples = [
    { id: 1, source: 'cub', vote_average: 7.7, vote_count: 900 },
    { id: 1, source: 'tmdb', vote_average: 7.1, bs_vt: 100, vote_count: 90 },
    { id: 1, source: 'tmdb', vote_average: 6.8, vote_count: 100 },
    { id: 1, source: 'tmdb', vote_average: 7.1, vote_count: 200 }
];
function permutations(items) {
    if (!items.length) return [[]];
    return items.flatMap((item, i) => permutations(items.filter((_, j) => j !== i)).map(tail => [item, ...tail]));
}
for (const order of permutations(samples)) {
    const ctx = create();
    order.forEach(c => ctx.vote(c));
    assert.equal(ctx.vote(samples[0]), 71, 'same winning source for every response order');
}
const ctx = create();
for (const invalid of [null, undefined, '', '7junk', Infinity, NaN, -1, 11, 77]) {
    assert.equal(ctx.vote({ id: 100, vote_average: invalid }), 0, String(invalid));
}
assert.equal(ctx.rating({ id: 2, vote_average: 7.7 }), '77% рейтинг');
assert.equal(ctx.voteText(77), '7.7');
assert.equal(ctx.vote({ id: 3, vote_average: 5.55 }), 55, 'same rounding as core badges');
assert.equal(ctx.vote({ id: 4, vote_average: 9.96 }), 100);
assert.equal(ctx.vote({ id: 2, media_type: 'tv', vote_average: 8.2 }), 82, 'movie/TV ids remain separate');

const oldBadge = { textContent: '6.8' };
const root = { querySelector: () => oldBadge };
ctx.voteBadge(root, { id: 5, vote_average: 6.8, vote_count: 1 }, { dead: false });
ctx.vote({ id: 5, vote_average: 7.1, vote_count: 2 });
assert.equal(oldBadge.textContent, '7.1', 'already painted live badges update together');
console.log('BUG-004: 24 response orders, normalization, identity and badge update passed');
