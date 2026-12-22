// Screen effects: things that move across the screen, in the album's colors, pushed by the beat.
// Modes: streaks, embers, confetti, rain, leaks. 'auto' picks one from the song's vibe.
const VFX = (() => {
  const st = () => window.lwState || { lines: [], track: null };
  const cv = document.getElementById('vfx');
  const g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, parts = [], mode = 'off', lastMode = '', last = performance.now(), lastSpawn = 0, lastBeatHit = 0, raf = 0;
  const AUTO = { hype: 'streaks', rap: 'streaks', party: 'confetti', electronic: 'rain', chill: 'embers', pop: 'confetti', rock: 'embers', acoustic: 'leaks' };
  const CAP = { streaks: 70, embers: 140, confetti: 220, rain: 260, leaks: 7 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pal = () => (Lights.getColors?.() || [[255, 60, 220], [40, 200, 255], [170, 90, 255]]);
  const pick = () => { const p = pal(); return p[Math.floor(Math.random() * p.length)]; };
  const col = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const bright = (c) => c.map((v) => Math.min(255, v * 0.6 + 110));   // lift dark album colors so they glow

  function resize() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  addEventListener('resize', resize); resize();

  const current = () => {
    const m = S.vfx?.mode || 'off';
    if (m !== 'auto') return m;
    if (document.body.dataset.lyrics === 'santa') return 'off';   // it brings its own snow
    return AUTO[window.lwState?.vibe?.vibe] || 'embers';
  };
  const amount = () => S.vfx?.amount ?? 0.7;

  // ---------- spawners ----------
  function spawn(kind, burst = false) {
    const c = bright(pick());
    if (kind === 'streaks') {
      // light streaks shooting across at a shallow angle
      const ltr = Math.random() < 0.5, ang = rnd(-0.35, 0.35) + (ltr ? 0 : Math.PI);
      const sp = rnd(1100, 2200) * (burst ? 1.4 : 1);
      parts.push({ k: 'streak', x: ltr ? -200 : W + 200, y: rnd(0.05, 0.95) * H, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, len: rnd(260, 620), w: rnd(1.6, 3.6), c, life: 2.5 });
    } else if (kind === 'embers') {
      parts.push({ k: 'ember', x: rnd(0, W), y: burst ? rnd(0.3, 1) * H : H + 20, vx: rnd(-14, 14), vy: -rnd(25, 85) * (burst ? 2.2 : 1), r: rnd(1, 3.6), ph: rnd(0, 6.28), c, life: rnd(6, 14), a: 0 });
    } else if (kind === 'confetti') {
      const fromTop = !burst;
      parts.push({ k: 'conf', x: fromTop ? rnd(0, W) : W / 2 + rnd(-W * 0.3, W * 0.3), y: fromTop ? -20 : H * 0.55,
        vx: fromTop ? rnd(-20, 20) : rnd(-520, 520), vy: fromTop ? rnd(60, 140) : -rnd(380, 900), rot: rnd(0, 6.28), vr: rnd(-7, 7),
        w: rnd(6, 13), h: rnd(3, 7), c: pick().map((v) => Math.min(255, v * 0.8 + 60)), life: 9, flip: rnd(0, 6.28) });
    } else if (kind === 'rain') {
      parts.push({ k: 'rain', x: rnd(-0.2, 1.1) * W, y: -rnd(10, 200), vx: -180, vy: rnd(900, 1500), len: rnd(18, 60), c, life: 3 });
    } else if (kind === 'leaks') {
      const big = Math.max(W, H);
      parts.push({ k: 'leak', x: Math.random() < 0.5 ? -big * 0.3 : W + big * 0.3, y: rnd(0, H), vx: 0, vy: rnd(-12, 12), r: rnd(0.25, 0.5) * big, c, life: rnd(16, 26), a: 0, age: 0 });
      const p = parts[parts.length - 1]; p.vx = (p.x < 0 ? 1 : -1) * rnd(35, 70);
    }
  }
  // per second, before the amount slider
  const RATE = { streaks: 3.2, embers: 9, confetti: 14, rain: 70, leaks: 0.28 };

  // a new line; the chorus gets a bigger moment
  function onLine(idx) {
    const m = current(); if (m === 'off' || idx < 0) return;
    const lines = st().lines || [];
    const t = (lines[idx]?.text || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
    const chorus = t.length >= 8 && lines.filter((l) => l.text.toLowerCase().replace(/[^a-z0-9 ]/g, '').trim() === t).length >= 2;
    if (!chorus) return;
    const n = { streaks: 6, embers: 30, confetti: 90, rain: 0, leaks: 1 }[m] * amount();
    for (let i = 0; i < n; i++) spawn(m, true);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const m = current();
    const on = m !== 'off' && !document.hidden && !document.body.classList.contains('settings-open-hide');
    document.body.classList.toggle('vfx-on', on);
    if (!on && !parts.length) { g.clearRect(0, 0, W, H); return; }
    // switching effect: seed a few so it doesn't start empty
    if (on && m !== lastMode) { lastMode = m; const seed = { streaks: 3, embers: 40, confetti: 30, rain: 40, leaks: 3 }[m] || 0; for (let i = 0; i < seed; i++) spawn(m, m !== 'confetti' && m !== 'rain'); if (m === 'leaks') parts.slice(-3).forEach((p, i) => { p.x = W * (0.15 + i * 0.35); }); }
    if (!on) lastMode = '';
    const beat = window.LW?.beat || 0, playing = !!st().track?.playing, amt = amount();
    // spawn: steady flow while playing, extra on hard beats
    if (on && playing && CAP[m]) {
      const live = parts.length;
      let want = RATE[m] * amt * dt * (1 + beat * 1.5);
      while (want > 0 && live < CAP[m] * amt + 4) { if (Math.random() < want) spawn(m); want -= 1; }
      if (beat > 0.7 && now - lastBeatHit > 350) {
        lastBeatHit = now;
        const n = { streaks: 2, embers: 6, confetti: 0, rain: 0, leaks: 0 }[m] * amt;
        for (let i = 0; i < n; i++) spawn(m, true);
      }
    }
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const out = [];
    for (const p of parts) {
      p.life -= dt;
      if (p.k === 'streak') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        const n = Math.hypot(p.vx, p.vy), ux = p.vx / n, uy = p.vy / n;
        const gr = g.createLinearGradient(p.x, p.y, p.x - ux * p.len, p.y - uy * p.len);
        gr.addColorStop(0, col(p.c, 0.95 * (0.6 + beat * 0.4))); gr.addColorStop(1, col(p.c, 0));
        g.strokeStyle = gr; g.lineCap = 'round';
        g.globalAlpha = 0.35; g.lineWidth = p.w * 5 * (1 + beat * 0.8);   // soft glow
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - ux * p.len * 0.7, p.y - uy * p.len * 0.7); g.stroke();
        g.globalAlpha = 1; g.lineWidth = p.w * (1 + beat * 0.8);
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - ux * p.len, p.y - uy * p.len); g.stroke();
        g.fillStyle = col([255, 255, 255], 0.9); g.beginPath(); g.arc(p.x, p.y, p.w * 0.9, 0, 6.28); g.fill();
        if (p.x < -600 || p.x > W + 600 || p.y < -600 || p.y > H + 600) p.life = 0;
      } else if (p.k === 'ember') {
        p.ph += dt * 1.3; p.x += (p.vx + Math.sin(p.ph) * 18) * dt; p.y += p.vy * dt * (1 + beat * 1.2);
        p.a = Math.min(1, p.a + dt * 0.8) * (p.life < 2 ? p.life / 2 : 1);
        const r = p.r * (1 + beat * 1.3), gl = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5);
        gl.addColorStop(0, col(p.c, 0.9 * p.a)); gl.addColorStop(0.25, col(p.c, 0.35 * p.a)); gl.addColorStop(1, col(p.c, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(p.x, p.y, r * 5, 0, 6.28); g.fill();
        if (p.y < -40) p.life = 0;
      } else if (p.k === 'conf') {
        p.vy += 520 * dt * (p.vy < 0 ? 1.6 : 0.25); p.vx *= Math.pow(0.4, dt);
        if (p.vy > 160) p.vy = 160;
        p.x += (p.vx + Math.sin(p.flip) * 30) * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.flip += dt * 4;
        g.globalCompositeOperation = 'source-over';
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.flip));
        g.fillStyle = col(p.c, Math.min(1, p.life / 1.5) * 0.9); g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
        g.globalCompositeOperation = 'lighter';
        if (p.y > H + 30) p.life = 0;
      } else if (p.k === 'rain') {
        const sp = 1 + beat * 0.8; p.x += p.vx * dt * sp; p.y += p.vy * dt * sp;
        g.strokeStyle = col(p.c, 0.45 + beat * 0.3); g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * p.len / p.vy, p.y - p.len); g.stroke();
        if (p.y > H + 60) {   // a little splash glow where it lands
          p.life = 0;
          if (Math.random() < 0.15) out.push({ k: 'splash', x: p.x, y: H - rnd(0, 6), r: 2, c: p.c, life: 0.35 });
        }
      } else if (p.k === 'splash') {
        p.r += dt * 60; g.strokeStyle = col(p.c, p.life * 1.4); g.lineWidth = 1;
        g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.25, 0, 0, 6.28); g.stroke();
      } else if (p.k === 'leak') {
        p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
        const fade = Math.min(1, p.age / 2.5, p.life / 4);
        const a = 0.34 * fade * (1 + beat * 0.9), gl = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
        gl.addColorStop(0, col(p.c, a)); gl.addColorStop(0.5, col(p.c, a * 0.4)); gl.addColorStop(1, col(p.c, 0));
        g.fillStyle = gl; g.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      if (p.life > 0) out.push(p);
    }
    g.globalCompositeOperation = 'source-over';
    parts = out;
  }
  raf = requestAnimationFrame(frame);

  return { onLine, clear: () => (parts = []), current, _parts: () => parts };
})();
