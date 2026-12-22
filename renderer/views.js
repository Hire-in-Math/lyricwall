// LyricWall extra lyric styles. Each view: init(), line(idx) -> word spans, optional onWord(span), frame(now).
// Uses helpers from app.js at call time: state, wordTimes, isGap, lyricPos, cardPhoto, PLACES, hash, S, Lights.
const ExtraViews = (() => {
  const $l = () => document.getElementById('lyrics');
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rand = (seed) => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; };
  const A = () => window.anime;
  const gapHTML = '<span class="gap"><span></span><span></span><span></span></span>';
  const colors = () => (Lights.getColors?.() || [[255, 60, 220], [40, 200, 255], [170, 90, 255]]).map((c) => c.map((v) => Math.round(v)));
  const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

  // word spans with timings, not yet in the page
  function spans(idx) {
    const line = state.lines[idx];
    const times = wordTimes(idx);
    const exact = line.words && line.words.length === line.text.split(' ').length;
    return line.text.split(' ').map((w, i) => {
      const s = mk('span', 'w'); s.textContent = w; s.dataset.t = times[i]; if (exact) s.dataset.exact = 1; return s;
    });
  }
  function appendWords(el, list) { list.forEach((s, i) => { el.appendChild(s); if (i < list.length - 1) el.appendChild(document.createTextNode(' ')); }); return list; }
  function isChorus(idx) {
    const t = norm(state.lines[idx]?.text || '');
    if (!t || t.length < 8) return false;
    return state.lines.filter((l) => norm(l.text) === t).length >= 2;
  }
  const lineDur = (idx) => { const a = state.lines[idx], b = state.lines[idx + 1]; return a && b ? b.t - a.t : 4000; };
  const V = {};

  // ---------- Editorial: magazine spread with huge type and the album art ----------
  V.editorial = {
    font: 'fraunces',
    init() {
      const tr = state.track || {};
      $l().innerHTML = `
        <div class="ed">
          <div class="ed-text">
            <div class="ed-meta"><span>${String((hash(tr.id || 'x') % 90) + 10).padStart(2, '0')}</span><span class="ed-title"></span></div>
            <div class="ed-prev"></div><div class="ed-cur"></div><div class="ed-next"></div>
          </div>
          <div class="ed-side">
            <div class="ed-art"><img alt="" /></div>
            <div class="ed-cap"><b class="ed-song"></b><span class="ed-artist"></span></div>
            <div class="ed-bar"><i></i></div>
            <div class="ed-pulse"></div>
          </div>
        </div>`;
      const h = $l();
      h.querySelector('.ed-title').textContent = tr.album || '';
      h.querySelector('.ed-song').textContent = tr.title || '';
      h.querySelector('.ed-artist').textContent = tr.artist || '';
      if (tr.artData) h.querySelector('.ed-art img').src = tr.artData;
    },
    line(idx) {
      const h = $l(); const cur = h.querySelector('.ed-cur');
      if (!cur) return [];
      h.querySelector('.ed-prev').textContent = idx > 0 && !isGap(idx - 1) ? state.lines[idx - 1].text : '';
      const nx = []; for (let k = idx + 1; k < state.lines.length && nx.length < 2; k++) if (!isGap(k)) nx.push(state.lines[k].text);
      h.querySelector('.ed-next').innerHTML = nx.map((t) => `<p>${t.replace(/</g, '&lt;')}</p>`).join('');
      cur.innerHTML = '';
      const words = idx < 0 || isGap(idx) ? (cur.innerHTML = gapHTML, []) : appendWords(cur, spans(idx));
      A()?.animate(cur, { opacity: [0, 1], y: [30, 0], duration: 700, ease: 'outExpo' });
      return words;
    },
    frame() {
      const bar = $l().querySelector('.ed-bar i');
      if (bar && state.track) bar.style.width = (100 * currentPosition() / state.track.durationMs) + '%';
    },
  };

  // ---------- Neon sign on a brick wall; words light up as sung ----------
  V.neon = {
    font: 'neon',
    init() { $l().innerHTML = '<div class="neon-wall"><div class="neon-glow"></div><div class="neon-sign"></div><div class="neon-reflect"></div></div>'; },
    line(idx) {
      const sign = $l().querySelector('.neon-sign'), refl = $l().querySelector('.neon-reflect'), glow = $l().querySelector('.neon-glow');
      if (!sign) return [];
      const cs = colors(); const c = cs[Math.max(0, idx) % cs.length];
      $l().querySelector('.neon-wall').style.setProperty('--nc', rgb(c));
      glow.style.background = `radial-gradient(50% 40% at 50% 46%, ${rgb(c, 0.35)}, transparent 70%)`;
      sign.innerHTML = '';
      const words = idx < 0 || isGap(idx) ? (sign.innerHTML = gapHTML, []) : appendWords(sign, spans(idx));
      refl.textContent = idx >= 0 && !isGap(idx) ? state.lines[idx].text : '';
      sign.classList.remove('flicker'); void sign.offsetWidth; sign.classList.add('flicker');
      return words;
    },
  };

  // ---------- Split-flap grid: words flip onto big tiles; the chorus flips everything ----------
  const COLS = 6, ROWS = 4;
  V.grid = {
    font: 'bebas',
    init() {
      const g = mk('div', 'flapgrid'); $l().appendChild(g);
      for (let i = 0; i < COLS * ROWS; i++) g.appendChild(mk('div', 'tile', '<div class="tile-in"></div>'));
    },
    line(idx) {
      const tiles = [...$l().querySelectorAll('.tile')];
      if (!tiles.length) return [];
      tiles.forEach((t) => { t.classList.remove('lit', 'wide', 'used', 'chorus', 'hot'); t.style.gridColumn = ''; t.style.display = ''; t.style.removeProperty('--tc'); t.querySelector('.tile-in').innerHTML = ''; });
      A()?.animate(tiles.map((t) => t.querySelector('.tile-in')), { rotateX: [90, 0], duration: 500, delay: A().stagger(18, { from: 'center' }), ease: 'outQuad' });
      if (idx < 0 || isGap(idx)) { tiles[Math.floor(ROWS / 2) * COLS + 2].querySelector('.tile-in').innerHTML = gapHTML; return []; }
      const list = spans(idx), chorus = isChorus(idx);
      // lay words out row by row, starting on row 2; long words take two tiles
      let col = 0, row = list.length > 8 ? 0 : 1; const placed = [];
      for (const s of list) {
        const span = s.textContent.length > 6 ? 2 : 1;
        if (col + span > COLS) { col = 0; row++; }
        if (row >= ROWS) break;
        const ti = row * COLS + col; const t = tiles[ti];
        t.classList.add('used'); if (chorus) t.classList.add('chorus');
        if (span === 2) { t.classList.add('wide'); t.style.gridColumn = `span 2`; tiles[ti + 1].style.display = 'none'; }
        t.querySelector('.tile-in').appendChild(s); placed.push(s);
        col += span;
      }
      return placed;
    },
    onWord(s) {
      const t = s.closest('.tile'); if (!t) return;
      t.classList.add('lit');
      const cs = colors(); const c = cs[[...t.parentElement.children].indexOf(t) % cs.length];
      if (s.classList.contains('emph') || t.classList.contains('chorus')) { t.style.setProperty('--tc', rgb(c)); t.classList.add('hot'); }
      A()?.animate(t.querySelector('.tile-in'), { rotateX: [-90, 0], duration: 420, ease: 'outBack(1.4)' });
    },
  };

  // ---------- Kinetic: words punch in and stack like a lyric video ----------
  const MOVES = [
    { scale: [2.6, 1], opacity: [0, 1], duration: 420, ease: 'outExpo' },
    { x: ['-60vw', 0], duration: 520, ease: 'outExpo' },
    { x: ['60vw', 0], duration: 520, ease: 'outExpo' },
    { rotate: [90, 0], scale: [0.4, 1], duration: 560, ease: 'outBack(1.6)' },
    { y: ['-60vh', 0], duration: 620, ease: 'outBounce' },
    { scaleY: [0, 1], duration: 380, ease: 'outBack(2)' },
  ];
  V.kinetic = {
    font: 'archivo',
    init() { $l().appendChild(mk('div', 'kin')); },
    line(idx) {
      const host = $l().querySelector('.kin'); if (!host) return [];
      [...host.children].forEach((old) => { A()?.animate(old, { scale: 1.6, opacity: 0, duration: 450, ease: 'inQuad', onComplete: () => old.remove() }) || old.remove(); });
      const stack = mk('div', 'kstack'); host.appendChild(stack);
      if (idx < 0 || isGap(idx)) { stack.innerHTML = gapHTML; return []; }
      const list = spans(idx);
      // greedy rows of ~11 characters; each row is sized to fill the width
      const rows = []; let cur = [];
      for (const s of list) { const len = cur.reduce((n, x) => n + x.textContent.length + 1, 0); if (cur.length && len + s.textContent.length > 11) { rows.push(cur); cur = []; } cur.push(s); }
      if (cur.length) rows.push(cur);
      const r = rand(hash(state.lines[idx].text));
      rows.forEach((row, ri) => {
        const chars = row.reduce((n, x) => n + x.textContent.length, 0) + row.length - 1;
        const rowEl = mk('div', 'krow');
        rowEl.style.fontSize = `min(${(86 / Math.max(chars, 3)) * 1.55}vw, ${Math.min(30, 72 / rows.length)}vh)`;
        if (r() < 0.25) rowEl.classList.add('outline');
        row.forEach((s) => { const b = mk('span', 'kw'); b.appendChild(s); s.dataset.move = Math.floor(r() * MOVES.length); rowEl.appendChild(b); rowEl.appendChild(document.createTextNode(' ')); });
        stack.appendChild(rowEl);
      });
      return list;
    },
    onWord(s) {
      const box = s.parentElement; if (!box || !A()) return;
      const m = MOVES[+s.dataset.move || 0];
      A().animate(box, { ...m, opacity: { from: 0, to: 1, duration: 160 } });
    },
  };

  // ---------- Constellation: lines drift like stars; the sung line lights up and connects ----------
  V.stars = {
    font: 'space',
    init() {
      const h = $l(); h.innerHTML = '<canvas class="starsky"></canvas><div class="starlines"></div><svg class="constel"><path/></svg>';
      const box = h.querySelector('.starlines'); const r = rand(hash(state.track?.id || 's'));
      state.lines.forEach((l, i) => {
        if (isGap(i)) return;
        const d = mk('div', 'sl'); d.dataset.i = i;
        d.style.left = 6 + r() * 70 + 'vw'; d.style.top = 8 + r() * 80 + 'vh';
        d.style.animationDuration = 40 + r() * 50 + 's'; d.style.animationDelay = -r() * 40 + 's';
        appendWords(d, spans(i)); box.appendChild(d);
      });
      const c = h.querySelector('.starsky'); this.ctx = c.getContext('2d'); this.canvas = c;
      this.pts = Array.from({ length: 260 }, () => [r(), r(), r() * 0.8 + 0.2, r() * 6.28]);
    },
    line(idx) {
      const h = $l(); let words = [];
      h.querySelectorAll('.sl').forEach((d) => {
        const on = +d.dataset.i === idx; d.classList.toggle('active', on);
        if (on) words = [...d.querySelectorAll('.w')];
      });
      const path = h.querySelector('.constel path'); if (path) path.setAttribute('d', '');
      return words;
    },
    onWord() {
      const h = $l(); const svg = h.querySelector('.constel'); const act = h.querySelector('.sl.active'); if (!svg || !act) return;
      const pts = [...act.querySelectorAll('.w.on')].map((w) => { const b = w.getBoundingClientRect(); return [b.left + b.width / 2, b.top - 10]; });
      svg.querySelector('path').setAttribute('d', pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(0) + ' ' + p[1].toFixed(0)).join(' '));
    },
    frame(now) {
      const c = this.canvas; if (!c || !c.isConnected) return;
      if (c.width !== innerWidth) { c.width = innerWidth; c.height = innerHeight; }
      const ctx = this.ctx; ctx.clearRect(0, 0, c.width, c.height);
      const b = window.LW.beat || 0, t = now / 1000;
      for (const p of this.pts) {
        const x = ((p[0] + t * 0.004 * p[2]) % 1) * c.width, y = p[1] * c.height;
        const a = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.8 + p[3])) * p[2] + b * 0.3;
        ctx.fillStyle = `rgba(255,255,255,${Math.min(1, a).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(x, y, p[2] * 1.4, 0, 6.28); ctx.fill();
      }
      if (Math.floor(now / 120) !== this._k) { this._k = Math.floor(now / 120); this.onWord(); } // keep lines attached while drifting
    },
  };

  // ---------- Cinema: letterbox bars, italic subtitles, ambient light ----------
  V.cinema = {
    font: 'instrument',
    init() { $l().innerHTML = '<div class="cine"><div class="cine-amb"></div><div class="bar top"></div><div class="bar bot"></div><div class="sub"></div></div>'; },
    line(idx) {
      const sub = $l().querySelector('.sub'); if (!sub) return [];
      const cs = colors();
      $l().querySelector('.cine-amb').style.background = `radial-gradient(45% 55% at 30% 50%, ${rgb(cs[0], 0.45)}, transparent 70%), radial-gradient(45% 55% at 72% 46%, ${rgb(cs[1 % cs.length], 0.4)}, transparent 70%)`;
      const old = sub.firstElementChild; if (old) { old.classList.add('out'); setTimeout(() => old.remove(), 500); }
      if (idx < 0 || isGap(idx)) return [];
      const p = mk('p', 'subline'); sub.appendChild(p);
      return appendWords(p, spans(idx));
    },
  };

  // ---------- Terminal: lyrics type themselves out with a glowing cursor ----------
  V.terminal = {
    font: 'mono',
    init() {
      const tr = state.track || {};
      $l().innerHTML = '<div class="term"><div class="term-log"></div></div>';
      const log = $l().querySelector('.term-log');
      const hd = mk('div', 'tl head'); hd.textContent = `lyricwall@spotify ~ % now-playing "${tr.title || ''}" --artist "${tr.artist || ''}"`;
      log.appendChild(hd);
    },
    line(idx) {
      const log = $l().querySelector('.term-log'); if (!log) return [];
      log.querySelector('.cursor')?.remove();
      const row = mk('div', 'tl');
      const stamp = mk('span', 'ts'); stamp.textContent = `[${fmt(state.lines[Math.max(0, idx)]?.t || 0)}] `; row.appendChild(stamp);
      row.appendChild(mk('span', 'prompt', idx < 0 || isGap(idx) ? '# instrumental ' : '&gt; '));
      const list = idx < 0 || isGap(idx) ? [] : appendWords(row, spans(idx));
      row.appendChild(mk('span', 'cursor'));
      log.appendChild(row);
      while (log.children.length > 40) log.firstElementChild.remove();
      return list;
    },
    onWord(s) {
      const full = s.textContent; if (s.dataset.typed) return; s.dataset.typed = 1;
      let i = 0; s.textContent = '';
      const step = () => { s.textContent = full.slice(0, ++i); if (i < full.length) setTimeout(step, 28); };
      step();
    },
  };

  // ---------- Gravity stack: lines drop and pile up; the chorus shatters the pile ----------
  V.stack = {
    font: 'bebas',
    init() { $l().appendChild(mk('div', 'pile')); },
    shatter() {
      const blocks = [...$l().querySelectorAll('.blk')];
      blocks.forEach((b) => {
        const r = Math.random;
        A()?.animate(b, { x: (r() - 0.5) * innerWidth * 1.4, y: -(r() * innerHeight * 0.8 + 200), rotate: (r() - 0.5) * 220, opacity: 0, scale: 0.6, duration: 900 + r() * 500, ease: 'outExpo', onComplete: () => b.remove() }) || b.remove();
      });
    },
    line(idx) {
      const pile = $l().querySelector('.pile'); if (!pile) return [];
      if (idx < 0 || isGap(idx)) return [];
      const full = pile.getBoundingClientRect().height > innerHeight * 0.72;
      if (full || (isChorus(idx) && state.lines.findIndex((l) => norm(l.text) === norm(state.lines[idx].text)) === idx)) this.shatter();
      const cs = colors(); const r = rand(hash(state.lines[idx].text + idx));
      const b = mk('div', 'blk'); b.style.setProperty('--bc', rgb(cs[idx % cs.length], 0.9)); b.style.rotate = (r() - 0.5) * 5 + 'deg';
      b.style.marginLeft = (r() * 30) + 'vw';
      const list = appendWords(b, spans(idx));
      pile.prepend(b);
      A()?.animate(b, { y: [-innerHeight, 0], duration: 900, ease: 'outBounce' });
      return list;
    },
  };

  // ---------- Call & response: main vocal left, ad-libs and echoes right ----------
  V.split = {
    font: 'archivo',
    init() { $l().innerHTML = '<div class="duo"><div class="side main"><div class="slot"></div></div><div class="side echo"><div class="slot"></div></div></div>'; },
    line(idx) {
      const h = $l(); const L = h.querySelector('.main .slot'), R = h.querySelector('.echo .slot'); if (!L) return [];
      const cs = colors();
      h.querySelector('.main').style.setProperty('--zc', rgb(cs[0], 0.28));
      h.querySelector('.echo').style.setProperty('--zc', rgb(cs[1 % cs.length], 0.28));
      L.innerHTML = ''; R.innerHTML = '';
      if (idx < 0 || isGap(idx)) { L.innerHTML = gapHTML; return []; }
      const list = spans(idx); let inParen = false; const main = [], echo = [];
      list.forEach((s) => {
        const t = s.textContent;
        if (t.includes('(')) inParen = true;
        (inParen ? echo : main).push(s);
        if (t.includes(')')) inParen = false;
      });
      const pL = mk('p'); appendWords(pL, main); L.appendChild(pL);
      if (echo.length) { const pR = mk('p'); appendWords(pR, echo); R.appendChild(pR); }
      A()?.animate([L, R], { opacity: [0, 1], x: (el, i) => [i ? 40 : -40, 0], duration: 700, ease: 'outExpo' });
      return list;
    },
    onWord(s) {
      // no ad-libs on this line: echo the words that hit hardest
      const R = $l().querySelector('.echo .slot'); if (!R || R.querySelector('p:not(.e)')) return;
      if (!s.classList.contains('emph') && !(s.nextSibling == null && s.textContent.length > 3)) return;
      const e = mk('p', 'e'); e.textContent = s.textContent.replace(/[,.]/g, ''); R.appendChild(e);
      A()?.animate(e, { opacity: [0, 1, 0.5], scale: [1.4, 1], duration: 900, ease: 'outExpo' });
      while (R.children.length > 3) R.firstElementChild.remove();
    },
  };

  // ---------- Fisheye: words fall from the top of a big round lens, swell to fill it, then sink out of the bottom ----------
  // Where a row sits in the lens. -1: waiting at the top, 0: in the middle, 1+: sinking away.
  const LENS = { '-1': { y: '-37vh', scale: 0.2, rotateX: 58, opacity: 0.38 }, 0: { y: '0vh', scale: 1, rotateX: 0, opacity: 1 }, 1: { y: '30vh', scale: 0.32, rotateX: -48, opacity: 0.5 }, 2: { y: '44vh', scale: 0.13, rotateX: -68, opacity: 0.2 } };
  V.fisheye = {
    font: 'archivo',
    init() { $l().innerHTML = '<div class="fish"><div class="fish-glass"></div></div>'; this.rows = []; this.act = null; },
    line(idx) {
      const host = $l().querySelector('.fish'); if (!host) return [];
      this.rows.filter((r) => r.k < 0).forEach((r) => r.el.remove());
      this.rows = this.rows.filter((r) => r.k >= 0);
      if (idx < 0 || isGap(idx)) { this.sink(); return []; }
      const list = spans(idx), rows = []; let cur = [], n = 0;
      for (const s of list) { const len = s.textContent.length; if (cur.length && n + len > 11) { rows.push(cur); cur = []; n = 0; } cur.push(s); n += len + 1; }
      if (cur.length) rows.push(cur);
      const cs = colors();
      rows.forEach((words, ri) => {
        const el = mk('div', 'fish-row'), total = words.reduce((m, s) => m + s.textContent.length + 1, -1); let c = 0;
        words.forEach((s) => {
          const word = s.textContent; s.textContent = '';
          // letters are biggest in the middle of the row and shrink toward the rim, like glass bending them
          [...word].forEach((ch) => { const u = total > 1 ? (c / (total - 1)) * 2 - 1 : 0; const l = mk('i', 'fl'); l.textContent = ch; l.style.fontSize = (0.6 + 0.6 * Math.sqrt(Math.max(0, 1 - u * u * 0.93))).toFixed(3) + 'em'; l.dataset.u = u.toFixed(2); s.appendChild(l); c++; });
          c++; el.appendChild(s);
        });
        el.style.setProperty('--fc', rgb(cs[(idx + ri) % cs.length]));
        host.appendChild(el);
        el.style.fontSize = '100px'; const k = Math.min(innerWidth * 0.86 / el.offsetWidth, innerHeight * 0.44 / el.offsetHeight); el.style.fontSize = (100 * k * Math.min(1.12, S.lyrics.size || 1)).toFixed(1) + 'px';
        el.style.opacity = 0;
        const row = { el, k: -9 }; words.forEach((s) => { s.row = row; }); this.rows.push(row);
      });
      this.queue(this.rows.find((r) => r.k === -9));
      return list;
    },
    move(r, k, ms = 620, ease = 'outExpo') { r.k = k; A()?.animate(r.el, { ...LENS[k], duration: ms, ease }); },
    // show the next row small at the top, so you see what's about to drop
    queue(r) { if (!r) return; r.k = -1; r.el.classList.add('wait'); A()?.animate(r.el, { ...LENS[-1], y: ['-62vh', LENS[-1].y], duration: 420, ease: 'outExpo' }); },
    sink() {
      this.rows.filter((r) => r.k >= 0).forEach((r) => {
        if (r.k >= 2) { r.gone = true; A()?.animate(r.el, { y: '62vh', opacity: 0, duration: 360, ease: 'inQuad' }); setTimeout(() => r.el.remove(), 400); }
        else this.move(r, r.k + 1);
      });
      this.rows = this.rows.filter((r) => !r.gone); this.act = null;
    },
    onWord(s) {
      const r = s.row; if (!r || !A()) return;
      if (r !== this.act) {
        this.sink(); this.act = r; r.k = 0; r.el.classList.remove('wait');
        // drop in from the top, swell past full size, settle
        A().animate(r.el, { ...LENS[0], scale: [{ to: 1.14, duration: 230, ease: 'outQuad' }, { to: 1, duration: 420, ease: 'outElastic(1, .55)' }], duration: 300, ease: 'outExpo' });
        this.queue(this.rows.find((q) => q.k === -9));
      }
      const ls = s.querySelectorAll('.fl');
      A().animate(ls, { y: ['-75vh', '0vh'], scaleY: [2.1, 1], duration: 330, delay: A().stagger(16), ease: 'outExpo' });
      A().animate(ls, { scale: [{ to: 1.42, duration: 110, ease: 'outQuad' }, { to: 1, duration: 480, ease: 'outElastic(1, .45)' }], delay: A().stagger(16, { start: 170 }) });
      const gl = $l().querySelector('.fish-glass'); if (gl) A().animate(gl, { scale: [1.05, 1], duration: 420, ease: 'outExpo' });
    },
    frame() { if (this.act) this.act.el.style.scale = (1 + (window.LW.beat || 0) * 0.05).toFixed(4); },
  };

  // ---------- Polaroids: every line is a photo dropped on a table ----------
  V.polaroid = {
    font: 'caveat',
    init() { $l().appendChild(mk('div', 'table')); },
    line(idx) {
      const tb = $l().querySelector('.table'); if (!tb || idx < 0 || isGap(idx)) return [];
      const h = hash((state.track?.id || '') + idx); const r = rand(h);
      const card = mk('figure', 'pola');
      card.style.left = 12 + r() * 56 + 'vw'; card.style.top = 8 + r() * 42 + 'vh';
      const rot = (r() - 0.5) * 18; card.style.setProperty('--rot', rot + 'deg');
      const ph = mk('div', 'pola-ph'); if (state.albumBg) ph.style.background = gradientFrom(state.albumBg);
      const [place, q] = PLACES[h % PLACES.length];
      cardPhoto(q, h).then((src) => { if (src) { ph.style.backgroundImage = `url("${src}")`; ph.classList.add('loaded'); } });
      const cap = mk('figcaption'); const list = appendWords(cap, spans(idx));
      const where = mk('small'); where.textContent = S.lyrics.cardPhotos === 'places' ? place : '';
      card.append(ph, cap, where); tb.appendChild(card);
      [...tb.children].forEach((c, i, arr) => { c.classList.toggle('old', i < arr.length - 1); if (i < arr.length - 7) c.remove(); });
      A()?.animate(card, { scale: [1.5, 1], opacity: [0, 1], rotate: [rot - 25, rot], y: [-120, 0], duration: 800, ease: 'outBack(1.2)' });
      return list;
    },
  };

  // ---------- LED ticker: a glowing dot-matrix sign scrolling across the screen ----------
  V.ticker = {
    font: 'doto',
    init() { $l().innerHTML = '<div class="led"><div class="led-top"></div><div class="led-band"><div class="led-track"></div></div><div class="led-bot"></div></div>'; },
    line(idx) {
      const h = $l(); const track = h.querySelector('.led-track'); if (!track) return [];
      const cs = colors(); h.querySelector('.led').style.setProperty('--lc', rgb(cs[Math.max(0, idx) % cs.length]));
      h.querySelector('.led-top').textContent = `${state.track?.title || ''}  ✦  ${state.track?.artist || ''}`;
      let nx = ''; for (let k = idx + 1; k < state.lines.length; k++) if (!isGap(k)) { nx = state.lines[k].text; break; }
      h.querySelector('.led-bot').textContent = nx ? 'next  ›  ' + nx : '';
      track.innerHTML = '';
      if (idx < 0 || isGap(idx)) { track.textContent = '♪ ♪ ♪'; track.style.transform = 'translateX(0)'; return []; }
      const list = appendWords(track, spans(idx));
      this.anim?.pause?.();
      requestAnimationFrame(() => {
        const w = track.scrollWidth, dur = Math.max(3500, lineDur(idx) * 1.05);
        this.anim = A()?.animate(track, { x: [innerWidth * 0.55, Math.min(innerWidth * 0.05, innerWidth * 0.45 - w)], duration: dur, ease: 'linear' });
      });
      return list;
    },
  };

  // ---------- Spotlight: a wall of hidden lyrics lit by a moving orb of light ----------
  V.spotlight = {
    font: 'bebas',
    init() {
      $l().innerHTML = '<div class="xray"><div class="xray-text"></div></div><div class="xray-orb"></div>';
      const box = $l().querySelector('.xray-text');
      this.spans = new Map();
      // the whole song, live, then filler copies so the wall never runs out at the bottom
      state.lines.forEach((l, i) => {
        if (isGap(i)) return;
        const seg = mk('span', 'xl'); seg.dataset.i = i;
        this.spans.set(i, appendWords(seg, spans(i)));
        box.appendChild(seg); box.appendChild(document.createTextNode(' ✦ '));
      });
      const live = state.lines.filter((l, i) => !isGap(i));
      for (let extra = 0, k = 0; live.length && extra < 2600; k++) {
        const t = live[k % live.length].text; const seg = mk('span', 'xl filler'); seg.textContent = t;
        box.appendChild(seg); box.appendChild(document.createTextNode(' ✦ ')); extra += t.length + 3;
      }
      this.shift = 0;
      this.p = { x: innerWidth / 2, y: innerHeight / 2, vx: 0, vy: 0 };
      this.last = performance.now();
    },
    line(idx) {
      $l().querySelectorAll('.xl.cur').forEach((e) => e.classList.remove('cur'));
      const list = this.spans?.get(idx) || [];
      const seg = list[0]?.parentElement;
      if (seg) {
        seg.classList.add('cur');
        // turn the page when the singing reaches the lower part of the screen (or after a seek back)
        const box = $l().querySelector('.xray-text'), top = seg.offsetTop, h = innerHeight;
        if (top - this.shift > h * 0.6 || top - this.shift < h * 0.05) {
          this.shift = Math.max(0, top - h * 0.16);
          box.style.transform = `translateY(${-this.shift}px)`;
        }
      }
      return list;
    },
    frame(now) {
      const box = $l().querySelector('.xray'); if (!box) return;
      const dt = Math.min(50, now - this.last); this.last = now;
      const beat = window.LW.beat || 0, t = now / 1000;
      // chase the word being sung, with a wandering, beat-driven wobble
      const sung = $l().querySelectorAll('.xl.cur .w.on');
      const cur = sung[sung.length - 1] || $l().querySelector('.xl.cur .w');
      let tx = innerWidth / 2 + Math.sin(t * 0.7) * innerWidth * 0.3, ty = innerHeight / 2 + Math.sin(t * 1.1) * innerHeight * 0.3;
      if (cur) { const r = cur.getBoundingClientRect(); tx = r.left + r.width / 2; ty = r.top + r.height / 2; }
      tx += Math.sin(t * 2.3) * 60 * (0.4 + beat); ty += Math.cos(t * 1.7) * 50 * (0.4 + beat);
      const p = this.p, k = 0.0009 * dt, damp = Math.pow(0.9, dt / 16);
      p.vx = (p.vx + (tx - p.x) * k) * damp; p.vy = (p.vy + (ty - p.y) * k) * damp; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16;
      const cs = colors(); const r0 = Math.min(innerWidth, innerHeight) * (0.2 + beat * 0.07);
      // the text wall slides up a page at a time; the light is drawn in its coordinates
      const txt = box.querySelector('.xray-text'), off = txt ? -new DOMMatrixReadOnly(getComputedStyle(txt).transform).m42 : 0;
      txt?.style.setProperty('--x', p.x + 'px'); txt?.style.setProperty('--y', (p.y + off) + 'px');
      box.style.setProperty('--x', p.x + 'px'); box.style.setProperty('--y', p.y + 'px'); box.style.setProperty('--r', r0 + 'px');
      box.style.setProperty('--c1', rgb(cs[0])); box.style.setProperty('--c2', rgb(cs[1 % cs.length]));
      const orb = $l().querySelector('.xray-orb');
      if (orb) { orb.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${1 + beat * 0.25})`; orb.style.background = `radial-gradient(circle, ${rgb(cs[0], 0.35)}, transparent 65%)`; }
    },
  };

  // ---------- Shockwave: each new line slams in and blasts the old words outward ----------
  V.shockwave = {
    font: 'archivo',
    init() {
      $l().innerHTML = '<div class="shock"><div class="shock-field"></div><div class="shock-rings"></div><div class="shock-center"></div></div>';
      this.bodies = []; this.last = performance.now(); this.lastBeat = 0;
    },
    blast(power) {
      const cx = innerWidth / 2, cy = innerHeight / 2;
      for (const b of this.bodies) {
        const dx = b.x - cx, dy = b.y - cy, d = Math.max(40, Math.hypot(dx, dy));
        const f = power * (1.4 - Math.min(1, d / (innerWidth * 0.7)));
        b.vx += (dx / d) * f; b.vy += (dy / d) * f; b.vr += (Math.random() - 0.5) * f * 0.6;
      }
    },
    line(idx) {
      const host = $l().querySelector('.shock'); if (!host) return [];
      const center = host.querySelector('.shock-center'), field = host.querySelector('.shock-field');
      const cs = colors();
      // the previous line breaks apart into floating words
      center.querySelectorAll('.w').forEach((w, i) => {
        const r = w.getBoundingClientRect(); if (!r.width) return;
        const e = mk('div', 'fw'); e.textContent = w.textContent; e.style.color = rgb(cs[i % cs.length]);
        field.appendChild(e);
        this.bodies.push({ el: e, x: r.left + r.width / 2, y: r.top + r.height / 2, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, rot: 0, vr: 0, born: performance.now() });
      });
      while (this.bodies.length > 46) { const b = this.bodies.shift(); A()?.animate(b.el, { opacity: 0, duration: 400, onComplete: () => b.el.remove() }) || b.el.remove(); }
      center.innerHTML = '';
      if (idx < 0 || isGap(idx)) { center.innerHTML = gapHTML; return []; }
      const p = mk('div', 'shock-line'); const list = appendWords(p, spans(idx)); center.appendChild(p);
      A()?.animate(p, { scale: [2.4, 1], opacity: [0, 1], duration: 380, ease: 'outExpo' });
      // the shockwave
      const ring = mk('div', 'shock-ring'); ring.style.borderColor = rgb(cs[idx % cs.length]); host.querySelector('.shock-rings').appendChild(ring);
      A()?.animate(ring, { scale: [0.1, 4], opacity: [0.9, 0], duration: 1100, ease: 'outExpo', onComplete: () => ring.remove() });
      setTimeout(() => this.blast(26), 90);
      return list;
    },
    frame(now) {
      if (!this.bodies) return;
      const dt = Math.min(48, now - this.last) / 16; this.last = now;
      const beat = window.LW.beat || 0;
      if (beat > 0.8 && now - this.lastBeat > 280) { this.lastBeat = now; this.blast(6); }
      const W = innerWidth, H = innerHeight, pad = 40, cx = W / 2, cy = H / 2, t = now / 1000;
      for (const b of this.bodies) {
        // keep the centre clear so the current line stays readable
        const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy);
        if (d < W * 0.22) { b.vx += (dx / (d || 1)) * 0.35 * dt; b.vy += (dy / (d || 1)) * 0.35 * dt; }
        b.vx += Math.sin(t * 0.6 + b.born) * 0.02 * dt; b.vy += Math.cos(t * 0.5 + b.born) * 0.02 * dt;
        b.vx *= Math.pow(0.975, dt); b.vy *= Math.pow(0.975, dt); b.vr *= Math.pow(0.97, dt);
        b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
        if (b.x < pad) { b.x = pad; b.vx = Math.abs(b.vx) * 0.8; } if (b.x > W - pad) { b.x = W - pad; b.vx = -Math.abs(b.vx) * 0.8; }
        if (b.y < pad) { b.y = pad; b.vy = Math.abs(b.vy) * 0.8; } if (b.y > H - pad) { b.y = H - pad; b.vy = -Math.abs(b.vy) * 0.8; }
        b.el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -50%) rotate(${b.rot}deg)`;
      }
    },
  };

  // ---------- Liquid ink: crisp words that melt into colored smoke when the line ends ----------
  let inkId = 0;
  V.ink = {
    font: 'fraunces',
    init() { $l().innerHTML = '<svg class="ink-defs" width="0" height="0" aria-hidden="true"><defs></defs></svg><div class="ink"><div class="ink-smoke"></div></div>'; },
    dissolve(el) {
      el.classList.remove('cur'); el.classList.add('melting');
      const defs = $l().querySelector('.ink-defs defs'); const id = 'inkw' + (++inkId);
      defs.insertAdjacentHTML('beforeend', `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="2" seed="${inkId}"/><feDisplacementMap in="SourceGraphic" scale="0"/></filter>`);
      el.style.filter = `url(#${id})`;
      const cs = colors(); const cx = innerWidth / 2;
      // split each word into letters that drift apart
      const chars = [];
      el.querySelectorAll('.w').forEach((w) => {
        const txt = w.textContent; w.textContent = '';
        for (const ch of txt) { const c = mk('span', 'ch'); c.textContent = ch; w.appendChild(c); chars.push(c); }
      });
      const rects = chars.map((c) => c.getBoundingClientRect());
      if (A()) {
        A().animate(defs.querySelector(`#${id} feDisplacementMap`), { scale: [0, 90], duration: 3200, ease: 'outQuad' });
        chars.forEach((c, i) => {
          const r = rects[i], dir = (r.left + r.width / 2 - cx) / cx;
          A().animate(c, {
            x: dir * innerWidth * (0.15 + Math.random() * 0.25) + (Math.random() - 0.5) * 120,
            y: -(60 + Math.random() * 220) + (Math.random() - 0.5) * 140,
            rotate: (Math.random() - 0.5) * 120, scale: 1.6 + Math.random() * 1.6,
            opacity: [1, 0], filter: ['blur(0px)', `blur(${10 + Math.random() * 10}px)`],
            color: rgb(cs[i % cs.length]), duration: 2400 + Math.random() * 1600, delay: i * 14, ease: 'outCubic',
          });
        });
      }
      // a soft puff of colored smoke where the line was
      const sm = $l().querySelector('.ink-smoke');
      for (let k = 0; k < 3; k++) {
        const b = mk('div', 'puff'); b.style.background = `radial-gradient(circle, ${rgb(cs[k % cs.length], 0.45)}, transparent 70%)`;
        sm.appendChild(b);
        A()?.animate(b, { x: (Math.random() - 0.5) * innerWidth * 0.7, y: -100 - Math.random() * 250, scale: [0.4, 2.6], opacity: [0.9, 0], duration: 3600, ease: 'outQuad', onComplete: () => b.remove() });
      }
      setTimeout(() => { el.remove(); defs.querySelector('#' + id)?.remove(); }, 4300);
    },
    line(idx) {
      const host = $l().querySelector('.ink'); if (!host) return [];
      const old = host.querySelector('.ink-line.cur'); if (old) this.dissolve(old);
      const el = mk('div', 'ink-line cur'); host.appendChild(el);
      if (idx < 0 || isGap(idx)) { el.innerHTML = gapHTML; return []; }
      const list = appendWords(el, spans(idx));
      A()?.animate(el, { opacity: [0, 1], filter: ['blur(18px)', 'blur(0px)'], scale: [1.08, 1], duration: 1000, ease: 'outCubic' });
      return list;
    },
  };

  // ---------- 3D tunnel: lines fly out of the distance and rush past you ----------
  V.tunnel = {
    font: 'unbounded',
    init() {
      $l().innerHTML = '<div class="tunnel"><div class="rings"></div><div class="tlines"></div></div>';
      const rings = $l().querySelector('.rings');
      for (let k = 0; k < 12; k++) rings.appendChild(mk('div', 'tring'));
      this.els = new Map(); this.phase = 0; this.last = performance.now();
    },
    make(i, live) {
      if (this.els.has(i) || !state.lines[i] || isGap(i)) return this.els.get(i)?.words || [];
      const el = mk('div', 'tl3'); const words = live ? appendWords(el, spans(i)) : (el.textContent = state.lines[i].text, []);
      $l().querySelector('.tlines').appendChild(el);
      this.els.set(i, { el, words });
      return words;
    },
    line(idx) {
      if (!this.els) return [];
      const ent = this.els.get(idx);
      if (ent && !ent.words.length) { ent.el.remove(); this.els.delete(idx); }   // upgrade a preview line to a live one
      const words = idx >= 0 ? this.make(idx, true) : [];
      for (let k = 1; k <= 2; k++) { let j = idx + k; while (state.lines[j] && isGap(j)) j++; this.make(j, false); }
      return words;
    },
    frame(now) {
      if (!this.els) return;
      const dt = Math.min(50, now - this.last); this.last = now;
      const beat = window.LW.beat || 0, pos = lyricPos(), cs = colors();
      // rings stream toward you, faster on the beat
      this.phase = (this.phase + dt * (0.00011 + beat * 0.00035)) % 1;
      $l().querySelectorAll('.tring').forEach((r, k, all) => {
        const q = (this.phase + k / all.length) % 1, z = -3200 + q * 3800;
        r.style.transform = `translate(-50%, -50%) translateZ(${z}px)`;
        r.style.opacity = Math.min(1, q * 2.2) * (1 - Math.max(0, (q - 0.85) / 0.15));
        r.style.borderColor = rgb(cs[k % cs.length], 0.75);
      });
      for (const [i, { el }] of this.els) {
        const t0 = state.lines[i].t; let t1 = t0 + 4000; for (let j = i + 1; j < state.lines.length; j++) { t1 = state.lines[j].t; break; }
        let z, o = 1, y = 0;
        const ease = (q) => q * q * (3 - 2 * q);
        if (pos < t0) { const q = 1 - Math.min(1, (t0 - pos) / 2500); z = -2800 + q * 1200; y = -8 - (1 - q) * 10; o = 0.15 + q * 0.3; }
        else if (pos < t0 + 450) { const e = ease((pos - t0) / 450); z = -1600 + e * 1350; y = -8 * (1 - e); o = 0.45 + e * 0.55; }
        else if (pos < t1) { z = -250 + ((pos - t0 - 450) / Math.max(1, t1 - t0 - 450)) * 330; }
        else { const q = (pos - t1) / 650; z = 80 + q * 600; o = 1 - q; if (q >= 1) { el.remove(); this.els.delete(i); continue; } }
        el.style.transform = `translate(-50%, -50%) translateY(${y}vh) translateZ(${Math.min(660, z)}px)`;
        el.style.opacity = Math.max(0, o);
      }
    },
  };

  return V;
})();
