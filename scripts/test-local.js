// CI check for the "music on this computer" readers (run on macOS and Windows runners).
const L = require('../sources.js');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  for (let i = 0; i < 6; i++) {
    const r = await L.nowPlaying();
    if (r.art && r.art.length > 120) r.art = r.art.slice(0, 60) + `… (${r.art.length} chars)`;
    console.log('nowPlaying', JSON.stringify(r));
    if (process.platform === 'win32') console.log('  raw', JSON.stringify(L._test.latest()));
    await wait(1500);
  }
  console.log('seek', JSON.stringify(await L.control('seek', 1000)));
  await wait(1500);
  console.log('after seek', JSON.stringify(await L.nowPlaying()).slice(0, 300));
  console.log('pause', JSON.stringify(await L.control('pause')));
  await wait(1500);
  console.log('after pause', JSON.stringify(await L.nowPlaying()).slice(0, 300));
  for (const t of [{ title: 'No Idea', artist: 'Don Toliver', album: 'Heaven Or Hell' }, { title: 'Blinding Lights', artist: 'The Weeknd', album: 'After Hours' }, { title: 'HUMBLE.', artist: 'Kendrick Lamar', album: 'DAMN.' }])
    console.log('albumPlace', t.title, JSON.stringify(await L.albumPlace(t)));
  console.log('helper error:', L._test.lastError());
  L.stop(); process.exit(0);
})();
