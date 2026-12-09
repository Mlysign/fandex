import { describe, expect, it, vi } from 'vitest';

/** SHA-256 as base64, by Web Crypto: what expo-crypto's digestStringAsync gives on a phone. */
const sha256Base64 = async (data: string) =>
  btoa(String.fromCharCode(...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)))));

vi.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(n).fill(7),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { BASE64: 'base64' },
  digestStringAsync: (_alg: string, data: string) => sha256Base64(data),
}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('~/lib/config', () => ({ DISCORD_CLIENT_ID: '1200000000000000001', GOOGLE_CLIENT_ID: '' }));

const { discordAuthorizeUrl, readDiscordReturn } = await import('./discord');

const pending = { state: 'abc', returnTo: '/calendar' };

describe('reading what Discord sent back', () => {
  it('takes the token when the state is the one this sign-in made', () => {
    expect(readDiscordReturn('#token_type=Bearer&access_token=tok&expires_in=604800&scope=identify&state=abc', pending))
      .toEqual({ ok: true, accessToken: 'tok', returnTo: '/calendar' });
  });

  it('refuses a token that comes back with another state, or to a tab that started nothing', () => {
    // A token planted in this browser to sign it in to somebody else's account.
    expect(readDiscordReturn('#access_token=tok&state=evil', pending)).toMatchObject({ ok: false, reason: 'unknown' });
    expect(readDiscordReturn('#access_token=tok&state=abc', null)).toMatchObject({ ok: false, reason: 'unknown', returnTo: '/profile' });
  });

  it('reads "no" at Discord as a decision, not a failure', () => {
    expect(readDiscordReturn('#error=access_denied&state=abc', pending)).toEqual({ ok: false, reason: 'declined', returnTo: '/calendar' });
  });

  it('never returns to a return screen or another site', () => {
    expect(readDiscordReturn('#access_token=t&state=abc', { state: 'abc', returnTo: '/auth/discord' }).returnTo).toBe('/profile');
    expect(readDiscordReturn('#access_token=t&state=abc', { state: 'abc', returnTo: '//evil.example' }).returnTo).toBe('/profile');
  });
});

describe("Discord's sign-in address", () => {
  it('asks for who you are and nothing else, as a token', () => {
    const url = new URL(discordAuthorizeUrl({ clientId: '1200000000000000001', redirectUri: 'https://fandex.org/auth/discord', state: 's' }));
    expect(url.origin + url.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: '1200000000000000001', redirect_uri: 'https://fandex.org/auth/discord', response_type: 'token', scope: 'identify', state: 's',
    });
  });
});

describe("a phone's sign-in, returned through the site (2026-10-24)", () => {
  it('is handed on to the app only when its state is an app state', async () => {
    const { appReturnUrl, DISCORD_APP_STATE_PREFIX } = await import('~/lib/discord');
    expect(appReturnUrl(`#access_token=t&state=${DISCORD_APP_STATE_PREFIX}abc`)).toBe(`fandex://auth/discord#access_token=t&state=${DISCORD_APP_STATE_PREFIX}abc`);
    expect(appReturnUrl('#access_token=t&state=abc')).toBeNull();
    expect(appReturnUrl('#error=access_denied')).toBeNull();
  });

  it("hands a phone's code on in the query, as it came (0.3.84)", async () => {
    const { appReturnUrl } = await import('~/lib/discord');
    expect(appReturnUrl('?code=c&state=app.abc')).toBe('fandex://auth/discord?code=c&state=app.abc');
    expect(appReturnUrl('?code=c&state=abc')).toBeNull();
  });
});

describe("a phone's sign-in: a code and PKCE (0.3.84, audit B3)", () => {
  it('asks for a code under an app state, with an S256 challenge of a verifier it keeps', async () => {
    const { startDiscordAppSignIn, DISCORD_APP_STATE_PREFIX } = await import('~/lib/discord');
    const asked = await startDiscordAppSignIn('1200000000000000001');
    const q = Object.fromEntries(new URL(asked.url).searchParams);
    expect(q).toMatchObject({ response_type: 'code', scope: 'identify', redirect_uri: 'https://fandex.org/auth/discord', code_challenge_method: 'S256', state: asked.state });
    expect(asked.state.startsWith(DISCORD_APP_STATE_PREFIX)).toBe(true);
    // The verifier itself never goes into the address; only its hash does.
    expect(asked.url).not.toContain(asked.verifier);
    // Checked against a fixed value too: S256 of "abc" is a known constant (RFC 7636's own method).
    expect(await sha256Base64('abc')).toBe('ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=');
    const expected = (await sha256Base64(asked.verifier)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(q.code_challenge).toBe(expected);
  });

  it('takes a code only under its own state, and reads "no" as a decision', async () => {
    const { readDiscordCodeReturn } = await import('~/lib/discord');
    expect(readDiscordCodeReturn('fandex://auth/discord?code=c1&state=app.s', 'app.s')).toEqual({ ok: true, code: 'c1' });
    expect(readDiscordCodeReturn('fandex://auth/discord?code=c1&state=app.other', 'app.s')).toEqual({ ok: false, reason: 'unknown' });
    expect(readDiscordCodeReturn('fandex://auth/discord?error=access_denied&state=app.s', 'app.s')).toEqual({ ok: false, reason: 'declined' });
    // An older app's token in a fragment is not a code.
    expect(readDiscordCodeReturn('fandex://auth/discord#access_token=t&state=app.s', 'app.s')).toEqual({ ok: false, reason: 'unknown' });
  });

  it('exchanges the code with the verifier and no secret', async () => {
    const { exchangeDiscordCode } = await import('~/lib/discord');
    const seen: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return Response.json({ access_token: 'tok', token_type: 'Bearer', scope: 'identify' });
    }) as unknown as typeof fetch;
    expect(await exchangeDiscordCode('1200000000000000001', 'c1', 'v1', fake)).toBe('tok');
    expect(seen[0].url).toBe('https://discord.com/api/oauth2/token');
    const body = Object.fromEntries(new URLSearchParams(String(seen[0].init.body)));
    expect(body).toEqual({ grant_type: 'authorization_code', code: 'c1', redirect_uri: 'https://fandex.org/auth/discord', client_id: '1200000000000000001', code_verifier: 'v1' });
    expect(JSON.stringify(seen[0].init.headers)).not.toMatch(/authorization/i);
  });

  it('throws when Discord refuses the exchange or sends no token', async () => {
    const { exchangeDiscordCode } = await import('~/lib/discord');
    const answer = (r: Response) => (async () => r) as unknown as typeof fetch;
    await expect(exchangeDiscordCode('1', 'c', 'v', answer(Response.json({ error: 'invalid_grant' }, { status: 400 })))).rejects.toThrow('(400)');
    await expect(exchangeDiscordCode('1', 'c', 'v', answer(Response.json({})))).rejects.toThrow('no token');
  });
});
