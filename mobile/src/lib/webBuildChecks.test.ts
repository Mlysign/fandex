// The website build's checks (mobile/web/buildChecks.mjs): the CSP's script
// hashes, the shrink check against the last full build, which facet pages are
// indexed, the sitemap, and which commit the nightly run publishes.

import { describe, expect, it } from 'vitest';
import { baselineOf, contentSecurityPolicy, FACET_INDEX_MIN, facetIndexed, inlineScripts, pickCommit, publicIds, retrying, scriptHash, shrinkProblems, sitemapXml } from '../../web/buildChecks.mjs';

describe('the CSP', () => {
  it('hashes a script the way a browser does: sha256 of the exact text, base64', () => {
    const js = '(function(){window.__fxpv=location.pathname})();';
    // From `printf %s "$js" | openssl dgst -sha256 -binary | base64`.
    expect(scriptHash(js)).toBe("'sha256-xX1GY5H+TOFN2DHjMxIGqKUS7LSzt3EORynMqRg9CG0='");
    // One character more is another hash: a changed script is a violation, not a pass.
    expect(scriptHash(`${js} `)).not.toBe(scriptHash(js));
  });

  it('finds the scripts a browser runs and skips files and data blocks', () => {
    const html = '<head><script type="application/ld+json">{"@type":"Movie"}</script><script src="/app-boot.js"></script></head>'
      + '<body><script>a()</script><script type="text/javascript">b()</script><script defer src="/x.js"></script></body>';
    expect(inlineScripts(html)).toEqual(['a()', 'b()']);
  });

  it('lists each hash once, and forbids framing now that the whole policy is enforced (2026-10-24)', () => {
    const policy = contentSecurityPolicy(["'sha256-b'", "'sha256-a'", "'sha256-b'"]);
    expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval' 'sha256-a' 'sha256-b';");
    expect(policy).toContain('frame-src https://www.youtube.com');
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });
});

describe('the shrink check', () => {
  const last = { itemPages: 4561, facetPages: 4869, withRails: 4526, facetKinds: { tag: 2554, person: 1487, studio: 828 }, limited: false };

  it('passes a build like the last one, and one with no build before it', () => {
    expect(shrinkProblems(baselineOf(last), { facetPages: 4800, withRails: 4500, facetKinds: { tag: 2500, person: 1480, studio: 820 } })).toEqual([]);
    expect(shrinkProblems(baselineOf(null), { facetPages: 10, withRails: 0, facetKinds: { tag: 10 } })).toEqual([]);
  });

  it('refuses facet pages or rails below 90% of the last full build', () => {
    const problems = shrinkProblems(baselineOf(last), { facetPages: 4000, withRails: 2000, facetKinds: { tag: 2000, person: 1300, studio: 700 } });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('4000 facet pages, down from 4869');
    expect(problems[1]).toContain('2000 item pages with related rails, down from 4526');
  });

  it('refuses a kind of facet page that vanished, even when the total held', () => {
    expect(shrinkProblems(baselineOf(last), { facetPages: 4869, withRails: 4526, facetKinds: { tag: 3382, person: 1487 } }))
      .toEqual(['no studio pages, where the last full build had 828']);
  });

  it('refuses no facet pages at all, with or without a last build', () => {
    expect(shrinkProblems(null, { facetPages: 0, withRails: 0, facetKinds: {} })).toHaveLength(1);
  });

  it('holds a full build to the last FULL build, across a --limit try-out', () => {
    const tryout = { itemPages: 40, facetPages: 40, withRails: 30, limited: true, baseline: baselineOf(last) };
    expect(baselineOf(tryout)?.facetPages).toBe(4869);
    // A build.json from before these counts existed compares nothing it does not hold.
    expect(shrinkProblems(baselineOf({ itemPages: 4561, limited: false }), { facetPages: 5, withRails: 0, facetKinds: { tag: 5 } })).toEqual([]);
  });
});

describe('the nightly commit', () => {
  const main = ['c3', 'c2', 'c1'];
  const run = (headSha: string, conclusion: string, status = 'completed') => ({ headSha, conclusion, status });

  it('builds the newest commit when its CI passed', () => {
    expect(pickCommit(main, [run('c3', 'success'), run('c2', 'success')])).toEqual({ sha: 'c3' });
  });

  it('falls back to the newest green commit when the head is red, pending or unrun', () => {
    for (const runs of [[run('c3', 'failure'), run('c2', 'success')], [run('c3', '', 'in_progress'), run('c2', 'success')], [run('c2', 'success')]]) {
      const picked = pickCommit(main, runs);
      expect(picked.sha).toBe('c2');
      expect(picked.warning).toBeTruthy();
    }
  });

  it('goes by main\'s order, not by when a run happened', () => {
    // A re-run of an old commit is listed first; the newer green commit still wins.
    expect(pickCommit(main, [run('c3', 'failure'), run('c1', 'success'), run('c2', 'success')]).sha).toBe('c2');
  });

  it('builds the head with a warning when GitHub cannot be asked', () => {
    const picked = pickCommit(main, null);
    expect(picked.sha).toBe('c3');
    expect(picked.warning).toContain('could not be read');
  });

  it('refuses when GitHub answered and nothing recent passed', () => {
    const picked = pickCommit(main, [run('c3', 'failure'), run('c2', 'cancelled')]);
    expect(picked.sha).toBeNull();
    expect(picked.error).toBeTruthy();
  });
});

describe('the nightly git fetch', () => {
  it('stops at the first try that works and waits only between tries', () => {
    const results = [false, false, true, true];
    const waits: number[] = [];
    const retries: number[] = [];
    let calls = 0;
    const ok = retrying(() => results[calls++], { tries: 5, waitMs: 60_000, sleep: (ms: number) => waits.push(ms), onRetry: (n: number) => retries.push(n) });
    expect(ok).toBe(true);
    expect(calls).toBe(3);
    expect(waits).toEqual([60_000, 60_000]);
    expect(retries).toEqual([1, 2]);
  });

  it('gives up after the last try, with no wait after it', () => {
    const waits: number[] = [];
    let calls = 0;
    expect(retrying(() => { calls++; return false; }, { tries: 3, waitMs: 10, sleep: (ms: number) => waits.push(ms) })).toBe(false);
    expect(calls).toBe(3);
    expect(waits).toEqual([10, 10]);
  });
});

describe('what a search engine is offered', () => {
  it('indexes a facet page from FACET_INDEX_MIN titles, and not one below', () => {
    expect(FACET_INDEX_MIN).toBe(10);
    expect(facetIndexed(3)).toBe(false);
    expect(facetIndexed(9)).toBe(false);
    expect(facetIndexed(10)).toBe(true);
    expect(facetIndexed(2753)).toBe(true);
  });

  it('writes lastmod only for a page that has a date, and escapes the address', () => {
    const xml = sitemapXml([{ loc: 'https://fandex.org/', lastmod: '2026-11-06' }, { loc: 'https://fandex.org/tag/r&b' }]);
    expect(xml).toContain('<url><loc>https://fandex.org/</loc><lastmod>2026-11-06</lastmod></url>');
    expect(xml).toContain('<url><loc>https://fandex.org/tag/r&amp;b</loc></url>');
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  });
});

describe('publicIds', () => {
  const tmdb = 'a'.repeat(32);
  const trakt = 'b'.repeat(64);
  // The shape Expo's minifier gave lib/config.ts on 2026-12-22, between two other modules.
  const bundle = (config: string) =>
    `__d(function(){var z="${'c'.repeat(32)}"},1,[]);__d(function(g,r,i,a,m,e,d){Object.defineProperty(e,"API_URL",{}),Object.defineProperty(e,"TMDB_API_KEY",{enumerable:!0,get:function(){return o}});${config}},2,[]);__d(function(){var y="${'9'.repeat(18)}"},3,[]);`;

  it('reads every id out of the config module', () => {
    expect(publicIds(bundle(`var o="${tmdb}",c="https://example.org/give".trim();const f="${trakt}";const b="12-ab3.apps.googleusercontent.com",l="123456789012345678"`))).toEqual({
      EXPO_PUBLIC_TMDB_API_KEY: tmdb,
      EXPO_PUBLIC_TRAKT_CLIENT_ID: trakt,
      EXPO_PUBLIC_GOOGLE_CLIENT_ID: '12-ab3.apps.googleusercontent.com',
      EXPO_PUBLIC_DISCORD_CLIENT_ID: '123456789012345678',
      EXPO_PUBLIC_SUPPORT_URL: 'https://example.org/give',
    });
  });

  it('leaves out an id the build did not have, and never takes one from another module', () => {
    expect(publicIds(bundle(`var o="",c="".trim();const f="${trakt}";const b="",l=""`))).toEqual({ EXPO_PUBLIC_TRAKT_CLIENT_ID: trakt });
  });

  it('answers nothing for a bundle without the module', () => {
    expect(publicIds(`var o="${tmdb}"`)).toEqual({});
  });
});
