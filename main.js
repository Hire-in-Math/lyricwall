// LyricWall — main process: window, Spotify auth (PKCE), now-playing + lyrics fetching.
const Local = require('./sources');
const MacUpdate = require('./mac-update');
const { History, hookOf } = require('./history');
const { app, BrowserWindow, ipcMain, shell, session, desktopCapturer, dialog, nativeImage, Menu, screen, clipboard } = require('electron');
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const REDIRECT_URI = 'http://127.0.0.1:8888/callback';
const SCOPES = 'user-read-currently-playing user-read-playback-state user-modify-playback-state';
const storeFile = () => path.join(app.getPath('userData'), 'lyricwall.json');

let win;
let store = {};

function loadStore() {
  try { store = JSON.parse(fs.readFileSync(storeFile(), 'utf8')); } catch { store = {}; }
}
function saveStore() {
  fs.mkdirSync(path.dirname(storeFile()), { recursive: true });
  fs.writeFileSync(storeFile(), JSON.stringify(store, null, 2));
}

function setupAudioCapture() {
  // Lets the renderer grab system audio (loopback) so the visuals can react to the beat.
  session.defaultSession.setDisplayMediaRequestHandler((_req, callback) => {
    desktopCapturer.getSources({ types: ['screen'] })
      .then((sources) => callback({ video: sources[0], audio: 'loopback' }))
      .catch(() => callback({}));
  });
}

const isMac = process.platform === 'darwin';
const SITE = 'https://lyricwall-app.netlify.app';
const send = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
let comp = null;   // the second-screen window, when dual screen is on
const compAlive = () => comp && !comp.isDestroyed();
const sendComp = (ch, data) => { if (compAlive()) comp.webContents.send(ch, data); };
const sendAll = (ch, data) => { send(ch, data); sendComp(ch, data); };
// the window that made an IPC call (main or second screen)
const winOf = (e) => BrowserWindow.fromWebContents(e.sender) || win;

// ---------- Window ----------
function savedBoundsFor() {
  // Reopen where it was last time, if that screen is still connected
  const b = store.bounds;
  const displays = screen.getAllDisplays();
  if (b && displays.some((d) => b.x >= d.bounds.x - 50 && b.y >= d.bounds.y - 50 && b.x < d.bounds.x + d.bounds.width && b.y < d.bounds.y + d.bounds.height)) return b;
  return { width: 1280, height: 760 };
}

function createWindow() {
  const b = savedBoundsFor();
  win = new BrowserWindow({
    ...b,
    minWidth: 520, minHeight: 360,
    backgroundColor: '#000000',
    title: 'LyricWall',
    show: false,
    // Mac: real traffic-light buttons over the content. Windows: real minimize / maximize / close buttons.
    titleBarStyle: 'hidden',
    ...(isMac ? { trafficLightPosition: { x: 16, y: 14 } } : { titleBarOverlay: { color: '#000000', symbolColor: '#e8e6ee', height: 34 } }),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // right-click menu for text boxes and selected text
  win.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable && !p.selectionText) return;
    const items = p.isEditable
      ? [{ role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { type: 'separator' }, { role: 'selectAll' }]
      : [{ role: 'copy' }];
    Menu.buildFromTemplate(items).popup({ window: win });
  });
  win.once('ready-to-show', () => {
    win.show();
    if (store.displayId != null) moveToDisplay(store.displayId, !!store.launchFullscreen);
    else if (store.launchFullscreen) win.setFullScreen(true);
  });
  const remember = () => { if (!win.isFullScreen() && !win.isMaximized() && !win.isMinimized()) { store.bounds = win.getBounds(); saveStore(); } };
  win.on('resized', remember); win.on('moved', remember);
  win.on('enter-full-screen', () => send('fullscreen', true));
  win.on('leave-full-screen', () => send('fullscreen', false));
  win.on('closed', () => { win = null; if (compAlive()) comp.destroy(); if (miniAlive()) mini.destroy(); });
  win.on('moved', () => pushDual()); win.on('enter-full-screen', () => pushDual());
}

// ---------- Dual screen ----------
// A second window, fullscreen on another display, running the same app as a "companion".
// Both windows read the same now-playing data, so they stay in sync; the main window
// shares its beat with the companion. Each window is told which of its edges faces the other
// screen, so lyrics can fly off one screen and land on the other.
function otherDisplay(preferId) {
  const all = screen.getAllDisplays();
  if (all.length < 2 || !win) return null;
  const mine = screen.getDisplayMatching(win.getBounds()).id;
  return all.find((d) => d.id === preferId && d.id !== mine) || all.find((d) => d.id !== mine);
}
// which edge of display `from` faces display `to`
function edgeToward(from, to) {
  const a = from.bounds, b = to.bounds;
  const dx = b.x + b.width / 2 - (a.x + a.width / 2), dy = b.y + b.height / 2 - (a.y + a.height / 2);
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
}
function dualInfo(forComp) {
  const screens = screen.getAllDisplays().length;
  if (!compAlive() || !win) return { on: false, role: forComp ? 'companion' : 'main', screens };
  const a = screen.getDisplayMatching(win.getBounds()), b = screen.getDisplayMatching(comp.getBounds());
  const side = a.id === b.id ? (forComp ? 'left' : 'right') : forComp ? edgeToward(b, a) : edgeToward(a, b);
  const name = (d) => d.label || (d.internal ? 'Built-in display' : 'External display');
  return { on: true, role: forComp ? 'companion' : 'main', side, screens, here: name(forComp ? b : a), there: name(forComp ? a : b) };
}
let dualPush = 0;
function pushDual() {
  clearTimeout(dualPush);
  dualPush = setTimeout(() => { send('dual', dualInfo(false)); sendComp('dual', dualInfo(true)); buildMenu(); }, 60);
}
function openCompanion(displayId) {
  const d = otherDisplay(displayId ?? store.dualDisplayId);
  if (!d) return { ok: false, error: 'Connect a second screen first' };
  if (compAlive()) comp.destroy();
  comp = new BrowserWindow({
    x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height,
    backgroundColor: '#000000', show: false, frame: false, title: 'LyricWall – second screen', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  comp.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { role: 'companion' } });
  comp.once('ready-to-show', () => { comp.showInactive(); comp.setFullScreen(true); win?.focus(); pushDual(); });
  comp.webContents.on('did-finish-load', pushDual);
  comp.on('moved', pushDual);
  comp.on('closed', () => { comp = null; if (store.dual && !quitting) { store.dual = false; saveStore(); } pushDual(); });
  store.dual = true; store.dualDisplayId = d.id; saveStore();
  pushDual();
  return { ok: true };
}
function closeCompanion() {
  store.dual = false; saveStore();
  if (compAlive()) comp.destroy();
  comp = null; pushDual();
  return { ok: true };
}
const toggleDual = () => (compAlive() ? closeCompanion() : openCompanion());
// swap which screen shows what: each window moves to the other's display
function swapScreens() {
  if (!compAlive() || !win) return { ok: false };
  const a = screen.getDisplayMatching(win.getBounds()), b = screen.getDisplayMatching(comp.getBounds());
  if (a.id === b.id) return { ok: false };
  const place = (w, d, then) => {
    const go = () => { w.setBounds({ x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height }); setTimeout(() => { w.setFullScreen(true); then?.(); }, 250); };
    if (w.isFullScreen()) { w.once('leave-full-screen', () => setTimeout(go, 250)); w.setFullScreen(false); } else go();
  };
  place(comp, a); place(win, b, () => { store.displayId = b.id; store.dualDisplayId = a.id; saveStore(); setTimeout(pushDual, 600); });
  return { ok: true };
}
// ---------- Mini mode ----------
// A thin lyric bar that floats above other windows. The main window hides while it's open;
// dual screen pauses and comes back afterwards.
let mini = null, miniBack = null;
const miniAlive = () => mini && !mini.isDestroyed();
const MINI_H = { small: 48, medium: 60, large: 76 }, MINI_W = { small: 680, medium: 860, large: 1080 };
const MINI_GAP = 10;
function miniBounds(d, opt = store.mini || {}) {
  const a = d.workArea, h = MINI_H[opt.size] || MINI_H.medium, w = Math.min(a.width - 2 * MINI_GAP, MINI_W[opt.size] || MINI_W.medium);
  const y = opt.place === 'bottom' ? a.y + a.height - h - MINI_GAP : a.y + MINI_GAP;
  return { x: Math.round(a.x + (a.width - w) / 2), y, width: Math.round(w), height: h };
}
// where it was dragged to last time, if that spot is still on a screen
function miniStart() {
  const p = store.mini?.pos, all = screen.getAllDisplays();
  const d = (p && all.find((x) => p.x >= x.bounds.x - 40 && p.x < x.bounds.x + x.bounds.width - 80 && p.y >= x.bounds.y && p.y < x.bounds.y + x.bounds.height - 20)) || null;
  if (d) return { ...miniBounds(d), x: p.x, y: p.y };
  return miniBounds(win ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay());
}
function openMini() {
  if (miniAlive() || !win) return { ok: false };
  miniBack = { full: win.isFullScreen(), dual: !!compAlive() };
  if (compAlive()) { comp.destroy(); comp = null; store.dual = true; saveStore(); }
  mini = new BrowserWindow({
    ...miniStart(), frame: false, transparent: true, hasShadow: false, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: false, show: false, title: 'LyricWall mini',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  mini.setAlwaysOnTop(true, 'floating');
  if (isMac) mini.setVisibleOnAllWorkspaces(true, { skipTransformProcessType: true });
  mini.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { role: 'mini' } });
  mini.once('ready-to-show', () => {
    if (!miniAlive()) return;
    mini.showInactive();
    // a fullscreen window has to leave fullscreen before it can hide
    if (win?.isFullScreen()) { win.once('leave-full-screen', () => setTimeout(() => miniAlive() && win?.hide(), 200)); win.setFullScreen(false); } else win?.hide();
  });
  const keep = () => { if (miniAlive()) { const b = mini.getBounds(); store.mini = { ...store.mini, pos: { x: b.x, y: b.y } }; saveStore(); } };
  let keepT; mini.on('move', () => { clearTimeout(keepT); keepT = setTimeout(keep, 250); });
  mini.on('closed', () => { mini = null; if (!quitting) backFromMini(); });
  buildMenu();
  return { ok: true };
}
function backFromMini() {
  const b = miniBack; miniBack = null; buildMenu();
  if (!win) return;
  win.show(); win.focus();
  if (b?.full) win.setFullScreen(true);
  if (b?.dual) setTimeout(() => openCompanion(), b.full ? 1200 : 300);
  send('miniClosed', true);
}
function closeMini() { if (miniAlive()) mini.destroy(); return { ok: true }; }
const toggleMini = () => (miniAlive() ? closeMini() : openMini());
// size or top/bottom changed in Settings: snap the bar back into place there
function setMini(opt) {
  store.mini = { ...store.mini, size: MINI_H[opt.size] ? opt.size : 'medium', place: opt.place === 'bottom' ? 'bottom' : 'top' };
  if (opt.snap) delete store.mini.pos;
  saveStore();
  if (miniAlive()) mini.setBounds(miniBounds(screen.getDisplayMatching(mini.getBounds())));
}

let quitting = false;
app.on('before-quit', () => { quitting = true; });

// ---------- Screens ----------
function displayList() {
  const primary = screen.getPrimaryDisplay().id;
  const cur = win ? screen.getDisplayMatching(win.getBounds()).id : primary;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    name: d.label || (d.internal ? 'Built-in display' : `Display ${i + 1}`),
    size: `${d.size.width}×${d.size.height}`,
    primary: d.id === primary, current: d.id === cur,
  }));
}
function moveToDisplay(id, fullscreen) {
  const d = screen.getAllDisplays().find((x) => x.id === id);
  if (!d || !win) return false;
  const go = () => {
    const wa = d.workArea;
    const w = Math.min(1280, wa.width - 80), h = Math.min(760, wa.height - 80);
    win.setBounds({ x: Math.round(wa.x + (wa.width - w) / 2), y: Math.round(wa.y + (wa.height - h) / 2), width: w, height: h });
    if (fullscreen) setTimeout(() => win.setFullScreen(true), 150);
    send('displays', displayList());
  };
  if (win.isFullScreen()) { win.once('leave-full-screen', () => setTimeout(go, 200)); win.setFullScreen(false); } else go();
  return true;
}
function watchDisplays() {
  const changed = () => {
    send('displays', displayList());
    if (win && !screen.getAllDisplays().some((d) => d.id === screen.getDisplayMatching(win.getBounds()).id)) win.center();
    if (compAlive() && screen.getAllDisplays().length < 2) { comp.destroy(); comp = null; store.dual = true; saveStore(); send('dualLost', true); }
    else if (!miniAlive() && !compAlive() && store.dual && screen.getAllDisplays().length > 1) setTimeout(() => openCompanion(), 800);   // screen plugged back in
    pushDual();
    buildMenu();
  };
  screen.on('display-added', changed); screen.on('display-removed', changed); screen.on('display-metrics-changed', () => send('displays', displayList()));
}

// ---------- Menu ----------
function buildMenu() {
  const toRenderer = (action) => () => send('menu', action);
  const displays = displayList();
  const template = [
    ...(isMac ? [{ label: 'LyricWall', submenu: [
      { role: 'about' },
      { label: 'Check for Updates…', click: () => checkUpdates(true) },
      { type: 'separator' },
      { label: 'Settings…', accelerator: 'Cmd+,', click: toRenderer('settings') },
      { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
      { type: 'separator' }, { role: 'quit' },
    ] }] : [{ label: 'File', submenu: [
      { label: 'Settings', accelerator: 'Ctrl+,', click: toRenderer('settings') },
      { label: 'Check for Updates…', click: () => checkUpdates(true) },
      { type: 'separator' }, { role: 'quit', label: 'Quit LyricWall' },
    ] }]),
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { label: 'Lyrics', accelerator: 'CmdOrCtrl+1', click: toRenderer('mode:lyrics') },
      { label: 'Cover', accelerator: 'CmdOrCtrl+2', click: toRenderer('mode:cover') },
      { label: 'Vinyl', accelerator: 'CmdOrCtrl+3', click: toRenderer('mode:vinyl') },
      { type: 'separator' },
      { label: 'Next Lyric Style', accelerator: 'CmdOrCtrl+L', click: toRenderer('nextStyle') },
      { type: 'separator' },
      { label: 'Mini Mode', type: 'checkbox', accelerator: 'CmdOrCtrl+Shift+M', checked: !!miniAlive(), click: () => toggleMini() },
      { label: 'Weekly Recap', accelerator: 'CmdOrCtrl+R', click: () => { closeMini(); send('menu', 'recap'); } },
      { type: 'separator' },
      { label: 'Dual Screen', type: 'checkbox', accelerator: 'CmdOrCtrl+D', checked: !!compAlive(), enabled: !!compAlive() || displays.length > 1, click: () => toggleDual() },
      { label: 'Swap Screens', enabled: !!compAlive(), click: () => swapScreens() },
      { type: 'separator' },
      { role: 'togglefullscreen' },
      { label: 'Always on Top', type: 'checkbox', checked: !!win?.isAlwaysOnTop(), click: (m) => { win.setAlwaysOnTop(m.checked, 'floating'); send('onTop', m.checked); } },
    ] },
    { label: 'Display', submenu: displays.length > 1
      ? displays.flatMap((d) => [{ label: `Move to ${d.name} (${d.size})${d.primary ? ' — main' : ''}`, click: () => { store.displayId = d.id; saveStore(); moveToDisplay(d.id, true); } }])
      : [{ label: 'Only one display connected', enabled: false }] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      { label: 'Setup Guide', click: () => shell.openExternal(SITE + '/setup.html') },
      { label: 'LyricWall Website', click: () => shell.openExternal(SITE) },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------- Auto-updates ----------
// Windows: downloads in the background and installs on restart.
// Mac: Apple only allows silent updates for signed apps, so we tell the user and link the new download.
let autoUpdater = null;
let updateState = { state: 'idle' };
function setUpdate(st) { updateState = st; send('update', st); }
function initUpdates() {
  if (!app.isPackaged) return;
  try { ({ autoUpdater } = require('electron-updater')); } catch { return; }
  autoUpdater.autoDownload = !isMac;
  autoUpdater.autoInstallOnAppQuit = !isMac;
  autoUpdater.on('checking-for-update', () => setUpdate({ state: 'checking' }));
  autoUpdater.on('update-not-available', () => setUpdate({ state: 'current', version: app.getVersion() }));
  autoUpdater.on('update-available', (i) => (isMac ? macDownload(i) : setUpdate({ state: 'downloading', version: i.version, percent: 0 })));
  autoUpdater.on('download-progress', (p) => setUpdate({ state: 'downloading', version: updateState.version, percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => setUpdate({ state: 'ready', version: i.version }));
  autoUpdater.on('error', (e) => setUpdate({ state: 'error', message: String(e?.message || e).slice(0, 160) }));
  setTimeout(() => checkUpdates(false), 6000);
  setInterval(() => checkUpdates(false), 6 * 60 * 60 * 1000);
}
// Mac: LyricWall downloads and installs its own updates (see mac-update.js)
let macReady = null, macBusy = false;
async function macDownload(info) {
  const why = MacUpdate.blocker();
  if (why) return setUpdate({ state: 'available', version: info.version, manual: why });
  if (macBusy || macReady?.version === info.version) return;
  macBusy = true;
  try {
    setUpdate({ state: 'downloading', version: info.version, percent: 0 });
    const { zip, dir } = await MacUpdate.download(info, (pct) => setUpdate({ state: 'downloading', version: info.version, percent: pct }));
    const newApp = await MacUpdate.unpack(zip, dir);
    await MacUpdate.verify(newApp);
    macReady = { version: info.version, newApp };
    setUpdate({ state: 'ready', version: info.version });
  } catch (e) {
    setUpdate({ state: 'available', version: info.version, manual: 'failed', message: String(e?.message || e).slice(0, 160) });
  } finally { macBusy = false; }
}
function checkUpdates(manual) {
  if (!autoUpdater) { if (manual) setUpdate({ state: 'dev', version: app.getVersion() }); return; }
  autoUpdater.checkForUpdates().catch((e) => setUpdate({ state: 'error', message: String(e?.message || e).slice(0, 160) }));
}

// ---------- Spotify auth (PKCE, no client secret needed) ----------
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function tokenRequest(params) {
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    // the saved login no longer works (revoked, or the Spotify app changed): ask the user to reconnect
    if (params.grant_type === 'refresh_token' && /invalid_grant|invalid_client/.test(json.error || '')) {
      store = { clientId: store.clientId, scopes: store.scopes, source: store.source, launchFullscreen: store.launchFullscreen, history: store.history, mini: store.mini }; saveStore();
      const e = new Error('auth'); e.auth = true; throw e;
    }
    throw new Error(json.error_description || json.error || 'Token request failed');
  }
  store.accessToken = json.access_token;
  store.expiresAt = Date.now() + (json.expires_in - 60) * 1000;
  if (json.refresh_token) store.refreshToken = json.refresh_token;
  saveStore();
}

function login(clientId) {
  return new Promise((resolve, reject) => {
    store.clientId = clientId.trim();
    saveStore();
    const verifier = b64url(crypto.randomBytes(48));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const state = b64url(crypto.randomBytes(12));

    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url, REDIRECT_URI);
      if (url.pathname !== '/callback') { res.writeHead(404); return res.end(); }
      const code = url.searchParams.get('code');
      const err = url.searchParams.get('error');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<body style="background:#000;color:#fff;font-family:sans-serif;display:grid;place-items:center;height:100vh"><h2>You\'re in. Go back to LyricWall ✨</h2></body>');
      server.close();
      if (err || url.searchParams.get('state') !== state) return reject(new Error(err || 'State mismatch'));
      try {
        store.scopes = SCOPES;
        await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, client_id: store.clientId, code_verifier: verifier });
        if (win) { win.show(); win.focus(); }
        resolve(true);
      } catch (e) { reject(e); }
    });
    server.on('error', reject);
    server.listen(8888, '127.0.0.1', () => {
      const q = new URLSearchParams({
        client_id: store.clientId, response_type: 'code', redirect_uri: REDIRECT_URI,
        code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, state,
      });
      shell.openExternal('https://accounts.spotify.com/authorize?' + q.toString());
    });
  });
}

// ---------- Playback controls (Spotify Premium required) ----------
async function control(action, arg) {
  const token = await accessToken();
  if (!token) return { ok: false, error: 'Not logged in' };
  const map = {
    play: ['PUT', '/me/player/play'], pause: ['PUT', '/me/player/pause'],
    next: ['POST', '/me/player/next'], previous: ['POST', '/me/player/previous'],
    seek: ['PUT', '/me/player/seek?position_ms=' + Math.max(0, Math.round(+arg || 0))],
    volume: ['PUT', '/me/player/volume?volume_percent=' + Math.max(0, Math.min(100, Math.round(+arg || 0)))],
  };
  const [method, p] = map[action] || [];
  if (!method) return { ok: false, error: 'Unknown action' };
  const res = await fetch('https://api.spotify.com/v1' + p, { method, headers: { Authorization: 'Bearer ' + token } });
  if (res.ok || res.status === 204) return { ok: true };
  if (res.status === 403) return { ok: false, error: 'Controls need Spotify Premium' };
  if (res.status === 404) return { ok: false, error: 'No active Spotify device' };
  if (res.status === 401) return { ok: false, error: 'Reconnect Spotify to enable controls (Shift+L)' };
  return { ok: false, error: 'Spotify error ' + res.status };
}

// Only one refresh at a time: Spotify replaces the refresh token on every use,
// so two parallel refreshes would make the second one fail.
let refreshing = null;
async function accessToken() {
  if (!store.refreshToken) return null;
  if (!store.accessToken || Date.now() > store.expiresAt) {
    refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: store.refreshToken, client_id: store.clientId })
      .finally(() => { refreshing = null; });
    try { await refreshing; } catch (e) { if (e.auth) return null; throw e; }
  }
  return store.accessToken;
}
let retryUntil = 0; // Spotify rate limit backoff

// ---------- Music source ----------
// 'local'   = whatever's playing in Apple Music / the Spotify app on this computer (no account needed)
// 'spotify' = Spotify Web API (Premium, follows any device). People who set up Spotify before 1.3 keep it.
function musicSource() {
  if (store.source) return store.source;
  return store.refreshToken ? 'spotify' : null;
}

// ---------- Now playing ----------
async function nowPlaying() {
  if (Date.now() < retryUntil) return { error: 'ratelimit' };
  const token = await accessToken();
  if (!token) return { error: 'auth' };
  let res;
  try {
    res = await fetch('https://api.spotify.com/v1/me/player?additional_types=episode', { headers: { Authorization: 'Bearer ' + token } });
  } catch { return { error: 'offline' }; }
  if (res.status === 204) return { idle: true, reason: 'nothing' };
  if (res.status === 401) { store.expiresAt = 0; return { error: 'retry' }; }
  if (res.status === 429) { retryUntil = Date.now() + (+res.headers.get('retry-after') || 5) * 1000; return { error: 'ratelimit' }; }
  if (!res.ok) return { error: 'http ' + res.status };
  const j = await res.json();
  const t = j.item;
  const device = j.device ? { name: j.device.name, type: j.device.type, volume: j.device.volume_percent, canVolume: j.device.supports_volume !== false } : null;
  if (j.currently_playing_type === 'episode') return { idle: true, reason: 'podcast', device };
  if (j.currently_playing_type === 'ad') return { idle: true, reason: 'ad', device };
  if (!t || j.currently_playing_type !== 'track') return { idle: true, reason: 'nothing', device };
  return {
    id: t.id,
    title: t.name,
    artist: t.artists.map((a) => a.name).join(', '),
    mainArtist: t.artists[0]?.name || '',
    artistId: t.artists[0]?.id || '',
    explicit: !!t.explicit,
    album: t.album?.name || '',
    trackNo: t.track_number || 0, trackCount: t.album?.total_tracks || 0,
    art: t.album?.images?.[0]?.url || '',
    durationMs: t.duration_ms,
    progressMs: j.progress_ms,
    playing: j.is_playing,
    device,
    fetchedAt: Date.now(),
  };
}

// ---------- Artist genres (for Auto-Vibe). Audio features are closed to new Spotify apps, genres aren't ----------
const genreCache = new Map();
async function artistGenres(id) {
  if (!id) return [];
  if (genreCache.has(id)) return genreCache.get(id);
  let g = [];
  try {
    const token = await accessToken();
    const r = await fetch('https://api.spotify.com/v1/artists/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token } });
    if (r.ok) g = (await r.json()).genres || [];
  } catch {}
  genreCache.set(id, g);
  return g;
}

// ---------- Lyrics (LRCLIB, free synced lyrics) ----------
const lyricCache = new Map();
async function lyrics({ id, title, mainArtist, album, durationMs }) {
  if (lyricCache.has(id)) return lyricCache.get(id);
  const headers = { 'User-Agent': 'LyricWall/1.0 (personal desktop app)' };
  let result = null;
  try {
    const q = new URLSearchParams({ track_name: title, artist_name: mainArtist, album_name: album, duration: Math.round(durationMs / 1000) });
    let r = await fetch('https://lrclib.net/api/get?' + q, { headers });
    if (r.ok) result = await r.json();
    // fallbacks: a cleaned-up title ("Song - 2011 Remaster (feat. X)" -> "Song"), then a free-text search
    const clean = title.replace(/\s*[\(\[].*?(feat|with|remaster|version|edit|live|mono|stereo|remix).*?[\)\]]/gi, '').replace(/\s+-\s+.*$/, '').trim();
    const near = (x) => Math.abs((x.duration || 0) - durationMs / 1000) < 8;
    for (const sq of [{ track_name: clean, artist_name: mainArtist }, { q: `${clean} ${mainArtist}` }]) {
      if (result && result.syncedLyrics) break;
      r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams(sq), { headers });
      if (r.ok) {
        const list = await r.json();
        result = list.find((x) => x.syncedLyrics && near(x)) || list.find((x) => x.syncedLyrics) || result || list[0];
      }
    }
  } catch (e) { /* offline etc. */ }
  const out = { synced: result?.syncedLyrics || null, plain: result?.plainLyrics || null, instrumental: !!result?.instrumental };
  lyricCache.set(id, out);
  if (!out.synced) setTimeout(() => { if (lyricCache.get(id) === out) lyricCache.delete(id); }, 5 * 60 * 1000);
  return out;
}

// ---------- Album art as data URL (lets the renderer read colors without CORS issues) ----------
const imgCache = new Map();
async function fetchImage(url) {
  if (!url) return '';
  if (url.startsWith('data:')) return url;
  if (imgCache.has(url)) return imgCache.get(url);
  try {
    const r = await fetch(url);
    const buf = Buffer.from(await r.arrayBuffer());
    const data = `data:${r.headers.get('content-type') || 'image/jpeg'};base64,${buf.toString('base64')}`;
    imgCache.set(url, data);
    if (imgCache.size > 30) imgCache.delete(imgCache.keys().next().value);
    return data;
  } catch { return url; }
}

// ---------- Photos: location pics for lyric cards + user images ----------
const UA = { 'User-Agent': 'LyricWall/1.0 (personal desktop app)' };
const IMG_EXT = /\.(jpe?g|png|webp|gif|bmp)$/i;

function toDataURL(buf, mime, maxW) {
  try {
    const img = nativeImage.createFromBuffer(buf);
    if (!img.isEmpty()) {
      const { width } = img.getSize();
      const out = width > maxW ? img.resize({ width: maxW, quality: 'good' }) : img;
      return 'data:image/jpeg;base64,' + out.toJPEG(86).toString('base64');
    }
  } catch {}
  return `data:${mime || 'image/jpeg'};base64,${buf.toString('base64')}`;
}

// Searches Wikimedia Commons (free, no key) for a photo of a place.
const placeCache = new Map();
async function placePhoto(query) {
  if (placeCache.has(query)) {
    const list = placeCache.get(query);
    return list.length ? list[Math.floor(Math.random() * list.length)] : '';
  }
  const q = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrnamespace: '6',
    gsrsearch: query + ' filetype:bitmap', gsrlimit: '8', prop: 'imageinfo',
    iiprop: 'url|mime|size', iiurlwidth: '900',
  });
  const list = [];
  try {
    const r = await fetch('https://commons.wikimedia.org/w/api.php?' + q, { headers: UA });
    const j = await r.json();
    const pages = Object.values(j?.query?.pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const pg of pages) {
      const info = pg.imageinfo?.[0];
      if (!info || !/jpeg|png/.test(info.mime || '') || (info.width || 0) < info.height) continue; // landscape only
      if (list.length >= 3) break;
      try {
        const ir = await fetch(info.thumburl || info.url, { headers: UA });
        if (ir.ok) list.push(toDataURL(Buffer.from(await ir.arrayBuffer()), info.mime, 900));
      } catch {}
    }
  } catch {}
  placeCache.set(query, list);
  return list.length ? list[Math.floor(Math.random() * list.length)] : '';
}

async function pickImage() {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }] });
  return r.canceled ? '' : r.filePaths[0];
}
async function pickImages() {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'] }] });
  return r.canceled ? [] : r.filePaths;
}
async function pickFolder() {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
  return r.canceled ? '' : r.filePaths[0];
}
function listImages(dir) {
  try { return fs.readdirSync(dir).filter((f) => IMG_EXT.test(f) && !f.startsWith('.')).map((f) => path.join(dir, f)); }
  catch { return []; }
}
const localCache = new Map();
function readImage(p, maxW = 2000) {
  const key = p + '@' + maxW;
  if (localCache.has(key)) return localCache.get(key);
  try {
    const data = toDataURL(fs.readFileSync(p), 'image/jpeg', maxW);
    localCache.set(key, data);
    if (localCache.size > 40) localCache.delete(localCache.keys().next().value);
    return data;
  } catch { return ''; }
}

// ---------- Listening history (weekly recap) ----------
let hist = null;
function initHistory() {
  hist = new History(path.join(app.getPath('userData'), 'history'), {
    thumb: async (url) => {
      const buf = url.startsWith('data:') ? Buffer.from(url.split(',')[1] || '', 'base64') : Buffer.from(await (await fetch(url)).arrayBuffer());
      const img = nativeImage.createFromBuffer(buf); return img.isEmpty() ? null : img.resize({ width: 640, quality: 'good' }).toJPEG(84);
    },
    hook: async (tr) => { const l = await lyrics(tr); return hookOf(l.synced, l.plain); },
  });
}

// ---------- IPC ----------
ipcMain.handle('status', () => ({ source: musicSource(), localSupported: Local.supported, loggedIn: !!store.refreshToken, needsReauth: !!store.refreshToken && store.scopes !== SCOPES, clientId: store.clientId || '' }));
ipcMain.handle('control', async (_e, action, arg) => { try { return musicSource() === 'local' ? await Local.control(action, arg) : await control(action, arg); } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle('loginItem', (_e, v) => { if (typeof v === 'boolean') app.setLoginItemSettings({ openAtLogin: v }); return app.getLoginItemSettings().openAtLogin; });
ipcMain.handle('login', async (_e, clientId) => { try { await login(clientId); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; } });
ipcMain.handle('logout', () => { store = { clientId: store.clientId, source: store.source, launchFullscreen: store.launchFullscreen, history: store.history, mini: store.mini }; saveStore(); return true; });
let npShared = null;
ipcMain.handle('nowPlaying', () => {
  if (npShared && Date.now() - npShared.at < 700) return npShared.p;
  const p = (async () => { try { return musicSource() === 'local' ? await Local.nowPlaying() : await nowPlaying(); } catch (e) { return { error: e.message }; } })();
  npShared = { at: Date.now(), p };
  p.then((tr) => { if (hist && store.history !== false) hist.tick(tr); }).catch(() => {});
  return p;
});
ipcMain.handle('dualInfo', (e) => dualInfo(compAlive() && e.sender === comp.webContents));
ipcMain.handle('dualSet', (_e, on) => (on ? openCompanion() : closeCompanion()));
ipcMain.handle('dualSwap', () => swapScreens());
// the main window shares its beat with the second screen (one audio capture, not two)
ipcMain.on('beat', (_e, b) => sendComp('beat', b));
// either window can tell the other something (a line jumping across)
ipcMain.on('peer', (e, msg) => { if (compAlive() && e.sender === comp.webContents) send('peer', msg); else sendComp('peer', msg); });
// answer first, then close: the call usually comes from the bar that's about to go away
ipcMain.handle('miniSet', (_e, on) => { if (on) return openMini(); setTimeout(closeMini, 30); return { ok: true }; });
ipcMain.handle('miniPrefs', (_e, opt) => { setMini(opt || {}); return true; });
ipcMain.handle('albumPlace', async (_e, tr) => (tr?.trackNo && tr?.trackCount ? { no: tr.trackNo, count: tr.trackCount } : (await Local.albumPlace(tr)) || (tr?.trackNo ? { no: tr.trackNo, count: 0 } : null)));
// weekly recap
ipcMain.handle('recap', (_e, back) => hist.week(Math.max(0, Math.min(9, back | 0))));
ipcMain.handle('saveLine', (_e, text, tr) => hist.saveLine(text, tr));
ipcMain.handle('historyClear', () => { hist.clear(); return true; });
const pngOf = (url) => (typeof url === 'string' && url.startsWith('data:image/png;base64,') ? nativeImage.createFromDataURL(url) : null);
ipcMain.handle('saveImage', async (_e, url, name) => {
  const img = pngOf(url); if (!img || img.isEmpty()) return { ok: false };
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('pictures'), String(name || 'LyricWall recap').replace(/[^\w .-]/g, '') + '.png'), filters: [{ name: 'PNG image', extensions: ['png'] }] });
  if (r.canceled || !r.filePath) return { ok: false, canceled: true };
  try { fs.writeFileSync(r.filePath, img.toPNG()); shell.showItemInFolder(r.filePath); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
});
ipcMain.handle('copyImage', (_e, url) => { const img = pngOf(url); if (!img || img.isEmpty()) return false; clipboard.writeImage(img); return true; });
ipcMain.handle('lyrics', (_e, track) => lyrics(track));
ipcMain.handle('fetchImage', (_e, url) => fetchImage(url));
ipcMain.handle('toggleFullscreen', (e) => { const w = winOf(e); w.setFullScreen(!w.isFullScreen()); });
ipcMain.handle('toggleOnTop', (e) => { const w = winOf(e); const v = !w.isAlwaysOnTop(); w.setAlwaysOnTop(v, 'floating'); return v; });
ipcMain.handle('quit', () => app.quit());
ipcMain.handle('openPrivacy', () => shell.openExternal(isMac ? 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation' : 'ms-settings:privacy'));
ipcMain.handle('clipboardText', () => clipboard.readText());
ipcMain.handle('openExternal', (_e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('artistGenres', (_e, id) => artistGenres(id));
ipcMain.handle('placePhoto', (_e, q) => placePhoto(q));
ipcMain.handle('pickImage', () => pickImage());
ipcMain.handle('pickFolder', () => pickFolder());
ipcMain.handle('pickImages', () => pickImages());
ipcMain.handle('listImages', (_e, dir) => listImages(dir));
ipcMain.handle('readImage', (_e, p, maxW) => readImage(p, maxW));
ipcMain.handle('setOnTop', (_e, v) => { win.setAlwaysOnTop(!!v, 'floating'); return !!v; });
ipcMain.handle('setFullscreen', (e, v) => winOf(e).setFullScreen(!!v));
ipcMain.handle('isFullscreen', (e) => winOf(e).isFullScreen());
ipcMain.handle('minimize', (e) => winOf(e).minimize());
ipcMain.handle('displays', () => displayList());
ipcMain.handle('moveToDisplay', (_e, id, fs) => { store.displayId = id; saveStore(); return moveToDisplay(id, fs !== false); });
ipcMain.handle('getPref', (_e, k) => store[k]);
ipcMain.handle('setPref', (_e, k, v) => {
  if (k === 'source' && !['local', 'spotify'].includes(v)) return false;
  if (['launchFullscreen', 'source', 'history'].includes(k)) { store[k] = v; saveStore(); }
  if (k === 'source' && v !== 'local') Local.stop();
  return true;
});
ipcMain.handle('appInfo', () => ({ version: app.getVersion(), platform: process.platform, packaged: app.isPackaged }));
ipcMain.handle('updateStatus', () => updateState);
ipcMain.handle('checkUpdates', () => { checkUpdates(true); return true; });
ipcMain.handle('installUpdate', () => {
  if (isMac) {
    if (macReady) { MacUpdate.installAndRelaunch(macReady.newApp); app.quit(); return; }
    shell.openExternal('https://github.com/Hire-in-Math/lyricwall/releases/latest/download/LyricWall-Mac.dmg'); return;
  }
  if (autoUpdater && updateState.state === 'ready') autoUpdater.quitAndInstall(false, true);
});

// One copy at a time: opening it again just focuses the existing window
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { closeMini(); if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(() => {
    loadStore(); initHistory(); setupAudioCapture(); createWindow(); buildMenu(); watchDisplays(); initUpdates();
    if (store.dual) win.once('ready-to-show', () => setTimeout(() => openCompanion(), 1200));
    app.setAboutPanelOptions?.({ applicationName: 'LyricWall', applicationVersion: app.getVersion(), website: SITE });
  });
  app.on('activate', () => { if (!win) createWindow(); else if (miniAlive() && !win.isVisible()) closeMini(); });
  app.on('will-quit', () => { Local.stop(); if (hist?.dirty) hist.save(); });
  app.on('window-all-closed', () => app.quit());
}
