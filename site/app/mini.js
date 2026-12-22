// Mini mode: a thin lyric bar that floats above your other windows.
// It's the same page in a small see-through window (?role=mini), showing only this view.
(() => {
  const $l = () => document.getElementById('lyrics');
  const mk = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const A = () => window.anime;
  const ICON = { previous: '<path d="M6 5h2v14H6zM20 5v14L9 12z"/>', play: '<path d="M7 4v16l13-8z"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', next: '<path d="M16 5h2v14h-2zM4 5v14l11-7z"/>', big: '<path d="M14 4h6v6h-2V7.4l-4.3 4.3-1.4-1.4L16.600 6H14zM4 14h2v2.600l4.300-4.300 1.400 1.400L7.400 18H10v2H4z"/>' };
  const btn = (act, icon, title) => `<button data-mini="${act}" title="${title}" aria-label="${title}"><svg viewBox="0 0 24 24">${icon}</svg></button>`;
  ExtraViews.mini = {
    font: 'system',
    init() {
      $l().innerHTML = `<div class="mini-bar look-${S.mini.look} no-icons">
        <div class="mini-art"></div>
        <div class="mini-words"><div class="mini-line idle"></div></div>
        <div class="mini-btns">${btn('previous', ICON.previous, 'Previous song')}${btn('toggle', ICON.pause, 'Play or pause')}${btn('next', ICON.next, 'Next song')}${btn('full', ICON.big, 'Back to the full window')}</div>
        <div class="mini-prog"><i></i></div></div>`;
      $l().querySelectorAll('[data-mini]').forEach((b) => (b.onclick = () => (b.dataset.mini === 'full' ? api?.miniSet(false) : control(b.dataset.mini))));
      if (state.track?.artData) $l().querySelector('.mini-art').style.backgroundImage = `url("${state.track.artData}")`;
      this.playing = null; this.song();
    },
    // between lines, and before the lyrics start: the song itself
    song() {
      const host = $l().querySelector('.mini-words'), tr = state.track; if (!host || !tr) return;
      this.swap(mk('div', 'mini-line song')).textContent = `${tr.title} · ${tr.artist}`; this.fit();
    },
    swap(el) {
      const host = $l().querySelector('.mini-words');
      host.querySelectorAll('.mini-line:not(.gone)').forEach((o) => { o.classList.add('gone'); A()?.animate(o, { y: '-70%', opacity: 0, duration: 220, ease: 'inQuad' }); setTimeout(() => o.remove(), 240); });
      host.appendChild(el); A()?.animate(el, { y: ['70%', '0%'], opacity: [0, 1], duration: 380, ease: 'outExpo' });
      this.cur = el; return el;
    },
    // nothing playing, or something needs attention
    message(text) { if (!$l().querySelector('.mini-bar')) this.init(); this.swap(mk('div', 'mini-line song')).textContent = text; this.fit(); },
    // one line, always: long lines get smaller, then slide along as they're sung
    fit() {
      const el = this.cur, room = $l().querySelector('.mini-words')?.clientWidth; if (!el || !room) return;
      el.style.fontSize = ''; const k = room / el.scrollWidth, base = parseFloat(getComputedStyle(el).fontSize);
      if (k < 1) el.style.fontSize = Math.max(base * 0.66, base * k * 0.985) + 'px';
      this.over = Math.max(0, el.scrollWidth - room);
    },
    line(idx) {
      if (!$l().querySelector('.mini-words')) return [];
      if (idx < 0 || Dual.isGap(idx) || /^♪/.test(state.lines[idx].text)) { this.song(); return []; }
      const el = mk('div', 'mini-line'), list = fillWords(el, idx); this.swap(el); this.fit(); return list;
    },
    onWord(s) {
      if (!this.over || !this.cur) return;
      const room = this.cur.parentElement.clientWidth, want = Math.min(this.over, Math.max(0, s.offsetLeft + s.offsetWidth - room * 0.72));
      this.cur.style.textIndent = `${-want}px`;
    },
    frame() {
      const bar = $l().querySelector('.mini-prog i'), tr = state.track; if (!bar || !tr) return;
      bar.style.transform = `scaleX(${tr.durationMs ? (currentPosition() / tr.durationMs).toFixed(4) : 0})`;
      if (tr.playing !== this.playing) { this.playing = tr.playing; $l().querySelector('[data-mini="toggle"] svg').innerHTML = tr.playing ? ICON.pause : ICON.play; }
    },
  };
})();
