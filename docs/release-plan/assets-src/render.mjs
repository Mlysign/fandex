// Render local HTML files to PNG at an exact size with headless Edge over CDP.
// Usage, from docs/release-plan: node assets-src/render.mjs <out.png> <width> <height> <file.html> [more groups of four]
// Sizes: feature graphic 1024 500, store images 1080 1920, stills 1600 900, onboarding 1084 940,
// tablet store images (tablet/) 1080 1920 for t7 and 1440 2560 for t10.
// Look at what it wrote: on 6 Dec one 1440 x 2560 image came out as the caption tiled over the whole
// picture. Its file was a quarter the size of its twin in the other language, and a second run was fine.
// The phone captures in cap/ were taken at 412 x 892, scale 2.5, mobile user agent, from the live
// site (calendar) and the local stack signed in as the second test account (the rest).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9335;
const args = process.argv.slice(2);
const jobs = [];
for (let i = 0; i + 3 < args.length; i += 4) jobs.push({ out: args[i], w: +args[i + 1], h: +args[i + 2], html: args[i + 3] });

const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-render-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--hide-scrollbars', '--force-color-profile=srgb', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function version() {
  for (let i = 0; i < 60; i++) {
    try { return await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(250); }
  }
  throw new Error('edge did not start');
}

const v = await version();
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  else events.push(m);
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

try {
  for (const j of jobs) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Emulation.setDeviceMetricsOverride', { width: j.w, height: j.h, deviceScaleFactor: 1, mobile: false }, sessionId);
    await send('Page.enable', {}, sessionId);
    const url = 'file:///' + path.resolve(j.html).replace(/\\/g, '/');
    await send('Page.navigate', { url }, sessionId);
    await sleep(1500);
    // wait for fonts and images
    await send('Runtime.evaluate', { expression: 'Promise.all([document.fonts.ready, ...[...document.images].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))]).then(()=>1)', awaitPromise: true }, sessionId);
    await sleep(300);
    const shot = await send('Page.captureScreenshot', { format: j.out.endsWith('.jpg') ? 'jpeg' : 'png', quality: j.out.endsWith('.jpg') ? 88 : undefined, clip: { x: 0, y: 0, width: j.w, height: j.h, scale: 1 }, captureBeyondViewport: false }, sessionId);
    fs.mkdirSync(path.dirname(path.resolve(j.out)), { recursive: true });
    fs.writeFileSync(j.out, Buffer.from(shot.data, 'base64'));
    const broken = await send('Runtime.evaluate', { expression: '[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src).join(",")', returnByValue: true }, sessionId);
    console.log('wrote', j.out, j.w + 'x' + j.h, broken.result.value ? 'BROKEN IMAGES: ' + broken.result.value : '');
    await send('Target.closeTarget', { targetId });
  }
} finally {
  ws.close();
  edge.kill();
}
