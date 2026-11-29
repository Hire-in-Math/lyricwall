// Signs the Mac app with LyricWall's own certificate, when the release workflow provides one.
// Signing every version with the same certificate lets macOS keep LyricWall's permissions
// (Music/Spotify control, system audio) across updates. Without it, the build stays unsigned.
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'darwin') return;
  const id = process.env.LW_SIGN_IDENTITY;
  if (!id) { console.log('  • LyricWall signing: no certificate, leaving the app unsigned'); return; }
  // universal builds make x64 and arm64 copies first, then merge them; sign only the final app
  if (/-(x64|arm64)-temp$/.test(ctx.appOutDir)) return;
  const app = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.app`);
  console.log(`  • LyricWall signing ${app}`);
  execFileSync('codesign', ['--force', '--deep', '--timestamp=none', '--identifier', 'com.lyricwall.app', '--sign', id, app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
  execFileSync('codesign', ['-d', '-r-', app], { stdio: 'inherit' });
};
