// Big-screen styles: Camera ride, Supernova, Shattered glass, Color slam, Main stage.
// Built to be watched from across a room. Same contract as views.js:
// init(), line(idx) -> word spans, optional onWord(span), frame(now).
// Nothing here flashes the whole screen more than about twice a second.
(() => {
  const V = ExtraViews;
  const $l = () => document.getElementById('lyrics');
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rand = (seed) => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; };
  const A = () => window.anime;
  const gapHTML = '<span class="gap"><span></span><span></span><span></span></span>';
  const colors = () => (Lights.getColors?.() || [[255, 60, 220], [40, 200, 255], [170, 90, 255]]).map((c) => c.map((v) => Math.round(v)));
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const lum = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
  const lift = (c) => (lum(c) < 0.45 ? c.map((v) => Math.min(255, v * 0.6 + 105)) : c);
  // same hue, as bright as it goes: album colors that glow
  const vivid = (c) => { const m = Math.max(...c, 1); return c.map((v) => Math.min(255, (v / m) * 235 + 20)); };
  // up to n clearly different colors from the current lights
  function distinct(n) {
    const out = [];
    for (const c of colors()) if (!out.some((o) => Math.abs(o[0] - c[0]) + Math.abs(o[1] - c[1]) + Math.abs(o[2] - c[2]) < 90)) out.push(c);
    const base = out.length;
    for (let i = 0; out.length < n; i++) { const c = out[i % base]; out.push(c.map((v, k) => (i % 2 ? v * 0.55 : Math.min(255, v * 0.6 + 100 + k * 8)))); }
    return out.slice(0, n);
  }
  const quiet = (idx) => Dual.isGap(idx);
  const chorus = (idx) => Dual.isChorus(idx);
  const size = () => Math.min(1.15, S.lyrics.size || 1);
  const beatNow = () => window.LW.beat || 0;

  function spans(idx) {
    const line = state.lines[idx], times = wordTimes(idx);
    const exact = line.words && line.words.length === line.text.split(' ').length;
    return line.text.split(' ').map((w, i) => { const s = mk('span', 'w'); s.textContent = w; s.dataset.t = times[i]; if (exact) s.dataset.exact = 1; return s; });
  }
  const put = (el, list) => { list.forEach((s, i) => { if (i) el.appendChild(document.createTextNode(' ')); el.appendChild(s); }); return el; };
  // split words into rows of about `max` characters
  function rowsOf(list, max) {
    const rows = []; let cur = [], n = 0;
    for (const s of list) { const len = s.textContent.length; if (cur.length && n + len > max) { rows.push(cur); cur = []; n = 0; } cur.push(s); n += len + 1; }
    if (cur.length) rows.push(cur);
    return rows;
  }
  // set the font size so the element just fits the box; returns [width, height]
  function fit(el, maxW, maxH) {
    el.style.fontSize = '100px';
    const w = el.offsetWidth || 1, h = el.offsetHeight || 1, k = Math.min(maxW / w, maxH / h);
    el.style.fontSize = (100 * k).toFixed(2) + 'px';
    return [w * k, h * k];
  }
  function sizeCanvas(c) { if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; return true; } return false; }
  // draw page words onto a canvas exactly where they sit on screen
  function paintWords(g, words, style) {
    words.forEach((w) => {
      const r = w.getBoundingClientRect(); if (!r.width || !w.textContent) return;
      const cs = getComputedStyle(w);
      g.save(); g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; g.textBaseline = 'middle'; g.fillStyle = style || cs.color;
      const t = cs.textTransform === 'uppercase' ? w.textContent.toUpperCase() : w.textContent;
      const m = g.measureText(t).width || 1;
      g.translate(r.left, r.top + r.height / 2 + parseFloat(cs.fontSize) * 0.04); g.scale(r.width / m, 1); g.fillText(t, 0, 0); g.restore();
    });
  }
  const ease = { out: (t) => 1 - Math.pow(1 - t, 3), inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) };

  // =====================================================================
  // Camera ride: the song is one long trail of giant type, and a camera flies along it,
  // turning corners with the words and pulling back when there's a breath.
  // =====================================================================
  V.ride = {
    font: 'archivo',
    init() {
      $l().innerHTML = '<div class="ride no-icons"><canvas class="ride-sky"></canvas><div class="ride-world"></div></div>';
      this.cam = { x: 0, y: 0, s: 0.8, r: 0 }; this.vel = { x: 0, y: 0, s: 0, r: 0 };
      this.to = { x: 0, y: 0, s: 1, r: 0 };
      this.pen = null; this.rows = []; this.last = performance.now(); this.kick = 0; this.wide = null;
      const r = rand(7); this.dust = Array.from({ length: 150 }, () => [r() * 2400, r() * 2400, 0.25 + r() * 0.55, r() < 0.3 ? 1 : 0, r()]);
    },
    // where the next row goes: under this one, or round a corner
    place(w, h, turn) {
      const p = this.pen, gap = innerHeight * 0.035;
      if (!p) return { x: 0, y: 0, a: 0, w, h };
      const at = (lx, ly, a) => ({ x: p.x + Math.cos(p.a) * lx - Math.sin(p.a) * ly, y: p.y + Math.sin(p.a) * lx + Math.cos(p.a) * ly, a, w, h });
      if (turn > 0) return at(p.w + gap * 1.6 + h, 0, p.a + Math.PI / 2);
      if (turn < 0) return at(p.w + gap * 1.6, p.h, p.a - Math.PI / 2);
      return at(0, p.h + gap, p.a);
    },
    line(idx) {
      const world = $l().querySelector('.ride-world'); if (!world) return [];
      while (this.rows.length > 9) { const old = this.rows.shift(); A()?.animate(old.el, { opacity: 0, duration: 500 }); setTimeout(() => old.el.remove(), 550); }
      this.rows.forEach((r) => r.el.classList.add('old'));
      this.wide = null;
      if (quiet(idx)) return [];
      const list = spans(idx), r = rand(hash(state.lines[idx].text + idx)), cs = distinct(4).map(lift);
      const big = chorus(idx), W = innerWidth, H = innerHeight, placed = [];
      rowsOf(list, big ? 9 : 13).forEach((words, i) => {
        const el = put(mk('div', 'ride-row'), words); world.appendChild(el);
        const [w, h] = fit(el, W * 0.8 * size(), H * 0.4 * size());
        // every line starts by turning a corner; long lines sometimes turn again halfway
        const turn = this.pen && (i === 0 || (i > 1 && r() < 0.3)) ? (r() < 0.5 ? 1 : -1) : 0;
        const p = this.place(w, h, turn); this.pen = p;
        el.style.transform = `translate(${p.x}px, ${p.y}px) rotate(${p.a}rad)`;
        const look = r();
        if (big ? look < 0.75 : look < 0.34) el.style.color = rgb(cs[Math.floor(r() * cs.length)]);
        else if (look > 0.82) el.classList.add('line');
        const row = { ...p, el, tilt: (r() - 0.5) * 0.09 };
        words.forEach((s) => { s.row = row; }); this.rows.push(row); placed.push(row);
      });
      // for the pull-back: the whole line in one frame
      const pts = placed.flatMap((q) => [[0, 0], [q.w, 0], [0, q.h], [q.w, q.h]].map(([lx, ly]) => [q.x + Math.cos(q.a) * lx - Math.sin(q.a) * ly, q.y + Math.sin(q.a) * lx + Math.cos(q.a) * ly]));
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), a = placed[placed.length - 1].a;
      const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys), side = Math.abs(Math.sin(a)) > 0.5;
      const next = state.lines[idx + 1]?.t ?? state.track?.durationMs ?? 0;
      this.wide = { from: +list[list.length - 1].dataset.t + 650, until: next - 350, x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2,
        s: Math.min(1, W * 0.8 / (side ? bh : bw), H * 0.66 / (side ? bw : bh)), r: -a };
      this.aim(placed[0]);
      return list;
    },
    aim(q) {
      this.at = q;
      this.to = { x: q.x + Math.cos(q.a) * q.w / 2 - Math.sin(q.a) * q.h / 2, y: q.y + Math.sin(q.a) * q.w / 2 + Math.cos(q.a) * q.h / 2, s: 1.02, r: -q.a + q.tilt };
    },
    onWord(s) {
      if (s.row && s.row !== this.at) this.aim(s.row);
      this.kick = Math.min(1, this.kick + (s.classList.contains('emph') ? 0.9 : 0.35));
      A()?.animate(s, { scale: [1.7, 1], y: ['-18%', '0%'], opacity: [0, 1], duration: 380, ease: 'outBack(1.7)' });
    },
    frame(now) {
      const world = $l().querySelector('.ride-world'); if (!world) return;
      const dt = Math.min(0.045, (now - this.last) / 1000); this.last = now;
      const pos = lyricPos(), wd = this.wide, out = wd && pos > wd.from && wd.until - wd.from > 500 && pos < wd.until;
      const to = out ? wd : this.to, c = this.cam, v = this.vel, k = out ? 14 : 62, d = 2 * Math.sqrt(k) * 0.86;
      for (const key of ['x', 'y', 's', 'r']) { v[key] += ((to[key] - c[key]) * k - v[key] * d) * dt; c[key] += v[key] * dt; }
      this.kick *= Math.pow(0.02, dt);
      const b = beatNow(), W = innerWidth, H = innerHeight;
      const s = c.s * (1 + this.kick * 0.045 + b * 0.025), sway = Math.sin(now / 2100) * 0.012;
      world.style.transform = `translate(${W / 2}px, ${H * 0.47}px) scale(${s.toFixed(4)}) rotate(${(c.r + sway).toFixed(5)}rad) translate(${(-c.x).toFixed(1)}px, ${(-c.y).toFixed(1)}px)`;
      // marks floating behind the type, so you feel the camera move
      const cv = $l().querySelector('.ride-sky'), g = cv.getContext('2d'); sizeCanvas(cv); g.clearRect(0, 0, W, H);
      const cs = colors(), co = Math.cos(c.r + sway), si = Math.sin(c.r + sway), speed = Math.min(1, Math.hypot(v.x, v.y) / 4000);
      for (const [dx, dy, z, plus, tone] of this.dust) {
        let x = ((dx - c.x * z) % 2400 + 3600) % 2400 - 1200, y = ((dy - c.y * z) % 2400 + 3600) % 2400 - 1200;
        const sx = W / 2 + (x * co - y * si) * (0.7 + z * 0.6) * Math.max(0.6, s), sy = H / 2 + (x * si + y * co) * (0.7 + z * 0.6) * Math.max(0.6, s);
        if (sx < -60 || sy < -60 || sx > W + 60 || sy > H + 60) continue;
        g.strokeStyle = g.fillStyle = rgb(lift(cs[Math.floor(tone * cs.length)]), 0.2 + z * 0.5 + b * 0.25);
        if (speed > 0.12) { // fast move: marks stretch into streaks
          const L = 70 * speed * z, mv = Math.hypot(v.x, v.y) || 1, vx = (v.x * co - v.y * si) / mv, vy = (v.x * si + v.y * co) / mv;
          g.lineWidth = 1 + z * 2; g.beginPath(); g.moveTo(sx - vx * L, sy - vy * L); g.lineTo(sx + vx * L, sy + vy * L); g.stroke();
        } else if (plus) { const q = 5 + z * 7; g.lineWidth = 1.6; g.beginPath(); g.moveTo(sx - q, sy); g.lineTo(sx + q, sy); g.moveTo(sx, sy - q); g.lineTo(sx, sy + q); g.stroke(); }
        else { g.beginPath(); g.arc(sx, sy, 1.2 + z * 2.6, 0, 6.29); g.fill(); }
      }
    },
  };

  // =====================================================================
  // Supernova: thousands of glowing particles swirl, rush together into each word,
  // and blow apart when the next line lands.
  // =====================================================================
  V.nova = {
    font: 'unbounded',
    init() {
      $l().innerHTML = '<div class="nova no-icons"><canvas></canvas><div class="nova-text"></div></div>';
      const c = this.cv = $l().querySelector('canvas'); this.g = c.getContext('2d'); sizeCanvas(c);
      const N = this.N = Math.round(Math.max(3200, Math.min(9000, innerWidth * innerHeight / 190)));
      for (const k of ['x', 'y', 'vx', 'vy', 'hx', 'hy', 'rad']) this[k] = new Float32Array(N);
      this.home = new Uint8Array(N); this.tone = new Uint8Array(N);
      const R = Math.hypot(innerWidth, innerHeight) / 2;
      for (let i = 0; i < N; i++) {
        const a = Math.random() * 6.283, d = R * (0.12 + Math.sqrt(Math.random()) * 0.85);
        this.x[i] = innerWidth / 2 + Math.cos(a) * d; this.y[i] = innerHeight * 0.46 + Math.sin(a) * d * 0.6; this.rad[i] = d; this.tone[i] = i % 5;
      }
      this.off = document.createElement('canvas'); this.words = new Map(); this.last = performance.now(); this.prevBeat = 0; this.pulse = 0;
      document.fonts?.load('800 80px "LW Unbounded"');
    },
    burst(power) {
      const cx = innerWidth / 2, cy = innerHeight * 0.46;
      for (let i = 0; i < this.N; i++) {
        const dx = this.x[i] - cx, dy = this.y[i] - cy, d = Math.hypot(dx, dy) + 30, f = power * (0.35 + Math.random()) * (this.home[i] ? 1 : 0.35);
        this.vx[i] += (dx / d) * f + (Math.random() - 0.5) * power * 0.35; this.vy[i] += (dy / d) * f + (Math.random() - 0.5) * power * 0.35; this.home[i] = 0;
      }
    },
    line(idx) {
      const box = $l().querySelector('.nova-text'); if (!box) return [];
      const old = box.querySelector('.nova-line:not(.gone)');
      if (old) { old.classList.add('gone'); setTimeout(() => old.remove(), 220); }
      this.burst(chorus(idx) ? 40 : 26); this.words = new Map();
      if (quiet(idx)) return [];
      const list = spans(idx), el = mk('div', 'nova-line'); box.appendChild(el);
      rowsOf(list, Math.max(11, Math.ceil(state.lines[idx].text.length / 2.3))).forEach((r) => el.appendChild(put(mk('div'), r)));
      fit(el, innerWidth * 0.84 * size(), innerHeight * 0.5 * size());
      // turn each word into points the particles can fly to
      const o = this.off, k = 0.5; o.width = innerWidth * k; o.height = innerHeight * k;
      const g = o.getContext('2d', { willReadFrequently: true }), all = [];
      const ink = distinct(3).map(vivid);
      list.forEach((s, wi) => {
        s.style.color = rgb(ink[wi % 3].map((v) => v * 0.6 + 102));
        const r = s.getBoundingClientRect(), x0 = Math.max(0, Math.floor(r.left * k)), y0 = Math.max(0, Math.floor(r.top * k)), w = Math.min(o.width - x0, Math.ceil(r.width * k)), h = Math.min(o.height - y0, Math.ceil(r.height * k));
        if (w < 1 || h < 1) return;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, o.width, o.height); g.setTransform(k, 0, 0, k, 0, 0); paintWords(g, [s], '#fff');
        const d = g.getImageData(x0, y0, w, h).data, pts = [];
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (d[(y * w + x) * 4 + 3] > 120) pts.push((x0 + x) / k, (y0 + y) / k);
        all.push([s, pts]);
      });
      const total = all.reduce((n, [, p]) => n + p.length / 2, 0) || 1, keep = Math.min(1, (this.N * 0.86) / total);
      let at = 0; const order = this.order || (this.order = Uint32Array.from({ length: this.N }, (_, i) => i).sort(() => Math.random() - 0.5));
      all.forEach(([s, p]) => { const n = Math.floor((p.length / 2) * keep), ids = order.subarray(at, at + n); at += n; this.words.set(s, { p, ids }); });
      return list;
    },
    onWord(s) {
      const w = this.words?.get(s); if (!w) return;
      const n = w.p.length / 2;
      for (const i of w.ids) { const j = Math.floor(Math.random() * n) * 2; this.hx[i] = w.p[j] + Math.random() * 2; this.hy[i] = w.p[j + 1] + Math.random() * 2; this.home[i] = 1; }
      if (s.classList.contains('emph')) this.pulse = 1;
    },
    frame(now) {
      const g = this.g, c = this.cv; if (!c?.isConnected) return;
      const dt = Math.min(2.4, (now - this.last) / 16.7); this.last = now;
      const W = innerWidth, H = innerHeight, cx = W / 2, cy = H * 0.46, b = beatNow();
      sizeCanvas(c);
      if (b > 0.55 && this.prevBeat <= 0.55) this.pulse = Math.max(this.pulse, 0.6); this.prevBeat = b;
      const push = this.pulse * 0.02; this.pulse *= Math.pow(0.8, dt);
      const dh = Math.pow(0.74, dt), df = Math.pow(0.955, dt), { x, y, vx, vy, hx, hy, home, rad, tone, N } = this;
      const swirl = 0.055 + b * 0.09;
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${1 - Math.pow(0.66, dt)})`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const cs = distinct(5).map(vivid), paths = [0, 1, 2, 3, 4].map(() => [new Path2D(), new Path2D()]);
      for (let i = 0; i < N; i++) {
        const dx = x[i] - cx, dy = y[i] - cy;
        if (home[i]) {
          vx[i] = (vx[i] + (hx[i] - x[i]) * 0.085 * dt) * dh + dx * push; vy[i] = (vy[i] + (hy[i] - y[i]) * 0.085 * dt) * dh + dy * push;
        } else {
          // orbit the middle like a flat galaxy
          const ey = dy / 0.6, d = Math.hypot(dx, ey) + 1, pull = (rad[i] - d) * 0.0016;
          vx[i] = (vx[i] + ((-ey / d) * swirl * 2.2 + (dx / d) * pull) * dt) * df; vy[i] = (vy[i] + (((dx / d) * swirl * 2.2) + (ey / d) * pull) * 0.6 * dt) * df;
        }
        x[i] += vx[i] * dt; y[i] += vy[i] * dt;
        const z = home[i] ? 2.4 : 1.6 + (i % 4) * 0.7;
        paths[tone[i]][home[i]].rect(x[i] - z / 2, y[i] - z / 2, z, z);
      }
      paths.forEach(([free, held], i) => { g.fillStyle = rgb(cs[i], 0.6 + b * 0.3); g.fill(free); });
      g.globalCompositeOperation = 'source-over'; paths.forEach(([, held], i) => { g.fillStyle = rgb(cs[i].map((v) => v * 0.86 + 34), 0.95); g.fill(held); }); g.globalCompositeOperation = 'lighter';
      const gl = g.createRadialGradient(cx, cy, 0, cx, cy, H * (0.34 + b * 0.1)); gl.addColorStop(0, rgb(cs[0], 0.06 + b * 0.07)); gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.fillRect(0, 0, W, H);
    },
  };

  // =====================================================================
  // Shattered glass: each line is printed on a sheet of glass over the album art.
  // Every word cracks it further, and the next line smashes straight through.
  // =====================================================================
  const RINGS = [0, 0.05, 0.12, 0.22, 0.36, 0.55, 1.25];
  V.shatter = {
    font: 'archivo',
    init() {
      $l().innerHTML = '<div class="shat no-icons"><canvas class="shat-pane"></canvas><div class="shat-text"></div><canvas class="shat-fly"></canvas></div>';
      this.pane = $l().querySelector('.shat-pane'); this.fly = $l().querySelector('.shat-fly');
      sizeCanvas(this.pane); sizeCanvas(this.fly);
      this.art = null; this.shards = null; this.web = null; this.n = 0; this.crack = 0; this.crackTo = 0; this.shake = 0; this.last = performance.now();
      const src = state.track?.artData;
      if (src) loadImg(src).then((im) => { if (im && this.pane?.isConnected) { this.art = im; this.sheet = this.paintSheet(); } });
      this.sheet = this.paintSheet();
    },
    // the glass: album art, tinted a different color each time
    paintSheet() {
      const c = document.createElement('canvas'), W = c.width = innerWidth, H = c.height = innerHeight, g = c.getContext('2d'), cs = distinct(4), t = cs[this.n % cs.length];
      if (this.art) {
        const k = Math.max(W / this.art.width, H / this.art.height) * (1.08 + (this.n % 3) * 0.16), w = this.art.width * k, h = this.art.height * k;
        g.filter = 'saturate(1.1) contrast(1.08)'; g.drawImage(this.art, (W - w) / 2, (H - h) * 0.4, w, h); g.filter = 'none';
      } else { g.fillStyle = rgb(t); g.fillRect(0, 0, W, H); }
      g.globalCompositeOperation = 'color'; g.fillStyle = rgb(t, this.n % 2 ? 0.75 : 0.25); g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      const v = g.createRadialGradient(W / 2, H * 0.46, H * 0.1, W / 2, H * 0.46, W * 0.7); v.addColorStop(0, 'rgba(0,0,0,.5)'); v.addColorStop(1, 'rgba(0,0,0,.8)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
      // diagonal reflections make it read as glass
      g.globalCompositeOperation = 'screen';
      [[0.08, 0.13], [0.26, 0.04], [0.7, 0.18]].forEach(([p, w]) => { const x = W * p, q = g.createLinearGradient(x, 0, x + W * w, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(0.5, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(x + H * 0.35, 0); g.lineTo(x + W * w + H * 0.35, 0); g.lineTo(x + W * w - H * 0.1, H); g.lineTo(x - H * 0.1, H); g.fill(); });
      g.globalCompositeOperation = 'source-over';
      return c;
    },
    // a spider web of cracks around one point; the same web decides how the glass breaks
    makeWeb(r) {
      const W = innerWidth, H = innerHeight, D = Math.hypot(W, H), cx = W * (0.28 + r() * 0.44), cy = H * (0.26 + r() * 0.4), n = 13, off = r() * 6.28;
      const ang = Array.from({ length: n }, (_, i) => off + ((i + (r() - 0.5) * 0.6) / n) * 6.283);
      const v = RINGS.map((R, ri) => ang.map((a) => { const q = ri ? R * D * (0.8 + r() * 0.4) : 0, aa = a + (ri ? (r() - 0.5) * 0.16 : 0); return [cx + Math.cos(aa) * q, cy + Math.sin(aa) * q]; }));
      const arcs = RINGS.map(() => ang.map(() => r() < 0.7));
      return { cx, cy, v, arcs, n, D };
    },
    smash() {
      const words = [...$l().querySelectorAll('.shat-line .w.on')];
      const snap = document.createElement('canvas'); snap.width = innerWidth; snap.height = innerHeight;
      const g = snap.getContext('2d'); g.drawImage(this.sheet, 0, 0); paintWords(g, words); this.drawCracks(g, this.web, 1);
      const { cx, cy, v, n, D } = this.web, list = [];
      for (let ri = 0; ri < RINGS.length - 1; ri++) for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, poly = ri ? [v[ri][i], v[ri][j], v[ri + 1][j], v[ri + 1][i]] : [v[1][i], v[1][j], [cx, cy]];
        const mx = poly.reduce((s, p) => s + p[0], 0) / poly.length, my = poly.reduce((s, p) => s + p[1], 0) / poly.length, dx = mx - cx, dy = my - cy, d = Math.hypot(dx, dy) || 1, near = 1 - Math.min(1, d / (D * 0.6));
        list.push({ poly, mx, my, vx: (dx / d) * (320 + near * 900) * (0.6 + Math.random() * 0.8), vy: (dy / d) * (260 + near * 700) * (0.6 + Math.random() * 0.8) - 160,
          vz: 0.25 + near * 1.1 + Math.random() * 0.5, rx: (Math.random() - 0.5) * 9, ry: (Math.random() - 0.5) * 9, rz: (Math.random() - 0.5) * 4, wait: (d / D) * 0.16 });
      }
      this.shards = { list, snap, at: performance.now() };
    },
    drawCracks(g, web, p) {
      if (!web || p <= 0) return;
      const max = p * web.D * 0.62, { v, arcs, n, cx, cy } = web;
      const seg = new Path2D();
      const reach = (q) => Math.hypot(q[0] - cx, q[1] - cy);
      for (let i = 0; i < n; i++) for (let ri = 0; ri < RINGS.length - 1; ri++) {
        const a = v[ri][i], b = v[ri + 1][i], da = reach(a), db = reach(b); if (da > max) break;
        const k = Math.min(1, (max - da) / (db - da || 1)); seg.moveTo(a[0], a[1]); seg.lineTo(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k);
        const c = v[ri + 1][(i + 1) % n]; if (arcs[ri + 1][i] && db < max && reach(c) < max) { seg.moveTo(b[0], b[1]); seg.lineTo(c[0], c[1]); }
      }
      g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3.4; g.save(); g.translate(1.5, 2); g.stroke(seg); g.restore();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.5; g.stroke(seg);
    },
    line(idx) {
      const box = $l().querySelector('.shat-text'); if (!box) return [];
      const r = rand(hash((state.lines[idx]?.text || '') + idx));
      if (box.querySelector('.shat-line')) { this.smash(); this.shake = chorus(idx) ? 1.6 : 1; }
      box.innerHTML = ''; this.n++; this.sheet = this.paintSheet(); this.web = this.makeWeb(r); this.crack = this.crackTo = 0; this.count = 0;
      const el = mk('div', 'shat-line'); box.appendChild(el);
      if (quiet(idx)) { this.total = 1; return []; }
      const list = spans(idx); this.total = list.length;
      rowsOf(list, Math.max(10, Math.ceil(state.lines[idx].text.length / 2.3))).forEach((q) => el.appendChild(put(mk('div'), q)));
      fit(el, innerWidth * 0.82 * size(), innerHeight * 0.52 * size());
      return list;
    },
    onWord(s) {
      this.count++; this.crackTo = 0.12 + 0.88 * (this.count / this.total); this.shake = Math.max(this.shake, s.classList.contains('emph') ? 0.7 : 0.3);
      A()?.animate(s, { scale: [2.2, 1], opacity: [0, 1], duration: 300, ease: 'outExpo' });
    },
    frame(now) {
      const p = this.pane; if (!p?.isConnected) return;
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (sizeCanvas(p) | sizeCanvas(this.fly)) { this.sheet = this.paintSheet(); this.web = this.makeWeb(rand(this.n)); }
      const W = p.width, H = p.height, g = p.getContext('2d'), b = beatNow();
      this.crack += (this.crackTo - this.crack) * Math.min(1, dt * 16); this.shake *= Math.pow(0.004, dt);
      const root = $l().querySelector('.shat'), sh = this.shake * 16;
      root.style.transform = sh > 0.3 ? `translate(${((Math.random() - 0.5) * sh).toFixed(1)}px, ${((Math.random() - 0.5) * sh).toFixed(1)}px)` : '';
      const z = 1.012 + b * 0.012; g.setTransform(z, 0, 0, z, (W * (1 - z)) / 2, (H * (1 - z)) / 2); g.drawImage(this.sheet, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
      this.drawCracks(g, this.web, this.crack);
      const f = this.fly.getContext('2d'), sd = this.shards;
      if (!sd) return;
      f.setTransform(1, 0, 0, 1, 0, 0); f.clearRect(0, 0, W, H);
      const t = ((now - sd.at) / 1000) * 0.82; if (t > 1.35) { this.shards = null; return; }
      for (const q of sd.list) {
        const u = Math.max(0, t - q.wait), sc = 1 / Math.max(0.12, 1 - q.vz * u * 0.75), a = Math.min(1, Math.max(0, 1.15 - u) * 2.4); if (a <= 0) continue;
        const X = q.mx + q.vx * u * sc, Y = q.my + (q.vy * u + 700 * u * u) * sc; if (X < -W * 0.5 || X > W * 1.5 || Y > H * 1.6) continue;
        const ca = Math.cos(q.rz * u), sa = Math.sin(q.rz * u), fx = Math.cos(q.ry * u) * sc, fy = Math.cos(q.rx * u) * sc;
        f.globalAlpha = a; f.setTransform(ca * fx, sa * fx, -sa * fy, ca * fy, X, Y);
        f.save(); f.beginPath(); q.poly.forEach((o, i) => f[i ? 'lineTo' : 'moveTo'](o[0] - q.mx, o[1] - q.my)); f.closePath();
        f.clip(); f.drawImage(sd.snap, -q.mx, -q.my);
        // light catches each piece as it turns
        const glint = Math.max(0, Math.sin(q.ry * u * 1.3 + q.rx)) * Math.min(1, u * 6); if (glint > 0.05) { f.fillStyle = `rgba(255,255,255,${(glint * 0.28).toFixed(3)})`; f.fill(); }
        f.strokeStyle = 'rgba(255,255,255,.8)'; f.lineWidth = 2.4 / Math.max(0.4, sc); f.stroke(); f.restore();
      }
      f.globalAlpha = 1;
    },
  };

  // =====================================================================
  // Color slam: every phrase takes over the whole screen in flat color,
  // each one arriving with a different move.
  // =====================================================================
  const HOLD = 430; // a new panel at most every 430 ms, so fast verses never strobe
  const SLAMS = ['stretch', 'repeat', 'slice', 'iris', 'tilt', 'drop'];
  V.slam = {
    font: 'archivo',
    init() { $l().appendChild(mk('div', 'slam no-icons')); this.k = 0; this.c = 0; },
    line(idx) {
      const host = $l().querySelector('.slam'); if (!host) return [];
      host.querySelectorAll('.slam-p:not(.live)').forEach((p) => p.remove());
      if (quiet(idx)) return [];
      const list = spans(idx), groups = [], big = chorus(idx);
      for (const s of list) {
        const g = groups[groups.length - 1], len = g ? g.reduce((n, x) => n + x.textContent.length + 1, 0) : 0;
        // keep words together when they come fast, or when they're tiny ("in the", "I'm a")
        if (g && (+s.dataset.t - +g[0].dataset.t < HOLD || (len < 4 && +s.dataset.t - +g[0].dataset.t < HOLD * 1.6))) g.push(s); else groups.push([s]);
      }
      const pal = distinct(3), sets = [];
      pal.forEach((c) => { const ink = lum(c) > 0.55 ? [12, 12, 14] : [255, 255, 255]; sets.push([c, ink]); });
      sets.splice(1, 0, [[14, 14, 16], lift(pal[0])]); sets.push([[246, 243, 236], lum(pal[1]) > 0.6 ? [14, 14, 16] : pal[1]]);
      groups.forEach((words) => {
        const kind = big && this.k % 2 ? 'repeat' : SLAMS[this.k % SLAMS.length]; this.k++;
        const [bg, ink] = sets[this.c++ % sets.length], p = mk('div', `slam-p k-${kind}`);
        p.style.setProperty('--bg', rgb(bg)); p.style.setProperty('--ink', rgb(ink)); p.dataset.kind = kind; p.dataset.light = lum(bg) > 0.6 ? 1 : '';
        const el = mk('div', 'slam-t'), W = innerWidth, H = innerHeight, chars = words.reduce((n, s) => n + s.textContent.length + 1, 0);
        host.appendChild(p);
        const rows = rowsOf(words, kind === 'repeat' ? 99 : Math.max(8, Math.ceil(chars / 3)));
        rows.forEach((q) => el.appendChild(put(mk('div', 'slam-r'), q))); p.appendChild(el);
        fit(el, W * (kind === 'tilt' ? 0.8 : 0.9) * Math.min(1, size()), H * (kind === 'repeat' ? 0.26 : 0.68) * Math.min(1, size()));
        if (kind === 'repeat') {
          // the same words above and below, sliding opposite ways
          const text = words.map((s) => s.textContent).join(' '), h = el.offsetHeight, n = Math.ceil(H / h / 2);
          for (let i = -n; i <= n; i++) { if (!i) continue; const row = mk('div', 'slam-echo'); row.textContent = (text + '  ').repeat(Math.min(14, Math.ceil((W * 2) / Math.max(60, el.offsetWidth)) + 2)); row.style.fontSize = el.style.fontSize; row.style.top = `calc(47% + ${i * h}px)`; row.dataset.dir = i % 2 ? 1 : -1; p.appendChild(row); }
        }
        if (kind === 'slice') { const top = el.cloneNode(true); top.classList.add('half', 'up'); top.querySelectorAll('.w').forEach((w) => { w.className = 'x'; }); p.appendChild(top); p.halves = [top]; }
        if (kind === 'tilt') p.prepend(mk('div', 'slam-stripes'));
        words.forEach((s) => { s.panel = p; });
      });
      return list;
    },
    onWord(s) {
      const p = s.panel; if (!p || !A()) return;
      if (!p.classList.contains('live')) this.show(p);
      else if (p.dataset.kind !== 'repeat') A().animate(s, { scale: [1.25, 1], duration: 260, ease: 'outBack(2)' });
    },
    show(p) {
      const host = p.parentElement; if (!host) return;
      host.appendChild(p); p.classList.add('live'); document.body.dataset.paper = p.dataset.light ? 'light' : '';
      const old = [...host.querySelectorAll('.slam-p.live')].slice(0, -1); setTimeout(() => old.forEach((o) => o.remove()), 620);
      const an = A().animate, t = p.querySelector('.slam-t'), kind = p.dataset.kind, d = Math.random() < 0.5 ? 1 : -1;
      if (kind === 'stretch') { an(p, { clipPath: ['inset(50% 0% 50% 0%)', 'inset(0% 0% 0% 0%)'], duration: 420, ease: 'outExpo' }); an(t, { scaleY: [3.2, 1], scaleX: [0.45, 1], duration: 760, ease: 'outElastic(1, .62)' }); }
      if (kind === 'repeat') {
        an(p, { clipPath: [d > 0 ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)', 'inset(0% 0% 0% 0%)'], duration: 430, ease: 'outExpo' });
        an(t, { scale: [0.6, 1], duration: 520, ease: 'outBack(1.8)' });
        p.querySelectorAll('.slam-echo').forEach((e, i) => an(e, { x: [`${e.dataset.dir * 22}vw`, `${e.dataset.dir * -30}vw`], opacity: { from: 0, to: 1, duration: 260, delay: i * 30 }, duration: 4200, ease: 'outQuad' }));
      }
      if (kind === 'slice') {
        const [h] = p.halves; t.classList.add('half', 'down');
        an(p, { y: [`${d * 100}%`, '0%'], duration: 420, ease: 'outExpo' });
        an(h, { x: [`${-d * 60}vw`, '0vw'], duration: 640, ease: 'outExpo' }); an(t, { x: [`${d * 60}vw`, '0vw'], duration: 640, ease: 'outExpo' });
      }
      if (kind === 'iris') { an(p, { clipPath: ['circle(0% at 50% 47%)', 'circle(76% at 50% 47%)'], duration: 560, ease: 'outExpo' }); an(t, { scale: [2.6, 1], rotate: [d * 14, 0], duration: 620, ease: 'outExpo' }); }
      if (kind === 'tilt') {
        an(p, { clipPath: ['polygon(0% 0%, 0% 0%, -40% 100%, -40% 100%)', 'polygon(0% 0%, 140% 0%, 100% 100%, -40% 100%)'], duration: 520, ease: 'outExpo' });
        an(t, { x: ['-70vw', '0vw'], rotate: [-16, -7], duration: 640, ease: 'outBack(1.3)' }); an(p.querySelector('.slam-stripes'), { x: ['30%', '-12%'], duration: 2600, ease: 'outQuad' });
      }
      if (kind === 'drop') {
        an(p, { clipPath: ['inset(0% 0% 100% 0%)', 'inset(0% 0% 0% 0%)'], duration: 420, ease: 'outExpo' });
        an(t, { y: ['-90vh', '0vh'], scaleY: [{ to: 1.25, duration: 300 }, { to: 0.72, duration: 90 }, { to: 1, duration: 420, ease: 'outElastic(1, .5)' }], duration: 390, ease: 'inQuad' });
      }
    },
    frame() { const p = $l().querySelector('.slam-p.live:last-child .slam-t'); if (p) p.style.scale = (1 + beatNow() * 0.035).toFixed(4); },
  };

  // =====================================================================
  // Main stage: a concert. The words are on the giant LED wall, light beams sweep the haze,
  // the crowd jumps to the beat, and flames go up when the chorus hits.
  // =====================================================================
  V.concert = {
    font: 'bebas',
    init() {
      $l().innerHTML = `<div class="cs no-icons"><canvas class="cs-back"></canvas><div class="cs-wall"><div class="cs-lines"></div><div class="cs-dots"></div></div><canvas class="cs-front"></canvas></div>`;
      this.back = $l().querySelector('.cs-back'); this.front = $l().querySelector('.cs-front'); this.last = performance.now();
      this.fire = []; this.hot = 0; this.jump = 0; this.wash = 0; this.crowd = null; this.n = 0; this.calm = true; this.build();
    },
    // draw each person once, then just move the pictures
    build() {
      sizeCanvas(this.back); sizeCanvas(this.front);
      const W = innerWidth, H = innerHeight, rim = lift(colors()[0]), r = rand(11); this.made = W + 'x' + H + rim;
      const person = (u, kind, dark, edge) => {
        const c = document.createElement('canvas'); c.width = u * 3.4; c.height = u * 5.4; const g = c.getContext('2d'), cx = c.width / 2, hy = u * 2.55;
        g.lineCap = g.lineJoin = 'round'; g.fillStyle = g.strokeStyle = dark; g.shadowColor = edge; g.shadowBlur = u * 0.09; g.shadowOffsetY = -u * 0.05;
        g.beginPath(); g.moveTo(cx - u * 1.02, c.height + 9); g.quadraticCurveTo(cx - u * 1.05, hy + u * 0.62, cx - u * 0.3, hy + u * 0.52); g.lineTo(cx + u * 0.3, hy + u * 0.52); g.quadraticCurveTo(cx + u * 1.05, hy + u * 0.62, cx + u * 1.02, c.height + 9); g.fill();
        g.beginPath(); g.ellipse(cx, hy, u * 0.43, u * 0.54, 0, 0, 6.29); g.fill();
        const arm = (d, ex, ey, hx, hyy) => { g.lineWidth = u * 0.31; g.beginPath(); g.moveTo(cx + d * u * 0.78, hy + u * 1.0); g.quadraticCurveTo(cx + d * u * ex, hy + u * ey, cx + d * u * hx, hy - u * hyy); g.stroke(); g.beginPath(); g.arc(cx + d * u * hx, hy - u * (hyy + 0.12), u * 0.22, 0, 6.29); g.fill(); };
        if (kind === 0) { arm(1, 1.35, 0.1, 0.95, 1.7); arm(-1, 1.35, 0.1, 0.9, 1.85); }
        if (kind === 1) arm(1, 1.4, 0.2, 0.8, 1.9);
        if (kind === 2) arm(-1, 1.4, 0.15, 0.7, 1.5);
        return c;
      };
      const rows = [[0.026, 0.8, 'rgb(26,17,38)', 0.5], [0.036, 0.885, 'rgb(14,9,22)', 0.75], [0.066, 1.0, 'rgb(3,2,6)', 1]];
      this.crowd = rows.flatMap(([s, y, dark, depth]) => {
        const u = H * s, kinds = [0, 1, 2, 3].map((k) => person(u, k, dark, rgb(rim, 0.95))), step = u * 1.75, out = [];
        for (let x = -u; x < W + u; x += step) { const k = [0, 0, 1, 2, 3][Math.floor(r() * 5)]; out.push({ im: kinds[k], x: x + (r() - 0.5) * u * 0.7, y: y * H - u * 2.6 + r() * u * 0.4, u, ph: r(), depth, light: k === 1 || k === 2, d: k === 1 ? 1 : -1, hx: k === 1 ? 0.8 : 0.7, hy: k === 1 ? 2.05 : 1.65 }); }
        return out;
      });
      const f = this.flame = document.createElement('canvas'); f.width = f.height = 64; const q = f.getContext('2d'), rg = q.createRadialGradient(32, 32, 0, 32, 32, 32);
      rg.addColorStop(0, 'rgba(255,240,190,1)'); rg.addColorStop(0.3, 'rgba(255,170,50,.8)'); rg.addColorStop(0.65, 'rgba(255,70,10,.35)'); rg.addColorStop(1, 'rgba(120,10,0,0)'); q.fillStyle = rg; q.fillRect(0, 0, 64, 64);
    },
    line(idx) {
      const box = $l().querySelector('.cs-lines'); if (!box) return [];
      box.querySelectorAll('.cs-line:not(.gone)').forEach((o) => { o.classList.add('gone'); A()?.animate(o, { y: '-60%', opacity: 0, duration: 260, ease: 'inQuad' }); setTimeout(() => o.remove(), 300); });
      this.calm = quiet(idx); this.n++;
      const big = chorus(idx);
      if (big && !chorus(idx - 1)) { this.hot = 1; this.jump = 1; } else if (big) this.jump = 1; else this.jump *= 0.3;
      if (this.calm) return [];
      const wall = box.parentElement, list = spans(idx), el = mk('div', 'cs-line' + (big ? ' big' : '')); box.appendChild(el);
      const cs = distinct(3).map(lift); el.style.setProperty('--glow', rgb(cs[this.n % 3])); if (big) el.style.color = rgb(cs[this.n % 3].map((v) => v * 0.5 + 127));
      rowsOf(list, Math.max(13, Math.ceil(state.lines[idx].text.length / 1.8))).forEach((q) => el.appendChild(put(mk('div'), q)));
      fit(el, wall.clientWidth * 0.92 * Math.min(1, size()), wall.clientHeight * 0.8 * Math.min(1, size()));
      return list;
    },
    onWord(s) {
      this.wash = Math.min(1, this.wash + (s.classList.contains('emph') ? 0.7 : 0.25));
      A()?.animate(s, { scaleY: [0, 1.15, 1], scaleX: [1.5, 1], opacity: [0, 1], duration: 320, ease: 'outExpo' });
    },
    frame(now) {
      if (!this.back?.isConnected) return;
      if (this.back.width !== innerWidth || this.back.height !== innerHeight) this.build();
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const W = innerWidth, H = innerHeight, t = now / 1000, b = beatNow(), g = this.back.getContext('2d'), f = this.front.getContext('2d'), cs = distinct(4).map(lift), sp = window.LW.spectrum;
      this.wash *= Math.pow(0.05, dt); if (!this.calm) this.jump = Math.max(0, this.jump - dt * 0.12);
      // --- behind the words: what the LED wall is playing ---
      g.fillStyle = '#050308'; g.fillRect(0, 0, W, H);
      const wx = W * 0.13, wy = H * 0.09, ww = W * 0.74, wh = H * 0.5; g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip();
      const bg = g.createLinearGradient(wx, wy, wx + ww, wy + wh); bg.addColorStop(0, rgb(cs[0], 0.26 + this.wash * 0.18)); bg.addColorStop(0.5, rgb(cs[1], 0.1)); bg.addColorStop(1, rgb(cs[2], 0.26 + this.wash * 0.18)); g.fillStyle = bg; g.fillRect(wx, wy, ww, wh);
      const bars = 44, bw = ww / bars;
      for (let i = 0; i < bars; i++) { const m = Math.abs(i - (bars - 1) / 2) / (bars / 2), v = sp ? (sp[2 + Math.floor(m * 40)] || 0) / 255 : (0.25 + 0.75 * b) * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + t * 2.4))) * (1 - m * 0.4); const h = wh * (0.04 + v * 0.62); g.fillStyle = rgb(cs[i % 2 ? 0 : 2], 0.3); g.fillRect(wx + i * bw + 2, wy + wh - h, bw - 4, h); }
      g.strokeStyle = rgb(cs[1], 0.2); g.lineWidth = 3; for (let i = 0; i < 5; i++) { const q = ((t * 0.16 + i / 5) % 1) * ww * 0.7; g.beginPath(); g.arc(wx + ww / 2, wy + wh * 0.55, q, 0, 6.29); g.stroke(); }
      g.restore();
      // --- in front: beams, haze, flames, crowd ---
      f.clearRect(0, 0, W, H); f.globalCompositeOperation = 'lighter';
      const beam = (x, y, a, len, spread, c, al) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len, nx = -Math.sin(a) * spread, ny = Math.cos(a) * spread, q = f.createLinearGradient(x, y, x2, y2); q.addColorStop(0, rgb(c, al)); q.addColorStop(0.5, rgb(c, al * 0.35)); q.addColorStop(1, rgb(c, 0)); f.fillStyle = q; f.beginPath(); f.moveTo(x - nx * 0.05, y - ny * 0.05); f.lineTo(x + nx * 0.05, y + ny * 0.05); f.lineTo(x2 + nx, y2 + ny); f.lineTo(x2 - nx, y2 - ny); f.fill(); };
      const lead = 0.16 + b * 0.24 + this.wash * 0.1, nB = 8;
      for (let i = 0; i < nB; i++) { const m = i / (nB - 1), sway = Math.sin(t * (0.7 + this.jump * 0.8) + i * 0.8) * (0.34 + this.jump * 0.2); beam(W * (0.06 + m * 0.88), H * 0.035, Math.PI / 2 + sway + (0.5 - m) * 0.5, H * 1.05, W * 0.055, cs[i % 4], lead); f.fillStyle = 'rgba(255,255,255,.9)'; f.beginPath(); f.arc(W * (0.06 + m * 0.88), H * 0.035, 3 + b * 4, 0, 6.29); f.fill(); }
      [0.1, 0.24, 0.76, 0.9].forEach((x, i) => beam(W * x, H * 0.8, -Math.PI / 2 + Math.sin(t * 1.1 + i * 1.6) * 0.4 + (x < 0.5 ? 0.22 : -0.22), H * 0.95, W * 0.028, cs[(i + 1) % 4], lead * 1.05));
      const hz = f.createLinearGradient(0, H * 0.45, 0, H * 0.9); hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(1, rgb(cs[0], 0.2 + b * 0.14)); f.fillStyle = hz; f.fillRect(0, H * 0.45, W, H * 0.55);
      if (this.hot > 0) {
        this.hot -= dt * 0.75;
        for (const x of [0.1, 0.2, 0.8, 0.9, 0.5]) for (let i = 0; i < 3; i++) if (x !== 0.5 || this.hot > 0.6) this.fire.push({ x: W * x + (Math.random() - 0.5) * 16, y: H * 0.76, vx: (Math.random() - 0.5) * 70, vy: -H * (0.85 + Math.random() * 0.5), a: 0, l: 0.45 + Math.random() * 0.3, r: H * (0.03 + Math.random() * 0.035) });
      }
      this.fire = this.fire.filter((p) => (p.a += dt) < p.l);
      for (const p of this.fire) { const k = p.a / p.l; p.x += p.vx * dt; p.y += p.vy * dt * (1 - k * 0.7); const s = p.r * (0.7 + k * 1.9); f.globalAlpha = (1 - k) * 0.55; f.drawImage(this.flame, p.x - s, p.y - s * 1.3, s * 2, s * 2.6); }
      f.globalAlpha = 1; f.globalCompositeOperation = 'source-over';
      const hop = 0.35 + this.jump * 1.15;
      for (const q of this.crowd) {
        const lag = 0.75 + q.ph * 0.5, y = q.y - q.u * b * hop * lag + Math.sin(t * 1.3 + q.ph * 9) * q.u * 0.06, x = q.x + Math.sin(t * 0.9 + q.ph * 7) * q.u * (this.calm ? 0.22 : 0.08);
        f.drawImage(q.im, x - q.im.width / 2, y);
        // quiet parts: phone lights come out
        if (q.light && this.calm) { const lx = x + q.d * q.u * q.hx, ly = y + q.u * (2.55 - q.hy), tw = 0.75 + 0.25 * Math.sin(t * 3 + q.ph * 20), R = q.u * 0.95; const gl = f.createRadialGradient(lx, ly, 0, lx, ly, R); gl.addColorStop(0, `rgba(255,255,255,${tw})`); gl.addColorStop(0.18, `rgba(225,235,255,${tw * 0.6})`); gl.addColorStop(1, 'rgba(200,220,255,0)'); f.fillStyle = gl; f.fillRect(lx - R, ly - R, R * 2, R * 2); }
      }
    },
  };
})();
