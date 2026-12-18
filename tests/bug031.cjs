'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const code = fs.readFileSync(require('path').join(__dirname, '../src/bssources.js'), 'utf8');
const ctx = { window: {}, console, setTimeout, clearTimeout };
vm.createContext(ctx);
vm.runInContext(code, ctx);
const m = ctx.BSSources;
const movie = { id: 'catalog:one', title: 'The River', original_title: 'River', year: 1990, media_type: 'movie', runtime: 100, poster_path: '/original', backdrop_path: '/backdrop', origin_country: ['US'], original_language: 'en', kinopoisk_id: 123 };
const candidate = changes => Object.assign({}, movie, { id: 999, kinopoisk_id: undefined }, changes);
assert(m._identityMatch(movie, candidate({})));
assert(!m._identityMatch(movie, candidate({ year: 2020 })));
assert(!m._identityMatch(movie, candidate({ media_type: 'tv' })));
assert(!m._identityMatch(movie, candidate({ title: 'Other', original_title: 'Other' })));
assert(!m._identityMatch(movie, candidate({ runtime: 10 })));
assert(m._identityMatch(movie, candidate({ runtime: undefined })));
assert(!m._identityMatch(movie, candidate({ kinopoisk_id: 456 })));
assert(!m._identityMatch(movie, candidate({ kinopoisk_id: 123, year: 2020 })));
assert.strictEqual(m._identityOf({ tmdb_id: 'filmix:123', imdb_id: '123', kinopoisk_id: 'bad' }).tmdb, '');
assert(!m._identityMatch(movie, candidate({ kinopoisk_id: 123, title: 'Localized', original_title: 'Different' })));
assert(!m._identityMatch(Object.assign({}, movie, { tmdb_id: 1 }), candidate({ kinopoisk_id: 123, tmdb_id: 2 })));
assert(m._identityMatch(movie, candidate({ year: 1991 })));
assert.strictEqual(m._identityPick(movie, []), -1);
assert.strictEqual(m._identityPick(movie, [candidate({ year: 2020 }), candidate({}), candidate({ year: 1950 })]), 1);
assert.strictEqual(m._identityPick(movie, [candidate({}), candidate({})]), 0);
assert.strictEqual(m._identityPick(movie, [candidate({ kinopoisk_id: undefined, imdb_id: 'tt100' }), candidate({ kinopoisk_id: undefined, imdb_id: 'tt200' })]), -1);
assert(m._identityMatch(movie, {}));
assert(m._identityMatch(movie, { url: 'stream.m3u8' }));
assert(m._identityMatch(movie, { url: 'stream.m3u8', type: 'hls' }));
assert.strictEqual(m._identityPick(movie, [{}, {}]), 0);
assert(m._identityMatch(movie, { year: 1991 }));
assert(!m._identityMatch(movie, { year: 1992 }));
assert(m._identityMatch(movie, { title: 'THE RIVER!' }));
assert(!m._identityMatch(movie, { title: 'Another River' }));
assert.strictEqual(m._identityPick(movie, [candidate({ title: 'Other', original_title: 'Other' })]), -1);
// Equal raw numeric IDs from different catalogues confer no evidence.
assert(m._identityMatch({ id: 1, source: 'filmix' }, { id: 1, source: 'other' }));
assert(!m._identityMatch({ id: 1, source: 'filmix', imdb_id: 'tt100' }, { id: 1, source: 'other', imdb_id: 'tt200' }));
assert.strictEqual(m._identityOf({ id: 'KP_547' }).kp, '547');
assert.strictEqual(m._identityOf({ id: 547, source: 'filmix' }).tmdb, '');
const tv = Object.assign({}, movie, { media_type: 'tv', season: 2, episode: 3 });
assert(m._identityMatch(tv, Object.assign({}, tv)));
assert(!m._identityMatch(tv, Object.assign({}, tv, { episode: 4 })));
assert(!m._identityMatch(tv, Object.assign({}, tv, { season: 1 })));
assert(m._identityMatch(tv, Object.assign({}, tv, { episode: undefined })));
const a = m._identityBegin(movie);
movie.origin_country.push('CA');
assert.strictEqual(a.card.origin_country.length, 1);
assert.strictEqual(a.card.poster_path, '/original');
assert(Object.isFrozen(a.card));
const b = m._identityBegin(candidate({ title: 'B' }));
assert.notStrictEqual(a.id, b.id);
assert(!m._identityAlive(a, b));
assert(m._identityAlive(b, b));
assert(m._identityAlive(b, b, b.until));
assert(!m._identityAlive(b, b, b.until + 1)); // timeout rejects a late reply
m._identityCancel();
assert(!m._identityAlive(b, b));
// Explicit conflict only: IDs of the same namespace, type, year beyond +-1. Titles, runtime, episodes are not evidence.
const dune = { id: 438631, title: 'Дюна', original_title: 'Dune', release_date: '2021-09-15', source: 'tmdb' };
assert(!m._identityConflict(dune, { title: 'Серия 1', url: 'x' }));
assert(!m._identityConflict(dune, { title: 'Дюна (2021) 1080p HDRezka', url: 'x' }));
assert(!m._identityConflict(dune, null));
assert(!m._identityConflict(dune, 'x'));
assert(!m._identityConflict(dune, { title: 'HDRezka Studio', duration: 9300, season: 1, episode: 7, quality: '1080p' }));
assert(m._identityConflict(dune, { id: 841, source: 'tmdb', title: 'Dune', release_date: '1984-12-14' }));
assert(m._identityConflict(dune, { title: 'Dune', year: 1984 }));
assert(!m._identityConflict(dune, { title: 'Dune', year: 2020 }));
assert(m._identityConflict(dune, { name: 'Dune', first_air_date: '2021-01-01' }));          // series, not the film
assert(!m._identityConflict(dune, { id: 438631, source: 'tmdb', release_date: '2024-01-01' })); // same ID wins over year
assert(m._identityConflict({ id: 'KP_547932', title: 'Dune', year: 1973 }, { id: 'KP_5143762', title: 'Dune', year: 1973 }));
assert(!m._identityConflict(dune, { kinopoisk_id: 5, year: 1984 }, true));                   // idsOnly: no shared namespace
assert(m._identityConflict(Object.assign({ imdb_id: 'tt1160419' }, dune), { imdb_id: 'tt0087182' }, true));

// The actual Player.play wrapper.
const played = [];
const listeners = [];
ctx.console = { log() {} };
ctx.window.addEventListener = (type, fn) => listeners.push({ type, fn });
ctx.window.removeEventListener = (type, fn) => { const i = listeners.findIndex(l => l.type === type && l.fn === fn); if (i >= 0) listeners.splice(i, 1); };
let playerIsOpen = false;
function Reguest() {}
Reguest.prototype.silent = function (url, ok) { this.last = url; if (ok) ok({ url }); return this; };
Reguest.prototype.native = Reguest.prototype.silent;
const silent0 = Reguest.prototype.silent, native0 = Reguest.prototype.native;
ctx.Lampa = { Reguest, Player: { play(data) { played.push(data); playerIsOpen = true; return 'started'; }, opened() { return playerIsOpen; } } };
m.start();
const play = data => ctx.Lampa.Player.play(data);

// During a search session: links without a catalogue card start whatever their title says, data untouched.
const session = m._identityBegin(dune);
const callback = () => {};
const first = { title: 'Серия 1', url: 'e1.m3u8', season: 1, episode: 1, onDestroy: callback };
assert.strictEqual(play(first), 'started');
assert.strictEqual(played.length, 1);
assert.strictEqual(played[0], first);                       // same object: nothing copied or rewritten
assert.deepStrictEqual(Object.keys(first), ['title', 'url', 'season', 'episode', 'onDestroy']);
assert.strictEqual(first.title, 'Серия 1');
assert.strictEqual(first.season, 1);
assert.strictEqual(first.episode, 1);
// A second Player.play while the player is open (voice, quality, next episode, playlist) starts too.
assert(playerIsOpen);
const second = { title: 'Дюна (2021) 1080p HDRezka', url: 'q.m3u8' };
play(second);
assert.strictEqual(played.length, 2);
assert.strictEqual(played[1], second);
play({ url: 'plain.m3u8' });
assert.strictEqual(played.length, 3);
// The plugin passes the catalogue card of the same film: starts, card left as is.
const sameCard = { title: 'Дюна / LostFilm', url: 'm.m3u8', movie: Object.assign({}, dune, { poster_path: '/p.jpg' }) };
play(sameCard);
assert.strictEqual(played.length, 4);
assert.strictEqual(played[3].movie, sameCard.movie);
// A card of another film (other TMDB id / other KP id / year out of +-1 / other type) does not start.
play({ url: 'wrong.m3u8', title: 'Дюна', movie: { id: 841, source: 'tmdb', title: 'Dune', release_date: '1984-12-14' } });
play({ url: 'wrong.m3u8', title: 'Дюна', movie: { id: 438631, source: 'tmdb', title: 'Dune', release_date: '2021-09-15', kinopoisk_id: 1 }, card: null });
play({ url: 'wrong.m3u8', card: { title: 'Dune', original_title: 'Dune', release_date: '2000-12-03' } });
play({ url: 'wrong.m3u8', movie: { name: 'Dune', original_name: 'Dune', first_air_date: '2021-01-01' } });
assert.strictEqual(played.length, 5);                       // only the kinopoisk-only card (no shared namespace conflict) started
assert.strictEqual(played[4].movie.kinopoisk_id, 1);
const kpSession = m._identityBegin({ id: 'KP_547932', title: 'Dune', year: 1973 });
play({ url: 'wrong.m3u8', movie: { id: 'KP_5143762', title: 'Dune', year: 2020 } });
play({ url: 'wrong.m3u8', movie: { kinopoisk_id: 5143762, title: 'Dune' } });
assert.strictEqual(played.length, 5);
play({ url: 'right.m3u8', movie: { id: 'KP_547932', title: 'Dune' } });
assert.strictEqual(played.length, 6);
// The search is over (video started, veil removed): later plays are not checked at all.
m._identityEnd();
play({ url: 'other.m3u8', movie: { id: 'KP_5143762', title: 'Dune', year: 2020 } });
assert.strictEqual(played.length, 7);
m._identityCancel();                                        // cancelling a finished session holds nothing
play({ url: 'after.m3u8' });
assert.strictEqual(played.length, 8);
assert.strictEqual(listeners.length, 0);
// Cancel during a search: a late link does not start the player...
m._identityBegin(dune);
m._identityCancel();
m._blockLate();                                             // as veilCancel does: wait for the person's own OK
play({ url: 'late.m3u8' });
play({ url: 'late.m3u8', movie: dune });
assert.strictEqual(played.length, 8);
// ...until the person presses OK (or clicks) himself: that is his own choice. Other keys do not count.
listeners.filter(l => l.type === 'keydown').forEach(l => l.fn({ type: 'keydown', keyCode: 40 }));
play({ url: 'late.m3u8' });
assert.strictEqual(played.length, 8);
listeners.filter(l => l.type === 'keydown').forEach(l => l.fn({ type: 'keydown', keyCode: 13 }));
assert.strictEqual(listeners.length, 0);
play({ url: 'chosen.m3u8', title: 'Серия 2' });
assert.strictEqual(played.length, 9);
// Core / plugin requests are never wrapped or muted, with or without a running session.
assert.strictEqual(Reguest.prototype.silent, silent0);
assert.strictEqual(Reguest.prototype.native, native0);
m._identityBegin(dune);
let answered = 0;
new Reguest().silent('https://api.themoviedb.org/3/movie/438631', () => { answered++; });
m._identityCancel();
new Reguest().native('https://api.themoviedb.org/3/movie/438631', () => { answered++; });
assert.strictEqual(answered, 2);
assert(session.cancelled && kpSession.cancelled);
console.log('BUG-031 identity unit tests passed');
