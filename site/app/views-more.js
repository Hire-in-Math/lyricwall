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

  // =====================================================================
  // Magazine cover: the album art is the cover photo, the song is the masthead,
  // and each lyric becomes the headline. Earlier lines drop into the cover-line column.
  // =====================================================================
  const MON_LONG = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const KICKERS = ['EXCLUSIVE', 'PLUS', 'INSIDE', 'THE INTERVIEW', 'COVER STORY', 'SPECIAL'];
  V.magazine = {
    font: 'playfair',
    init() {
      const tr = state.track || {}, d = new Date(), cs = colors();
      const mast = (tr.title || 'LyricWall').replace(/\s*[([].*$/, '');
      $l().innerHTML = `<div class="mag" style="--c1:${rgb(cs[0])};--c2:${rgb(cs[1 % cs.length])}">
        <div class="mag-photo" ${tr.artData ? `style="background-image:url('${tr.artData}')"` : ''}></div>
        <div class="mag-shade"></div>
        <div class="mag-top"><span>${MON_LONG[d.getMonth()]} ${d.getFullYear()}</span><span>ISSUE ${String(hash(mast) % 90 + 10)}</span></div>
        <div class="mag-mast" style="font-size:${Math.min(19, 150 / Math.max(4, mast.length)).toFixed(2)}vw">${esc(mast)}</div>
        <div class="mag-side"></div>
        <div class="mag-head"></div>
        <div class="mag-sticker"><span>NEW<br>MUSIC</span></div>
        <div class="mag-barcode"><i></i><span>${esc(tr.artist || '')}</span></div>
      </div>`;
      this.n = 0;
      const lift = (c) => (lum(c) < 0.45 ? c.map((v) => Math.min(255, v * 0.55 + 125)) : c);
      const mg = $l().querySelector('.mag'); mg.style.setProperty('--c1', rgb(lift(cs[0]))); mg.style.setProperty('--c2', rgb(lift(cs[1 % cs.length])));
      const m = $l().querySelector('.mag-mast');
      requestAnimationFrame(() => { let fs = parseFloat(m.style.fontSize); while (m.scrollWidth > m.clientWidth + 1 && fs > 3) { fs -= 0.4; m.style.fontSize = fs + 'vw'; } });
      A()?.animate(m, { opacity: [0, 1], y: ['-30%', '0%'], duration: 900, ease: 'outExpo' });
    },
    line(idx) {
      const head = $l().querySelector('.mag-head'), side = $l().querySelector('.mag-side'); if (!head) return [];
      // the old headline becomes a cover line in the side column
      const old = head.firstElementChild;
      if (old && old.dataset.text) {
        const cl = mk('div', 'mag-cl', `<b>${KICKERS[this.n++ % KICKERS.length]}</b>${esc(old.dataset.text)}`);
        side.prepend(cl);
        A()?.animate(cl, { opacity: [0, 1], x: ['30%', '0%'], duration: 600, ease: 'outExpo' });
        [...side.children].slice(3).forEach((x) => leave(x, { opacity: 0, duration: 300 }));
      }
      head.innerHTML = '';
      const h = mk('div', 'mag-h'); head.appendChild(h);
      if (idx < 0 || state.lines[idx].text === '♪') { h.innerHTML = gapHTML; return []; }
      h.dataset.text = state.lines[idx].text;
      const list = spans(idx), chars = state.lines[idx].text.length;
      h.style.fontSize = `calc(min(${Math.min(6.2, 150 / Math.max(chars, 14)).toFixed(2)}vw, 10vh) * var(--lyricScale))`;
      list.forEach((s) => { const m = mk('span', 'mw'); m.appendChild(s); h.appendChild(m); h.appendChild(document.createTextNode(' ')); });
      return list;
    },
    onWord(s) { A()?.animate(s, { y: ['100%', '0%'], duration: 420, ease: 'outExpo' }); },
  };

  // =====================================================================
  // Receipt: the lyrics print out of a receipt printer, each line priced at its timestamp.
  // =====================================================================
  const mmss = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
  V.receipt = {
    font: 'mono',
    init() {
      const tr = state.track || {}, d = new Date();
      $l().innerHTML = `<div class="rcpt">
        <div class="rcpt-paper"><div class="rcpt-roll">
          <div class="rcpt-head"><b>LYRICWALL RECORDS</b><span>${esc(tr.title || '')}</span><span>${esc(tr.artist || '')}</span>
          <span>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span></div>
          <div class="rcpt-rule"></div>
          <div class="rcpt-items"></div>
        </div></div>
        <div class="rcpt-slot"></div>
      </div>`;
      this.count = 0;
    },
    line(idx) {
      const items = $l().querySelector('.rcpt-items'); if (!items) return [];
      $l().querySelectorAll('.rcpt-item.cur').forEach((e) => e.classList.remove('cur'));
      if (idx < 0) return [];
      const it = mk('div', 'rcpt-item cur');
      if (state.lines[idx].text === '♪') { it.innerHTML = '<span class="rcpt-txt">* * * instrumental * * *</span>'; items.appendChild(it); this.feed(); return []; }
      const list = spans(idx);
      const txt = mk('span', 'rcpt-txt'); list.forEach((s) => { txt.appendChild(s); txt.appendChild(document.createTextNode(' ')); });
      it.appendChild(mk('span', 'rcpt-qty', String(++this.count).padStart(2, '0')));
      it.appendChild(txt);
      it.appendChild(mk('span', 'rcpt-price', mmss(state.lines[idx].t)));
      items.appendChild(it);
      // the last line of the song gets a total
      if (idx === state.lines.length - 1) items.appendChild(mk('div', 'rcpt-total', `<span>TOTAL</span><span>${mmss(state.track?.durationMs || 0)}</span><em>THANK YOU FOR LISTENING</em>`));
      while (items.children.length > 40) items.firstElementChild.remove();
      this.feed();
      return list;
    },
    // slide the paper up so the newest line sits just above the printer slot
    feed() {
      const roll = $l().querySelector('.rcpt-roll'), last = $l().querySelector('.rcpt-items')?.lastElementChild; if (!roll || !last || !A()) return;
      A().animate(roll, { y: [last.offsetHeight + 8, 0], duration: 650, ease: 'outQuad' });
    },
    onWord(s) { A()?.animate(s, { opacity: [0, 1], duration: 160, ease: 'linear' }); },
  };

  // =====================================================================
  // Label maker: each line is punched onto a strip of colored embossing tape and stuck on the wall.
  // =====================================================================
  const TAPES = [['#d7261e', '#fff'], ['#111', '#f4f4f4'], ['#1d4fd6', '#fff'], ['#178a3a', '#fff'], ['#f2c400', '#111'], ['#7a2bd6', '#fff']];
  V.labels = {
    font: 'archivo',
    init() { $l().appendChild(mk('div', 'lbl')); this.row = 0; },
    line(idx) {
      const host = $l().querySelector('.lbl'); if (!host) return [];
      $l().querySelectorAll('.tape.cur').forEach((e) => e.classList.remove('cur'));
      if (idx < 0 || state.lines[idx].text === '♪') return [];
      const ROWS = 6, row = this.row++ % ROWS;
      // a strip already in this row peels off
      host.querySelectorAll(`.tape[data-row="${row}"]`).forEach((t) => leave(t, { rotate: [t.dataset.rot, +t.dataset.rot + 25], y: '60vh', opacity: 0, duration: 700 }, 800));
      const r = rand(hash(state.lines[idx].text + idx)), [bg, fg] = TAPES[Math.floor(r() * TAPES.length)];
      const t = mk('div', 'tape cur'); t.dataset.row = row;
      const rot = ((r() - 0.5) * 7).toFixed(1); t.dataset.rot = rot;
      const chars = state.lines[idx].text.length, size = Math.min(3.4, 78 / (chars * 0.95));
      t.style.cssText = `--bg:${bg};--fg:${fg};font-size:calc(min(${size.toFixed(2)}vw, 6.2vh) * var(--lyricScale));top:${(8 + row * 12).toFixed(1)}vh;left:${(4 + r() * Math.max(2, 90 - chars * size * 0.95)).toFixed(1)}vw;transform:rotate(${rot}deg)`;
      const list = spans(idx);
      list.forEach((s) => { t.appendChild(s); t.appendChild(document.createTextNode(' ')); });
      host.appendChild(t);
      A()?.animate(t, { clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'], duration: 500, ease: 'outQuad' });
      return list;
    },
    onWord(s) { A()?.animate(s, { scale: [1.35, 1], duration: 180, ease: 'outQuad' }); },
  };

  // =====================================================================
  // Letter board: white plastic letters pressed into a black felt sign, one word at a time.
  // =====================================================================
  V.letterboard = {
    font: 'space',
    init() { $l().innerHTML = '<div class="lb"><div class="lb-board"><div class="lb-rows"></div></div></div>'; },
    line(idx) {
      const rows = $l().querySelector('.lb-rows'); if (!rows) return [];
      // pull the old letters off
      const old = [...rows.querySelectorAll('.lb-l')];
      if (old.length && A()) A().animate(old, { y: '-40vh', rotate: () => (Math.random() - 0.5) * 90, opacity: 0, duration: 600, delay: A().stagger(8), ease: 'inQuad' });
      const holder = mk('div', 'lb-line'); rows.appendChild(holder);
      [...rows.children].filter((c) => c !== holder).forEach((c) => setTimeout(() => c.remove(), 750));
      if (idx < 0 || state.lines[idx].text === '♪') { holder.innerHTML = '<span class="w"><span class="lb-l">♪</span></span>'; return []; }
      const list = spans(idx), r = rand(hash(state.lines[idx].text + idx)), chars = state.lines[idx].text.length;
      holder.style.fontSize = `calc(min(${Math.min(5.2, 120 / Math.max(chars, 16)).toFixed(2)}vw, 9vh) * var(--lyricScale))`;
      list.forEach((s) => {
        const word = s.textContent.toUpperCase(); s.textContent = '';
        [...word].forEach((ch) => {
          // the outer letter animates; the inner one keeps its slightly crooked placement
          const l = mk('span', 'lb-l'), c = mk('i', 'lb-c'); c.textContent = ch;
          c.style.cssText = `--r:${((r() - 0.5) * 6).toFixed(1)}deg;--y:${((r() - 0.5) * 0.08).toFixed(3)}em`;
          l.appendChild(c); s.appendChild(l);
        });
        holder.appendChild(s); holder.appendChild(document.createTextNode(' '));
      });
      return list;
    },
    onWord(s) {
      const ls = s.querySelectorAll('.lb-l'); if (!A() || !ls.length) return;
      A().animate(ls, { opacity: [0, 1], scale: [1.25, 1], duration: 220, delay: A().stagger(35), ease: 'outQuad' });
    },
  };
})();
