// Render a video page (portrait.html) frame by frame with headless Edge and encode it with ffmpeg.
// Usage, from docs/release-plan:
//   node assets-src/video/render-video.mjs assets-src/video/portrait.html 1080 1920 assets/video/fandex-portrait.mp4 [t,t,t]
// With a list of times as the last argument it writes those frames as <out>-<t>.jpg and no video (a quick look).
// With `sounds` as the last argument it writes the page's sound moments to <out> as JSON (see add-sound.mjs).
// The page sets window.TOTAL (seconds) and window.FPS and draws any moment through setTime(t).
//
// The footage: a phone recording per beat (adb shell screenrecord, 1080 x 2400), kept in footage/, cut to frames with
//   ffmpeg -i footage/cal.mp4 -vf "fps=30,crop=1080:2140:0:130,scale=760:-2" -q:v 2 frames/cal/%04d.jpg
// (the crop takes off Android's status bar and button bar). frames/ is not in git.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9338;
const [html, W, H, out, only] = process.argv.slice(2);
const w = +W, h = +H;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-video-'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'video-frames-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--hide-scrollbars', '--force-color-profile=srgb', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let v; for (let i = 0; i < 80 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(250); } }
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } });
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, s);
  await send('Page.enable', {}, s);
  await send('Page.navigate', { url: 'file:///' + path.resolve(html).replace(/\\/g, '/') }, s);
  await sleep(1500);
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s)).result.value;
  await ev('document.fonts.ready.then(() => 1)');
  const total = await ev('window.TOTAL'), fps = await ev('window.FPS');
  // Now and then headless Edge hands back a picture of the bare background in tiles. It is far smaller than
  // the frame before it, so a frame that shrinks a lot is taken again and the largest take is kept.
  let last = 0;
  const shot = async (t, file) => {
    let best = null;
    for (let i = 0; i < 4; i++) {
      await ev(`setTime(${t}).then(() => new Promise((r) => requestAnimationFrame(() => r(1))))`);
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 96, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } }, s);
      const buf = Buffer.from(r.data, 'base64');
      if (!best || buf.length > best.length) best = buf;
      if (best.length >= last * 0.6) break;
      console.log('retake at', t);
    }
    last = best.length;
    fs.writeFileSync(file, best);
  };
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  if (only === 'sounds') {
    // The page's list of sound moments, for add-sound.mjs. No picture is taken.
    fs.writeFileSync(out, JSON.stringify({ total, sounds: await ev('window.SOUNDS') }, null, 1));
    console.log('wrote', out);
  } else if (only) {
    for (const t of only.split(',')) { const f = out.replace(/\.mp4$/, '') + '-' + t + '.jpg'; await shot(+t, f); console.log('wrote', f); }
  } else {
    const n = Math.round(total * fps);
    for (let i = 0; i < n; i++) { await shot(i / fps, path.join(tmp, String(i).padStart(5, '0') + '.jpg')); if (i % 100 === 0) console.log('frame', i, 'of', n); }
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(tmp, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
    console.log(r.status === 0 ? `wrote ${out}, ${total.toFixed(1)} s, ${n} frames` : 'ffmpeg failed');
  }
} finally { ws.close(); edge.kill(); fs.rmSync(tmp, { recursive: true, force: true }); }
