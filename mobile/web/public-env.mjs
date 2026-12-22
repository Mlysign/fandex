// Writes mobile/.env on a machine that has none (the GitHub workflow,
// .github/workflows/site.yml), so a publish from there needs one secret, the
// Cloudflare token, and not a second copy of every id.
//
//   node mobile/web/public-env.mjs
//
// The ids are public: each one is in the bundle fandex.org already serves, and
// that is where they are read from. An environment variable of the same name
// wins, which is how a changed id gets in: set it as a repository secret (or
// publish once from the PC), and the site carries it from then on.
//
// A required id that is found nowhere stops the run. Going on without it would
// publish a site that has quietly lost a sign-in button. Values are never printed.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicIds } from './buildChecks.mjs';

const SITE = 'https://fandex.org';
const REQUIRED = ['EXPO_PUBLIC_TMDB_API_KEY', 'EXPO_PUBLIC_TRAKT_CLIENT_ID', 'EXPO_PUBLIC_GOOGLE_CLIENT_ID', 'EXPO_PUBLIC_DISCORD_CLIENT_ID'];
const NAMES = [...REQUIRED, 'EXPO_PUBLIC_SUPPORT_URL'];
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');

if (fs.existsSync(file)) {
  console.log('mobile/.env is already there, left as it is');
  process.exit(0);
}

async function text(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

const given = Object.fromEntries(NAMES.map((n) => [n, process.env[n]?.trim()]).filter(([, v]) => v));
let live = {};
if (NAMES.some((n) => !given[n])) {
  const bundle = /\/_expo\/static\/js\/web\/index-[0-9a-f]+\.js/.exec(await text(`${SITE}/app-boot.js`))?.[0];
  if (!bundle) throw new Error(`${SITE}/app-boot.js names no app bundle`);
  live = publicIds(await text(SITE + bundle));
}
const ids = { ...live, ...given };
const missing = REQUIRED.filter((n) => !ids[n]);
if (missing.length) throw new Error(`Not in the environment and not in the live site's bundle: ${missing.join(', ')}. Set them as repository secrets.`);

fs.writeFileSync(file, NAMES.filter((n) => ids[n]).map((n) => `${n}=${ids[n]}\n`).join(''));
for (const n of NAMES) console.log(`  ${n}: ${given[n] ? 'from the environment' : live[n] ? 'from the live site' : 'not set'}`);
