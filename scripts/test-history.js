// Checks for the weekly recap's play counting and the album track lookup. Run: node scripts/test-history.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { History, weekRange, hookOf } = require('../history');
const { matchTrack } = require('../sources');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lw-hist-'));
let now = new Date(2026, 11, 21, 12).getTime(); // a Monday
const h = new History(dir, { now: () => now, hook: async () => 'the hook goes right here' });
const song = (title, o = {}) => ({ title, artist: 'A, B', mainArtist: 'A', album: 'X', durationMs: 180000, playing: true, ...o });
const listen = (tr, sec, from = 0) => { for (let i = 0; i <= sec * 1000; i += 1500) { h.tick({ ...tr, progressMs: from + i }); now += 1500; } };
const plays = (t) => h.week().top.find((s) => s.title === t)?.plays || 0;

listen(song('Skip'), 20); assert.equal(plays('Skip'), 0, 'a 20 second skip is not a play');
listen(song('One'), 100); assert.equal(plays('One'), 1, 'one listen is one play');
listen(song('One'), 60, 100000); assert.equal(plays('One'), 1, 'still the same play');
listen(song('One'), 40); assert.equal(plays('One'), 2, 'started over: a second play');
listen(song('Short', { durationMs: 40000 }), 24); assert.equal(plays('Short'), 1, 'half of a short song counts');
const ms = h.week().minutes; listen(song('One', { playing: false }), 600, 50000); assert.equal(h.week().minutes, ms, 'paused time does not count');
h.tick(song('Sleep')); now += 9 * 3600e3; h.tick(song('Sleep')); assert.equal(plays('Sleep'), 0, 'a sleeping computer does not count as listening');
listen(song('ONE!'), 40); assert.equal(plays('One'), 3, 'same song from another app');
assert.equal(h.saveLine('a line', song('One')), 'saved'); assert.equal(h.week().lines[0].text, 'a line'); assert.equal(h.saveLine('a line', song('One')), 'removed');
const w = weekRange(0, new Date(2026, 11, 27, 23, 59)); assert.equal(w.days[0], '2026-12-21'); assert.equal(w.days[6], '2026-12-27'); assert.equal(weekRange(1, new Date(2027, 0, 1)).days[0], '2026-12-21');
now += 7 * 864e5; assert.equal(h.week().songCount, 0); assert.equal(h.week(1).songCount, 2); assert.ok(h.week().hasOlder);
h.save(); assert.equal(new History(dir, { now: () => now }).week(1).songCount, 2, 'survives a restart');
now += 90 * 864e5; listen(song('New'), 40); assert.deepEqual(Object.keys(h.data.days).length, 1, 'old days are dropped');
fs.writeFileSync(path.join(dir, 'history.json'), '{broken'); assert.equal(new History(dir).week().songCount, 0, 'a damaged file starts fresh');
h.clear(); assert.equal(h.week().songCount, 0);
assert.equal(hookOf('[00:01.00]Sing it loud with me\n[00:02.00]something else here\n[00:03.00]Sing it loud, with me'), 'Sing it loud with me');

const res = [{ trackName: 'Song', collectionName: 'Greatest Hits', trackNumber: 9, trackCount: 20 }, { trackName: 'Song', collectionName: 'Album (Deluxe)', trackNumber: 4, trackCount: 18 }, { trackName: 'Song', collectionName: 'Album', trackNumber: 3, trackCount: 12 }];
assert.deepEqual(matchTrack(res, { title: 'Song', album: 'Album' }), { no: 3, count: 12 });
assert.deepEqual(matchTrack(res, { title: 'Song (feat. Z)', album: 'Album (Deluxe)' }), { no: 4, count: 18 });
assert.equal(matchTrack(res, { title: 'Song', album: 'Another Album' }), null);
fs.rmSync(dir, { recursive: true, force: true }); console.log('history + album lookup: all good');
