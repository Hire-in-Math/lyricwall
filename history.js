// Listening history for the weekly recap. Stays on this computer: one small JSON file plus cover thumbnails.
// A song counts as a play after 30 seconds (or half of it, for short songs).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KEEP_DAYS = 70;
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
const norm = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();
// the same song from Apple Music and Spotify is one song
const songKey = (tr) => hash(norm(tr.title) + '|' + norm(tr.mainArtist || tr.artist));

// Weeks run Monday to Sunday. back = 0 is this week, 1 is last week.
function weekRange(back = 0, now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - back * 7);
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  return { days: days.map(dayKey), start: days[0].getTime(), end: days[6].getTime() };
}

// the line that comes back most often in a song: its hook
function hookOf(synced, plain) {
  const count = new Map();
  for (const raw of (synced || plain || '').split('\n')) {
    const text = raw.replace(/\[[^\]]*\]|<[^>]*>/g, '').replace(/\s+/g, ' ').trim(), k = norm(text);
    if (k.length < 10 || text.length > 90) continue;
    const c = count.get(k) || { text, n: 0 }; c.n++; count.set(k, c);
  }
  return [...count.values()].sort((a, b) => b.n - a.n || b.text.length - a.text.length)[0]?.text || '';
}

class History {
  // thumb(url) -> Promise<Buffer|null>: a small JPEG of the cover. hook(track) -> Promise<string>
  constructor(dir, { thumb, hook, now } = {}) {
    this.dir = dir; this.file = path.join(dir, 'history.json'); this.artDir = path.join(dir, 'covers');
    this.thumb = thumb || (async () => null); this.hook = hook || (async () => ''); this.now = now || (() => Date.now());
    this.cur = null; this.dirty = false;
    try { this.data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.data = {}; }
    this.data.days ||= {}; this.data.songs ||= {}; this.data.lines ||= [];
  }
  save() {
    this.dirty = false;
    try { fs.mkdirSync(this.dir, { recursive: true }); const tmp = this.file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.data)); fs.renameSync(tmp, this.file); } catch {}
  }
  prune() {
    const old = dayKey(new Date(this.now() - KEEP_DAYS * 864e5));
    for (const d of Object.keys(this.data.days)) if (d < old) delete this.data.days[d];
    const used = new Set(Object.values(this.data.days).flatMap((d) => Object.keys(d)));
    for (const k of Object.keys(this.data.songs)) if (!used.has(k) && k !== this.cur?.key) { delete this.data.songs[k]; try { fs.unlinkSync(path.join(this.artDir, k + '.jpg')); } catch {} }
    this.data.lines = this.data.lines.slice(-200);
  }
  // called with every now-playing result (about every 1.5 s)
  tick(tr) {
    const t = this.now();
    if (!tr || tr.idle || tr.error || !tr.title) { if (this.cur) this.cur.at = 0; return; }
    const key = songKey(tr);
    if (this.cur?.key !== key) { if (this.dirty) this.save(); this.cur = { key, at: 0, ms: 0, counted: false, pos: tr.progressMs }; }
    const c = this.cur;
    // the same song started over: that can be another play
    if (c.counted && tr.progressMs < 5000 && c.pos > 30000) { c.ms = 0; c.counted = false; }
    c.pos = tr.progressMs;
    // time between two checks counts only if the song was playing and the checks were close together
    const step = c.at && t - c.at < 8000 ? t - c.at : 0; c.at = tr.playing ? t : 0;
    if (!step) return;
    c.ms += step;
    const day = (this.data.days[dayKey(new Date(t))] ||= {}), e = (day[key] ||= { n: 0, ms: 0 });
    e.ms += step;
    this.data.songs[key] ||= { title: tr.title, artist: tr.artist, mainArtist: tr.mainArtist || tr.artist, album: tr.album || '', hook: '' };
    if (!c.counted && c.ms >= Math.min(30000, tr.durationMs ? tr.durationMs / 2 : 30000)) { c.counted = true; e.n++; this.details(key, tr); this.prune(); this.save(); }
    else if (!this.dirty) { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.dirty && this.save(), 20000); this.timer.unref?.(); }
  }
  async details(key, tr) {
    const s = this.data.songs[key]; if (!s) return;
    const f = path.join(this.artDir, key + '.jpg');
    try { if (tr.art && !fs.existsSync(f)) { const b = await this.thumb(tr.art); if (b) { fs.mkdirSync(this.artDir, { recursive: true }); fs.writeFileSync(f, b); } } } catch {}
    try { if (!s.hook) { s.hook = await this.hook(tr); this.save(); } } catch {}
  }
  // a line the person saved while it was playing
  saveLine(text, tr) {
    text = String(text || '').trim().slice(0, 160); if (!text || !tr?.title) return false;
    const same = this.data.lines.findIndex((l) => l.text === text && l.title === tr.title);
    if (same >= 0) { this.data.lines.splice(same, 1); this.save(); return 'removed'; }
    this.data.lines.push({ text, title: tr.title, artist: tr.artist, at: this.now() }); this.save(); return 'saved';
  }
  cover(key) { try { return 'data:image/jpeg;base64,' + fs.readFileSync(path.join(this.artDir, key + '.jpg')).toString('base64'); } catch { return ''; } }
  week(back = 0) {
    const w = weekRange(back, new Date(this.now())), sum = new Map();
    for (const d of w.days) for (const [k, e] of Object.entries(this.data.days[d] || {})) { const s = sum.get(k) || { n: 0, ms: 0 }; s.n += e.n; s.ms += e.ms; sum.set(k, s); }
    const songs = [...sum].filter(([k, s]) => s.n > 0 && this.data.songs[k]).map(([k, s]) => ({ key: k, plays: s.n, ms: s.ms, ...this.data.songs[k] })).sort((a, b) => b.plays - a.plays || b.ms - a.ms);
    const artists = new Map(); songs.forEach((s) => artists.set(s.mainArtist, (artists.get(s.mainArtist) || 0) + s.ms));
    const top = songs.slice(0, 5).map((s) => ({ ...s, art: this.cover(s.key) }));
    const saved = this.data.lines.filter((l) => w.days.includes(dayKey(new Date(l.at)))).reverse().map((l) => ({ text: l.text, title: l.title, artist: l.artist, saved: true }));
    const hooks = top.filter((s) => s.hook && !saved.some((l) => norm(l.text) === norm(s.hook))).map((s) => ({ text: s.hook, title: s.title, artist: s.artist }));
    return { start: w.start, end: w.end, back, minutes: Math.round([...sum.values()].reduce((n, s) => n + s.ms, 0) / 60000), plays: songs.reduce((n, s) => n + s.plays, 0), songCount: songs.length,
      topArtist: [...artists].sort((a, b) => b[1] - a[1])[0]?.[0] || '', top, lines: [...saved, ...hooks], hasOlder: back < 9 && Object.keys(this.data.days).some((d) => d < w.days[0]) };
  }
  clear() { clearTimeout(this.timer); this.cur = null; this.dirty = false; this.data = { days: {}, songs: {}, lines: [] }; this.save(); try { fs.rmSync(this.artDir, { recursive: true, force: true }); } catch {} }
}
module.exports = { History, weekRange, hookOf, songKey };
