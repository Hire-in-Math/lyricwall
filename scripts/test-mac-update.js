// CI test for mac-update.js on a real Mac. Usage: node scripts/test-mac-update.js <signed-app-path>
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync, spawn } = require('child_process');
const yaml = require('js-yaml');
const U = require('../mac-update.js');
const signedApp = path.resolve(process.argv[2]);
(async () => {
  const ver = '1.4.0';
  const yml = await (await fetch(`https://github.com/Hire-in-Math/lyricwall/releases/download/v${ver}/latest-mac.yml`, { redirect: 'follow' })).text();
  const info = yaml.load(yml);
  console.log('release info:', info.version, info.files.map((f) => f.url).join(', '));
  let pcts = 0;
  const { zip, dir } = await U.download(info, () => pcts++);
  console.log('downloaded + sha512 ok:', fs.statSync(zip).size, 'bytes,', pcts, 'progress events');
  const newApp = await U.unpack(zip, dir);
  console.log('unpacked:', newApp);
  console.log('signed build requirement:', await U.requirement(signedApp));
  // an unsigned download must be refused by a signed install
  try { await U.verify(newApp, signedApp); console.log('VERIFY SHOULD HAVE FAILED'); process.exitCode = 1; }
  catch (e) { console.log('mismatched update refused:', e.message); }
  // same-certificate update passes
  const twin = path.join(os.tmpdir(), 'twin', 'LyricWall.app'); fs.mkdirSync(path.dirname(twin), { recursive: true });
  execFileSync('ditto', [signedApp, twin]);
  console.log('same-certificate update accepted:', await U.verify(twin, signedApp));
  // blockers
  console.log('blockers:', JSON.stringify({ dmg: U.blocker('/Volumes/LyricWall/LyricWall.app'), trans: U.blocker('/private/var/folders/x/AppTranslocation/y/d/LyricWall.app'), ok: U.blocker(signedApp) }));
  // swap: "installed" copy is the signed build; replace it with the 1.4.0 download once a fake app process exits
  const apps = path.join(os.tmpdir(), 'Apps'); fs.mkdirSync(apps, { recursive: true });
  const installed = path.join(apps, 'LyricWall.app'); execFileSync('ditto', [signedApp, installed]);
  const plist = (a) => execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleShortVersionString', path.join(a, 'Contents/Info.plist')]).toString().trim();
  console.log('before swap:', plist(installed));
  const fake = spawn('sleep', ['2']);
  U.installAndRelaunch(newApp, installed, fake.pid, { open: false });
  await new Promise((r) => setTimeout(r, 6000));
  console.log('after swap:', plist(installed), '| leftovers:', fs.readdirSync(apps).join(', '), '| temp dir removed:', !fs.existsSync(dir));
  console.log('quarantine flag:', execFileSync('xattr', [installed]).toString().trim() || 'none');
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
