// Build the website: everything fandex.org serves, as files.
//
//   node mobile/web/build.mjs                 the whole build
//   node mobile/web/build.mjs --skip-export   reuse the last app export (dist/app)
//   node mobile/web/build.mjs --limit=40      render only the first 40 titles (a try-out; never deploy it)
//   node mobile/web/build.mjs --accept-shrink build even with fewer facet pages or rails than the
//                                             last full build (when the drop is known to be right)
//
// To build AND publish, use publish.mjs. Do not run `wrangler deploy` on this
// folder by hand: it uploads whatever is there, a half-built site included.
//
// What it writes into mobile/web/dist/site:
//   the app            Expo's web export: index.html, the bundle, fonts
//   /{type}/{slug}     one static page per title in the pool, rendered from the
//                      app's own ItemPage component, with its search metadata
//   /legal/{en,de}/*   the legal pages, from src/lib/legal
//   index.html         the app, plus a placeholder a crawler can read
//   app-shell.html     the app with nothing else, for every app-only address
//   404.html, robots.txt, sitemap.xml, _headers
//
// Why files and not a Worker that renders: the free Worker has 10 ms of CPU a
// request and the item page costs 4 to 35 (docs/app-plan.md, "The website").
//
// ⚠️ A build that fails must leave nothing to deploy. Publishing replaces the
// whole site, so a build that lost half its pages would delete them from the
// web. Every step below throws instead of carrying on short, the page count is
// checked against the pool, the facet pages and rails against the last full
// build, and the output folder is only moved into place at the very end.

import { execSync } from 'node:child_process';
import { catalogFilePages } from './catalogFiles.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { baselineOf, contentSecurityPolicy, FACET_INDEX_MIN, facetIndexed, inlineScripts, scriptHash, shrinkProblems, sitemapXml } from './buildChecks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobile = path.join(here, '..');
const repo = path.join(mobile, '..');
const DIST = path.join(here, 'dist');
const APP = path.join(DIST, 'app');
const STAGE = path.join(DIST, 'site.next');
const OUT = path.join(DIST, 'site');
const CACHE = path.join(DIST, 'cache', 'items');

const API = (process.env.FANDEX_API ?? 'https://api.fandex.org').replace(/\/+$/, '');
const SITE = 'https://fandex.org';
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const limit = Number(args.find((a) => a.startsWith('--limit='))?.slice(8) ?? 0);

const TYPES = ['movie', 'show', 'game', 'book', 'boardgame'];
const SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;
const TITLE = 'Fandex: your index of every game, movie, show & book';
const DESCRIPTION = "One index for every game, movie, show and book. Fandex tracks your wishlist and learns your taste, so you know what's out next.";

const started = Date.now();
const step = (msg) => console.log(`[${((Date.now() - started) / 1000).toFixed(0).padStart(3)}s] ${msg}`);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Every inline script a page carries goes through this, so the CSP in _headers
// allows exactly the scripts the build wrote, by their hash (buildChecks.mjs).
const inlineHashes = new Set();
const inline = (js) => { inlineHashes.add(scriptHash(js)); return `<script>${js}</script>`; };

// ── 1. The app ───────────────────────────────────────────────────────────────

if (!flag('skip-export')) {
  step('exporting the app for the web');
  // The checkout is in OneDrive, which holds a file open while it uploads it. A
  // build started soon after the last one found `metadata.json` locked for
  // about half a minute, so the delete waits up to a minute before giving up.
  fs.rmSync(APP, { recursive: true, force: true, maxRetries: 20, retryDelay: 3000 });
  // --clear: Metro keeps transformed files between builds, and an EXPO_PUBLIC_*
  // value is inlined at transform time, so a value added to mobile/.env did not
  // reach the bundle (the Discord id, 2026-10-17: published, and no button).
  execSync('npx expo export --platform web --clear --output-dir web/dist/app', {
    cwd: mobile,
    stdio: ['ignore', 'ignore', 'inherit'],
    // "/" makes the app call /v1/* on its own origin (src/lib/config.ts). Set
    // here and not on a command line: Git Bash rewrites a lone "/" in an
    // environment variable into the path of its own install folder.
    env: { ...process.env, EXPO_PUBLIC_API_URL: '/' },
  });
}
// Expo's template writes React's prop name where the HTML attribute goes. A browser ignores the tag as written.
const shell = fs.readFileSync(path.join(APP, 'index.html'), 'utf8').replace('httpEquiv="X-UA-Compatible"', 'http-equiv="X-UA-Compatible"');
const bundle = shell.match(/<script src="(\/_expo\/static\/js\/web\/index-[0-9a-f]+\.js)" defer><\/script>/)?.[1];
if (!bundle) throw new Error('The export has no app bundle in its index.html');
const bundleText = fs.readFileSync(path.join(APP, bundle), 'utf8');
// Either address of the API in the bundle means the app's default won over "/".
if (['fandex-api.fandex-worker.workers.dev', 'api.fandex.org'].some((a) => bundleText.includes(a)) || /Program Files/.test(bundleText)) {
  throw new Error('The app bundle was not built for the website: it does not call /v1 on its own origin');
}
// The export's own page has no inline script today. If Expo adds one, the home
// page and the app shell carry it, and the CSP has to allow it.
for (const js of inlineScripts(shell)) inlineHashes.add(scriptHash(js));

// ── 2. The renderer ──────────────────────────────────────────────────────────

step('bundling the renderer');
const esbuild = await import(pathToFileURL(path.join(repo, 'worker', 'node_modules', 'esbuild', 'lib', 'main.js')).href);
await esbuild.build({
  // Aliases resolve from the working directory, so it has to be the package that holds react-native-web.
  absWorkingDir: mobile,
  entryPoints: [path.join(here, 'render.tsx')],
  outfile: path.join(DIST, 'render.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  conditions: ['workerd', 'worker', 'browser'],
  mainFields: ['browser', 'module', 'main'],
  // The same rules Expo's web build follows: a `.web.*` file wins over its plain sibling.
  resolveExtensions: ['.web.tsx', '.web.ts', '.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json'],
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false', 'process.env.EXPO_OS': '"web"' },
  alias: { 'react-native': 'react-native-web' },
  plugins: [{
    name: 'app-paths',
    setup(build) {
      // `~/x` is mobile/src/x and `@/x` is the site's src/x, as in metro.config.js.
      build.onResolve({ filter: /^~\// }, (a) => build.resolve(`./${a.path.slice(2)}`, { resolveDir: path.join(mobile, 'src'), kind: a.kind }));
      build.onResolve({ filter: /^@\// }, (a) => build.resolve(`./${a.path.slice(2)}`, { resolveDir: path.join(repo, 'src'), kind: a.kind }));
    },
  }],
  logLevel: 'warning',
});
// The home page's trending films and shows are asked of TMDB by the app's own
// code (lib/tmdb.ts), which reads the public key when the renderer is loaded.
process.env.EXPO_PUBLIC_TMDB_API_KEY ??= fs.readFileSync(path.join(mobile, '.env'), 'utf8').match(/^EXPO_PUBLIC_TMDB_API_KEY=(.+)$/m)?.[1]?.trim();
const {
  renderItem, itemHead, legalDocuments, ITEM_PAGE_CSS, STATIC_GRID_CSS, renderFacet, facetHead, facetPages, relatedPicker, tagCrumbs, popularPeople, popularPeopleByType,renderCalendarMonth, calendarHead,
  renderLaunchPage, LAUNCH_HEAD, LAUNCH_PAGES, LAUNCHED, PLAY_STORE_URL, hasPlayStore, homePageData, renderHome, HOME_REGION,
} = await import(`${pathToFileURL(path.join(DIST, 'render.mjs')).href}?t=${started}`);

// ── 3. The data ──────────────────────────────────────────────────────────────

// The zone refuses an address that sends more than 100 requests in 10 seconds
// (a Cloudflare rate-limit rule since 2026-11-29, against floods), and this
// build asked eight at a time as fast as they came back: the first publish
// after the rule died on a 429. So every request takes a slot, eight a second,
// which is 80 in any ten seconds. A full rebuild of 4,600 titles then takes
// about ten minutes; a nightly one fetches only what changed.
const PACE_MS = 125;
let nextSlot = 0;
async function slot() {
  const now = Date.now();
  const at = Math.max(now, nextSlot);
  nextSlot = at + PACE_MS;
  if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

async function getJson(url, tries = 5) {
  for (let attempt = 1; ; attempt++) {
    let refused = false;
    try {
      await slot();
      // The name the API counts the build's rows under (worker/src/load.ts, BUILD_AGENT).
      const res = await fetch(url, { headers: { 'User-Agent': 'fandex-build' } });
      if (res.status === 404) return null;
      refused = res.status === 429;
      if (!res.ok) throw new Error(`${res.status} from ${url}`);
      return await res.json();
    } catch (e) {
      if (attempt >= tries) throw e;
      // A 429 is the rule's ten-second block: wait it out, and hold every other request back with it.
      const wait = refused ? 11_000 : 500 * 2 ** attempt;
      if (refused) nextSlot = Math.max(nextSlot, Date.now() + wait);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

step(`reading the pool from ${API}`);
const taxonomy = await getJson(`${API}/v1/taxonomy`);
if (!taxonomy) throw new Error('No taxonomy');
/** @type {{ updatedAt: number, vector: any, facets: any[] }[]} */
const pool = [];
/** Every page of the delta as the Worker sent it, for the catalog files written in step 4. */
const deltaPages = [];
let poolCount = null;
/** The merge rule the Worker answers under. A cached title fetched under another one is fetched again. */
let deriveVersion;
for (let cursor = { since: 0, after: '' }; ;) {
  const page = await getJson(`${API}/v1/catalog/delta?since=${cursor.since}&after=${encodeURIComponent(cursor.after)}&limit=200&count=1`);
  if (!page) throw new Error('The catalog delta answered 404');
  poolCount ??= page.poolCount;
  deriveVersion ??= page.deriveVersion;
  for (const it of page.items) pool.push({ updatedAt: it.updatedAt, vector: it.vector, facets: it.facets ?? [] });
  if (page.items.length) deltaPages.push({ items: page.items, next: page.next });
  if (page.done) break;
  cursor = page.next;
}
if (!pool.length) throw new Error('The pool came back empty');
// Receiving a row twice is how the delta stays safe (worker/src/catalog/read.ts). Keep the newest.
const byId = new Map();
for (const p of pool) if ((byId.get(p.vector.id)?.updatedAt ?? -1) <= p.updatedAt) byId.set(p.vector.id, p);
// The score's baseline (worker/src/baseline.ts, 2026-10-26): ordinary titles
// that only a random draw put in the pool. They are in the catalog files, which
// is how a device scores against them, and nowhere else on the site: no page
// of their own (the free plan allows 20,000 files and the site was 10,230), and
// not on the rails or the facet pages, whose cards link to pages. A drawn title
// that was in the pool already keeps its page. An API without the route
// answers 404, and then no title is held back.
const drawn = await getJson(`${API}/v1/catalog/baseline`);
const drawnOnly = new Set((drawn?.items ?? []).filter((r) => r[2] === 1).map((r) => r[0]));
const shown = [...byId.values()].filter((p) => !drawnOnly.has(p.vector.id));
let wanted = shown.filter((p) => TYPES.includes(p.vector.type) && p.vector.slug && SLUG.test(p.vector.slug));
const unaddressed = shown.length - wanted.length;
if (limit) wanted = wanted.slice(0, limit);
step(`${byId.size} titles in the pool, ${drawnOnly.size} of them only the score's baseline (no page), ${unaddressed} without an address`);

// One request per title, eight at a time. A title is asked for again only when
// its `updatedAt` moved, so a second build the same day asks for almost nothing.
// ⚠️ Or when the Worker's merge rule changed: that changes what an item read
// answers and moves no `updatedAt`. Without the second check the site kept
// 4,561 pages on the old release-date rule after the API had the new one.
fs.mkdirSync(CACHE, { recursive: true });
const details = new Map();
let fetched = 0;
let gone = 0;
async function detail(p) {
  const file = path.join(CACHE, `${p.vector.id}.json`);
  try {
    const cached = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (cached.updatedAt === p.updatedAt && cached.deriveVersion === deriveVersion) return cached;
  } catch { /* not cached, or half written */ }
  const item = await getJson(`${API}/v1/items/${p.vector.id}`);
  // Removed between the two reads. The only way a title may be missing from a build.
  if (!item) { gone++; return null; }
  fetched++;
  fs.writeFileSync(file, JSON.stringify(item));
  return item;
}
{
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < wanted.length) {
      const p = wanted[next++];
      const item = await detail(p);
      if (item) details.set(p.vector.id, item);
    }
  }));
}
step(`${details.size} titles loaded (${fetched} fetched, ${details.size - fetched} from the last build, ${gone} gone)`);

// What each title does for you and how much time it takes: one list for all of
// them, because a judgment moves no title's `updatedAt` and so no kept page.
{
  const list = await getJson(`${API}/v1/catalog/mood-pace`);
  const of = new Map((list?.groups ?? []).flatMap(([pace, moods, ids]) => ids.map((id) => [id, { pace: pace || null, moods: moods || null }])));
  for (const [id, item] of details) item.moodPace = of.get(id) ?? null;
}

// ── 4. The pages ─────────────────────────────────────────────────────────────

fs.rmSync(STAGE, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
fs.cpSync(APP, STAGE, { recursive: true });
fs.rmSync(path.join(STAGE, 'metadata.json'), { force: true });
// The site's own icons, the ones the old site served. In public/ since the old site's src/app went (2026-10-23).
fs.copyFileSync(path.join(repo, 'public', 'favicon.ico'), path.join(STAGE, 'favicon.ico'));
fs.copyFileSync(path.join(repo, 'public', 'icon.svg'), path.join(STAGE, 'icon.svg'));
fs.copyFileSync(path.join(repo, 'public', 'icon-192.png'), path.join(STAGE, 'icon-192.png'));
// How the match works, as one picture: the admin Score page shows it, and a public page may later (2026-10-25).
fs.copyFileSync(path.join(repo, 'public', 'score-how-it-works.svg'), path.join(STAGE, 'score-how-it-works.svg'));
// The pictures a pasted link shows, written by scripts/gen-og-images.mjs and committed.
fs.mkdirSync(path.join(STAGE, 'og'), { recursive: true });
for (const f of ['home.png', 'default.png']) fs.copyFileSync(path.join(repo, 'public', 'og', f), path.join(STAGE, 'og', f));
// /press's downloads (mobile/src/components/LaunchPages.tsx, PRESS_FILES), under names that say what they are.
fs.mkdirSync(path.join(STAGE, 'press-kit'), { recursive: true });
for (const [from, to] of [
  ['icon.svg', 'fandex-icon.svg'], ['icon-512.png', 'fandex-icon-512.png'], ['icon-192.png', 'fandex-icon-192.png'],
  ['icon-maskable-512.png', 'fandex-icon-maskable-512.png'], ['og/home.png', 'fandex-card-1200x630.png'],
]) fs.copyFileSync(path.join(repo, 'public', from), path.join(STAGE, 'press-kit', to));
// /press's screenshots: every picture in public/press/screenshots, by name. None there, no section.
const SHOTS_DIR = path.join(repo, 'public', 'press', 'screenshots');
const screenshots = (fs.existsSync(SHOTS_DIR) ? fs.readdirSync(SHOTS_DIR) : [])
  .filter((f) => /^[\w.-]+\.(png|jpe?g|webp)$/i.test(f)).sort();
if (screenshots.length) {
  fs.mkdirSync(path.join(STAGE, 'press-kit', 'screenshots'), { recursive: true });
  for (const f of screenshots) fs.copyFileSync(path.join(SHOTS_DIR, f), path.join(STAGE, 'press-kit', 'screenshots', f));
}

// Android's proof that fandex.org and the Play app belong together (App Links). With it, a
// verified install opens https://fandex.org/auth/trakt itself instead of the browser
// (app.json's intentFilters, docs/app.md). The fingerprints are Play's app signing certificates
// (docs/play-store.md): an install names one of them, depending on its Android version. A
// sideloaded debug build is not named and so never verifies: its Trakt return goes through the
// page's hand-on to fandex://.
fs.mkdirSync(path.join(STAGE, '.well-known'), { recursive: true });
fs.writeFileSync(path.join(STAGE, '.well-known', 'assetlinks.json'), JSON.stringify([{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: {
    namespace: 'android_app',
    package_name: 'org.fandex.app',
    sha256_cert_fingerprints: [
      '9A:09:CB:08:42:1C:F2:56:BA:70:A4:87:29:B6:5E:05:B1:4B:D1:62:CE:F8:EF:12:DE:D2:28:AA:06:DD:62:E6', // in use
      '32:B8:69:AE:B4:CA:FA:BB:05:BD:9F:AB:DC:B9:52:0E:47:7F:D5:D5:DC:1F:C8:C1:30:54:09:A9:8A:63:13:D2', // in use, post-quantum: what Android 17 names
      '15:23:5E:A5:E0:40:18:35:C1:C5:9B:12:56:3D:86:4C:20:45:86:CB:A8:06:2E:BC:77:2E:29:27:CC:8C:7A:94', // the first key, of 2026-12-06
    ],
  },
}], null, 2) + '\n');

// The app loads its fonts in JavaScript. A static page has to name them itself,
// under the family names the app's styles use (src/theme.ts).
const FAMILIES = ['DMSerifDisplay_400Regular', 'SpaceGrotesk_400Regular', 'SpaceGrotesk_600SemiBold', 'SpaceMono_400Regular'];
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const assetFiles = walk(path.join(STAGE, 'assets'));
const fontCss = FAMILIES.map((family) => {
  const file = assetFiles.find((f) => path.basename(f).startsWith(`${family}.`) && f.endsWith('.ttf'));
  if (!file) throw new Error(`The export has no font file for ${family}`);
  // Encoded, because the folder is "@expo-google-fonts" and Cloudflare answers
  // a raw "@" in a path with a redirect to "%40": one more round trip per font.
  const url = `/${path.relative(STAGE, file).split(path.sep).map(encodeURIComponent).join('/')}`;
  return `@font-face{font-family:"${family}";src:url("${url}") format("truetype");font-display:swap}`;
}).join('');

const C = { surface: '#100E0C', elevated: '#181512', border: 'rgba(237,231,220,0.09)', text: '#EDE7DC', secondary: '#9A8F80', muted: '#6F665A', accent: '#C8A24B' };
const SERIF = '"DMSerifDisplay_400Regular",Georgia,serif';
const SANS = '"SpaceGrotesk_400Regular",system-ui,sans-serif';
const MONO = '"SpaceMono_400Regular",ui-monospace,monospace';

// The app's own page frame (the export's index.html says the same): a full-height
// body that does not scroll, because the screens scroll inside themselves.
const FRAME_CSS = `html,body{height:100%;margin:0;background:${C.surface}}body{overflow:hidden}#root{display:flex;height:100%;flex:1}`
  // The static copy lies over the app's empty root until the app removes it (src/lib/prerender.ts).
  + `#prerender{position:fixed;top:0;right:0;bottom:0;left:0;z-index:1;display:flex;background:${C.surface}}`
  // The static page carries both navigation bars and shows the one for its width. The app picks in JavaScript.
  + `@media (min-width:768px){[data-nav="bottom"]{display:none!important}}@media (max-width:767px){[data-nav="top"]{display:none!important}}`;

const LEGAL = {
  en: [['privacy', 'Privacy'], ['terms', 'Terms'], ['support', 'Contact'], ['imprint', 'Imprint']],
  de: [['privacy', 'Datenschutz'], ['terms', 'AGB'], ['support', 'Kontakt'], ['imprint', 'Impressum']],
};
// The launch pages (/app, /press, …) join this row only once LAUNCHED is true (mobile/src/lib/launch.ts).
const launchNav = LAUNCHED ? LAUNCH_PAGES.map((p) => `<a href="${esc(p.path)}">${esc(p.label)}</a>`).join('') : '';
const legalNav = (locale) => `<nav class="legal" aria-label="Legal">${locale === 'en' ? launchNav : ''}${LEGAL[locale].map(([doc, label]) => `<a href="/legal/${locale}/${doc}">${label}</a>`).join('')}</nav>`;

// The picture a pasted link shows when a page has none of its own (scripts/gen-og-images.mjs).
const OG_HOME = { url: `${SITE}/og/home.png`, width: 1200, height: 630 };
const OG_DEFAULT = { url: `${SITE}/og/default.png`, width: 1200, height: 630 };

/** `image` is a title's own picture; `card` is one of ours, used when there is no image. */
function social({ title, description, url, image, alt, card = OG_DEFAULT }) {
  const pic = image ? { url: image } : card;
  return `<meta property="og:type" content="website"><meta property="og:site_name" content="Fandex">`
    + `<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}">`
    + `<meta property="og:image" content="${esc(pic.url)}"><meta property="og:image:alt" content="${esc(image ? alt ?? title : 'Fandex')}">`
    + (pic.width ? `<meta property="og:image:width" content="${pic.width}"><meta property="og:image:height" content="${pic.height}">` : '')
    + `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(description)}">`
    + `<meta name="twitter:image" content="${esc(pic.url)}">`;
}

const ICONS = '<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-192.png">';
const HEAD_START = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + `<meta name="theme-color" content="${C.surface}">${ICONS}`;

// An item page starts the app only for somebody signed in. Everybody else,
// crawlers included, already has the whole page: the app would add nothing but
// a 3.7 MB download and a catalog sync against the Worker's daily budget.
// "fandex.session" is where the web build keeps the session (src/lib/storage.ts).
//
// The second half makes the back arrow go back, when there is a Fandex page to
// go back to. Without it the arrow is a plain link home, which is also fine.
// The pageview beacon for a page that is plain HTML: a title page nobody is
// signed in on never starts the app, and a legal page has no app at all. It
// leaves the path in __fxpv so the app, when it does start here, does not count
// the same visit again (mobile/src/lib/pageview.ts). What is counted and what is
// not: worker/src/telemetry.ts and the privacy policy's "Usage statistics".
//
// It waits for a person (since 2026-12-06): the view is sent on the first touch,
// click, key, mouse move or wheel, never on load. Scrapers that run a real
// browser load the page and do none of those, and before this they were most
// of the count. The same rule is in mobile/src/lib/pageview.ts.
//
// It is a file of its own (/pv.js), not inline, so changing it does not rewrite
// every static page (see app-boot.js below). Loaded without async or defer, so
// __fxpv is set before the app can start.
const PV_JS = `(function(){try{var p=location.pathname,r=document.referrer,d=false;window.__fxpv=p;`
  + `var e=["pointerdown","pointermove","keydown","wheel","touchstart"];`
  + `function go(){if(d)return;d=true;e.forEach(function(n){removeEventListener(n,go,true)});`
  + `fetch("/v1/t/pv",{method:"POST",headers:{"Content-Type":"application/json"},`
  + `body:JSON.stringify({path:p,ref:r}),keepalive:true,credentials:"same-origin"}).catch(function(){})}`
  + `e.forEach(function(n){addEventListener(n,go,{capture:true,passive:true})})}catch(x){}})();`;
fs.writeFileSync(path.join(STAGE, 'pv.js'), PV_JS);
const PV_TAG = '<script src="/pv.js"></script>';

const ITEM_SCRIPT = `(function(){var b=document.querySelector('#prerender a[aria-label="Fandex, home"]');`
  + `if(b&&history.length>1&&document.referrer.indexOf(location.origin+"/")===0)b.addEventListener("click",function(e){e.preventDefault();history.back()});`
  + `try{if(!localStorage.getItem("fandex.session"))return}catch(e){return}`
  + `var s=document.createElement("script");s.src="/app-boot.js";document.body.appendChild(s)})()`;

// The pages name this small file and not the app's bundle, whose name changes with
// every build of the app. Otherwise a one-line change to the app rewrote all 4,561
// pages, and publishing meant uploading 250 MB again (it failed five times in a row
// on 2026-10-10). This file is the only thing that knows the bundle's current name.
const APP_BOOT = `(function(){var s=document.createElement("script");s.src=${JSON.stringify(bundle)};document.body.appendChild(s)})()`;
fs.writeFileSync(path.join(STAGE, 'app-boot.js'), APP_BOOT);

// Every pool title with its stored facets: what the rails and the facet pages are picked from.
const poolTitles = shown.map((p) => ({ vector: p.vector, facets: p.facets }));
const facetsOf = new Map(poolTitles.map((p) => [p.vector.id, p.facets]));
const relatedFor = relatedPicker(poolTitles, taxonomy);
// Worked out before the item pages, whose breadcrumb names a tag only when its
// page exists and is offered for indexing (FACET_INDEX_MIN, buildChecks.mjs).
const allFacets = facetPages(poolTitles, 3, taxonomy);
const crumbFor = tagCrumbs(allFacets.filter((f) => facetIndexed(f.cards.length)));

step(`rendering ${details.size} item pages`);
const urls = [];
let largest = 0;
let withRails = 0;
for (const item of details.values()) {
  if (!item.slug || !SLUG.test(item.slug) || !TYPES.includes(item.type)) continue;
  const head = itemHead(item, crumbFor(facetsOf.get(item.id) ?? []));
  const rails = relatedFor(item.id, facetsOf.get(item.id) ?? []);
  if (rails.similar.length || rails.franchise?.items.length || rails.series?.items.length) withRails++;
  const { body, css } = renderItem(item, taxonomy, rails);
  // What check-html.mjs guards: a page with no heading or no image in its HTML
  // is the react-native-web default coming back, and a crawler gets nothing.
  if (!body.includes('role="heading"')) throw new Error(`${item.type}/${item.slug} rendered without a heading`);
  const html = `${HEAD_START}<title>${esc(head.title)} · Fandex</title><meta name="description" content="${esc(head.description)}">`
    + `<link rel="canonical" href="${esc(head.canonical)}">${social({ title: head.title, description: head.description, url: head.canonical, image: head.image, alt: item.merged.title })}`
    + `<style>${fontCss}${FRAME_CSS}</style>${css}<style id="fandex-item-layout">${ITEM_PAGE_CSS}</style><script type="application/ld+json">${head.jsonLd}</script></head>`
    + `<body><div id="prerender" data-page="item">${body}</div><div id="root"></div>${PV_TAG}${inline(ITEM_SCRIPT)}</body></html>`;
  const dir = path.join(STAGE, item.type);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${item.slug}.html`), html);
  largest = Math.max(largest, html.length);
  urls.push({ loc: head.canonical, lastmod: new Date(item.updatedAt * 1000).toISOString().slice(0, 10) });
}
step(`${urls.length} item pages written, ${withRails} with related rails, the largest ${(largest / 1024).toFixed(0)} KB`);

// ── Tag, person and studio pages ─────────────────────────────────────────────

// The app's FacetScreen for every facet three or more pool titles carry, as a
// visitor sees it. Before 2026-10-15 these addresses loaded the app, so a
// crawler got an empty shell for the pages Google already held from the old
// site. Fewer than three titles stays app-only: the old site's thin-page line.
// Fewer than FACET_INDEX_MIN is written but `noindex, follow` and left out of
// the sitemap: thousands of three-card lists were most of what Google was
// offered (buildChecks.mjs). Its links still lead a crawler to the titles.
const facets = allFacets.slice(0, limit || undefined);
let facetLargest = 0;
let facetsIndexed = 0;
for (const facet of facets) {
  const head = facetHead(facet);
  const indexed = facetIndexed(facet.cards.length);
  const { body, css } = renderFacet(facet);
  if (!body.includes('role="heading"')) throw new Error(`${facet.kind}/${facet.slug} rendered without a heading`);
  const html = `${HEAD_START}<title>${esc(head.title)} · Fandex</title><meta name="description" content="${esc(head.description)}">`
    + `<link rel="canonical" href="${esc(head.canonical)}">${indexed ? '' : '<meta name="robots" content="noindex, follow">'}`
    + `${social({ title: head.title, description: head.description, url: head.canonical })}`
    + `<style>${fontCss}${FRAME_CSS}${STATIC_GRID_CSS}</style>${css}</head>`
    + `<body><div id="prerender" data-page="facet">${body}</div><div id="root"></div>${PV_TAG}${inline(ITEM_SCRIPT)}</body></html>`;
  const dir = path.join(STAGE, facet.kind);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${facet.slug}.html`), html);
  facetLargest = Math.max(facetLargest, html.length);
  // No lastmod: a facet page has no date of its own, and "today" on every
  // build is a claim Google learns to ignore.
  if (indexed) { urls.push({ loc: head.canonical }); facetsIndexed++; }
}
const facetCount = (k) => facets.filter((f) => f.kind === k).length;
step(`${facets.length} facet pages written (${facetCount('tag')} tags, ${facetCount('person')} people, ${facetCount('studio')} studios, ${facetCount('franchise')} franchises), the largest ${(facetLargest / 1024).toFixed(0)} KB; ${facetsIndexed} with ${FACET_INDEX_MIN} or more titles are indexed and in the sitemap`);

// ── Calendar months ──────────────────────────────────────────────────────────

// The old site's /calendar/{month} pages, which Google still holds addresses
// for: last month and the next six (src/lib/calendarMonths.ts), in the US's
// dates as before, from the Worker's calendar (cached there for six hours).
// No app on these: it has no address for one month, and would show "not found".
// Fewer than three releases is the old thin-page line: written, but noindex.
const CALENDAR_REGION = 'US';
const monthsShown = (() => {
  const now = new Date();
  return Array.from({ length: 8 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1 + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
})();
const bySource = new Map();
for (const { vector } of poolTitles) for (const s of vector.sources ?? []) bySource.set(`${s.source}:${vector.type}:${s.sourceId}`, vector);
let monthPages = 0;
for (const month of monthsShown) {
  const answer = await getJson(`${API}/v1/calendar/${month}?region=${CALENDAR_REGION}`);
  const items = answer?.data?.items ?? [];
  const cards = items.map((c) => {
    const held = bySource.get(`${c.source}:${c.type}:${c.sourceId}`);
    return {
      key: `${c.source}:${c.type}:${c.sourceId}`, id: held?.id ?? null, slug: held?.slug ?? null, source: c.source, sourceId: c.sourceId,
      type: c.type, title: c.title, releaseDate: c.releaseDate, posterUrl: c.posterUrl,
      communityScore: c.voteAverage != null && c.voteCount > 0 ? Math.round(c.voteAverage * 10) : null, communityVotes: c.voteCount ?? 0,
    };
  });
  const page = { month, months: monthsShown, cards };
  const head = calendarHead(page);
  const { body, css } = renderCalendarMonth(page);
  if (!body.includes('role="heading"')) throw new Error(`calendar/${month} rendered without a heading`);
  const html = `${HEAD_START}<title>${esc(head.title)} · Fandex</title><meta name="description" content="${esc(head.description)}">`
    + `<link rel="canonical" href="${esc(head.canonical)}">${cards.length < 3 ? '<meta name="robots" content="noindex, follow">' : ''}`
    + `${social({ title: head.title, description: head.description, url: head.canonical })}`
    + `<style>${fontCss}${FRAME_CSS}${STATIC_GRID_CSS}</style>${css}<script type="application/ld+json">${head.jsonLd}</script></head>`
    + `<body><div id="prerender" data-page="calendar">${body}</div>${PV_TAG}</body></html>`;
  fs.mkdirSync(path.join(STAGE, 'calendar'), { recursive: true });
  fs.writeFileSync(path.join(STAGE, 'calendar', `${month}.html`), html);
  if (cards.length >= 3) urls.push({ loc: head.canonical, lastmod: new Date().toISOString().slice(0, 10) });
  monthPages++;
}
step(`${monthPages} calendar month pages written`);

// ── The launch pages: /app, /press, /whats-new, /delete-account ──────────────

// The app's own components (mobile/src/components/LaunchPages.tsx), laid out as
// /score is. Static files that never start the app: /delete-account must work
// without it (Google Play), and the app has no screen at these addresses.
// While LAUNCHED is false (mobile/src/lib/launch.ts) they load by address but
// are noindex, out of the sitemap and linked from nowhere.
for (const { path: route } of LAUNCH_PAGES) {
  const kind = route.slice(1);
  const head = LAUNCH_HEAD[kind];
  if (!head) throw new Error(`No head for the launch page ${route}`);
  const canonical = `${SITE}${route}`;
  const { body, css } = renderLaunchPage(kind, screenshots.map((f) => `/press-kit/screenshots/${f}`));
  if (!body.includes('role="heading"')) throw new Error(`${route} rendered without a heading`);
  const html = `${HEAD_START}<title>${esc(head.title)} · Fandex</title><meta name="description" content="${esc(head.description)}">`
    + `<link rel="canonical" href="${esc(canonical)}">${LAUNCHED ? '' : '<meta name="robots" content="noindex, follow">'}`
    + `${social({ title: head.title, description: head.description, url: canonical })}`
    // Frame's CSS without the app's root: these pages have no app under them.
    + `<style>${fontCss}${FRAME_CSS}</style>${css}</head>`
    + `<body><div id="prerender" data-page="launch">${body}</div>${PV_TAG}</body></html>`;
  fs.writeFileSync(path.join(STAGE, `${kind}.html`), html);
  if (LAUNCHED) urls.push({ loc: canonical });
}
step(`${LAUNCH_PAGES.length} launch pages written (${LAUNCHED ? 'launched: indexed and in the sitemap' : 'not launched: noindex, out of the sitemap'}), ${screenshots.length} press screenshots`);

// ── The app's two shells ─────────────────────────────────────────────────────

// Every address that is the app's alone (/search, /library, /item/…) is served
// this by the Worker. Nothing for a search engine in it, and it says so.
fs.writeFileSync(path.join(STAGE, 'app-shell.html'),
  shell.replace('</title>', `</title><meta name="robots" content="noindex"><meta name="theme-color" content="${C.surface}">`
    // The default picture for a pasted link to /score, /discover and the rest. No og:url: this one file answers many addresses.
    + `<meta property="og:site_name" content="Fandex"><meta property="og:title" content="Fandex"><meta property="og:image" content="${OG_DEFAULT.url}">`
    + `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`
    + `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${OG_DEFAULT.url}">`));

// The home page (index.html) is written after the popular people are ranked, below.

// ── Legal ────────────────────────────────────────────────────────────────────

const DOC_CSS = `html,body{margin:0;background:${C.surface};color:${C.secondary};font-family:${SANS};font-size:14px;line-height:1.65}`
  + `main{max-width:720px;margin:0 auto;padding:24px 20px 44px}`
  + `.top{display:flex;justify-content:space-between;align-items:center;gap:12px}.top a{color:${C.text};text-decoration:none;font-family:${SERIF};font-size:22px;line-height:44px}`
  + `.locale{display:inline-flex;border:1px solid ${C.border};border-radius:999px;background:${C.elevated};padding:2px;font-family:${MONO};font-size:12px}`
  + `.locale a{font-family:${MONO};font-size:12px;line-height:32px;padding:0 12px;border-radius:999px;color:${C.secondary}}.locale a[aria-current]{background:${C.accent};color:${C.surface}}`
  + `h1{margin:24px 0 0;font-family:${SERIF};font-weight:400;font-size:34px;line-height:1.05;color:${C.text}}`
  + `.updated{margin:6px 0 0;font-family:${MONO};font-size:12px}`
  + `h2{margin:32px 0 8px;font-family:${SERIF};font-weight:400;font-size:18px;color:${C.text}}`
  + `p,address{margin:12px 0 0;font-style:normal}ul{margin:12px 0 0;padding-left:20px}li{margin-top:4px}`
  + `p a{color:${C.accent};text-underline-offset:2px}.wait{font-style:italic}`
  + `.legal{display:flex;flex-wrap:wrap;column-gap:16px;margin-top:40px;padding-top:12px;border-top:1px solid ${C.border}}`
  + `.legal a{font-family:${MONO};font-size:11px;line-height:44px;letter-spacing:.5px;color:${C.secondary};text-decoration:none}`;

// The postal address is base64 in the page and decoded in the browser, so the
// HTML carries no plain text for a harvester to match. The reasoning, and what
// this does not protect against, is in the old site's src/components/legal/ProtectedText.tsx
// (git tag old-site-final).
const PROTECTED_SCRIPT = `document.querySelectorAll("[data-protected]").forEach(function(p){try{var b=Uint8Array.from(atob(p.dataset.protected),function(c){return c.charCodeAt(0)});`
  + `var a=document.createElement("address");new TextDecoder().decode(b).split("\\n").forEach(function(l){var s=document.createElement("span");s.style.display="block";s.textContent=l;a.appendChild(s)});p.replaceWith(a)}catch(e){}})`;

function legalBlock(block, locale) {
  if (typeof block === 'string') return `<p>${esc(block)}</p>`;
  if ('rich' in block) {
    return `<p>${block.rich.map((part) => (typeof part === 'string' ? esc(part)
      : `<a href="${esc(part.href)}"${part.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(part.label)}</a>`)).join('')}</p>`;
  }
  if ('protected' in block) {
    const fallback = locale === 'de'
      ? 'Die Postanschrift wird erst im Browser eingefügt. Bitte aktivieren Sie JavaScript, oder fordern Sie sie unter hello@fandex.org an.'
      : 'The postal address is inserted in the browser. Please enable JavaScript, or request it at hello@fandex.org.';
    return `<p class="wait" data-protected="${esc(block.protected)}">${esc(fallback)}</p>`;
  }
  return `<ul>${block.list.map((li) => `<li>${esc(li)}</li>`).join('')}</ul>`;
}

const legal = legalDocuments();
for (const { locale, doc, content } of legal) {
  const canonical = `${SITE}/legal/${locale}/${doc}`;
  const body = content.sections.map((s) => `<section><h2>${esc(s.heading)}</h2>${s.body.map((b) => legalBlock(b, locale)).join('')}</section>`).join('');
  const usesProtected = content.sections.some((s) => s.body.some((b) => typeof b === 'object' && 'protected' in b));
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<meta name="theme-color" content="${C.surface}">${ICONS}<title>${esc(content.title)} · Fandex</title>`
    + `<link rel="canonical" href="${canonical}">${['en', 'de'].map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}/legal/${l}/${doc}">`).join('')}`
    // The imprint carries a home address. Out of every index, as on the old site.
    + (doc === 'imprint' ? '<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">' : '')
    + (doc === 'imprint' ? '' : social({ title: content.title, description: `${content.title} · Fandex`, url: canonical }))
    + `<style>${fontCss}${DOC_CSS}</style></head><body><main>`
    + `<div class="top"><a href="/">Fandex</a><nav class="locale" aria-label="Language">${['en', 'de'].map((l) =>
      `<a href="/legal/${l}/${doc}"${l === locale ? ' aria-current="true"' : ''}>${l.toUpperCase()}</a>`).join('')}</nav></div>`
    + `<h1>${esc(content.title)}</h1><p class="updated">${locale === 'de' ? 'Zuletzt aktualisiert' : 'Last updated'}: ${esc(content.updated)}</p>`
    + (content.intro ?? []).map((p) => `<p>${esc(p)}</p>`).join('') + body + legalNav(locale)
    + `</main>${PV_TAG}${usesProtected ? inline(PROTECTED_SCRIPT) : ''}</body></html>`;
  const dir = path.join(STAGE, 'legal', locale);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${doc}.html`), html);
  if (doc !== 'imprint') urls.push({ loc: canonical, lastmod: content.updated });
}
if (legal.length !== 8) throw new Error(`Expected 8 legal pages, wrote ${legal.length}`);

// ── 404, robots, sitemap, headers ────────────────────────────────────────────

fs.writeFileSync(path.join(STAGE, '404.html'),
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">`
  + `<meta name="theme-color" content="${C.surface}">${ICONS}<title>Nothing here · Fandex</title><style>${fontCss}${DOC_CSS}</style></head>`
  + `<body><main><div class="top"><a href="/">Fandex</a></div><h1>Nothing here</h1><p>Fandex has no page at this address.</p><p><a href="/">Go to the home page</a></p>${legalNav('en')}</main></body></html>`);

// /v1/ is the API. A crawler that runs the home page's script would otherwise
// spend the Worker's daily requests on a catalog sync; the calendar is the one
// read the home page needs to show anything, and it is cached.
fs.writeFileSync(path.join(STAGE, 'robots.txt'), [
  'User-agent: *',
  'Allow: /',
  'Allow: /v1/calendar/',
  // The month pages are crawlable and the calendar app is not: the longer match wins (the old site's robots.ts).
  'Allow: /calendar/',
  'Disallow: /v1/',
  // The old site's list (src/app/robots.ts): the screens that are yours, or that need the app to show anything.
  ...['/item/', '/open/', '/auth/', '/discover', '/calendar', '/wishlist', '/library', '/profile', '/settings', '/insights', '/recommendations', '/import', '/dev/', '/app-shell', '/catalog/'].map((p) => `Disallow: ${p}`),
  '',
  `Sitemap: ${SITE}/sitemap.xml`,
  '',
].join('\n'));

// The catalog, as files. A device's first sync is the whole pool: 31 requests
// to the Worker and two D1 rows read per title, 9,122 for one new visitor, so
// about 550 new visitors in a day would have stopped the API for everybody
// (SM54, 2026-10-11). The build has just read every one of those pages. Written
// out, a first sync costs the Worker nothing: the app reads these, then asks the
// Worker only for what changed since (mobile/src/lib/catalogSync.ts).
//
// Each file has the shape of a page of the delta, so the device stores it with
// the code that stores a page from the Worker. Since 2026-12-13 the titles are
// dealt into the files in another order than the Worker sent them: the titles
// people acted on first, the score's baseline draw after (more than half the
// pool, and no screen shows one), so a new device has every title it can show
// at about 40% of the fill. Each title is in once, its newest row.
// ⚠️ The cursor. A device stores a file's cursor with the file and asks the
// Worker from there. Out of the Worker's order, a cursor from the middle would
// skip whatever the later files hold, so every file but the last carries the
// START cursor (an interrupted fill reads the files again, which only writes
// the same rows twice) and the last one carries the cursor the walk ended on.
// ⚠️ Not when a limit is set: a short catalog under the real name would be a
// device's whole pool.
// The status file the app reads before it asks the API for more (mobile/src/lib/siteStatus.ts).
// publish.mjs copies it in again on every run, so --skip-build is how it is flipped.
fs.mkdirSync(path.join(STAGE, 'catalog'), { recursive: true });
fs.copyFileSync(path.join(here, 'status.json'), path.join(STAGE, 'catalog', 'status.json'));
/** Home's people rail is dealt out of this; a --limit build writes no people file and gets none. */
let homePeople = [];
if (!limit) {
  const names = catalogFilePages(deltaPages, drawnOnly).map((page, i) => {
    const name = `p${String(i).padStart(3, '0')}.json`;
    fs.writeFileSync(path.join(STAGE, 'catalog', name), JSON.stringify(page));
    return name;
  });
  fs.writeFileSync(path.join(STAGE, 'catalog', 'index.json'), JSON.stringify({
    version: 1, builtAt: new Date().toISOString(), deriveVersion, titles: pool.length, pages: names,
  }));
  step(`${names.length} catalog files for ${pool.length} titles`);

  // Home's "Popular people", ranked here because the build holds every title's
  // cast with its portrait; the app would otherwise ask TMDB for each face.
  const people = popularPeople(poolTitles, details.values());
  // The same ranking per medium, for a Home whose type filter leaves media out.
  const peopleByType = popularPeopleByType(poolTitles, details.values());
  const everyPerson = [...people, ...Object.values(peopleByType).flat()];
  // Directors and writers are not in a title's cast list, so most of the rail
  // had no face. They are looked up at TMDB here, once, and the answer kept in
  // dist/cache (a "none" too, for a week): a few hundred calls on the first
  // build with the per-medium pools and almost none after. The key is the
  // app's own public one.
  const tmdbKey = process.env.EXPO_PUBLIC_TMDB_API_KEY
    ?? fs.readFileSync(path.join(mobile, '.env'), 'utf8').match(/^EXPO_PUBLIC_TMDB_API_KEY=(.+)$/m)?.[1]?.trim();
  const portraitFile = path.join(DIST, 'cache', 'portraits.json');
  let portraits = {};
  try { portraits = JSON.parse(fs.readFileSync(portraitFile, 'utf8')); } catch { /* first build */ }
  const WEEK = 7 * 86_400_000;
  let asked = 0;
  for (const p of everyPerson) {
    if (p.portraitUrl || !tmdbKey) continue;
    const kept = portraits[p.key];
    if (kept && (kept.url || Date.now() - kept.at < WEEK)) { p.portraitUrl = kept.url; continue; }
    try {
      const found = await getJson(`https://api.themoviedb.org/3/search/person?api_key=${tmdbKey}&query=${encodeURIComponent(p.name)}`);
      const exact = (found?.results ?? []).filter((r) => r.profile_path && r.name?.toLowerCase() === p.name.toLowerCase())
        .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))[0];
      let url = exact ? `https://image.tmdb.org/t/p/w185${exact.profile_path}` : null;
      // A book's author is rarely at TMDB. Open Library's author photo, the
      // exact name with the most works (the app's own rule, lib/facetProviders.ts).
      if (!url && p.topType === 'book') {
        const ol = await getJson(`https://openlibrary.org/search/authors.json?q=${encodeURIComponent(p.name)}&limit=8&fields=key,name,work_count`).catch(() => null);
        const best = (ol?.docs ?? []).filter((d) => d.key && d.name?.trim().toLowerCase() === p.name.toLowerCase()).sort((a, b) => (b.work_count ?? 0) - (a.work_count ?? 0))[0];
        const author = best?.key ? await getJson(`https://openlibrary.org/authors/${best.key}.json`).catch(() => null) : null;
        const photo = (author?.photos ?? []).find((id) => Number.isInteger(id) && id > 0);
        if (photo) url = `https://covers.openlibrary.org/a/id/${photo}-M.jpg`;
      }
      portraits[p.key] = { url, at: Date.now() };
      p.portraitUrl = url;
      asked++;
    } catch { /* no face is a card with initials */ }
  }
  fs.mkdirSync(path.dirname(portraitFile), { recursive: true });
  fs.writeFileSync(portraitFile, JSON.stringify(portraits));
  fs.writeFileSync(path.join(STAGE, 'catalog', 'people.json'), JSON.stringify({ version: 1, builtAt: new Date().toISOString(), people }));
  // Its own file and address: a device keeps people.json for as long as its
  // headers say, and an app that reads the pools must not get the old answer.
  fs.writeFileSync(path.join(STAGE, 'catalog', 'people-by-type.json'), JSON.stringify({ version: 1, builtAt: new Date().toISOString(), byType: peopleByType }));
  step(`${people.length} popular people, ${people.filter((p) => p.portraitUrl).length} with a portrait (${asked} asked of TMDB)`);
  step(`people per medium: ${Object.entries(peopleByType).map(([t, l]) => `${t} ${l.length} (${l.filter((p) => p.portraitUrl).length} with a portrait)`).join(', ')}`);
  // The reference population file that stood here (2026-10-25) is gone: the
  // pull axis compares against the baseline titles in the pool now (§3.7).
  homePeople = people;
}

// ── The home page ────────────────────────────────────────────────────────────

// The app's Home as somebody signed out sees it, as a static page: the guest
// card and the rails, asked of the API and TMDB once here instead of by every
// visitor. Starting the app for each one cost about 24 API requests a visit,
// a fifth of a new user's first day, on the free plan's 100,000 a day (release
// plan item pf-home). Like an item page, it starts the app only for a browser
// that holds a session. A click on anything opens the app on that page.
step('the home page');
const homeData = await homePageData(homePeople, hasPlayStore(PLAY_STORE_URL) ? PLAY_STORE_URL : null);
if (!homeData.trending.length && !homeData.upcoming.length) throw new Error('The home page has no rails: the calendar and the trending lists all came back empty');
const homePage = renderHome(homeData);
if (!homePage.body.includes('role="heading"')) throw new Error('The home page rendered without a heading');
// The Android card is in the page only once there is a Play listing, and shown only in an Android browser (lib/launch.ts, offersApp).
const GETAPP_SCRIPT = `(function(){if(/Android/i.test(navigator.userAgent))document.documentElement.classList.add("android")})()`;
const HOME_CSS = `[data-getapp]{display:none!important}.android [data-getapp]{display:flex!important}`
  // Home's wider padding on a wide window (src/app/(tabs)/index.tsx, `roomy`).
  + `@media (min-width:768px){[data-home="main"]{padding-top:32px!important;padding-bottom:32px!important;gap:32px!important}}`;
fs.writeFileSync(path.join(STAGE, 'index.html'),
  `${HEAD_START}<title>${esc(TITLE)}</title><meta name="description" content="${esc(DESCRIPTION)}"><link rel="canonical" href="${SITE}/">`
  + `${social({ title: TITLE, description: DESCRIPTION, url: `${SITE}/`, card: OG_HOME })}`
  + `<style>${fontCss}${FRAME_CSS}${HOME_CSS}</style>${homePage.css}${homeData.playStoreUrl ? inline(GETAPP_SCRIPT) : ''}</head>`
  + `<body><div id="prerender" data-page="home">${homePage.body}</div><div id="root"></div>${PV_TAG}${inline(ITEM_SCRIPT)}</body></html>`);
step(`home page written: ${homeData.trending.length} popular, ${homeData.upcoming.length} upcoming, ${homeData.people.length} people (dates for ${HOME_REGION})`);

urls.unshift({ loc: `${SITE}/`, lastmod: new Date().toISOString().slice(0, 10) });
fs.writeFileSync(path.join(STAGE, 'sitemap.xml'), sitemapXml(urls));

// A title folded into another (worker/scripts/fold-items.mjs) keeps its old
// address as a 301 to the one it was folded into: 40 of the 66 game ports of
// 2026-10-15 held the plain address (`/game/tony-hawks-pro-skater-3`) while
// the main game had the one with a year. Cloudflare applies _redirects before
// any file, so an address a title holds again today is left out: a redirect
// there would hide that title's page.
const liveSlugs = new Set([...details.values()].map((d) => `${d.type}/${d.slug}`));
const folded = JSON.parse(fs.readFileSync(path.join(here, 'folded.json'), 'utf8')).redirects
  .filter((r) => TYPES.includes(r.type) && SLUG.test(r.from) && SLUG.test(r.to) && !liveSlugs.has(`${r.type}/${r.from}`));
// The old site's own moved addresses, which bookmarks and old links still use:
// /dashboard was the wishlist until the 2026-07 restructure, and 308'd there.
const MOVED = ['/dashboard /wishlist 301'];
fs.writeFileSync(path.join(STAGE, '_redirects'), [...MOVED, ...folded.map((r) => `/${r.type}/${r.from} /${r.type}/${r.to} 301`)].join('\n') + '\n');
step(`${folded.length} folded addresses redirected`);

// The security headers the old site sent (next.config.ts), on every file.
// The full Content-Security-Policy is ENFORCED since 2026-10-24, after a
// signed-in session showed nothing it would block (docs/website.md). The
// worker.ts responses (the app shell, the 404) are files fetched through
// ASSETS, so they carry these too.
const csp = contentSecurityPolicy([...inlineHashes]);
// Cloudflare reads a _headers line of at most 2,000 characters.
if (csp.length > 1900) throw new Error(`The CSP is ${csp.length} characters: too long for one _headers line`);
fs.writeFileSync(path.join(STAGE, '_headers'), [
  '/*',
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Strict-Transport-Security: max-age=63072000; includeSubDomains',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()',
  `  Content-Security-Policy: ${csp}`,
  // Both folders hold files named by their content hash.
  '/_expo/static/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  '/assets/*',
  '  Cache-Control: public, max-age=31536000, immutable',
  // The pageview beacon: an hour, so a change to what it counts reaches every page within one.
  '/pv.js',
  '  Cache-Control: public, max-age=3600',
  // Always asked for again: it is what points a static page at the current app.
  '/app-boot.js',
  '  Cache-Control: no-cache',
  '/legal/:locale/imprint',
  '  X-Robots-Tag: noindex, nofollow, noarchive, nosnippet',
  '/app-shell',
  '  X-Robots-Tag: noindex',
  // The launch pages, until LAUNCHED (mobile/src/lib/launch.ts). The page's own meta tag says the same.
  ...(LAUNCHED ? [] : LAUNCH_PAGES.flatMap((p) => [p.path, '  X-Robots-Tag: noindex, follow'])),
  // Data for the app, not pages. Five minutes, so a second device in a household does not ask again.
  // Readable from any origin: it is the public catalog, and an app served from a developer's machine reads it too.
  '/catalog/*',
  '  X-Robots-Tag: noindex',
  '  Cache-Control: public, max-age=300',
  '  Access-Control-Allow-Origin: *',
  '',
].join('\n'));

// ── 5. Is this a whole site? ─────────────────────────────────────────────────

const itemPages = urls.filter((u) => TYPES.some((t) => u.loc.startsWith(`${SITE}/${t}/`))).length;
const expected = (poolCount ?? byId.size) - drawnOnly.size - unaddressed;
if (!limit && itemPages < expected * 0.98) {
  throw new Error(`Only ${itemPages} item pages for a pool of ${expected} addressed titles. Not publishing a short site.`);
}
// The item count above is held to the pool. Facet pages and rails have nothing
// to be held to but the last full build. Until 2026-10-23 only items were
// counted, so a build could lose every rail or every facet page and still pass.
// --accept-shrink lets a known, wanted drop through (a sweep that folded many
// tags); a delta with titles and no facet page at all is never let through.
const BUILD_JSON = path.join(DIST, 'build.json');
let previousRaw = null;
try { previousRaw = fs.readFileSync(BUILD_JSON, 'utf8'); } catch { /* the first build */ }
let previous = null;
try { previous = previousRaw ? JSON.parse(previousRaw) : null; } catch { /* half written: compare nothing */ }
const baseline = baselineOf(previous);
const facetKinds = Object.fromEntries(['tag', 'person', 'studio', 'franchise'].map((k) => [k, facetCount(k)]));
const counts = { itemPages, facetPages: facets.length, facetKinds, withRails };
const shortBy = shrinkProblems(limit ? null : baseline, counts);
if (!allFacets.length) throw new Error(`The catalog delta returned ${byId.size} titles and they make no facet page at all. Not publishing a site without them.`);
if (shortBy.length) {
  if (!flag('accept-shrink')) throw new Error(`Short build: ${shortBy.join('; ')}. Not publishing it. If the drop is right, build with --accept-shrink.`);
  step(`accepted a short build (--accept-shrink): ${shortBy.join('; ')}`);
}

const files = walk(STAGE).length;
// Cloudflare's limit on a free plan is 20,000 files per deploy.
if (files > 19000) throw new Error(`${files} files: over what one deploy may hold`);

// Two renames, not a delete and a rename. Deleting 4,600 files can fail half
// way (it did once, on a folder a shell was standing in), and what is left is
// a short site that looks like a site. A rename either happens or does not.
// build.json is written last and is what publish.mjs checks the folder against.
const OLD = path.join(DIST, 'site.old');
const sweep = { recursive: true, force: true, maxRetries: 5, retryDelay: 300 };
fs.rmSync(OLD, sweep);
fs.rmSync(BUILD_JSON, { force: true });
// This folder is inside OneDrive on the machine it is built on, and OneDrive
// holds a folder it is still scanning: a rename then fails with EPERM for a few
// seconds. Wait and try again. If the second rename still fails, the first is
// undone and the old build.json written back, so the last good build is where
// it was and `publish.mjs --skip-build` can still deploy it.
async function rename(from, to) {
  for (let attempt = 1; ; attempt++) {
    try { fs.renameSync(from, to); return; } catch (e) {
      if (attempt >= 12 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
}
const hadSite = fs.existsSync(OUT);
if (hadSite) await rename(OUT, OLD);
try {
  await rename(STAGE, OUT);
} catch (e) {
  if (hadSite) {
    try {
      await rename(OLD, OUT);
      if (previousRaw) fs.writeFileSync(BUILD_JSON, previousRaw);
    } catch (back) {
      throw new Error(`The new site could not be moved into place (${e.message}), and the last one could not be moved back either (${back.message}). It is in ${path.relative(repo, OLD)}.`);
    }
  }
  throw e;
}
fs.writeFileSync(BUILD_JSON, JSON.stringify({
  builtAt: new Date().toISOString(), ...counts, files, poolCount, limited: !!limit,
  // A try-out carries the last full build's counts on, for the next full build to be held to.
  ...(limit && baseline ? { baseline } : {}),
}, null, 2));
try { fs.rmSync(OLD, sweep); } catch { /* the next build clears it */ }
step(`done: ${itemPages} item pages, ${facets.length} facet pages, ${withRails} with rails, ${files} files in ${path.relative(repo, OUT)}${limit ? '  (LIMITED BUILD, do not deploy)' : ''}`);
