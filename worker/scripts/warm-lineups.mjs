// Builds the where-to-watch line-ups before the people arrive.
//
//   node worker/scripts/warm-lineups.mjs              every country the app offers
//   node worker/scripts/warm-lineups.mjs --only DE,US  just these
//   node worker/scripts/warm-lineups.mjs --api http://localhost:8787
//
// GET /v1/catalog/platforms?region=XX answers from a copy kept for a day
// (catalog/read.ts). Whoever asks first for a country pays for building it,
// about 40,000 rows read, and on launch day that would be the first visitor
// from each country, in the busiest hour. Run this on launch morning instead
// (after 01:00 UTC, so the reads count against a fresh day and the copies last
// through the day). The Worker allows 40 builds a day and 30 a minute from one
// address, so this asks one country every three seconds.
//
// It prints each answer's size: a kept copy is one value, and D1 holds at most
// 2 MB in one. A country near that needs the answer split before launch.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const api = (flag('--api') || 'https://api.fandex.org').replace(/\/$/, '');
const countriesFile = fileURLToPath(new URL('../../src/lib/countries.ts', import.meta.url));
const all = [...readFileSync(countriesFile, 'utf8').matchAll(/code:\s*["']([A-Z]{2})["']/g)].map((m) => m[1]);
const only = flag('--only')?.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean);
const countries = only ?? all;
if (!countries.length) { console.error('No countries found in src/lib/countries.ts'); process.exit(2); }

const LIMIT_BYTES = 2_000_000;
let failed = 0;
for (const [i, region] of countries.entries()) {
  if (i) await new Promise((r) => setTimeout(r, 3000));
  const started = Date.now();
  try {
    const res = await fetch(`${api}/v1/catalog/platforms?region=${region}`, { headers: { 'User-Agent': 'fandex-warm-lineups' } });
    const bytes = (await res.arrayBuffer()).byteLength;
    const near = bytes > LIMIT_BYTES * 0.8 ? '  <-- near the 2 MB limit of one kept value' : '';
    console.log(`${region}  ${res.status}  ${String(bytes).padStart(8)} bytes  ${Date.now() - started} ms${near}`);
    if (!res.ok) failed++;
  } catch (e) {
    failed++;
    console.log(`${region}  failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
console.log(failed ? `\n${failed} of ${countries.length} did not answer. A 503 is the day's build cap or the limiter: wait a minute and run it again with --only.` : `\nAll ${countries.length} line-ups are built and kept for a day.`);
process.exit(failed ? 1 : 0);
