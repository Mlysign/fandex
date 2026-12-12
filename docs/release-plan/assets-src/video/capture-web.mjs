// Drive headless Edge at phone size and record what it draws. Usage: node cap.mjs <scenario.mjs> <port>
// The scenario exports default async (api) => {}. Frames from a recording go to a folder with a concat list for ffmpeg.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const [scenario, PORT = '9341'] = process.argv.slice(2);
const here = path.dirname(path.resolve(scenario));
const prof = path.join(here, 'edge-profile-' + PORT);
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${prof}`, '--hide-scrollbars', '--force-color-profile=srgb', '--lang=en-US', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let v; for (let i = 0; i < 80 && !v; i++) { try { v = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(); } catch { await sleep(250); } }
const ws = new WebSocket(v.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); let onFrame = null;
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
  else if (m.method === 'Page.screencastFrame' && onFrame) onFrame(m.params, m.sessionId);
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
const W = 412, H = 892;
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true }, s);
  await send('Emulation.setTouchEmulationEnabled', { enabled: true }, s);
  await send('Emulation.setLocaleOverride', { locale: 'en-US' }, s).catch(() => {});
  await send('Network.enable', {}, s);
  await send('Network.setExtraHTTPHeaders', { headers: { 'Accept-Language': 'en-US,en;q=0.9' } }, s);
  await send('Page.enable', {}, s);
  const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception?.description ?? '')); return r.result.value; };
  let rec = null;
  const api = {
    sleep, ev,
    nav: async (url, ms = 4000) => { await send('Page.navigate', { url }, s); await sleep(ms); },
    shot: async (file) => { const r = await send('Page.captureScreenshot', { format: 'png' }, s); fs.writeFileSync(path.join(here, file), Buffer.from(r.data, 'base64')); },
    // A tap, with a ring drawn on the page so the recording shows where it landed.
    tap: async (x, y, ring = true) => {
      if (ring) await ev(`(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;border:2px solid rgba(237,231,220,.9);background:rgba(237,231,220,.2);z-index:99999;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out;transform:scale(.6);opacity:1'; document.body.appendChild(d); requestAnimationFrame(() => { d.style.transform = 'scale(1.3)'; d.style.opacity = '0'; }); setTimeout(() => d.remove(), 600); })()`);
      await sleep(120);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }, s);
      await sleep(60);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, s);
    },
    // A finger drag: dy < 0 moves the page up (scrolls down).
    scroll: async (x, y, dy, speed = 700) => { await send('Input.synthesizeScrollGesture', { x, y, yDistance: dy, speed, gestureSourceType: 'touch' }, s); },
    rect: (sel) => ev(`(() => { const e = ${sel}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`),
    startRec: async (dir) => {
      const out = path.join(here, dir); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
      rec = { out, frames: [] };
      onFrame = (p, sid) => { const f = String(rec.frames.length).padStart(5, '0') + '.jpg'; fs.writeFileSync(path.join(rec.out, f), Buffer.from(p.data, 'base64')); rec.frames.push({ f, t: p.metadata.timestamp }); send('Page.screencastFrameAck', { sessionId: p.sessionId }, sid).catch(() => {}); };
      await send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 }, s);
    },
    stopRec: async () => {
      await send('Page.stopScreencast', {}, s); await sleep(300); onFrame = null;
      const fr = rec.frames; let list = '';
      for (let i = 0; i < fr.length; i++) { const d = i + 1 < fr.length ? Math.max(0.01, fr[i + 1].t - fr[i].t) : 1.2; list += `file '${fr[i].f}'\nduration ${d.toFixed(3)}\n`; }
      list += `file '${fr[fr.length - 1].f}'\n`;
      fs.writeFileSync(path.join(rec.out, 'list.txt'), list);
      console.log('recorded', fr.length, 'frames,', (fr[fr.length - 1].t - fr[0].t).toFixed(1), 's ->', rec.out);
    },
  };
  await (await import(pathToFileURL(path.resolve(scenario)).href)).default(api);
} finally { ws.close(); edge.kill(); }
