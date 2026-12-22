// Weekly recap: your most-played songs and a favorite line on a tall card, ready to post.
// The card is drawn on a canvas, so what you see is exactly what gets saved.
const Recap = (() => {
  const $ = (id) => document.getElementById(id);
  const W = 1080, H = 1920, LOOKS = ['glow', 'poster', 'cover'], LOOK_NAMES = { glow: 'Glow', poster: 'Poster', cover: 'Cover' };
  let data = null, arts = [], look = 0, line = 0, back = 0, pal = null, busy = 0;
  const F = { wide: '"LW Archivo"', big: '"LW Bebas"', text: '"LW Space"', serif: '"LW Instrument"' };
  const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  const css = (c, a = 1) => `rgba(${c.map((v) => v | 0).join(',')},${a})`;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const day = (t) => new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
  const count = (n, one) => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

  function cut(g, text, max) { if (g.measureText(text).width <= max) return text; let t = text; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trimEnd() + '…'; }
  function wrap(g, text, max) { const out = []; let cur = ''; for (const w of text.split(' ')) { const n = cur ? cur + ' ' + w : w; if (cur && g.measureText(n).width > max) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out; }
  // biggest size at which the text fits in `rows` lines of `max` width
  function fitText(g, text, font, max, rows, hi, lo) { for (let s = hi; s >= lo; s -= 3) { g.font = font(s); const l = wrap(g, text, max); if (l.length <= rows && l.every((x) => g.measureText(x).width <= max)) return [s, l]; } g.font = font(lo); const l = wrap(g, text, max).slice(0, rows); return [lo, l.map((x) => cut(g, x, max))]; }
  function pic(g, im, x, y, s, r) {
    g.save(); g.beginPath(); g.roundRect(x, y, s, s, r); g.clip();
    if (im) { const k = Math.max(s / im.width, s / im.height), w = im.width * k, h = im.height * k; g.drawImage(im, x + (s - w) / 2, y + (s - h) / 2, w, h); }
    else { const q = g.createLinearGradient(x, y, x + s, y + s); q.addColorStop(0, css(pal[0])); q.addColorStop(1, css(pal[2])); g.fillStyle = q; g.fillRect(x, y, s, s); }
    g.restore();
  }
  function cover(g, im, blur, dim) {
    if (im) { const k = Math.max(W / im.width, H / im.height) * 1.15, w = im.width * k, h = im.height * k; g.filter = `blur(${blur}px) saturate(1.3)`; g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); g.filter = 'none'; }
    g.fillStyle = `rgba(6,5,10,${dim})`; g.fillRect(0, 0, W, H);
  }

  function draw(cv = $('recapCard')) {
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const d = data, k = LOOKS[look], hero = d.top[0], M = 88;
    let ink = [255, 255, 255], accent = pal[0], soft = 0.62;
    if (k === 'glow') {
      g.fillStyle = '#07060c'; g.fillRect(0, 0, W, H);
      [[0.1, 0.12, 0], [0.95, 0.42, 1], [0.15, 0.95, 2]].forEach(([x, y, i]) => { const q = g.createRadialGradient(W * x, H * y, 0, W * x, H * y, 820); q.addColorStop(0, css(pal[i], 0.42)); q.addColorStop(1, css(pal[i], 0)); g.fillStyle = q; g.fillRect(0, 0, W, H); });
      // the edge light, like the app
      const e = g.createConicGradient(0.6, W / 2, H / 2); [...pal, pal[0]].forEach((c, i, a) => e.addColorStop(i / (a.length - 1), css(c)));
      g.save(); g.strokeStyle = e; g.lineWidth = 26; g.filter = 'blur(26px)'; g.strokeRect(16, 16, W - 32, H - 32); g.filter = 'none'; g.lineWidth = 7; g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, 34); g.stroke(); g.restore();
    } else if (k === 'poster') {
      g.fillStyle = css(pal[0]); g.fillRect(0, 0, W, H); if (lum(pal[0]) > 0.55) ink = [14, 13, 18]; accent = ink; soft = 0.75;
      const c2 = Math.abs(lum(pal[1]) - lum(pal[0])) > 0.06 ? pal[1] : pal[2]; g.fillStyle = css(c2, 0.9); g.beginPath(); g.arc(W * 0.98, H * 0.2, 470, 0, 7); g.fill();
    } else cover(g, arts[0], 46, 0.56);
    const I = (a = 1) => css(ink, a);

    // heading
    g.fillStyle = I(); g.font = `900 150px ${F.wide}`; g.letterSpacing = '-7px'; g.wordSpacing = '26px'; g.fillText('My week', M - 6, 222); g.letterSpacing = g.wordSpacing = '0px';
    g.font = `600 36px ${F.text}`; g.fillStyle = I(soft); g.fillText(`${day(d.start)} to ${day(d.end)}`, M, 282);

    // number one, big
    const S0 = 430, y0 = 340; g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 60; g.shadowOffsetY = 24; g.fillStyle = '#000'; g.beginPath(); g.roundRect(M, y0, S0, S0, 18); g.fill(); g.restore(); pic(g, arts[0], M, y0, S0, 18);
    const hx = M + S0 + 48, hw = W - hx - M;
    g.fillStyle = I(soft); g.font = `600 34px ${F.text}`; g.fillText('Most played', hx, y0 + 40);
    const [ts, tl] = fitText(g, hero.title, (s) => `900 ${s}px ${F.wide}`, hw, 4, 84, 40); g.fillStyle = I(); let y = y0 + 40 + ts * 1.1; tl.forEach((l) => { g.fillText(l, hx, y); y += ts * 1.02; });
    g.font = `600 36px ${F.text}`; g.fillStyle = I(soft); g.fillText(cut(g, hero.artist, hw), hx, y + 16);
    g.font = `400 92px ${F.big}`; g.fillStyle = css(k === 'poster' ? ink : accent); g.fillText(count(hero.plays, 'play'), hx, y0 + S0 - 4);

    // two to five
    y = y0 + S0 + 62; const rh = 118;
    d.top.slice(1, 5).forEach((s, i) => {
      g.font = `400 74px ${F.big}`; g.fillStyle = I(0.5); g.textAlign = 'center'; g.fillText(i + 2, M + 22, y + 76); g.textAlign = 'left'; pic(g, arts[i + 1], M + 72, y + 2, 94, 10);
      const pw = 170, x = M + 196, w = W - x - M - pw; g.fillStyle = I(); g.font = `700 40px ${F.text}`; g.fillText(cut(g, s.title, w), x, y + 44); g.fillStyle = I(soft); g.font = `500 31px ${F.text}`; g.fillText(cut(g, s.artist, w), x, y + 86);
      g.textAlign = 'right'; g.fillStyle = I(0.85); g.font = `600 34px ${F.text}`; g.fillText(count(s.plays, 'play'), W - M, y + 62); g.textAlign = 'left'; y += rh;
    });

    // the line
    const l = d.lines[line], bottom = 1640; y += 34;
    if (l) {
      const top = y, [ls, ll] = fitText(g, l.text, (s) => `italic 400 ${s}px ${F.serif}`, W - 2 * M - 40, 4, 108, 44), hBlock = ll.length * ls * 1.04 + 64, off = Math.max(0, (bottom - top - hBlock) / 2);
      g.fillStyle = css(k === 'poster' ? ink : accent); g.fillRect(M, top + off, 8, hBlock);
      g.fillStyle = I(); let ty = top + off + ls * 0.82; ll.forEach((t) => { g.fillText(t, M + 42, ty); ty += ls * 1.04; });
      g.font = `600 32px ${F.text}`; g.fillStyle = I(soft); g.fillText(cut(g, l.saved ? `My favorite line, from ${l.title}` : `On repeat, from ${l.title}`, W - 2 * M - 42), M + 42, top + off + hBlock - 6);
    }

    // numbers and name
    const nums = [[d.minutes.toLocaleString(), d.minutes === 1 ? 'minute' : 'minutes'], [d.songCount.toLocaleString(), d.songCount === 1 ? 'song' : 'songs'], [d.topArtist, 'top artist']]; const xs = [M, M + 250, M + 460];
    nums.forEach(([n, t], i) => { const w = i < 2 ? 220 : W - M - xs[2]; g.fillStyle = I(); const [ns] = fitText(g, String(n), (s) => `400 ${s}px ${F.big}`, w, 1, 86, 44); g.font = `400 ${ns}px ${F.big}`; g.fillText(cut(g, String(n), w), xs[i], 1736); g.fillStyle = I(soft); g.font = `600 30px ${F.text}`; g.fillText(t, xs[i], 1780); });
    g.font = `800 30px ${F.wide}`; g.fillStyle = I(0.9); g.fillText('LyricWall', M, 1856); g.textAlign = 'right'; g.font = `500 28px ${F.text}`; g.fillStyle = I(soft); g.fillText('lyricwall-app.netlify.app', W - M, 1856); g.textAlign = 'left';
  }

  async function load() {
    const my = ++busy;
    data = window.lw ? await window.lw.recap(back) : DEMO.recap(back);
    arts = await Promise.all((data.top || []).map((s) => loadImg(s.art)));
    if (my !== busy) return;
    line = 0; pal = null;
    if (arts[0]) try { const v = [...new Set(vividPalette(arts[0]))].map(hex); pal = [v[0], v[1] || v[0].map((x) => x * 0.55), v[2] || v[0].map((x) => Math.min(255, x * 0.6 + 100))]; } catch {}
    pal ||= [[255, 63, 164], [255, 138, 61], [91, 43, 255]];
    await Promise.all([`900 80px ${F.wide}`, `400 80px ${F.big}`, `600 40px ${F.text}`, `italic 400 60px ${F.serif}`].map((f) => document.fonts.load(f))).catch(() => {});
    paint();
  }
  function paint() {
    const has = data?.top?.length > 0; $('recap').classList.toggle('empty', !has);
    $('recapWeek').textContent = `${day(data.start)} to ${day(data.end)}`; $('recapNext').disabled = back === 0; $('recapPrev').disabled = !data.hasOlder;
    $('recapLook').textContent = `Look: ${LOOK_NAMES[LOOKS[look]]}`; $('recapLine').hidden = !has || data.lines.length < 2;
    $('recapEmpty').textContent = S.recap.on === false ? 'Listening history is off. Turn it on in Settings, under Weekly recap.' : back ? 'Nothing played that week.' : 'No songs yet this week. Play some music with LyricWall open, and your card builds itself.';
    if (has) draw();
  }
  async function open(b = 0) {
    if (Dual.role !== 'main' || EMBED) return;
    back = b; openSettings(false); $('recap').classList.add('show'); await load();
    if (window.anime) anime.animate('#recapCard', { scale: [0.86, 1], rotate: [-4, 0], opacity: [0, 1], duration: 700, ease: 'outBack(1.3)' });
    $('recapSave').focus({ preventScroll: true });
  }
  const close = () => $('recap').classList.remove('show');
  const isOpen = () => $('recap').classList.contains('show');
  const redraw = () => { paint(); if (window.anime) anime.animate('#recapCard', { scale: [0.97, 1], duration: 380, ease: 'outBack(2)' }); };
  $('recapClose').onclick = close; $('recap').addEventListener('click', (e) => { if (e.target.id === 'recap') close(); });
  $('recapPrev').onclick = () => { back++; load(); }; $('recapNext').onclick = () => { back = Math.max(0, back - 1); load(); };
  $('recapLook').onclick = () => { look = (look + 1) % LOOKS.length; redraw(); };
  $('recapLine').onclick = () => { line = (line + 1) % data.lines.length; redraw(); };
  $('recapSave').onclick = async () => {
    const url = $('recapCard').toDataURL('image/png'), name = `LyricWall week of ${day(data.start)}`;
    if (!window.lw) { const a = document.createElement('a'); a.href = url; a.download = name + '.png'; a.click(); return; }
    const r = await window.lw.saveImage(url, name); if (r.ok) toast('Saved'); else if (!r.canceled) toast('Couldn’t save the picture');
  };
  $('recapCopy').onclick = async () => toast((await window.lw?.copyImage($('recapCard').toDataURL('image/png'))) ? 'Copied. Paste it anywhere.' : 'Couldn’t copy the picture');

  // H: keep the line that's playing as a favorite
  async function saveLine() {
    const l = state.lines[state.idx]; if (!state.track || !l?.text || /^♪/.test(l.text)) return toast('Press H while a line is showing to save it');
    const r = window.lw ? await window.lw.saveLine(l.text, { title: state.track.title, artist: state.track.artist }) : 'saved';
    toast(r === 'saved' ? 'Line saved for your weekly recap' : r === 'removed' ? 'Line removed from your saved lines' : 'Couldn’t save that line');
  }
  // the first time LyricWall opens in a new week, mention last week's card once
  async function monday() {
    if (!window.lw || S.recap.on === false) return;
    const w = await window.lw.recap(1); if (w.songCount < 3) return;
    const id = String(w.start); try { if (localStorage.getItem('lw-recap-told') === id) return; localStorage.setItem('lw-recap-told', id); } catch { return; }
    setTimeout(() => toast('Last week’s recap is ready. Press R to see it.', 5000), 6000);
  }
  return { open, close, isOpen, saveLine, monday, draw };
})();
