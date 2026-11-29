// Mac updates without Apple's paid signing: download the new version's zip from the GitHub release,
// check its SHA-512 against latest-mac.yml, unpack it, and swap it in once LyricWall quits.
// Files this app downloads itself aren't flagged as "from the internet", so macOS doesn't block the new copy.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

const REPO = 'Hire-in-Math/lyricwall';
const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 4 << 20 }, (e, out, err) => (e ? rej(Object.assign(e, { stderr: String(err) })) : res(String(out) + String(err)))));

// /Applications/LyricWall.app (from .../LyricWall.app/Contents/MacOS/LyricWall)
const bundlePath = (exe = process.execPath) => path.resolve(exe, '..', '..', '..');

// Why we can't update in place, if we can't ('' = we can)
function blocker(bundle = bundlePath()) {
  if (!bundle.endsWith('.app')) return 'not-app';
  if (bundle.startsWith('/Volumes/')) return 'dmg';                 // running straight from the disk image
  if (bundle.includes('/AppTranslocation/')) return 'translocated'; // macOS ran it from a hidden copy
  try { fs.accessSync(path.dirname(bundle), fs.constants.W_OK); fs.accessSync(bundle, fs.constants.W_OK); } catch { return 'readonly'; }
  return '';
}

async function download(info, onProgress, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyricwall-update-'))) {
  const f = (info.files || []).find((x) => /\.zip$/i.test(x.url));
  if (!f) throw new Error('No Mac zip in this release');
  const url = /^https:/.test(f.url) ? f.url : `https://github.com/${REPO}/releases/download/v${info.version}/${f.url}`;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
  const total = +res.headers.get('content-length') || f.size || 0;
  const file = path.join(dir, 'LyricWall-Mac.zip');
  const out = fs.createWriteStream(file), hash = crypto.createHash('sha512');
  let got = 0, lastPct = -1;
  for await (const chunk of res.body) {
    hash.update(chunk); got += chunk.length;
    if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== lastPct) { lastPct = pct; onProgress?.(pct); }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if (f.sha512 && hash.digest('base64') !== f.sha512) throw new Error('The download was damaged. Try again.');
  return { zip: file, dir };
}

async function unpack(zip, dir) {
  const to = path.join(dir, 'unpacked');
  fs.mkdirSync(to, { recursive: true });
  await run('ditto', ['-x', '-k', zip, to]);
  const app = fs.readdirSync(to).find((n) => n.endsWith('.app'));
  if (!app) throw new Error('The update had no app inside');
  const newApp = path.join(to, app);
  await run('xattr', ['-dr', 'com.apple.quarantine', newApp]).catch(() => {});
  return newApp;
}

// The "designated requirement" macOS uses to recognize an app. If this copy is signed with
// LyricWall's own certificate, the update must be signed with the same one.
async function requirement(app) {
  try { const out = await run('codesign', ['-d', '-r-', app]); return (out.match(/designated => (.*)/) || [])[1]?.trim() || ''; }
  catch { return ''; }
}
async function verify(newApp, current = bundlePath()) {
  const mine = await requirement(current);
  if (!/certificate (leaf|root)/.test(mine)) return true;   // unsigned or ad-hoc build: nothing to compare against
  const theirs = await requirement(newApp);
  if (theirs !== mine) throw new Error('The update isn’t signed by LyricWall');
  await run('codesign', ['--verify', '--deep', newApp]);
  return true;
}

// Swap the app after we quit, then open the new version.
function installAndRelaunch(newApp, bundle = bundlePath(), pid = process.pid, { open = true } = {}) {
  const script = path.join(path.dirname(path.dirname(newApp)), 'install.sh');
  fs.writeFileSync(script, `#!/bin/bash
APP="$1"; NEW="$2"; PID="$3"
for i in $(seq 1 150); do kill -0 "$PID" 2>/dev/null || break; sleep 0.2; done
OLD="\${APP%.app}.old-$$.app"
if mv "$APP" "$OLD"; then
  if mv "$NEW" "$APP"; then rm -rf "$OLD"; else mv "$OLD" "$APP"; fi
fi
xattr -dr com.apple.quarantine "$APP" 2>/dev/null
${open ? 'open "$APP"' : ''}
rm -rf "$(dirname "$0")"
`, { mode: 0o755 });
  const child = spawn('/bin/bash', [script, bundle, newApp, String(pid)], { detached: true, stdio: 'ignore' });
  child.unref();
  return child;
}

module.exports = { bundlePath, blocker, download, unpack, verify, requirement, installAndRelaunch };
