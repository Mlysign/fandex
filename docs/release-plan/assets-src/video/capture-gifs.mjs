// The two recordings: the live calendar signed out, and Dune: Part Three's Why sheet as the second test account.
const which = process.env.WHICH || 'both';
export default async (a) => {
  const ring = (x, y) => a.ev(`(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;border:2px solid rgba(237,231,220,.9);background:rgba(237,231,220,.2);z-index:99999;pointer-events:none;transition:transform .45s ease-out,opacity .45s ease-out;transform:scale(.6);opacity:1'; document.body.appendChild(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.style.transform = 'scale(1.3)'; d.style.opacity = '0'; })); setTimeout(() => d.remove(), 700); })()`);
  // A press through the element's own click, which is what a react-native-web Pressable listens to.
  const click = async (sel) => { const r = await a.rect(sel); if (!r) throw new Error('not found: ' + sel); await ring(r.x, r.y); await a.sleep(180); await a.ev(`${sel}.click()`); };
  const label = (re) => `[...document.querySelectorAll('[aria-label]')].find((e) => ${re}.test(e.getAttribute('aria-label')))`;
  const scrollers = `[...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY))`;
  // Scroll the nth scrollable area by dy over ms, eased.
  const glide = (n, dy, ms) => a.ev(`new Promise((done) => { const e = ${scrollers}.at(${n}); const from = e.scrollTop, t0 = performance.now(); const step = (now) => { let x = Math.min(1, (now - t0) / ${ms}); x = x * x * (3 - 2 * x); e.scrollTop = from + ${dy} * x; x < 1 ? requestAnimationFrame(step) : done(1); }; requestAnimationFrame(step); })`);
  if (which !== 'why') {
    await a.nav('https://fandex.org/calendar', 25000);
    await a.startRec('rec-cal');
    await a.sleep(1300);
    await click(label('/December 15,/'));
    await a.sleep(2600);
    await a.shot('cal-day.png');
    await click(label('/Avengers/'));
    await a.sleep(2400);
    await a.shot('cal-day2.png');
    await click(label('/^Next month$/'));
    await a.sleep(2600);
    await a.shot('cal-day3.png');
    await a.stopRec();
  }
  if (which !== 'cal') {
    await a.nav('http://localhost:8081/movie/dune-part-three', 15000);
    await a.startRec('rec-why');
    await a.sleep(1600);
    await click(`document.querySelector('[aria-label*="Show why"]')`);
    await a.sleep(2800);
    await a.shot('why-1.png');
    await glide(-1, 352, 2600);
    await a.sleep(1600);
    await a.shot('why-2.png');
    await a.stopRec();
  }
};
