// Discord. Sign-in only: Discord holds no library. Back since 2026-10-17 (the
// Railway site had it; the new stack did not).
//
// Discord's implicit grant, scope `identify`: the page (or, on a phone, a
// browser sheet) goes to Discord, the person says yes, and Discord sends it back
// with an access token after the `#`. The Worker asks Discord whose token it is
// and which app it was issued to, and refuses one issued to any other app
// (worker/src/auth/verify.ts). No client secret exists on either side.
//
// The token in the address is what `state` protects: it is made here, kept in
// this tab (or this sign-in, on a phone), and a return carrying another is not
// used. That stops a token planted in somebody's browser from signing them in to
// the planter's account.
//
// Discord sends back only to addresses listed on the application, exactly:
// https://fandex.org/auth/discord, http://localhost:8081/auth/discord and
// fandex://auth/discord. Until those are listed the button stays hidden: a
// build without EXPO_PUBLIC_DISCORD_CLIENT_ID has none (docs/app.md).

import * as Crypto from 'expo-crypto';
import { DISCORD_CLIENT_ID } from '~/lib/config';
import { safeReturnPath } from '~/lib/google';

export const DISCORD_RETURN_PATH = '/auth/discord';
/** Where the phone's browser sheet returns to in the end. */
export const DISCORD_APP_REDIRECT = 'fandex://auth/discord';
/**
 * Where Discord sends the PHONE's sign-in: the site, which passes it on to the
 * app. Discord gives an implicit-grant token only to an https address: sent to
 * fandex://auth/discord it answered "Redirect URI is not supported by client"
 * after the person had said yes (Nils, 2026-10-24), though the address is listed.
 */
export const DISCORD_SITE_REDIRECT = `https://fandex.org${DISCORD_RETURN_PATH}`;
/** A phone's `state` starts with this, which is how the site knows to pass the answer on. */
export const DISCORD_APP_STATE_PREFIX = 'app.';

/**
 * The app address a return to the site belongs to, or null when it is the
 * site's own. `answer` is what came after the address: a `?query` (a phone's
 * code, since 0.3.84) or a `#fragment` (an older app's token), kept as it came.
 */
export function appReturnUrl(answer: string): string | null {
  const mark = answer.startsWith('?') ? '?' : '#';
  const bare = answer.replace(/^[?#]/, '');
  const state = new URLSearchParams(bare).get('state');
  return state?.startsWith(DISCORD_APP_STATE_PREFIX) ? `${DISCORD_APP_REDIRECT}${mark}${bare}` : null;
}
const AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';
const PENDING_KEY = 'fandex.discord.pending';

export interface PendingDiscordSignIn {
  state: string;
  returnTo: string;
}

export type DiscordReturn =
  | { ok: true; accessToken: string; returnTo: string }
  | { ok: false; reason: 'declined' | 'unknown'; returnTo: string };

export function discordAvailable(): boolean {
  return DISCORD_CLIENT_ID.length > 0;
}

/** Discord's sign-in page for this app. */
export function discordAuthorizeUrl(opts: { clientId: string; redirectUri: string; state: string }): string {
  const q = new URLSearchParams({
    client_id: opts.clientId,
    redirect_uri: opts.redirectUri,
    response_type: 'token',
    // Who you are, nothing else: no email, no servers, no messages.
    scope: 'identify',
    state: opts.state,
  });
  return `${AUTHORIZE_URL}?${q.toString()}`;
}

/** Read what Discord sent back. `fragment` is the part of the address after `#`. */
export function readDiscordReturn(fragment: string, pending: PendingDiscordSignIn | null): DiscordReturn {
  const returnTo = safeReturnPath(pending?.returnTo);
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  if (!pending || !pending.state || params.get('state') !== pending.state) return { ok: false, reason: 'unknown', returnTo };
  if (params.get('error')) return { ok: false, reason: params.get('error') === 'access_denied' ? 'declined' : 'unknown', returnTo };
  const accessToken = params.get('access_token');
  if (!accessToken) return { ok: false, reason: 'unknown', returnTo };
  return { ok: true, accessToken, returnTo };
}

export function newState(): string {
  return Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ── The phone's side: a code and PKCE (0.3.84, audit row B3) ─────────────────
//
// Until 0.3.83 the phone used the same implicit grant as the browser, and the
// site handed Discord's TOKEN on to fandex://auth/discord. Any app can register
// fandex://, so one picked in Android's chooser got a token that signs in as
// the person. Now the phone asks for a CODE, and only the verifier this app
// keeps can turn it into a token: the hand-on carries nothing usable. Discord
// takes the exchange with no client secret when it carries an S256 verifier
// (its docs, and `token_endpoint_auth_methods_supported` holding `none`).
// The browser keeps the implicit grant: there the token never leaves the tab.

const TOKEN_URL = 'https://discord.com/api/oauth2/token';
const base64Url = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export interface DiscordAppSignIn {
  /** Discord's sign-in page to open in the browser sheet. */
  url: string;
  /** Starts with DISCORD_APP_STATE_PREFIX, so the site hands the answer on. */
  state: string;
  /** Never leaves this device. The code is worth nothing without it. */
  verifier: string;
}

export async function startDiscordAppSignIn(clientId: string): Promise<DiscordAppSignIn> {
  const state = `${DISCORD_APP_STATE_PREFIX}${newState()}`;
  const verifier = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  const challenge = base64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }),
  );
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: DISCORD_SITE_REDIRECT,
    response_type: 'code',
    scope: 'identify',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return { url: `${AUTHORIZE_URL}?${q.toString()}`, state, verifier };
}

export type DiscordCodeReturn = { ok: true; code: string } | { ok: false; reason: 'declined' | 'unknown' };

/** Read the address the sheet came back with. Only a code under this sign-in's own state is taken. */
export function readDiscordCodeReturn(url: string, state: string): DiscordCodeReturn {
  const query = url.split('#')[0].split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  if (!state || params.get('state') !== state) return { ok: false, reason: 'unknown' };
  if (params.get('error')) return { ok: false, reason: params.get('error') === 'access_denied' ? 'declined' : 'unknown' };
  const code = params.get('code');
  return code ? { ok: true, code } : { ok: false, reason: 'unknown' };
}

/** Turn the code into an access token, with the verifier and no secret. Throws when Discord will not. */
export async function exchangeDiscordCode(clientId: string, code: string, verifier: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  const res = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: DISCORD_SITE_REDIRECT,
      client_id: clientId,
      code_verifier: verifier,
    }).toString(),
  });
  if (!res.ok) throw new Error(`Discord would not finish the sign-in (${res.status}).`);
  const d = (await res.json()) as { access_token?: unknown };
  if (typeof d.access_token !== 'string' || !d.access_token) throw new Error('Discord approved the sign-in but sent no token.');
  return d.access_token;
}

// ── The browser's side ───────────────────────────────────────────────────────

/** The fragment this page was opened with, read before anything else runs (as lib/google.ts does). */
const OPENED_WITH = typeof window !== 'undefined' && window.location?.pathname === DISCORD_RETURN_PATH ? window.location.hash : '';
/** A phone's code comes back in the query instead (0.3.84). */
const OPENED_WITH_QUERY = typeof window !== 'undefined' && window.location?.pathname === DISCORD_RETURN_PATH ? window.location.search : '';

/**
 * A phone's sign-in that came back to the site: handed on to the app at once,
 * before anything else runs, and kept for the page's "Open the app" button in
 * case the browser wants a tap before it leaves for another app. A code from
 * 0.3.84 on, a token from an older app.
 */
export const APP_RETURN = (OPENED_WITH_QUERY ? appReturnUrl(OPENED_WITH_QUERY) : null) ?? (OPENED_WITH ? appReturnUrl(OPENED_WITH) : null);
if (APP_RETURN) window.location.replace(APP_RETURN);

/** Leave for Discord. The page unloads, so this only returns if something went wrong first. */
export function startDiscordWebSignIn(returnTo: string): void {
  if (!discordAvailable()) throw new Error('Discord sign-in is not set up in this build.');
  const pending: PendingDiscordSignIn = { state: newState(), returnTo: safeReturnPath(returnTo) };
  window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  window.location.assign(discordAuthorizeUrl({ clientId: DISCORD_CLIENT_ID, redirectUri: `${window.location.origin}${DISCORD_RETURN_PATH}`, state: pending.state }));
}

/** What came back, read once. The token is taken out of the address bar and history before anything is sent. */
export function takeDiscordReturn(): DiscordReturn {
  let pending: PendingDiscordSignIn | null = null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    window.sessionStorage.removeItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object' && typeof (parsed as PendingDiscordSignIn).state === 'string') {
      const p = parsed as PendingDiscordSignIn;
      pending = { state: p.state, returnTo: typeof p.returnTo === 'string' ? p.returnTo : '' };
    }
  } catch { /* No storage, or not ours: "nothing was started here". */ }
  const fragment = OPENED_WITH || window.location.hash;
  if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname);
  return readDiscordReturn(fragment, pending);
}
