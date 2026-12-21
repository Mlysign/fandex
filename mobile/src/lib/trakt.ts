// Trakt, from the device. Sign-in here, and later the library sync.
//
// Two flows, neither needing the client secret (optional for clients since
// 2026-10-01):
//
//   the BROWSER flow   the Android app's default. Trakt's consent page opens in
//                      a browser tab and hands a code back to the app through
//                      https://fandex.org/auth/trakt (TRAKT_REDIRECT_URI). One
//                      tap for somebody already signed in to Trakt. That address
//                      has to be listed as a redirect URI on the Trakt app.
//   the DEVICE flow    the fallback, and what the web build uses. The app shows
//                      a short code, the person confirms it at trakt.tv, and
//                      the app polls until Trakt says yes. It needs no redirect.
//
// Probed against the live API with this app's client id on 2026-10-04:
// /oauth/device/code answers 200 with an 8-character code, a 600 s lifetime and
// a 6 s poll interval; /oauth/device/token without a secret answers 400 while
// the code is unapproved, which is "pending" and not a refusal; and a browser on
// another origin is allowed to make both calls.
//
// The tokens stay on this device (docs/decisions.md, 2026-10-04). The Worker
// sees the access token once, to learn whose it is, and does not keep it.

import * as Crypto from 'expo-crypto';
import { TRAKT_CLIENT_ID } from '~/lib/config';
import { secretDelete, secretGet, secretSet } from '~/lib/storage';
import { t } from '~/lib/i18n/core';

const BASE = 'https://api.trakt.tv';
const TOKENS_KEY = 'fandex.trakt.tokens';

export interface DeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUrl: string;
  /** Seconds until the code stops working. */
  expiresIn: number;
  /** Seconds to wait between polls. Polling faster gets a 429. */
  interval: number;
}

export interface TraktTokens {
  accessToken: string;
  refreshToken: string | null;
  /** Unix seconds. */
  expiresAt: number;
}

export type PollResult =
  | { state: 'approved'; tokens: TraktTokens }
  | { state: 'pending' }
  | { state: 'slow-down' }
  | { state: 'denied' }
  | { state: 'expired' };

const JSON_HEADERS = { 'Content-Type': 'application/json' };

/**
 * Where Trakt sends the person back to. Must match a redirect URI on the Trakt
 * app exactly. An https address since 0.3.82: Trakt flags a custom scheme as
 * insecure, since any app can claim `fandex://`. On a Play install Android
 * verifies fandex.org for this app (App Links: app.json's intentFilters, the
 * site's /.well-known/assetlinks.json), so the address opens the app itself. On
 * any other install the page opens in the browser and hands the answer on to
 * TRAKT_APP_RETURN (below). The code is useless without the PKCE verifier, which
 * never leaves this device, so the hand-on gives nothing away.
 */
export const TRAKT_REDIRECT_URI = 'https://fandex.org/auth/trakt';
/** The app's own address, where the site passes Trakt's answer on to. The redirect before 0.3.82. */
export const TRAKT_APP_RETURN = 'fandex://auth/trakt';
const TRAKT_RETURN_PATH = '/auth/trakt';

function tokensFrom(d: Record<string, unknown>): TraktTokens {
  if (typeof d.access_token !== 'string') throw new Error('Trakt approved the sign-in but sent no token.');
  const created = typeof d.created_at === 'number' ? d.created_at : Math.floor(Date.now() / 1000);
  const lifetime = typeof d.expires_in === 'number' ? d.expires_in : 86_400;
  return {
    accessToken: d.access_token,
    refreshToken: typeof d.refresh_token === 'string' ? d.refresh_token : null,
    expiresAt: created + lifetime,
  };
}

const base64Url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function randomToken(bytes: number): string {
  return Array.from(Crypto.getRandomBytes(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface BrowserSignIn {
  /** The Trakt consent page to open. */
  url: string;
  /** Echoed back by Trakt. A redirect carrying a different one was not started here. */
  state: string;
  /** PKCE: proves at the exchange that the app that asked is the app that came back. */
  verifier: string;
}

export async function startBrowserSignIn(): Promise<BrowserSignIn> {
  const state = randomToken(16);
  const verifier = randomToken(32);
  const challenge = base64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }),
  );
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: TRAKT_CLIENT_ID,
    redirect_uri: TRAKT_REDIRECT_URI,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return { url: `https://trakt.tv/oauth/authorize?${q.toString()}`, state, verifier };
}

/**
 * Read the address Trakt sent the person back to. Null means the redirect is
 * not one this sign-in started, or carries no code: nothing is exchanged.
 */
export function codeFromRedirect(url: string, state: string): string | null {
  const query = url.split('#')[0].split('?')[1];
  if (!query) return null;
  const params = new URLSearchParams(query);
  if (params.get('state') !== state) return null;
  return params.get('code');
}

/** Is this address Trakt's answer, by either way it reaches the app? */
export function isTraktReturn(url: string): boolean {
  return url.startsWith(`${TRAKT_REDIRECT_URI}?`) || url.startsWith(`${TRAKT_APP_RETURN}?`);
}

/**
 * The app address a return to the site is handed on to, or null when the page
 * was opened without one. Only a sign-in has a `state`; the web build never
 * starts the browser flow, so any `state` here is a phone's.
 */
export function traktAppReturnUrl(search: string): string | null {
  const bare = search.replace(/^\?/, '');
  const params = new URLSearchParams(bare);
  return params.get('state') && (params.get('code') || params.get('error')) ? `${TRAKT_APP_RETURN}?${bare}` : null;
}

/**
 * A phone's sign-in that came back to the site, handed on to the app at once,
 * before anything else runs (as lib/discord.ts does), and kept for the page's
 * "Open the app" button in case the browser wants a tap first.
 */
export const TRAKT_SITE_HANDS_ON = typeof window !== 'undefined' && window.location?.pathname === TRAKT_RETURN_PATH
  ? traktAppReturnUrl(window.location.search)
  : null;
if (TRAKT_SITE_HANDS_ON) window.location.replace(TRAKT_SITE_HANDS_ON);

export async function exchangeCode(code: string, verifier: string): Promise<TraktTokens> {
  const res = await fetch(`${BASE}/oauth/token`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({
      code,
      client_id: TRAKT_CLIENT_ID,
      redirect_uri: TRAKT_REDIRECT_URI,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
  });
  if (!res.ok) throw new Error(`Trakt would not finish the sign-in (${res.status}).`);
  return tokensFrom((await res.json()) as Record<string, unknown>);
}

/** The activation page with the code already filled in, so nobody has to type it. */
export function activationUrl(code: { verificationUrl: string; userCode: string }): string {
  return `${code.verificationUrl.replace(/\/+$/, '')}/${encodeURIComponent(code.userCode)}`;
}

export async function requestDeviceCode(): Promise<DeviceCode> {
  const res = await fetch(`${BASE}/oauth/device/code`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ client_id: TRAKT_CLIENT_ID }),
  });
  if (!res.ok) throw new Error(`Trakt would not start a sign-in (${res.status}).`);
  const d = (await res.json()) as Record<string, unknown>;
  if (typeof d.device_code !== 'string' || typeof d.user_code !== 'string') {
    throw new Error('Trakt answered without a code.');
  }
  return {
    deviceCode: d.device_code,
    userCode: d.user_code,
    verificationUrl: typeof d.verification_url === 'string' ? d.verification_url : 'https://trakt.tv/activate',
    expiresIn: typeof d.expires_in === 'number' ? d.expires_in : 600,
    interval: typeof d.interval === 'number' ? d.interval : 5,
  };
}

/**
 * Ask once whether the code has been approved. Trakt says which with the
 * status code alone: 200 yes, 400 not yet, 429 too fast, 418 the person said
 * no, 404 / 409 / 410 the code is unknown, used or expired.
 */
export async function pollDeviceToken(deviceCode: string): Promise<PollResult> {
  const res = await fetch(`${BASE}/oauth/device/token`, {
    method: 'POST',
    headers: JSON_HEADERS,
    body: JSON.stringify({ code: deviceCode, client_id: TRAKT_CLIENT_ID }),
  });
  if (res.status === 200) {
    return { state: 'approved', tokens: tokensFrom((await res.json()) as Record<string, unknown>) };
  }
  if (res.status === 400) return { state: 'pending' };
  if (res.status === 429) return { state: 'slow-down' };
  if (res.status === 418) return { state: 'denied' };
  if (res.status === 404 || res.status === 409 || res.status === 410) return { state: 'expired' };
  throw new Error(`Trakt answered ${res.status} while waiting for the sign-in.`);
}

export async function saveTraktTokens(tokens: TraktTokens): Promise<void> {
  await secretSet(TOKENS_KEY, JSON.stringify(tokens));
}

export async function loadTraktTokens(): Promise<TraktTokens | null> {
  const raw = await secretGet(TOKENS_KEY);
  if (!raw) return null;
  try {
    const t = JSON.parse(raw) as TraktTokens;
    return typeof t.accessToken === 'string' && typeof t.expiresAt === 'number' ? t : null;
  } catch {
    return null;
  }
}

export async function clearTraktTokens(): Promise<void> {
  await secretDelete(TOKENS_KEY);
}

// ── Talking to Trakt as the person ───────────────────────────────────────────

/** Trakt no longer accepts what this device holds, or it holds nothing. The person has to sign in to Trakt. */
export class TraktAuthError extends Error {
  /**
   * False when this device holds no Trakt sign-in at all: the account signed
   * in with Google, or the device signed out since. Trakt's tokens never leave
   * the device that got them, so that is not something "again" describes.
   */
  readonly hadSignIn: boolean;
  constructor(message = t('Trakt needs you to sign in again.'), hadSignIn = true) {
    super(message);
    this.name = 'TraktAuthError';
    this.hadSignIn = hadSignIn;
  }
}

/** What to tell the person about a TraktAuthError, followed by where to fix it. */
export function traktSignInMessage(e: TraktAuthError, where: string): string {
  if (e.hadSignIn) return t('Trakt needs you to sign in again. {where}', { where }).trim();
  // A browser has a document and the Android app does not. Not Platform.OS:
  // react-native cannot load under the tests that import this file.
  const here = typeof document === 'undefined' ? t('This device') : t('This browser');
  return t('{here} is not signed in to Trakt yet. {where}', { here, where }).trim();
}

/** Trakt is reachable and will not answer right now: it limits how often an account may ask. Ask again later. */
export class TraktBusyError extends Error {
  constructor(message = t('Trakt is limiting how often it can be asked.')) {
    super(message);
    this.name = 'TraktBusyError';
  }
}

/** Refresh when the token has less than this left. A sync is several requests long. */
const REFRESH_MARGIN_SECONDS = 300;

async function refreshTokens(refreshToken: string): Promise<TraktTokens> {
  // The redirect has to be the one the tokens were issued under. A browser
  // sign-in used the site's address (the app's own before 0.3.82); a code
  // sign-in had none, which Trakt spells as the out-of-band URN. The device does
  // not record which it was, so it tries them in that order.
  let status = 0;
  for (const redirect of [TRAKT_REDIRECT_URI, TRAKT_APP_RETURN, 'urn:ietf:wg:oauth:2.0:oob']) {
    const res = await fetch(`${BASE}/oauth/token`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({
        refresh_token: refreshToken,
        client_id: TRAKT_CLIENT_ID,
        redirect_uri: redirect,
        grant_type: 'refresh_token',
      }),
    });
    if (res.ok) return tokensFrom((await res.json()) as Record<string, unknown>);
    status = res.status;
    // Anything but "that grant is not valid" is Trakt being unwell, not a dead token.
    if (status !== 400 && status !== 401) throw new Error(`Trakt would not refresh the sign-in (${status}).`);
  }
  throw new TraktAuthError();
}

/**
 * An access token that will last the next few minutes, refreshed if it has to
 * be. Throws TraktAuthError when the device holds no Trakt sign-in or Trakt has
 * dropped it, which a caller reports as "sign in to Trakt again" and never as
 * an empty library.
 */
export async function traktAccessToken(now = Math.floor(Date.now() / 1000)): Promise<string> {
  const tokens = await loadTraktTokens();
  if (!tokens) throw new TraktAuthError('This device is not signed in to Trakt.', false);
  if (tokens.expiresAt - now > REFRESH_MARGIN_SECONDS) return tokens.accessToken;
  // ONE refresh at a time. Trakt rotates the refresh token, so a second caller
  // refreshing with the same old one is refused, and that reads as "sign in to
  // Trakt again". On the first open after the token runs out, the sync, both
  // Up next lists and the widget all ask at once.
  refreshing ??= withRefreshLock(() => refreshOnce(now)).finally(() => { refreshing = null; });
  return refreshing;
}

let refreshing: Promise<string> | null = null;

async function refreshOnce(now: number): Promise<string> {
  // Read again inside the lock: another tab may have refreshed while this one waited.
  const tokens = await loadTraktTokens();
  if (!tokens) throw new TraktAuthError('This device is not signed in to Trakt.', false);
  if (tokens.expiresAt - now > REFRESH_MARGIN_SECONDS) return tokens.accessToken;
  if (!tokens.refreshToken) throw new TraktAuthError();
  const fresh = await refreshTokens(tokens.refreshToken);
  // Trakt rotates the refresh token. Losing the new one strands the device.
  await saveTraktTokens({ ...fresh, refreshToken: fresh.refreshToken ?? tokens.refreshToken });
  return fresh.accessToken;
}

/**
 * In a browser, two tabs share the stored tokens, so the refresh is also held
 * behind a Web Lock for as long as it takes. Only that long: a lock held for a
 * tab's lifetime is what deadlocked the database once (AGENTS.md).
 */
function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: { request: (name: string, fn: () => Promise<T>) => Promise<T> } } }).navigator?.locks;
  return locks ? locks.request('fandex-trakt-refresh', task) : task();
}

function apiHeaders(accessToken: string): Record<string, string> {
  return {
    ...JSON_HEADERS,
    'trakt-api-version': '2',
    'trakt-api-key': TRAKT_CLIENT_ID,
    Authorization: `Bearer ${accessToken}`,
  };
}

/**
 * Every page of a Trakt list.
 *
 * ⚠️ THROWS on any page that fails, and that is the point. What this returns
 * decides what gets deleted (traktSync.ts), so "the pages that worked" would
 * read as "the person removed the rest". Trakt answers the first page only
 * unless the page count header is followed, which once capped a library at 100.
 */
export async function traktList(endpoint: string, accessToken: string, limit = 250): Promise<unknown[]> {
  const sep = endpoint.includes('?') ? '&' : '?';
  const out: unknown[] = [];
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const res = await fetch(`${BASE}${endpoint}${sep}page=${page}&limit=${limit}`, { headers: apiHeaders(accessToken) });
    if (res.status === 401 || res.status === 403) throw new TraktAuthError();
    if (!res.ok) throw new Error(`Trakt answered ${res.status} for ${endpoint}.`);
    pages = Number(res.headers.get('x-pagination-page-count')) || 1;
    const data: unknown = await res.json();
    if (!Array.isArray(data)) throw new Error(`Trakt answered ${endpoint} with something that is not a list.`);
    out.push(...data);
  }
  return out;
}

/** One Trakt answer that is not a list. Throws on any failure, as traktList does. */
export async function traktGet(endpoint: string, accessToken: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${endpoint}`, { headers: apiHeaders(accessToken) });
  } catch (e) {
    // In a browser a request Trakt refuses before it starts looks exactly like
    // no network: Trakt rate-limits the preflight too (429), and the browser
    // reports that as a failed fetch. If the browser says it is online, the
    // refusal is Trakt's. Seen on fandex.org, 2026-10-11 (SM55).
    // Only a browser has `navigator.onLine`. On a phone there is no preflight
    // to refuse, so a failed fetch there really is the network.
    const online = (globalThis as { navigator?: { onLine?: boolean } }).navigator?.onLine;
    if (online === true) throw new TraktBusyError();
    throw e;
  }
  if (res.status === 429) throw new TraktBusyError();
  if (res.status === 401 || res.status === 403) throw new TraktAuthError();
  if (!res.ok) throw new Error(`Trakt answered ${res.status} for ${endpoint}.`);
  return res.json();
}

/**
 * A write to Trakt: a rating, the watchlist, the history. Throws with Trakt's
 * status on failure. Answers Trakt's body, whose `not_found` lists what it
 * could not match (see traktMissed).
 */
export async function traktPost(endpoint: string, accessToken: string, body: unknown): Promise<unknown> {
  const res = await fetch(`${BASE}${endpoint}`, { method: 'POST', headers: apiHeaders(accessToken), body: JSON.stringify(body) });
  if (res.status === 401 || res.status === 403) throw new TraktAuthError();
  // 420 is Trakt's "this account is at its limit" (watchlist and rating caps on free accounts).
  if (res.status === 420) throw new Error('Your Trakt account is at its limit, so this did not save there.');
  if (!res.ok) throw new Error(`Trakt answered ${res.status}.`);
  return res.json().catch(() => null);
}

/**
 * Whether a Trakt write answered 201 and still stored nothing for some entry:
 * Trakt lists ids it could not match under `not_found` and says OK anyway. A
 * row saved as "trakt" for such a title is one Trakt does not hold, which the
 * next sync then deletes.
 */
export function traktMissed(answer: unknown): boolean {
  const nf = (answer as { not_found?: Record<string, unknown> } | null)?.not_found;
  if (!nf || typeof nf !== 'object') return false;
  return Object.values(nf).some((v) => Array.isArray(v) && v.length > 0);
}

/** The TMDB ids of the films and shows a Trakt write listed under `not_found`. */
export function missedTmdbIds(answer: unknown): number[] {
  const nf = (answer as { not_found?: { movies?: unknown; shows?: unknown } } | null)?.not_found;
  const out: number[] = [];
  for (const list of [nf?.movies, nf?.shows]) {
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      const id = Number((e as { ids?: { tmdb?: unknown } })?.ids?.tmdb);
      if (Number.isInteger(id)) out.push(id);
    }
  }
  return out;
}
