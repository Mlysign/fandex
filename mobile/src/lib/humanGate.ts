// The website's page views wait for a person. Pure, so it has tests; used by
// lib/pageview.ts.
//
// A view is sent only once a person has touched, clicked, typed, moved the
// mouse or turned the wheel on the page (since 2026-12-06). Scrapers that run a
// real browser load pages and do none of those; before this rule they were most
// of the count. Views before that first sign wait for it. The static pages'
// beacon (/pv.js, mobile/web/build.mjs) has the same rule.
export const HUMAN_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
let human = false;
let waiting: (() => void)[] = [];

/** Run `send` now if a person has shown up, else on their first touch, click, key, mouse move or wheel. */
export function whenHuman(send: () => void, target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): void {
  if (human) { send(); return; }
  if (!waiting.length) {
    const go = () => {
      human = true;
      for (const n of HUMAN_EVENTS) target.removeEventListener(n, go, true);
      const queued = waiting;
      waiting = [];
      for (const f of queued) f();
    };
    for (const n of HUMAN_EVENTS) target.addEventListener(n, go, { capture: true, passive: true });
  }
  waiting.push(send);
}

/** For tests: a page nobody has touched yet. */
export function forgetHuman(): void {
  human = false;
  waiting = [];
}
