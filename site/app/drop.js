// Album drop: when a new album starts, it gets a short opening in its own colors.
// While it plays, the lights take the album's colors and a counter shows how far in you are.
const Drop = (() => {
  const $ = (id) => document.getElementById(id);
  const main = () => !EMBED && Dual.role !== 'mini';
  const on = () => main() && S.drop.mode !== 'off';
  const colorsOn = () => on() && S.drop.colors;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const keyOf = (tr) => (tr?.album ? hash(tr.album.toLowerCase().trim()) + '' : '');
  const seen = (() => { try { return JSON.parse(localStorage.getItem('lw-albums') || '[]'); } catch { return []; } })();
  let done = null, el = null, timers = [];
  function remember(k) { if (seen.includes(k)) return; seen.push(k); try { localStorage.setItem('lw-albums', JSON.stringify(seen.slice(-1500))); } catch {} }

  // ---- the counter in the player: "Track 3 of 14" and one tick per song ----
  function counter(place) {
    const box = $('albumCount'); if (!box) return;
    const show = on() && place && place.no > 0 && place.count !== 1;
    box.hidden = !show; if (!show) return;
    const { no, count } = place;
    box.innerHTML = `<span>${count ? `Track ${no} of ${count}` : `Track ${no}`}</span>` + (count && count <= 40 ? `<i class="ac-ticks">${Array.from({ length: count }, (_, i) => `<b class="${i + 1 < no ? 'done' : i + 1 === no ? 'now' : ''}"></b>`).join('')}</i>` : '');
  }
  function tick(p) { const b = document.querySelector('#albumCount .now'); if (b) b.style.setProperty('--p', p.toFixed(3)); }

  function stop() { timers.forEach(clearTimeout); timers = []; const e = el; el = null; document.body.classList.remove('dropping'); if (!e) return; if (window.anime) { anime.animate(e, { opacity: 0, duration: 260, ease: 'linear' }); setTimeout(() => e.remove(), 280); } else e.remove(); }

  // ms: how long there is before the singing starts
  function play(tr, place, ms = 5200) {
    stop();
    const A = window.anime; if (!A) return;
    const T = Math.max(2300, Math.min(5200, ms)), k = T / 5200, cs = (state.albumVivid || ['#ff3fa4', '#ff8a3d', '#5b2bff']);
    const uniq = [...new Set(cs)], c = [0, 1, 2].map((i) => uniq[i % uniq.length]), title = tr.album.replace(/\s*[([](deluxe|expanded|bonus|explicit).*?[)\]]/gi, '');
    const dark = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 150; };
    el = document.createElement('div'); el.className = 'drop'; el.setAttribute('aria-hidden', 'true');
    c.forEach((x, i) => el.style.setProperty(`--d${i + 1}`, x)); el.style.setProperty('--ink', dark(c[0]) ? '#fff' : '#0c0c0e');
    const words = title.split(' ').map((w) => `<span class="dw"><b>${esc(w)}</b></span>`).join(' ');
    el.innerHTML = `<div class="dp dp3"></div><div class="dp dp2"></div><div class="dp dp1"></div>
      <div class="drop-in"><div class="drop-art"><div class="drop-disc"></div><img alt="" src="${tr.artData || ''}"></div>
      <div class="drop-txt"><div class="drop-title">${words}</div><div class="drop-by"><b>${esc(tr.mainArtist || tr.artist)}</b></div><div class="drop-no"><b>${place?.count > 1 ? `Track ${place.no} of ${place.count}` : esc(tr.title)}</b></div></div></div>`;
    document.body.appendChild(el); document.body.classList.add('dropping');
    const t = el.querySelector('.drop-title'), box = el.querySelector('.drop-txt');
    let fs = Math.min(innerWidth * 0.085, innerHeight * 0.2); t.style.fontSize = fs + 'px';
    while (fs > 22 && (t.scrollWidth > box.clientWidth + 1 || t.offsetHeight > innerHeight * 0.5)) { fs *= 0.93; t.style.fontSize = fs + 'px'; }
    const an = A.animate, me = el;
    // three sheets of the album's color sweep up, the cover lands, its record slides out
    an(el.querySelectorAll('.dp'), { y: ['101%', '0%'], duration: 760 * k + 150, delay: A.stagger(95 * k), ease: 'inOutExpo' });
    an(el.querySelector('.drop-art'), { y: ['-120vh', '0vh'], rotate: [-26, -4], duration: 900, delay: 560 * k, ease: 'outBack(1.1)' });
    an(el.querySelector('.drop-disc'), { x: ['0%', '46%'], rotate: [0, 300], duration: 1500, delay: 1300 * k, ease: 'outExpo' });
    an(el.querySelectorAll('.dw b'), { y: ['115%', '0%'], rotate: [7, 0], duration: 780, delay: A.stagger(85, { start: 1050 * k }), ease: 'outExpo' });
    an(el.querySelectorAll('.drop-by b, .drop-no b'), { y: ['115%', '0%'], duration: 700, delay: A.stagger(120, { start: 1650 * k }), ease: 'outExpo' });
    an(el.querySelector('.drop-in'), { scale: [1, 1.045], duration: T, ease: 'linear' });
    timers.push(setTimeout(() => {
      if (el !== me) return;
      an(me.querySelector('.drop-in'), { y: '-22vh', opacity: 0, duration: 420, ease: 'inQuad' });
      an(me.querySelectorAll('.dp1, .dp2, .dp3'), { y: '-101%', duration: 720, delay: A.stagger(80, { reversed: true, start: 180 }), ease: 'inOutExpo' });
      document.body.classList.remove('dropping');
      timers.push(setTimeout(() => { if (el === me) el = null; me.remove(); }, 1250));
    }, T - 900));
  }

  async function onTrack(tr) {
    counter(null);
    if (!main()) return;
    const k = keyOf(tr);
    if (!on() || !k) return stop();
    const place = window.lw ? await window.lw.albumPlace({ title: tr.title, artist: tr.artist, album: tr.album, trackNo: tr.trackNo, trackCount: tr.trackCount }).catch(() => null) : tr.trackNo ? { no: tr.trackNo, count: tr.trackCount } : null;
    if (state.track !== tr) return;
    tr.place = place; counter(place);
    const fresh = !seen.includes(k), pos = currentPosition();
    if (k === done) return;
    stop();
    if (S.drop.mode === 'new' && !fresh) { done = k; return; }
    if (pos > 20000 || !tr.playing) return;
    // finish before the first words
    const first = state.lines.find((l) => l.text && !/^♪/.test(l.text)), room = first && first.t > pos ? first.t - lyricPos() - 200 : pos < 1500 && !first ? 5200 : 0;
    if (first && room < 1800) return;   // singing already: don't cover it, wait for the next song on the album
    done = k; remember(k); play(tr, place, room || 5200);
  }
  // Settings > Try it: the current album, right now
  function preview() { const tr = state.track; if (!tr?.album) return window.toast?.('Play a song first'); openSettings(false); setTimeout(() => play(tr, tr.place, 5200), 350); }
  return { onTrack, counter: () => counter(state.track?.place), tick, stop, preview, colorsOn, on, play };
})();
