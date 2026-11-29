// More lyric styles: Cutout, Opening titles, VHS, Poster, Comic.
// Same contract as views.js: init(), line(idx) -> word spans, optional onWord(span), frame(now).
(() => {
  const V = ExtraViews;
  const $l = () => document.getElementById('lyrics');
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rand = (seed) => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; };
  const A = () => window.anime;
  const gapHTML = '<span class="gap"><span></span><span></span><span></span></span>';
  const colors = () => (Lights.getColors?.() || [[255, 60, 220], [40, 200, 255], [170, 90, 255]]).map((c) => c.map((v) => Math.round(v)));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
  const isChorus = (idx) => { const t = norm(state.lines[idx]?.text || ''); return t.length >= 8 && state.lines.filter((l) => norm(l.text) === t).length >= 2; };

  function spans(idx) {
    const line = state.lines[idx];
    const times = wordTimes(idx);
    const exact = line.words && line.words.length === line.text.split(' ').length;
    return line.text.split(' ').map((w, i) => {
      const s = mk('span', 'w'); s.textContent = w; s.dataset.t = times[i]; if (exact) s.dataset.exact = 1; return s;
    });
  }
  // animate an element away, then remove it
  function leave(el, props, ms = 700) {
    if (!A()) return el.remove();
    A().animate(el, { duration: ms, ease: 'inQuad', ...props, onComplete: () => el.remove() });
    setTimeout(() => el.remove(), ms + 400);
  }
  const longest = (list) => list.reduce((a, b) => (b.textContent.replace(/\W/g, '').length > a.textContent.replace(/\W/g, '').length ? b : a), list[0]);

  // =====================================================================
  // Cutout: a ransom note. Letters cut from magazines slap down as they're sung.
  // =====================================================================
  const CUT_FONTS = [
    ['LW Archivo', 900], ['LW Playfair', 900, 'italic'], ['LW Bebas', 400], ['LW Fraunces', 800], ['LW Mono', 800],
    ['LW Unbounded', 800], ['LW Instrument', 400, 'italic'], ['LW Caveat', 700], ['LW Space', 700], ['LW Doto', 900],
  ];
  function papers() {
    const c = colors(), on = (x) => (lum(x) > 0.6 ? '#111' : '#fff');
    return [['#f4efe4', '#111'], ['#e8e0c9', '#1b1b1b'], ['#111', '#f4efe4'], ['#ffd84a', '#111'], ['#ff4b33', '#fff'], ['#fff', '#d0122b'],
      [rgb(c[0]), on(c[0])], [rgb(c[1 % c.length]), on(c[1 % c.length])]];
  }
  V.cutout = {
    font: 'archivo',
    init() { $l().appendChild(mk('div', 'cut')); },
    line(idx) {
      const host = $l().querySelector('.cut'); if (!host) return [];
      [...host.children].forEach((old) => {
        const ps = old.querySelectorAll('.cp');
        if (!A() || !ps.length) return old.remove();
        A().animate(ps, {
          y: () => `${55 + Math.random() * 50}vh`, x: () => `${(Math.random() - 0.5) * 50}vw`, rotate: () => (Math.random() - 0.5) * 140,
          opacity: [1, 0], duration: 750, delay: A().stagger(10), ease: 'inQuad',
        });
        setTimeout(() => old.remove(), 1100);
      });
      const line = mk('div', 'cut-line'); host.appendChild(line);
      if (idx < 0 || state.lines[idx].text === '♪') { line.innerHTML = gapHTML; return []; }
      const list = spans(idx), r = rand(hash(state.lines[idx].text + idx)), pp = papers();
      const chars = state.lines[idx].text.length;
      line.style.fontSize = `calc(min(${Math.min(9.5, 160 / Math.max(chars, 9)).toFixed(2)}vw, 15vh) * var(--lyricScale))`;
      list.forEach((s) => {
        const word = s.textContent; s.textContent = '';
        // short words get cut letter by letter, long ones as one strip
        const chunks = word.length <= 7 && r() < 0.7 ? [...word] : [word];
        chunks.forEach((ch) => {
          const f = CUT_FONTS[Math.floor(r() * CUT_FONTS.length)], p = pp[Math.floor(r() * pp.length)];
          const piece = mk('span', 'cp'); piece.textContent = r() < 0.5 ? ch.toUpperCase() : ch;
          const rot = ((r() - 0.5) * 16).toFixed(1);
          piece.dataset.rot = rot;
          piece.style.cssText = `font-family:"${f[0]}";font-weight:${f[1]};font-style:${f[2] || 'normal'};background:${p[0]};color:${p[1]};top:${((r() - 0.5) * 0.2).toFixed(2)}em;font-size:${(0.78 + r() * 0.5).toFixed(2)}em;transform:rotate(${rot}deg)`;
          if (r() < 0.1) piece.classList.add('tape');
          s.appendChild(piece);
        });
        line.appendChild(s); line.appendChild(document.createTextNode(' '));
      });
      return list;
    },
    onWord(s) {
      const ps = s.querySelectorAll('.cp');
      if (!A() || !ps.length) return;
      A().animate(ps, {
        scale: [2.1, 1], rotate: (el) => [+el.dataset.rot + (Math.random() - 0.5) * 70, +el.dataset.rot],
        opacity: [0, 1], duration: 300, delay: A().stagger(38), ease: 'outBack(1.8)',
      });
      if (s.classList.contains('emph')) A().animate(s.closest('.cut-line'), { x: [0, -10, 9, -5, 0], duration: 260, ease: 'linear' });
    },
  };

  // =====================================================================
  // Opening titles: bold shapes in the album's colors sweep across, like a 60s movie intro.
  // =====================================================================
  const TS_KINDS = ['bars', 'circle', 'split', 'stripes'];
  V.titles = {
    font: 'bebas',
    init() { $l().appendChild(mk('div', 'ts')); this.n = 0; },
    line(idx) {
      const host = $l().querySelector('.ts'); if (!host) return [];
      [...host.children].forEach((old) => {
        const dir = old.dataset.dir === '1' ? -1 : 1;
        old.querySelectorAll('.ts-shape').forEach((sh, i) => leave(sh, { x: `${dir * 115}vw`, delay: i * 50, duration: 650, ease: 'inExpo' }, 1000));
        leave(old.querySelector('.ts-text') || mk('i'), { opacity: 0, scale: 1.08, duration: 350 });
        setTimeout(() => old.remove(), 1200);
      });
      const kind = TS_KINDS[this.n++ % TS_KINDS.length], dir = this.n % 2;
      const cs = colors(), sc = mk('div', `ts-scene ts-${kind}`);
      sc.dataset.dir = dir;
      cs.slice(0, 3).forEach((c, i) => sc.style.setProperty(`--c${i + 1}`, rgb(c)));
      const shapes = { bars: 3, circle: 1, split: 1, stripes: 7 }[kind];
      for (let i = 0; i < shapes; i++) { const sh = mk('div', 'ts-shape'); sh.style.setProperty('--i', i); sc.appendChild(sh); }
      const txt = mk('div', 'ts-text'); sc.appendChild(txt);
      if (kind === 'split' && state.track) sc.appendChild(mk('div', 'ts-cap', `${esc(state.track.title)}<br><i>${esc(state.track.artist)}</i>`));
      host.appendChild(sc);
      if (A()) {
        const s = sc.querySelectorAll('.ts-shape');
        if (kind === 'bars') A().animate(s, { x: (el, i) => [`${(i % 2 ? -1 : 1) * (dir ? -1 : 1) * 110}vw`, 0], duration: 900, delay: A().stagger(90), ease: 'inOutExpo' });
        if (kind === 'circle') A().animate(s, { scale: [0, 1], rotate: [-90, 0], duration: 1100, ease: 'outExpo' });
        if (kind === 'split') A().animate(s, { scaleX: [0, 1], duration: 850, ease: 'inOutExpo' });
        if (kind === 'stripes') A().animate(s, { scaleY: [0, 1], duration: 700, delay: A().stagger(55, { from: dir ? 'first' : 'last' }), ease: 'outExpo' });
      }
      if (idx < 0 || state.lines[idx].text === '♪') { txt.innerHTML = gapHTML; return []; }
      const list = spans(idx), chars = state.lines[idx].text.length;
      txt.style.fontSize = `calc(min(${Math.min(13, 230 / Math.max(chars, 10)).toFixed(2)}vw, 24vh) * var(--lyricScale))`;
      list.forEach((s) => { txt.appendChild(s); txt.appendChild(document.createTextNode(' ')); });
      return list;
    },
    onWord(s) {
      A()?.animate(s, { opacity: [0, 1], y: ['55%', '0%'], skewX: [-14, 0], duration: 520, ease: 'outExpo' });
    },
  };

  // =====================================================================
  // VHS: an old camcorder tape. Scanlines, color bleed, tracking noise, glitches on the beat.
  // =====================================================================
  const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let noiseURL = '';
  function noise() {
    if (noiseURL) return noiseURL;
    const c = document.createElement('canvas'); c.width = c.height = 160;
    const g = c.getContext('2d'), d = g.createImageData(160, 160);
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 40; }
    g.putImageData(d, 0, 0); noiseURL = c.toDataURL(); return noiseURL;
  }
  V.vhs = {
    font: 'mono',
    init() {
      const d = new Date();
      $l().innerHTML = `<div class="vhs">
        <div class="vhs-line"></div>
        <div class="vhs-osd tl"><span class="vhs-play">PLAY ▶</span></div>
        <div class="vhs-osd tr">SP</div>
        <div class="vhs-osd bl vhs-time">0:00:00</div>
        <div class="vhs-osd br">${d.getHours() < 12 ? 'AM' : 'PM'} ${((d.getHours() + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')}<br>${MON[d.getMonth()]}. ${String(d.getDate()).padStart(2, '0')} ${d.getFullYear()}</div>
        <div class="vhs-track"></div><div class="vhs-scan"></div><div class="vhs-noise" style="background-image:url(${noise()})"></div>
      </div>`;
      this.next = 0; this.lastSec = -1;
    },
    line(idx) {
      const box = $l().querySelector('.vhs-line'); if (!box) return [];
      [...box.children].forEach((old) => leave(old, { scaleY: [1, 0.02], scaleX: [1, 1.4], opacity: [1, 0], duration: 160, ease: 'linear' }, 200));
      const t = mk('div', 'vhs-text'); box.appendChild(t);
      if (idx < 0 || state.lines[idx].text === '♪') { t.innerHTML = gapHTML; return []; }
      const list = spans(idx), chars = state.lines[idx].text.length;
      t.style.fontSize = `calc(min(${Math.min(7, 130 / Math.max(chars, 12)).toFixed(2)}vw, 12vh) * var(--lyricScale))`;
      list.forEach((s) => { t.appendChild(s); t.appendChild(document.createTextNode(' ')); });
      A()?.animate(t, { scaleY: [0.03, 1], scaleX: [1.25, 1], opacity: [0, 1], duration: 240, delay: 120, ease: 'outQuad' });
      return list;
    },
    onWord(s) {
      A()?.animate(s, { x: [-14, 9, -4, 0], opacity: [0, 1, 0.5, 1], duration: 230, ease: 'linear' });
    },
    frame(now) {
      const root = $l().querySelector('.vhs'); if (!root) return;
      const beat = window.LW.beat || 0;
      root.style.setProperty('--ab', (1.5 + beat * 9).toFixed(1) + 'px');
      if (state.track) {
        const sec = Math.floor(currentPosition() / 1000);
        if (sec !== this.lastSec) {
          this.lastSec = sec;
          root.querySelector('.vhs-time').textContent = `${Math.floor(sec / 3600)}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
          root.querySelector('.vhs-play').textContent = state.track.playing ? 'PLAY ▶' : 'PAUSE ❚❚';
        }
      }
      // tape glitch: on a hard beat, or every few seconds when there's no beat signal
      if ((beat > 0.62 && now > this.next) || now > this.next + 5000) {
        this.next = now + 700 + Math.random() * 900;
        root.style.setProperty('--tear', ((Math.random() - 0.5) * 44).toFixed(0) + 'px');
        root.style.setProperty('--ty', (10 + Math.random() * 75).toFixed(0) + '%');
        root.classList.add('tear');
        setTimeout(() => root.classList.remove('tear'), 120 + Math.random() * 140);
      }
    },
  };

  // =====================================================================
  // Poster: every line becomes a bold Swiss-style gig poster on a grid.
  // =====================================================================
  V.poster = {
    font: 'archivo',
    init() { $l().appendChild(mk('div', 'pst-wrap')); },
    line(idx) {
      const host = $l().querySelector('.pst-wrap'); if (!host) return [];
      [...host.children].forEach((old) => leave(old, { y: ['0vh', '-104vh'], duration: 750, ease: 'inOutExpo' }, 800));
      const r = rand(hash((state.lines[idx]?.text || '') + idx)), cs = colors();
      const c1 = cs[Math.floor(r() * cs.length)], c2 = cs[(cs.indexOf(c1) + 1) % cs.length];
      const p = mk('div', `pst pst-${'abc'[Math.floor(r() * 3)]}`);
      p.style.setProperty('--c1', rgb(c1)); p.style.setProperty('--c2', rgb(c2)); p.style.setProperty('--ink', lum(c1) > 0.6 ? '#111' : '#fff');
      const tr = state.track || {};
      p.innerHTML = `<div class="pst-block"></div><div class="pst-dot"></div><div class="pst-rule"></div>
        <div class="pst-num">No.${String(Math.max(1, idx + 1)).padStart(2, '0')}</div>
        <div class="pst-words"></div>
        <div class="pst-foot"><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span><span>${esc(tr.album)}</span></div>`;
      host.appendChild(p);
      if (A()) {
        A().animate(p, { y: ['104vh', '0vh'], duration: 750, ease: 'inOutExpo' });
        A().animate(p.querySelector('.pst-block'), { scaleX: [0, 1], duration: 900, delay: 450, ease: 'outExpo' });
        A().animate(p.querySelector('.pst-rule'), { scaleX: [0, 1], duration: 900, delay: 600, ease: 'outExpo' });
        A().animate(p.querySelector('.pst-dot'), { scale: [0, 1], duration: 700, delay: 700, ease: 'outBack(2)' });
      }
      const box = p.querySelector('.pst-words');
      if (idx < 0 || state.lines[idx].text === '♪') { box.innerHTML = gapHTML; return []; }
      const list = spans(idx), hero = longest(list), n = list.length;
      const heroLen = Math.max(3, hero.textContent.length);
      const rest = Math.max(4, state.lines[idx].text.length - heroLen);
      list.forEach((s) => {
        const wrap = mk('span', 'pw' + (s === hero ? ' hero' : ''));
        wrap.style.fontSize = s === hero
          ? `calc(min(${(84 / heroLen).toFixed(2)}vw, 30vh) * var(--lyricScale))`
          : `calc(min(${Math.min(5.6, 95 / rest).toFixed(2)}vw, ${n > 8 ? 7 : 10}vh) * var(--lyricScale))`;
        wrap.appendChild(s); box.appendChild(wrap); box.appendChild(document.createTextNode(' '));
      });
      return list;
    },
    onWord(s) {
      A()?.animate(s, { y: ['105%', '0%'], duration: s.parentElement.classList.contains('hero') ? 700 : 450, ease: 'outExpo' });
    },
  };

  // =====================================================================
  // Comic: each line is a panel cut from the album cover, with a speech bubble.
  // Big moments burst out like POW!
  // =====================================================================
  const CAPTIONS = ['MEANWHILE…', 'LATER THAT NIGHT…', 'SUDDENLY…', 'MOMENTS LATER…', 'ELSEWHERE…'];
  const BURST = 'polygon(50% 0%, 61% 24%, 88% 10%, 77% 38%, 100% 50%, 77% 62%, 88% 90%, 61% 76%, 50% 100%, 39% 76%, 12% 90%, 23% 62%, 0% 50%, 23% 38%, 12% 10%, 39% 24%)';
  V.comic = {
    font: 'unbounded',
    init() { $l().appendChild(mk('div', 'cmx')); },
    line(idx) {
      const host = $l().querySelector('.cmx'); if (!host) return [];
      // the panel on screen steps back to the left; anything older leaves
      host.querySelectorAll('.cpanel:not(.gone)').forEach((pn) => {
        const k = +pn.dataset.k + 1; pn.dataset.k = k;
        if (k >= 2) { pn.classList.add('gone'); leave(pn, { x: '-75vw', rotate: -14, opacity: 0, duration: 600 }, 700); }
        else A()?.animate(pn, { x: '-31vw', y: '6vh', scale: 0.6, rotate: -4, opacity: 0.6, duration: 650, ease: 'outExpo' });
      });
      const r = rand(hash((state.lines[idx]?.text || '') + idx)), tilt = ((r() - 0.5) * 5).toFixed(1);
      const pn = mk('div', 'cpanel'); pn.dataset.k = 0;
      const art = state.track?.artData;
      pn.innerHTML = `<div class="cpanel-art"></div><div class="bubble ${r() < 0.5 ? 'left' : 'right'}"><div class="btxt"></div></div>`;
      if (art) Object.assign(pn.querySelector('.cpanel-art').style, { backgroundImage: `url("${art}")`, backgroundPosition: `${Math.round(r() * 100)}% ${Math.round(r() * 100)}%`, backgroundSize: `${220 + Math.round(r() * 160)}%` });
      const chorus = idx >= 0 && isChorus(idx);
      if (chorus || r() < 0.28) pn.appendChild(mk('div', 'ccap', chorus ? 'AND AGAIN…' : CAPTIONS[Math.floor(r() * CAPTIONS.length)]));
      host.appendChild(pn);
      A()?.animate(pn, { x: ['70vw', '4vw'], rotate: [14, +tilt], scale: [0.8, 1], duration: 650, ease: 'outBack(1.3)' });
      const txt = pn.querySelector('.btxt');
      if (idx < 0 || state.lines[idx].text === '♪') { txt.innerHTML = gapHTML; return []; }
      const list = spans(idx), chars = state.lines[idx].text.length;
      txt.style.fontSize = `calc(min(${Math.min(3.4, 80 / Math.max(chars, 14)).toFixed(2)}vw, 6.5vh) * var(--lyricScale))`;
      list.forEach((s) => { txt.appendChild(s); txt.appendChild(document.createTextNode(' ')); });
      // one big moment per line at most: a shouted word, the chorus, or now and then the longest word
      const loud = list.find((s) => /!$/.test(s.textContent)) || ((chorus || r() < 0.35) ? longest(list) : null);
      if (loud && loud.textContent.replace(/\W/g, '').length >= 3) loud.dataset.burst = 1;
      return list;
    },
    onWord(s) {
      if (!A()) return;
      A().animate(s, { scale: [1.6, 1], duration: 280, ease: 'outBack(2.2)' });
      if (!s.dataset.burst && !s.classList.contains('emph')) return;
      const host = $l().querySelector('.cmx'), pn = s.closest('.cpanel'); if (!host || !pn) return;
      const word = s.textContent.replace(/[^\p{L}\p{N}']/gu, '').toUpperCase(); if (!word) return;
      const b = mk('div', 'burst', `<span>${esc(word)}!</span>`);
      const cs = colors();
      b.style.cssText = `left:${(55 + Math.random() * 25).toFixed(1)}%;top:${(14 + Math.random() * 55).toFixed(1)}%;--bc:${rgb(cs[0])};clip-path:${BURST};font-size:${Math.max(2.4, 9 - word.length * 0.6).toFixed(1)}vw`;
      host.appendChild(b);
      A().animate(b, { scale: [0, 1.25, 1], rotate: [-30, (Math.random() - 0.5) * 20], duration: 420, ease: 'outBack(2)' });
      A().animate(pn, { x: ['4vw', '3vw', '5vw', '4vw'], duration: 220, ease: 'linear' });
      setTimeout(() => leave(b, { scale: 0, opacity: 0, duration: 300 }), 1300);
    },
  };
})();
