// Dual screen: LyricWall on two displays at once.
// The main window and a "companion" window on the other screen run the same app from the same
// now-playing data, so they stay in sync without talking. What each one shows depends on the layout:
//   hook   – your lyric style on the main screen; the chorus explodes onto the second screen,
//            which shows the album and a countdown to the next hook in between
//   relay  – ping-pong: lines take turns, flying off one screen and landing on the other
//   cover  – lyrics on the main screen, the album art on the second
//   style  – a different lyric style on each screen
//   mirror – the same on both
// Each window knows which of its edges faces the other screen, so things fly the right way.
const Dual = (() => {
  const q = new URLSearchParams(location.search).get('role');
  const role = q === 'companion' || q === 'mini' ? q : 'main';   // 'mini' is the floating lyric bar (mini.js)
  const me = {
    role, on: false, side: role === 'companion' ? 'left' : 'right', here: '', there: '', screens: 1, beatIn: null,
  };
  const DIR = { right: [1, 0], left: [-1, 0], top: [0, -1], bottom: [0, 1] };
  const layout = () => S.dual?.layout || 'hook';

  // ---- which lines are the chorus (a line that comes back), worked out once per song ----
  let chorusFor = null, chorusSet = null;
  const norm = (t) => (t || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  function chorus() {
    if (chorusFor === state.lines) return chorusSet;
    const count = new Map();
    state.lines.forEach((l) => { const k = norm(l.text); if (k.length >= 8) count.set(k, (count.get(k) || 0) + 1); });
    chorusSet = new Set();
    state.lines.forEach((l, i) => { if ((count.get(norm(l.text)) || 0) >= 2) chorusSet.add(i); });
    chorusFor = state.lines;
    return chorusSet;
  }
  const isChorus = (idx) => idx >= 0 && chorus().has(idx);
  const isGap = (idx) => idx < 0 || !state.lines[idx] || state.lines[idx].text === '♪' || !state.lines[idx].text.trim();

  // ---- relay: lines take turns, counting only lines with words ----
  let ownerFor = null, owners = null;
  function owner(idx) {
    if (ownerFor !== state.lines) {
      owners = []; let n = 0;
      state.lines.forEach((l, i) => { owners[i] = isGap(i) ? 'main' : n++ % 2 === 0 ? 'main' : 'companion'; });
      ownerFor = state.lines;
    }
    return owners[idx] || 'main';
  }

  // what this window should show instead of the person's own choice (null = their choice)
  function style() {
    if (role === 'mini') return 'mini';
    if (!me.on) return null;
    const L = layout();
    if (L === 'relay') return 'duo';
    if (role !== 'companion') return null;
    if (L === 'hook') return 'hook';
    if (L === 'style') return S.dual.style || 'poster';
    return null;
  }
  function mode() {
    if (role === 'mini') return 'lyrics';
    if (role === 'companion') return me.on && layout() === 'cover' ? 'cover' : 'lyrics';
    if (me.on && layout() === 'relay') return 'lyrics';
    return null;
  }

  // ---- light passing between screens: a streak leaves one screen and enters the other ----
  function flare(kind) {
    if (!me.on || S.dual?.jumps === false) return;
    const [vx, vy] = DIR[me.side] || [1, 0];
    const fl = document.createElement('div');
    fl.className = `dual-flare edge-${me.side}`;
    document.body.appendChild(fl);
    const st = document.createElement('div');
    st.className = `dual-streak ${vx ? 'h' : 'v'}`;
    document.body.appendChild(st);
    const A = window.anime;
    if (A) {
      A.animate(fl, { opacity: [0, 1, 0], duration: 900, ease: 'outQuad', delay: kind === 'in' ? 120 : 260 });
      const far = vx ? `${vx * 70}vw` : `${vy * 70}vh`;
      const prop = vx ? 'x' : 'y';
      A.animate(st, { [prop]: kind === 'out' ? ['0', far] : [far, '0'], opacity: kind === 'out' ? [1, 0.2] : [0.2, 1, 0], scaleX: [0.4, 1.4], duration: kind === 'out' ? 480 : 620, ease: kind === 'out' ? 'inQuad' : 'outQuad' });
    }
    setTimeout(() => { fl.remove(); st.remove(); }, 1400);
  }

  // the main window marks the moment the chorus jumps across
  let lastIdx = -9;
  function onLine(idx) {
    if (!me.on || idx === lastIdx) return;
    const was = lastIdx; lastIdx = idx;
    if (role === 'main' && layout() === 'hook' && isChorus(idx) && !isChorus(was)) flare('out');
  }

  function apply() {
    document.body.classList.toggle('dual-on', me.on);
    document.body.dataset.dualLayout = me.on ? layout() : '';
    document.body.dataset.dualSide = me.side;
    window.lwDualChanged?.();
  }
  function set(info) {
    if (!info) return;
    Object.assign(me, { on: !!info.on, side: info.side || me.side, here: info.here || '', there: info.there || '', screens: info.screens || 1 });
    apply();
  }

  return { role, me, DIR, layout, chorus, isChorus, isGap, owner, style, mode, flare, onLine, apply, set, get on() { return me.on; } };
})();
if (Dual.role !== 'main') document.documentElement.classList.add(Dual.role === 'mini' ? 'mini-win' : Dual.role);

// =====================================================================
// Ping-pong (relay): used on both screens
// =====================================================================
(() => {
  const V = ExtraViews;
  const $l = () => document.getElementById('lyrics');
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const A = () => window.anime;
  const gapHTML = '<span class="gap"><span></span><span></span><span></span></span>';
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function spans(idx) {
    const line = state.lines[idx], times = wordTimes(idx);
    const exact = line.words && line.words.length === line.text.split(' ').length;
    return line.text.split(' ').map((w, i) => { const s = mk('span', 'w'); s.textContent = w; s.dataset.t = times[i]; if (exact) s.dataset.exact = 1; return s; });
  }
  const sizeFor = (chars, max = 9, k = 170, vh = 16) => `calc(min(${Math.min(max, k / Math.max(chars, 10)).toFixed(2)}vw, ${vh}vh) * var(--lyricScale))`;
  function leave(el, props, ms) {
    el.classList.add('gone');
    if (!A()) return el.remove();
    A().animate(el, { duration: ms, ease: 'inQuad', ...props, onComplete: () => el.remove() });
    setTimeout(() => el.remove(), ms + 400);
  }

  V.duo = {
    font: 'archivo',
    init() { $l().innerHTML = '<div class="pp"></div>'; this.prevOwner = null; },
    line(idx) {
      const host = $l().querySelector('.pp'); if (!host) return [];
      const mine = Dual.role, own = Dual.on ? Dual.owner(idx) : mine;
      const [vx, vy] = Dual.DIR[Dual.me.side] || [1, 0];
      const passing = Dual.on && own !== mine && this.prevOwner === mine;
      // what's on this screen goes: across to the other screen if it's their turn, otherwise it just fades
      host.querySelectorAll('.duo-line:not(.gone), .duo-next:not(.gone)').forEach((el) => {
        if (passing && el.classList.contains('duo-line')) leave(el, { x: `${vx * 115}vw`, y: `${vy * 115}vh`, scale: [1, 0.85], duration: 520 }, 520);
        else leave(el, { opacity: 0, duration: 260 }, 260);
      });
      if (passing) Dual.flare('out');
      if (Dual.isGap(idx)) {
        if (own === mine && idx >= 0) { host.appendChild(mk('div', 'duo-line', gapHTML)); }
        this.prevOwner = own; return [];
      }
      if (own === mine) {
        const el = mk('div', 'duo-line'); const list = spans(idx);
        el.style.fontSize = sizeFor(state.lines[idx].text.length);
        list.forEach((s) => { el.appendChild(s); el.appendChild(document.createTextNode(' ')); });
        if (Dual.isChorus(idx)) el.classList.add('is-chorus');
        host.appendChild(el);
        const caught = Dual.on && this.prevOwner && this.prevOwner !== mine;
        if (A()) {
          if (caught) { A().animate(el, { x: [`${vx * 75}vw`, '0vw'], y: [`${vy * 75}vh`, '0vh'], scale: [0.7, 1], opacity: [0, 1], duration: 620, delay: 90, ease: 'outExpo' }); Dual.flare('in'); }
          else A().animate(el, { y: ['25%', '0%'], opacity: [0, 1], duration: 420, ease: 'outExpo' });
        }
        this.prevOwner = own;
        return list;
      }
      // their turn: show what's coming next here, faintly, so your eyes know where to go
      let n = idx + 1; while (n < state.lines.length && Dual.isGap(n)) n++;
      if (n < state.lines.length && Dual.owner(n) === mine) {
        const nx = mk('div', 'duo-next', esc(state.lines[n].text));
        nx.style.fontSize = sizeFor(state.lines[n].text.length, 4.2, 80, 7);
        host.appendChild(nx);
        A()?.animate(nx, { opacity: [0, 1], duration: 600, delay: 300, ease: 'outQuad' });
      }
      this.prevOwner = own;
      return [];
    },
    onWord(s) { A()?.animate(s, { scale: [1.25, 1], duration: 260, ease: 'outBack(2)' }); },
  };

  // =====================================================================
  // Hook screen: the second screen waits with the album and a countdown,
  // then the chorus lands on it, big, coming from the main screen's side.
  // =====================================================================
  const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  V.hook = {
    font: 'archivo',
    init() {
      const tr = state.track || {};
      $l().innerHTML = `<div class="hook">
        <div class="hook-wait">
          <div class="hook-art" ${tr.artData ? `style="background-image:url('${tr.artData}')"` : ''}></div>
          <div class="hook-info"><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span><em class="hook-count"></em><p class="hook-now"></p></div>
        </div>
        <div class="hook-stage"></div>
      </div>`;
      this.nextAt = null; this.lastSec = null;
    },
    line(idx) {
      const root = $l().querySelector('.hook'); if (!root) return [];
      const stage = root.querySelector('.hook-stage');
      const live = Dual.isChorus(idx);
      stage.querySelectorAll('.hook-line:not(.gone)').forEach((el) => leave(el, { scale: [1, 1.15], opacity: 0, duration: 380 }, 380));
      root.classList.toggle('live', live);
      root.querySelector('.hook-now').textContent = idx >= 0 && !live ? state.lines[idx].text : '';
      // next time the chorus comes round
      let n = idx + 1; while (n < state.lines.length && !Dual.isChorus(n)) n++;
      this.nextAt = n < state.lines.length ? state.lines[n].t : null; this.lastSec = null;
      if (!live) return [];
      const [vx, vy] = Dual.DIR[Dual.me.side] || [-1, 0];
      const el = mk('div', 'hook-line'), list = spans(idx);
      el.style.fontSize = sizeFor(state.lines[idx].text.length, 12, 210, 22);
      list.forEach((s) => { el.appendChild(s); el.appendChild(document.createTextNode(' ')); });
      stage.appendChild(el);
      const first = !Dual.isChorus(idx - 1);
      if (A()) A().animate(el, first
        ? { x: [`${vx * 80}vw`, '0vw'], y: [`${vy * 80}vh`, '0vh'], scale: [0.5, 1], rotate: [vx * -8, 0], opacity: [0, 1], duration: 700, ease: 'outExpo' }
        : { y: ['30%', '0%'], opacity: [0, 1], duration: 380, ease: 'outExpo' });
      if (first) Dual.flare('in');
      return list;
    },
    onWord(s) { A()?.animate(s, { scale: [1.4, 1], duration: 300, ease: 'outBack(2.4)' }); },
    frame() {
      const el = $l().querySelector('.hook-count'); if (!el) return;
      if (this.nextAt == null) { if (this.lastSec !== -1) { el.textContent = ''; this.lastSec = -1; } return; }
      const s = Math.max(0, Math.ceil((this.nextAt - lyricPos()) / 1000));
      if (s !== this.lastSec) { this.lastSec = s; el.textContent = s > 0 ? `Hook in ${mmss(s)}` : 'Here it comes'; }
    },
  };
})();
