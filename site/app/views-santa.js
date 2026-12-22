// Santa: he flies his sleigh over a snowy village and throws down a present for every word.
// Each present leaves the sack early, so it lands and bursts open right as the word is sung.
// Same contract as views.js. Everything here is drawn in code.
(() => {
  const V = ExtraViews;
  const $l = () => document.getElementById('lyrics');
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const rand = (seed) => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296; };
  const TAU = Math.PI * 2, FLY = 460; // ms a present is in the air
  const RED = '#d3202f', DEEP = '#97121f', GOLD = '#f6c350', FUR = '#fffaf2', BULBS = ['255,70,70', '255,200,70', '70,220,120', '90,170,255'];
  const WRAPS = [['#d3202f', '#ffe9b8'], ['#1f8a4c', '#ffd9d9'], ['#f0b429', '#b3121f'], ['#2f6fd0', '#ffffff'], ['#ffffff', '#d3202f']];
  const beat = () => window.LW.beat || 0;
  const size = () => Math.min(1.15, S.lyrics.size || 1);

  // ---------- drawing: one unit is roughly the height of the sleigh ----------
  const dot = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const oval = (g, x, y, a, b, rot, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, rot, 0, TAU); g.fill(); };
  const line = (g, pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); };

  function gift(g, s, [wrap, bow]) {
    g.fillStyle = wrap; g.fillRect(-s / 2, -s / 2, s, s); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(s * 0.2, -s / 2, s * 0.3, s);
    g.fillStyle = bow; g.fillRect(-s * 0.1, -s / 2, s * 0.2, s); g.fillRect(-s / 2, -s * 0.1, s, s * 0.2);
    oval(g, -s * 0.19, -s * 0.6, s * 0.2, s * 0.11, 0.5, bow); oval(g, s * 0.19, -s * 0.6, s * 0.2, s * 0.11, -0.5, bow);
  }

  function deer(g, ph, lead, far) {
    const coat = far ? '#5f3d25' : '#8a5a36', dark = far ? '#3f2817' : '#5d3a20', pale = far ? '#94745a' : '#d9b48f', bone = far ? '#a48a66' : '#e8cf9f';
    g.lineCap = g.lineJoin = 'round';
    // galloping legs: front pair and back pair swing opposite ways
    [[0.27, 0], [0.2, 0.7], [-0.26, Math.PI], [-0.33, Math.PI + 0.7]].forEach(([x, o]) => {
      const a = Math.sin(ph + o), k = Math.cos(ph + o), kx = x + a * 0.15, ky = -0.24 + Math.max(0, k) * -0.05, fx = kx + a * 0.1 - Math.max(0, k) * 0.14, fy = -0.03 - Math.max(0, k) * 0.09;
      line(g, [[x, -0.42], [kx, ky], [fx, fy]], 0.062, dark); dot(g, fx, fy, 0.036, '#1d120a');
    });
    oval(g, 0, -0.5, 0.42, 0.185, -0.05, coat); oval(g, 0.02, -0.41, 0.3, 0.085, -0.04, pale); oval(g, -0.43, -0.58, 0.085, 0.05, 0.6, FUR);
    g.fillStyle = coat; g.beginPath(); g.moveTo(0.2, -0.62); g.quadraticCurveTo(0.36, -0.78, 0.4, -0.98); g.lineTo(0.56, -0.9); g.quadraticCurveTo(0.52, -0.6, 0.36, -0.4); g.fill();
    // antlers
    [[0, 1], [0.07, 0.92]].forEach(([d, q]) => { line(g, [[0.44 + d, -1.03], [0.36 + d, -1.24 * q - 0.03], [0.44 + d, -1.46 * q]], 0.036, bone); line(g, [[0.38 + d, -1.2 * q - 0.02], [0.24 + d, -1.32 * q]], 0.03, bone); line(g, [[0.39 + d, -1.3 * q], [0.52 + d, -1.38 * q]], 0.028, bone); });
    oval(g, 0.36, -1.02, 0.095, 0.042, 0.45, dark); oval(g, 0.55, -0.98, 0.17, 0.1, 0.32, coat); oval(g, 0.67, -0.93, 0.085, 0.066, 0.3, pale);
    dot(g, 0.54, -1.02, 0.021, '#140c06');
    if (lead) { const r = 0.34 + beat() * 0.22, q = g.createRadialGradient(0.74, -0.94, 0, 0.74, -0.94, r); q.addColorStop(0, 'rgba(255,60,50,.85)'); q.addColorStop(1, 'rgba(255,40,40,0)'); g.fillStyle = q; g.fillRect(0.74 - r, -0.94 - r, r * 2, r * 2); dot(g, 0.74, -0.94, 0.056, '#ff3b30'); } else dot(g, 0.74, -0.94, 0.036, '#1d120a');
    // harness with bells
    line(g, [[0.2, -0.68], [0.24, -0.33]], 0.05, RED); line(g, [[0.34, -0.8], [0.51, -0.68]], 0.055, RED); [[0.38, -0.76], [0.45, -0.71]].forEach(([x, y]) => dot(g, x, y, 0.028, GOLD));
  }

  // t: seconds, toss: 0..1, how hard he's throwing right now
  function santa(g, t, toss) {
    g.lineCap = g.lineJoin = 'round';
    // sack of presents
    [[-0.86, -1.32, 0.26, 0, -0.3], [-0.44, -1.46, 0.24, 1, 0.25], [-0.65, -1.52, 0.27, 2, 0]].forEach(([x, y, s, w, r]) => { g.save(); g.translate(x, y); g.rotate(r + Math.sin(t * 5 + w) * 0.03); gift(g, s, WRAPS[w]); g.restore(); });
    g.fillStyle = '#7a4d2a'; g.beginPath(); g.moveTo(-1.02, -0.5); g.bezierCurveTo(-1.2, -1.0, -1.02, -1.3, -0.62, -1.28); g.bezierCurveTo(-0.26, -1.28, -0.16, -0.95, -0.26, -0.5); g.fill();
    g.fillStyle = 'rgba(255,220,170,.16)'; g.beginPath(); g.ellipse(-0.78, -0.98, 0.13, 0.22, 0.3, 0, TAU); g.fill(); line(g, [[-0.96, -1.2], [-0.62, -1.27], [-0.32, -1.16]], 0.05, GOLD);
    // throwing arm, behind the body
    const a = -2.2 - toss * 1.15 + Math.sin(t * 3) * 0.12, hx = 0.02 + Math.cos(a) * 0.48, hy = -1.04 + Math.sin(a) * 0.42;
    line(g, [[0.02, -1.02], [hx, hy]], 0.17, DEEP); line(g, [[hx - Math.cos(a) * 0.06, hy - Math.sin(a) * 0.06], [hx, hy]], 0.2, FUR); dot(g, hx + Math.cos(a) * 0.09, hy + Math.sin(a) * 0.09, 0.09, '#1f6b3d');
    // coat
    oval(g, 0.12, -0.8, 0.37, 0.42, 0, RED); g.fillStyle = 'rgba(0,0,0,.13)'; g.beginPath(); g.ellipse(0.0, -0.76, 0.2, 0.38, 0, 0, TAU); g.fill();
    line(g, [[0.27, -1.12], [0.34, -0.82], [0.31, -0.5]], 0.09, FUR); line(g, [[-0.22, -0.66], [0.12, -0.6], [0.47, -0.67]], 0.1, '#17120f'); g.fillStyle = GOLD; g.fillRect(0.25, -0.7, 0.14, 0.14); g.fillStyle = '#17120f'; g.fillRect(0.285, -0.665, 0.07, 0.07);
    // head
    const nod = Math.sin(t * 4) * 0.012; g.save(); g.translate(0.17, -1.3 + nod);
    dot(g, 0, 0, 0.2, '#f3c19d'); oval(g, 0.1, 0.05, 0.055, 0.04, 0, 'rgba(226,90,80,.55)');
    // hat, blowing back in the wind
    const f = Math.sin(t * 7) * 0.05, f2 = Math.sin(t * 7 - 0.9) * 0.08;
    g.fillStyle = RED; g.beginPath(); g.moveTo(-0.21, -0.07); g.bezierCurveTo(-0.17, -0.38, 0.1, -0.46, 0.2, -0.11); g.lineTo(-0.21, -0.07); g.fill();
    g.beginPath(); g.moveTo(0.08, -0.33); g.bezierCurveTo(-0.12, -0.5 + f, -0.4, -0.42 + f, -0.56, -0.2 + f2); g.bezierCurveTo(-0.4, -0.24 + f, -0.24, -0.2, -0.2, -0.08); g.fill(); dot(g, -0.57, -0.17 + f2, 0.078, FUR);
    line(g, [[-0.2, -0.07], [0, -0.13], [0.2, -0.1]], 0.105, FUR);
    // beard, mustache, face
    const w = Math.sin(t * 6) * 0.014; g.fillStyle = FUR; g.beginPath(); g.moveTo(-0.17, 0.02); g.bezierCurveTo(-0.27, 0.24 + w, -0.12, 0.44 + w, 0.06, 0.42 + w); g.bezierCurveTo(0.25, 0.38, 0.27, 0.18, 0.2, 0.07); g.bezierCurveTo(0.1, 0.13, -0.04, 0.13, -0.17, 0.02); g.fill();
    [[-0.12, 0.28], [0.0, 0.36], [0.13, 0.3]].forEach(([x, y]) => dot(g, x, y + w, 0.085, FUR));
    oval(g, 0.06, 0.1, 0.095, 0.042, -0.25, '#fff'); oval(g, 0.19, 0.095, 0.075, 0.038, 0.3, '#fff'); dot(g, 0.155, 0.035, 0.047, '#e58f76'); dot(g, 0.085, -0.02, 0.022, '#1c1310'); line(g, [[0.05, -0.065], [0.12, -0.07]], 0.028, FUR);
    g.restore();
    // front arm on the reins
    line(g, [[0.2, -1.0], [0.42, -0.84], [0.6, -0.92]], 0.165, RED); line(g, [[0.55, -0.9], [0.6, -0.92]], 0.2, FUR); dot(g, 0.69, -0.95, 0.088, '#1f6b3d');
    // sleigh
    line(g, [[-0.62, -0.18], [-0.68, 0.02]], 0.05, GOLD); line(g, [[0.4, -0.18], [0.46, 0.02]], 0.05, GOLD);
    g.strokeStyle = GOLD; g.lineWidth = 0.07; g.beginPath(); g.moveTo(-1.12, 0.03); g.lineTo(0.72, 0.03); g.bezierCurveTo(1.12, 0.03, 1.2, -0.42, 0.95, -0.44); g.bezierCurveTo(0.82, -0.44, 0.84, -0.26, 0.95, -0.27); g.stroke();
    const q = g.createLinearGradient(0, -0.9, 0, -0.1); q.addColorStop(0, '#e6303c'); q.addColorStop(1, '#8c0f1c'); g.fillStyle = q;
    g.beginPath(); g.moveTo(-1.1, -0.92); g.bezierCurveTo(-1.24, -0.4, -1.0, -0.14, -0.6, -0.13); g.lineTo(0.4, -0.13); g.bezierCurveTo(0.74, -0.14, 0.86, -0.4, 0.8, -0.8); g.bezierCurveTo(0.7, -0.55, 0.5, -0.5, 0.3, -0.52); g.lineTo(-0.5, -0.52); g.bezierCurveTo(-0.85, -0.54, -1.0, -0.7, -1.1, -0.92); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 0.05; g.beginPath(); g.moveTo(-1.1, -0.92); g.bezierCurveTo(-1.0, -0.7, -0.85, -0.54, -0.5, -0.52); g.lineTo(0.3, -0.52); g.bezierCurveTo(0.5, -0.5, 0.7, -0.55, 0.8, -0.8); g.stroke();
    g.lineWidth = 0.03; g.beginPath(); g.arc(-0.45, -0.32, 0.1, 0, 5); g.moveTo(0.22, -0.32); g.arc(0.12, -0.32, 0.1, 0, 5); g.stroke(); dot(g, -0.17, -0.32, 0.04, GOLD);
  }
  const TEAM = [1.75, 2.75, 3.75], MID = 1.45; // where the reindeer run, and the middle of the whole team
  function team(g, t, toss) {
    const hop = (i) => Math.sin(t * 9 - i * 1.1) * 0.06 - i * 0.05;
    TEAM.forEach((x, i) => { g.save(); g.translate(x + 0.2, -0.17 + hop(i + 0.4)); deer(g, t * 13 - i * 1.1 + 0.8, false, true); g.restore(); });
    TEAM.forEach((x, i) => { g.save(); g.translate(x, hop(i)); deer(g, t * 13 - i * 1.1, i === 2, false); g.restore(); });
    g.strokeStyle = '#5a1218'; g.lineWidth = 0.032; g.beginPath(); g.moveTo(0.7, -0.95); TEAM.forEach((x, i) => g.quadraticCurveTo(x - 0.35, -0.66 + hop(i), x + 0.22, -0.66 + hop(i))); g.stroke();
    santa(g, t, toss);
  }

  // ---------- the village, painted once ----------
  function scene(W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), r = rand(24), wins = [], smoke = [], Z = Math.min(H, W * 0.75);
    const sky = g.createLinearGradient(0, 0, 0, H * 0.85); sky.addColorStop(0, '#070d26'); sky.addColorStop(0.5, '#152352'); sky.addColorStop(1, '#46508c'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 190; i++) dot(g, r() * W, Math.pow(r(), 1.5) * H * 0.62, 0.5 + r() * 1.4, `rgba(255,255,255,${0.25 + r() * 0.65})`);
    const mx = W * 0.8, my = H * 0.23, mr = Z * 0.125, halo = g.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 3.6); halo.addColorStop(0, 'rgba(255,240,205,.34)'); halo.addColorStop(1, 'rgba(255,240,205,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, H);
    dot(g, mx, my, mr, '#fff3d6'); [[-0.35, -0.2, 0.2], [0.3, 0.28, 0.27], [0.12, -0.45, 0.12], [-0.25, 0.42, 0.14]].forEach(([x, y, s]) => dot(g, mx + x * mr, my + y * mr, s * mr, 'rgba(214,190,145,.35)'));
    const hill = (y, amp, seed, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, H * (y - amp * (0.5 * Math.sin(x / W * 5 + seed) + 0.5 * Math.sin(x / W * 11 + seed * 2.3)))); g.lineTo(W + 8, H); g.fill(); };
    const at = (x, y, amp, seed) => H * (y - amp * (0.5 * Math.sin(x / W * 5 + seed) + 0.5 * Math.sin(x / W * 11 + seed * 2.3)));
    const pine = (x, y, s, col, snow) => { for (let i = 0; i < 3; i++) { const w = s * (0.36 - i * 0.085), b = y - s * i * 0.25, tp = b - s * 0.45; g.fillStyle = col; g.beginPath(); g.moveTo(x - w, b); g.lineTo(x, tp); g.lineTo(x + w, b); g.fill(); g.fillStyle = snow; g.beginPath(); g.moveTo(x, tp); g.lineTo(x + w * 0.5, tp + s * 0.225); g.quadraticCurveTo(x + w * 0.1, tp + s * 0.16, x - w * 0.42, tp + s * 0.19); g.fill(); } };
    hill(0.79, 0.045, 1, '#36437c'); for (let i = 0; i < 46; i++) { const x = r() * W; pine(x, at(x, 0.79, 0.045, 1) + 6, H * (0.035 + r() * 0.03), '#1d2a56', '#6d7db8'); }
    hill(0.86, 0.03, 3.1, '#2a3669');
    const house = (x, s, wall) => {
      const y = at(x, 0.86, 0.03, 3.1) + s * 0.12, w = s * 1.15, h = s * 0.62; g.fillStyle = '#3d2430'; g.fillRect(x + w * 0.2, y - h - s * 0.62, s * 0.15, s * 0.45); g.fillStyle = '#dfe7ff'; g.fillRect(x + w * 0.2 - 2, y - h - s * 0.65, s * 0.15 + 4, s * 0.07); smoke.push([x + w * 0.2 + s * 0.075, y - h - s * 0.66, s]);
      g.fillStyle = wall; g.fillRect(x - w / 2, y - h, w, h + 8); g.fillStyle = '#c9d6ff'; g.beginPath(); g.moveTo(x - w * 0.64, y - h + s * 0.05); g.lineTo(x, y - h - s * 0.52); g.lineTo(x + w * 0.64, y - h + s * 0.05); g.quadraticCurveTo(x + w * 0.4, y - h + s * 0.0, x + w * 0.3, y - h + s * 0.06); g.quadraticCurveTo(x, y - h - s * 0.02, x - w * 0.3, y - h + s * 0.06); g.quadraticCurveTo(x - w * 0.45, y - h, x - w * 0.64, y - h + s * 0.05); g.fill();
      [-0.27, 0.27].forEach((d) => wins.push([x + d * w - s * 0.1, y - h * 0.72, s * 0.2, s * 0.22, r()])); g.fillStyle = '#241722'; g.fillRect(x - s * 0.08, y - h * 0.55, s * 0.16, h * 0.62);
    };
    [[0.36, 0.085, '#6e3346'], [0.45, 0.07, '#3f4a7d'], [0.55, 0.095, '#7a4238'], [0.655, 0.075, '#4a3c6b'], [0.75, 0.088, '#6e3346'], [0.88, 0.1, '#3d5571']].forEach(([x, s, w]) => house(W * x, Z * s, w));
    [[0.405, 0.1], [0.6, 0.12], [0.7, 0.085], [0.815, 0.12], [0.955, 0.15], [0.02, 0.13], [0.3, 0.11]].forEach(([x, s]) => pine(W * x, at(W * x, 0.86, 0.03, 3.1) + H * 0.02, Z * s, '#122348', '#9fb0e6'));
    hill(0.915, 0.02, 5, '#1d284f'); return { c, wins, smoke };
  }

  // ---------- snow resting on top of the letters ----------
  function cap(word, base, em) {
    const r = word.getBoundingClientRect(); if (r.width < 4) return;
    const pad = em * 0.12, k = Math.min(1, 900 / r.width), c = mk('canvas', 'sn-cap'), W = c.width = Math.ceil((r.width + pad * 2) * k), H = c.height = Math.ceil((r.height + pad * 2) * k), g = c.getContext('2d', { willReadFrequently: true }), cs = getComputedStyle(word);
    g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const text = word.textContent, m = g.measureText(text).width || 1;
    g.setTransform(k, 0, 0, k, 0, 0); g.translate(pad, base - r.top + pad); g.scale(r.width / m, 1); g.fillText(text, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    const d = g.getImageData(0, 0, W, H).data, top = new Int32Array(W).fill(-1);
    for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) if (d[(y * W + x) * 4 + 3] > 130) { top[x] = y; break; }
    g.clearRect(0, 0, W, H); g.fillStyle = '#fff'; const e = em * k, q = Math.max(2, Math.round(e * 0.03));
    g.shadowColor = 'rgba(120,150,215,.95)'; g.shadowOffsetY = e * 0.02; g.beginPath();
    // only on parts flat enough for snow to stay
    for (let x = q; x < W - q; x += 2) if (top[x] >= 0 && top[x - q] >= 0 && top[x + q] >= 0 && Math.abs(top[x + q] - top[x - q]) < q * 1.9) { const rad = e * (0.034 + 0.016 * Math.sin(x / e * 9) + 0.008 * Math.sin(x / e * 23)); g.moveTo(x + rad, top[x]); g.arc(x, top[x] - rad * 0.25, rad, 0, TAU); }
    g.fill(); c.style.cssText = `left:${-pad}px;top:${-pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`; word.appendChild(c);
  }

  V.santa = {
    font: 'fraunces',
    init() {
      $l().innerHTML = '<div class="sn no-icons"><canvas class="sn-back"></canvas><div class="sn-text"></div><canvas class="sn-front"></canvas></div>';
      this.back = $l().querySelector('.sn-back'); this.front = $l().querySelector('.sn-front'); this.last = performance.now();
      this.x = -0.08; this.dir = 1; this.face = 1; this.loop = 0; this.toss = 0; this.gifts = []; this.bits = []; this.ready = null; this.list = []; this.hoho = 0; this.shine = 0; this.k = 0;
      this.flakes = Array.from({ length: 230 }, () => ({ x: Math.random(), y: Math.random(), z: 0.25 + Math.random() * Math.random() * 0.95, p: Math.random() * TAU }));
      this.build(); document.fonts?.load('900 80px "LW Fraunces"');
    },
    build() { for (const c of [this.back, this.front]) { c.width = innerWidth; c.height = innerHeight; } this.scene = scene(innerWidth, innerHeight); },
    // lay a line out before it's needed, so its first present can already be on the way
    prepare(idx) {
      const box = $l().querySelector('.sn-text'), text = state.lines[idx].text, times = wordTimes(idx), exact = state.lines[idx].words && state.lines[idx].words.length === text.split(' ').length;
      const list = text.split(' ').map((w, i) => { const s = mk('span', 'w'); s.textContent = w; s.dataset.t = times[i]; if (exact) s.dataset.exact = 1; return s; });
      const el = mk('div', 'sn-line' + (Dual.isChorus(idx) ? ' big' : '')), max = Math.max(11, Math.ceil(text.length / 2.4)), rows = []; let cur = [], n = 0;
      for (const s of list) { const len = s.textContent.length; if (cur.length && n + len > max) { rows.push(cur); cur = []; n = 0; } cur.push(s); n += len + 1; } rows.push(cur);
      rows.forEach((q) => { const row = mk('div'); q.forEach((s, i) => { if (i) row.append(' '); row.appendChild(s); }); row.appendChild(mk('i', 'sn-base')); el.appendChild(row); });
      box.appendChild(el); el.style.fontSize = '100px';
      const k = Math.min(innerWidth * 0.86 / el.offsetWidth, innerHeight * 0.42 / el.offsetHeight) * Math.min(1.1, size()), em = 100 * k; el.style.fontSize = em.toFixed(1) + 'px';
      [...el.children].forEach((row) => { const base = row.querySelector('.sn-base').getBoundingClientRect().bottom; row.querySelectorAll('.w').forEach((s) => cap(s, base, em)); });
      list.forEach((s) => { const r = s.getBoundingClientRect(); s.at = [r.left + r.width / 2, r.top + r.height * 0.5, r.width]; });
      return (this.ready = { idx, el, list });
    },
    line(idx) {
      const box = $l().querySelector('.sn-text'); if (!box) return [];
      const gap = Dual.isGap(idx), use = !gap && this.ready?.idx === idx ? this.ready : null;
      box.querySelectorAll('.sn-line').forEach((o) => { if (o === use?.el || o.classList.contains('gone')) return; o.classList.add('gone'); window.anime?.animate(o, { y: '14vh', opacity: 0, duration: 300, ease: 'inQuad' }); setTimeout(() => o.remove(), 320); });
      this.ready = null; if (gap) { this.list = []; this.hoho = 1; return []; }
      const { el, list } = use || this.prepare(idx); this.ready = null; el.classList.add('live'); this.list = list;
      if (Dual.isChorus(idx) && !Dual.isChorus(idx - 1)) { this.loop = 1; this.rain = 1.6; }
      return list;
    },
    onWord(s) {
      if (!s.at) return; const [x, y, w] = s.at, col = WRAPS[this.k % 4], big = s.classList.contains('emph');
      this.shine = Math.min(1, this.shine + 0.4);
      for (let i = 0; i < (big ? 34 : 18); i++) { const a = Math.random() * TAU, v = innerHeight * (0.25 + Math.random() * 0.6); this.bits.push({ x: x + (Math.random() - 0.5) * w * 0.6, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - innerHeight * 0.25, a: 0, l: 0.5 + Math.random() * 0.5, s: innerHeight * (0.004 + Math.random() * 0.006), c: i % 3 ? col[i % 2] : '#fff', g: 1.3, r: Math.random() * 6 }); }
      window.anime?.animate(s, { scale: [{ to: 1.18, duration: 110, ease: 'outQuad' }, { to: 1, duration: 460, ease: 'outElastic(1, .5)' }], rotate: [(Math.random() - 0.5) * 16, 0], y: ['-12%', '0%'], duration: 420, ease: 'outExpo' });
    },
    throwTo(s, from, left) { this.toss = 1; this.k++; this.gifts.push({ s, x: from[0], y: from[1], to: s.at, a: 0, l: Math.max(0.12, left / 1000), w: WRAPS[this.k % WRAPS.length], r: (Math.random() - 0.5) * 9 }); },
    frame(now) {
      if (!this.back?.isConnected) return;
      if (this.back.width !== innerWidth || this.back.height !== innerHeight) this.build();
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      const W = innerWidth, H = innerHeight, t = now / 1000, b = beat(), pos = lyricPos(), g = this.back.getContext('2d'), f = this.front.getContext('2d');
      const next = state.lines[state.idx + 1];
      if (next && !this.ready && !Dual.isGap(state.idx + 1) && next.t - pos < FLY + 240 && next.t > pos) this.prepare(state.idx + 1);

      // village
      g.drawImage(this.scene.c, 0, 0);
      for (const [x, y, w, h, p] of this.scene.wins) { const v = 0.72 + 0.12 * Math.sin(t * 2.2 + p * 20) + b * 0.25, q = g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 2.6); q.addColorStop(0, `rgba(255,196,92,${0.36 * v})`); q.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = q; g.fillRect(x - w * 2.2, y - h * 2, w * 5.4, h * 5); g.fillStyle = `rgba(255,212,120,${Math.min(1, v)})`; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(70,35,30,.8)'; g.fillRect(x + w * 0.46, y, w * 0.08, h); g.fillRect(x, y + h * 0.46, w, h * 0.08); }
      for (const [x, y, s] of this.scene.smoke) for (let i = 0; i < 5; i++) { const k = (t * 0.16 + i / 5) % 1; dot(g, x + Math.sin(k * 5 + x) * s * 0.18 + k * s * 0.4, y - k * s * 1.5, s * (0.05 + k * 0.17), `rgba(205,215,245,${0.2 * (1 - k)})`); }

      f.clearRect(0, 0, W, H);
      // where the sleigh is: back and forth across the sky, turning round just off screen
      const u = Math.min(H * 0.098, W * 0.085), half = (3.1 * u) / W;
      this.x += this.dir * dt * (0.19 + this.shine * 0.05) * Math.min(1.25, 1600 / W + 0.2);
      if (this.x > 1.02 - half * 0.2 && this.dir > 0) this.dir = -1; if (this.x < half * 0.2 - 0.02 && this.dir < 0) this.dir = 1;
      this.face += (this.dir - this.face) * Math.min(1, dt * 4.5);
      let sx = this.x * W, sy = H * 0.205 + Math.sin(t * 1.25) * H * 0.022 - b * H * 0.008, tilt = -Math.cos(t * 1.25) * 0.055;
      if (this.loop > 0) { this.loop = Math.max(0, this.loop - dt / 1.25); const k = 1 - this.loop, q = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2, a = q * TAU, R = H * 0.085; sx += Math.sin(a) * R * this.dir; sy -= (1 - Math.cos(a)) * R * 0.75; tilt -= a; }
      this.toss *= Math.pow(0.002, dt); this.shine *= Math.pow(0.12, dt);
      const fx = Math.abs(this.face) < 0.12 ? 0.12 * Math.sign(this.dir) : this.face, sack = [sx + (-0.55 - MID) * u * fx, sy - 0.55 * u];

      // presents: thrown early, landing on the beat of the word
      const queue = [...this.list, ...(this.ready?.list || [])];
      for (const s of queue) { const left = +s.dataset.t - pos; if (!s.thrown && left < FLY) { s.thrown = 1; if (left > 60) this.throwTo(s, sack, left); } }
      if (this.rain > 0) { this.rain -= dt; if (Math.random() < dt * 26) this.bits.push({ gift: WRAPS[Math.floor(Math.random() * 5)], x: Math.random() * W, y: -30, vx: (Math.random() - 0.5) * 60, vy: H * 0.32, a: 0, l: 2.6, s: H * (0.022 + Math.random() * 0.02), g: 0.22, r: Math.random() * 6 }); }
      // stardust behind the runners
      if (Math.random() < dt * 70) this.bits.push({ x: sx + (-1.1 - MID) * u * fx, y: sy + 0.45 * u + Math.random() * 6, vx: -this.dir * H * 0.12, vy: H * 0.03, a: 0, l: 0.9 + Math.random() * 0.7, s: H * (0.0022 + Math.random() * 0.003), c: Math.random() < 0.6 ? '#ffe08a' : '#fff', g: 0.05, r: 0, star: 1 });
      this.bits = this.bits.filter((p) => (p.a += dt) < p.l && p.y < H + 60).slice(-520);
      for (const p of this.bits) { p.vy += H * p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = p.a / p.l; f.globalAlpha = p.gift ? Math.min(1, (1 - k) * 5) : (1 - k) * (p.star ? 0.6 + 0.4 * Math.sin(p.a * 22 + p.x) : 1);
        if (p.star) dot(f, p.x, p.y, p.s, p.c); else { f.save(); f.translate(p.x, p.y); f.rotate(p.r + p.a * 5); if (p.gift) gift(f, p.s, p.gift); else { f.fillStyle = p.c; f.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); } f.restore(); } }
      f.globalAlpha = 1;

      f.save(); f.translate(sx, sy + u * 0.5); f.scale(fx, 1); f.rotate(tilt); f.scale(u, u); f.translate(-MID, 0); team(f, t, this.toss); f.restore();

      this.gifts = this.gifts.filter((p) => (p.a += dt) < p.l && p.s.isConnected);
      for (const p of this.gifts) { const k = Math.min(1, p.a / p.l), x = p.x + (p.to[0] - p.x) * k, y = p.y + (p.to[1] - p.y) * k * k - Math.sin(k * Math.PI) * H * 0.05; f.save(); f.translate(x, y); f.rotate(p.r * (1 - k)); gift(f, H * (0.032 + k * 0.034), p.w); f.restore(); }

      // "Ho ho ho!" whenever there's a break in the singing
      this.hoho = Dual.isGap(state.idx) ? Math.min(1, this.hoho + dt * 3) : Math.max(0, this.hoho - dt * 5);
      if (this.hoho > 0.02 && this.loop === 0 && Math.abs(this.face) > 0.6) {
        const q = 1 + 0.04 * Math.sin(t * 9), fs = H * 0.036, bw = fs * 5.5, bx = Math.max(bw * 0.6, Math.min(W - bw * 0.6, sx + (0.15 - MID) * u * fx)), by = sy + H * 0.13;
        f.save(); f.globalAlpha = this.hoho; f.translate(bx, by); f.scale(q, q); f.fillStyle = FUR; f.beginPath(); f.roundRect(-bw / 2, -fs * 0.95, bw, fs * 1.9, fs * 0.95); f.moveTo(-fs * 0.4, -fs * 0.8); f.lineTo(0, -fs * 1.7); f.lineTo(fs * 0.45, -fs * 0.8); f.fill(); f.fillStyle = RED; f.textAlign = 'center'; f.textBaseline = 'middle'; f.font = `900 ${fs}px "LW Fraunces", serif`; f.fillText('Ho ho ho!', 0, fs * 0.06); f.restore();
      }

      // string lights along the top, taking turns with the beat
      const n = Math.max(8, Math.round(W / 74)), sag = (q) => H * 0.012 + Math.abs(Math.sin(q * Math.PI * 4)) * H * 0.036; f.strokeStyle = '#0c1a16'; f.lineWidth = 2.5; f.beginPath(); for (let i = 0; i <= 90; i++) f[i ? 'lineTo' : 'moveTo'](W * i / 90, sag(i / 90)); f.stroke();
      const turn = Math.floor(t * 1.4) % 2;
      for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, x = W * q, y = sag(q) + H * 0.012, c = BULBS[i % 4], on = 0.45 + (i % 2 === turn ? 0.3 : 0) + b * 0.35, R = H * 0.034 * (0.8 + on * 0.5), gl = f.createRadialGradient(x, y, 0, x, y, R); gl.addColorStop(0, `rgba(${c},${on * 0.75})`); gl.addColorStop(1, `rgba(${c},0)`); f.fillStyle = gl; f.fillRect(x - R, y - R, R * 2, R * 2); oval(f, x, y, H * 0.0062, H * 0.0098, 0, `rgba(${c},${0.55 + on * 0.45})`); dot(f, x - H * 0.0018, y - H * 0.003, H * 0.0016, 'rgba(255,255,255,.85)'); f.fillStyle = '#0c1a16'; f.fillRect(x - H * 0.003, y - H * 0.013, H * 0.006, H * 0.006); }

      // snowfall, pushed along by the sleigh's wind
      f.fillStyle = '#fff';
      for (const s of this.flakes) { const near = Math.max(0, 1 - Math.abs(s.x - sx / W) * 5) * Math.max(0, 1 - Math.abs(s.y - sy / H) * 5); s.y += dt * (0.05 + s.z * 0.12); s.x += dt * (Math.sin(t * 0.8 + s.p) * 0.012 - near * this.dir * 0.12); if (s.y > 1.02) { s.y = -0.02; s.x = Math.random(); } if (s.x > 1.02) s.x = -0.02; if (s.x < -0.02) s.x = 1.02; f.globalAlpha = 0.3 + s.z * 0.5; f.beginPath(); f.arc(s.x * W, s.y * H, H * (0.0012 + s.z * 0.0032), 0, TAU); f.fill(); }
      f.globalAlpha = 1;
    },
  };
})();
