import { beforeEach, describe, expect, it } from 'vitest';
import { forgetHuman, HUMAN_EVENTS, whenHuman } from './humanGate';

// A page view waits for a person: scrapers that run a real browser never touch the page.

function fakeWindow() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    addEventListener: (n: string, f: () => void) => { (listeners.get(n) ?? listeners.set(n, new Set()).get(n)!).add(f); },
    removeEventListener: (n: string, f: () => void) => { listeners.get(n)?.delete(f); },
    fire: (n: string) => { for (const f of [...(listeners.get(n) ?? [])]) f(); },
    count: () => [...listeners.values()].reduce((a, s) => a + s.size, 0),
  };
}

describe('whenHuman', () => {
  beforeEach(forgetHuman);

  it('sends nothing on load, then everything waiting on the first touch, and listens no longer', () => {
    const w = fakeWindow();
    const sent: string[] = [];
    whenHuman(() => sent.push('/movie/alien'), w as never);
    whenHuman(() => sent.push('/discover'), w as never);
    expect(sent).toEqual([]);
    expect(w.count()).toBe(HUMAN_EVENTS.length);
    w.fire('touchstart');
    expect(sent).toEqual(['/movie/alien', '/discover']);
    expect(w.count()).toBe(0);
    w.fire('keydown');
    expect(sent).toHaveLength(2);
  });

  it('sends at once after a person has shown up', () => {
    const w = fakeWindow();
    const sent: string[] = [];
    whenHuman(() => sent.push('/'), w as never);
    w.fire('pointermove');
    whenHuman(() => sent.push('/calendar'), w as never);
    expect(sent).toEqual(['/', '/calendar']);
  });

  it('does not count a page that is only loaded and scrolled by script', () => {
    const w = fakeWindow();
    const sent: string[] = [];
    whenHuman(() => sent.push('/person/keanu-reeves'), w as never);
    w.fire('scroll');
    w.fire('load');
    expect(sent).toEqual([]);
  });
});
