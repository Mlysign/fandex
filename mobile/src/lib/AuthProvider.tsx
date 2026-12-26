// Who is signed in on this device, and the Trakt sign-in that gets them there.
//
// Two tokens, and they are different things:
//
//   the Fandex session   proves to the Worker which ACCOUNT this device is.
//                        Minted by the Worker, revocable there.
//   the Trakt tokens     let this device talk to Trakt as the person. They stay
//                        here. The Worker sees the access token once, to ask
//                        Trakt whose it is.
//
// Signing in with Trakt is: the person approves at trakt.tv (in a browser tab
// that returns to the app, or by confirming a code), the device receives Trakt
// tokens, hands the access token to the Worker, and gets a Fandex session back.
// After that the device pulls the account's rows.

import { useSQLiteContext } from 'expo-sqlite';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { api, ApiError, pendingMergeFrom, setSessionToken, type MergeResolution, type PendingMerge, type PrefsPatch, type Profile, type SignInResult } from '~/lib/api';
import { deviceRegion } from '~/lib/region';
import { DISCORD_CLIENT_ID, GOOGLE_CLIENT_ID, traktConfigured } from '~/lib/config';
import { GOOGLE_APP_REDIRECT, GOOGLE_APP_STATE_PREFIX, GOOGLE_SITE_ORIGIN, googleAuthorizeUrl, newGoogleSignIn, readGoogleReturn, startGoogleSignIn as startGoogleWebSignIn } from '~/lib/google';
import { DISCORD_APP_REDIRECT, exchangeDiscordCode, readDiscordCodeReturn, startDiscordAppSignIn, startDiscordWebSignIn } from '~/lib/discord';
import { STEAM_APP_REDIRECT, STEAM_APP_STATE_PREFIX, STEAM_SITE_ORIGIN, newSteamConnect, readSteamReturn, startSteamWebConnect, steamOpenIdUrl } from '~/lib/steam';
import { clearState, StaleSync, syncState } from '~/lib/stateSync';
import { ownGainsAccountKey } from '~/lib/db';
import { onRowsChangedElsewhere } from '~/lib/rowsBus';
import { secretDelete, secretGet, secretSet, SESSION_KEY } from '~/lib/storage';
import { publishWidget } from '~/lib/widget';
import {
  clearTraktTokens, codeFromRedirect, exchangeCode, loadTraktTokens, pollDeviceToken, requestDeviceCode, saveTraktTokens,
  isTraktReturn, startBrowserSignIn, TRAKT_APP_RETURN, TraktAuthError, traktSignInMessage, type TraktTokens,
} from '~/lib/trakt';
import { clearUpNext } from '~/lib/upNext';
import { isNetworkError } from '~/lib/network';
import { siteStatus } from '~/lib/siteStatus';
import { clearSteamSync, steamSyncedAt, syncSteam, type SteamSyncResult } from '~/lib/steamSync';
import { clearTraktSync, syncTrakt, traktSyncedAt, TraktSyncRefused, type TraktSyncResult } from '~/lib/traktSync';
import { t } from '~/lib/i18n/core';


export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

/** What the last sign-in on this device did, as the Worker answered it. `at` tells two apart. */
export interface LastSignIn { outcome: SignInResult['outcome']; at: number }

export type TraktFlow =
  | { phase: 'idle' }
  | { phase: 'starting' }
  /** Waiting for the person to approve `userCode` at `verificationUrl`. */
  | { phase: 'waiting'; userCode: string; verificationUrl: string; expiresAt: number }
  | { phase: 'finishing' }
  | { phase: 'error'; message: string };

interface Auth {
  status: AuthStatus;
  /** Null while signed in but offline: the device knows it has a session and nothing more. */
  profile: Profile | null;
  trakt: TraktFlow;
  /** The platform's default: Trakt's page in a browser tab on Android, a code on the web. */
  startTraktSignIn: () => void;
  /** The code flow, for when the browser one does not come back. */
  startTraktCodeSignIn: () => void;
  cancelTraktSignIn: () => void;
  /**
   * Trade what Google sent back for a Fandex session (lib/google.ts). For an
   * account that is already signed in it adds Google as a way in. Throws with
   * the reason, in words, when it did not work.
   */
  finishGoogleSignIn: (idToken: string, secret: string) => Promise<SignInResult['outcome'] | null>;
  /**
   * Google (lib/google.ts). In a browser the page leaves for Google and
   * `/auth/google` calls `finishGoogleSignIn`; on a phone a browser sheet opens
   * and this finishes the sign-in itself. Throws with the reason, in words.
   */
  startGoogleSignIn: (returnTo: string) => Promise<void>;
  /**
   * Discord (lib/discord.ts). In a browser the page leaves for Discord and
   * `/auth/discord` calls `finishDiscordSignIn`; on a phone a browser sheet
   * opens and this finishes the sign-in itself. Throws with the reason, in words.
   */
  startDiscordSignIn: (returnTo: string) => Promise<void>;
  finishDiscordSignIn: (accessToken: string) => Promise<SignInResult['outcome'] | null>;
  /**
   * Connect a Steam account to the signed-in one (lib/steam.ts). Never a way
   * in: the Worker refuses it without a session. In a browser the page leaves
   * for Steam and `/auth/steam` calls `finishSteamConnect`; on a phone a
   * browser sheet opens and this finishes it itself. Throws with the reason.
   */
  startSteamConnect: (returnTo: string) => Promise<void>;
  finishSteamConnect: (params: Record<string, string>, secret: string) => Promise<SignInResult['outcome'] | null>;
  /** The store reviewer's demo account (app/auth/review.tsx). Throws the ApiError when it did not work. */
  reviewSignIn: (username: string, password: string) => Promise<void>;
  /** Sign in as a test account. Only against a Worker on this machine; anywhere else it reports that there is none. */
  devSignIn: (account: string) => Promise<void>;
  /** Connect a test account to the signed-in one (a local Worker only), as connecting Discord would. Throws with the reason. */
  devConnect: (account: string) => Promise<void>;
  /** This device only; `everywhere` signs out every device on the account. */
  signOut: (options?: { everywhere?: boolean }) => Promise<void>;
  /** Pulling your rows from the Worker. */
  rowsSyncing: boolean;
  rowsError: string | null;
  /** Bumped whenever the device's copy of your rows changes, so a list can re-query. */
  rowsRevision: number;
  syncRows: () => void;
  /** A screen wrote to the device's copy of your rows (a rating, the wishlist). */
  rowsChanged: () => void;
  traktSync: TraktSyncState;
  syncTraktNow: () => void;
  /** Steam, for an account that has it connected: read by the Worker, compared on this device. */
  steamSync: SteamSyncState;
  syncSteamNow: () => void;
  /** The country release dates and "where to watch" use: the account's, or the device's until one is chosen. */
  region: string;
  /** Save a preference to the account. Throws when it did not save. */
  savePrefs: (patch: PrefsPatch) => Promise<void>;
  /** Remove a way of signing in and the rows that came from it. Throws with the reason when refused. */
  disconnect: (provider: string) => Promise<void>;
  /** Delete the account and everything Fandex holds for it, then forget it on this device. */
  deleteAccount: () => Promise<void>;
  /**
   * A way in the person just added belongs to ANOTHER Fandex account, and both
   * hold some of the same titles. Settings shows the form; nothing has changed
   * until they choose. Null when there is nothing to decide.
   */
  pendingMerge: PendingMerge | null;
  /** Join the two accounts, keeping one side's copy where both hold a title. Throws with the reason in words. */
  completeMerge: (resolution: MergeResolution) => Promise<void>;
  /** Leave both accounts as they are. */
  cancelMerge: () => void;
  /**
   * The last sign-in made on this device while the app ran (null after a
   * restart or a sign-out). The layout lands a fresh sign-in on Home.
   */
  lastSignIn: LastSignIn | null;
  /** The account was made by the sign-in just now, and its first-run questions are still to be asked (components/Onboarding.tsx). */
  onboarding: boolean;
  /** The questions were opened by hand from Settings' Admin card on an account that exists: nothing answered is saved as a setting. */
  onboardingReplay: boolean;
  endOnboarding: () => void;
  /** Open the first-run questions again, as a new account sees them (Settings, Admin). */
  replayOnboarding: () => void;
}

export interface SteamSyncState {
  running: boolean;
  /** Why the last run did not finish, in words. Nothing was deleted. */
  error: string | null;
  last: SteamSyncResult | null;
  /** Unix ms of the last run that finished. */
  syncedAt: number | null;
}

export interface TraktSyncState {
  running: boolean;
  /** Why the last run did not finish, in words. Nothing was deleted. */
  error: string | null;
  /** Trakt dropped this device's sign-in. Only signing in to Trakt again fixes it. */
  needsSignIn: boolean;
  /**
   * Whether this device holds a Trakt sign-in; null until it has looked. An
   * account signed in with Google can have Trakt connected and still hold no
   * Trakt tokens here, because they never leave the device that got them.
   */
  onDevice: boolean | null;
  last: TraktSyncResult | null;
  /** Unix ms of the last run that finished. */
  syncedAt: number | null;
}

/** A sync on opening the app runs when the last one is older than this. */
const TRAKT_STALE_MS = 6 * 60 * 60 * 1000;
/** Coming back to the app asks for your rows again only when the last ask is older than this. */
const FOREGROUND_PULL_MS = 60 * 1000;
/** A build made with this set works out what a sync would change, logs the counts, and writes nothing. */
const TRAKT_SYNC_DRY_RUN = process.env.EXPO_PUBLIC_TRAKT_SYNC_DRY_RUN === '1';

const Ctx = createContext<Auth | null>(null);

const PROVIDER_NAMES: Record<string, string> = { trakt: 'Trakt', google: 'Google', discord: 'Discord', steam: 'Steam' };
const providerName = (p: string) => PROVIDER_NAMES[p] ?? p;

function signInMessage(e: unknown, provider: 'Trakt' | 'Google' | 'Discord' | 'Steam' = 'Trakt'): string {
  if (e instanceof ApiError) {
    switch (e.code) {
      case 'offline': return t('No connection. Try again when you are online.');
      case 'identity-rejected': return t('{provider} did not confirm the sign-in. Try again.', { provider });
      case 'provider-unavailable': return t('{provider} is not answering right now. Try again in a minute.', { provider });
      case 'rate-limited': return t('Too many attempts. Give it a minute.');
      // The Worker's switches for a day its budgets cannot carry (worker/src/auth/signin.ts).
      case 'signups-closed': return t('Fandex is not taking new accounts right now. Try again tomorrow.');
      case 'budget-exhausted': return t('Fandex cannot join accounts right now. Try again tomorrow.');
      // Reached only from an older Worker that sends no account sides: a
      // merge the form can show never throws (see adoptMerge).
      case 'merge-required':
        return t('This {provider} account already belongs to another Fandex account. Sign in with it to use that account.', { provider });
      // Both accounts already sign in with the same provider, so the one being
      // joined has nowhere to land. The person has to choose which keeps it.
      case 'provider-taken': {
        const both = typeof e.body.conflict === 'string' ? providerName(e.body.conflict) : provider;
        return t('This {provider} account belongs to another Fandex account, and both accounts sign in with {both}. Disconnect {both} on one of them first, then try again.', { provider, both });
      }
    }
  }
  // A request that never got an answer. The runtime's own words for it ("Failed to fetch", "fetch failed: java.net…") help nobody.
  if (isNetworkError(e)) return t('Could not reach {provider}. Check your connection and try again.', { provider });
  return e instanceof Error ? e.message : t('The sign-in did not finish.');
}

/**
 * Bumped whenever the session token changes: a sign-in, a sign-out, a join, a
 * disconnect (which replaces the token). A pull or a Trakt sync captures it
 * when it starts and checks it before every write and before acting on a 401.
 * Without it, a disconnect's own pull in flight came back 401 with the old
 * token and signed the person out, and a pull outliving a sign-out put the
 * last account's rows back on the device. Module-level: there is one provider.
 */
const session = { current: 0 };
function setSession(token: string | null): void {
  session.current++;
  setSessionToken(token);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const [trakt, setTrakt] = useState<TraktFlow>({ phase: 'idle' });
  const [rowsSyncing, setRowsSyncing] = useState(false);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [rowsRevision, setRowsRevision] = useState(0);
  // In memory only: the proof inside lasts minutes, and a reload simply asks
  // the person to connect again. When Trakt was the way being added, its tokens
  // wait here too, so a joined account keeps syncing Trakt on this device.
  const [pendingMerge, setPendingMerge] = useState<(PendingMerge & { traktTokens?: TraktTokens }) | null>(null);
  const [lastSignIn, setLastSignIn] = useState<LastSignIn | null>(null);
  const [onboarding, setOnboarding] = useState(false);
  const [onboardingReplay, setOnboardingReplay] = useState(false);
  /** A sign-in went through: remember what it did, and start the first-run questions for an account it made. */
  const signedInAs = useCallback((outcome: SignInResult['outcome']) => {
    setLastSignIn({ outcome, at: Date.now() });
    if (outcome === 'created') { setOnboardingReplay(false); setOnboarding(true); }
  }, []);
  const endOnboarding = useCallback(() => { setOnboarding(false); setOnboardingReplay(false); }, []);
  const replayOnboarding = useCallback(() => { setOnboardingReplay(true); setOnboarding(true); }, []);

  /** A sign-in answered "these two accounts are one person's": keep it for the form, and say whether it was that. */
  const adoptMerge = useCallback((e: unknown, traktTokens?: TraktTokens): boolean => {
    if (!(e instanceof ApiError) || e.code !== 'merge-required') return false;
    const pending = pendingMergeFrom(e.body);
    if (!pending) return false;
    setPendingMerge({ ...pending, traktTokens });
    return true;
  }, []);

  /** Bumped to abandon a sign-in in progress: a poll that wakes up later sees it and stops. */
  const flow = useRef(0);
  const pulling = useRef(false);
  /** A pull asked for while one ran: run again after it, forced if any caller forced. */
  const pullAgain = useRef<null | { force: boolean }>(null);
  /** When the last pull started, so coming back to the app does not ask every few seconds. */
  const lastPull = useRef(0);
  // Set once `forget` exists, below. A pull the Worker answers 401 means this
  // session was signed out on another device: "Sign out" there signs out every
  // device, and until this a running app only found out on its next start (SM77).
  const onRevoked = useRef<() => void>(() => undefined);

  const pullRows = useCallback(async (force = false): Promise<void> => {
    if (pulling.current) {
      // Not dropped: a disconnect's forced pull must still run after the one in flight.
      pullAgain.current = { force: force || !!pullAgain.current?.force };
      return;
    }
    pulling.current = true;
    lastPull.current = Date.now();
    setRowsSyncing(true);
    setRowsError(null);
    const mine = session.current;
    const stillCurrent = () => session.current === mine;
    try {
      const res = await syncState(db, force, stillCurrent);
      if (res.changed) setRowsRevision((r) => r + 1);
    } catch (e) {
      if (e instanceof StaleSync || !stillCurrent()) return;
      if (e instanceof ApiError && e.status === 401) {
        onRevoked.current();
        return;
      }
      // The old rows are still there: a failed pull writes nothing.
      console.warn('rows_pull_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      setRowsError(e instanceof ApiError && e.code === 'offline'
        ? t('No connection. Showing what is already on this device.')
        : t('Could not refresh your library.'));
    } finally {
      pulling.current = false;
      setRowsSyncing(false);
      const again = pullAgain.current;
      pullAgain.current = null;
      if (again) void pullRows(again.force);
    }
  }, [db]);

  // ── Trakt, synced from this device ──
  const [traktSync, setTraktSync] = useState<TraktSyncState>({ running: false, error: null, needsSignIn: false, onDevice: null, last: null, syncedAt: null });
  const syncingTrakt = useRef(false);

  /** False when there is no Trakt on this device to sync from, so nothing ran. */
  const runTraktSync = useCallback(async (onlyIfStale: boolean): Promise<boolean> => {
    if (syncingTrakt.current) return true;
    if (!(await loadTraktTokens())) {
      // Signed in some other way, or this device has not signed in to Trakt yet:
      // there is no Trakt to sync from here.
      setTraktSync((s) => ({ ...s, onDevice: false }));
      return false;
    }
    const syncedAt = await traktSyncedAt(db);
    const site = await siteStatus();
    // A busy day (the site's status file) skips the automatic run of a device that
    // has synced before. A first sync still runs, and the button always does.
    if (onlyIfStale && syncedAt && (Date.now() - syncedAt < TRAKT_STALE_MS || site.busy)) {
      setTraktSync((s) => ({ ...s, syncedAt, onDevice: true }));
      return true;
    }
    syncingTrakt.current = true;
    setTraktSync((s) => ({ ...s, running: true, error: null, needsSignIn: false, onDevice: true }));
    const mine = session.current;
    const stillCurrent = () => session.current === mine;
    try {
      // An automatic run may skip the pull when Trakt says nothing moved; the Sync button never does.
      const last = await syncTrakt(db, { dryRun: TRAKT_SYNC_DRY_RUN, stillCurrent, skipIfUnchanged: onlyIfStale, episodes: site.episodeHistory });
      if (!stillCurrent()) return true;
      setTraktSync({ running: false, error: null, needsSignIn: false, onDevice: true, last, syncedAt: await traktSyncedAt(db) });
      // The rows on the device changed, and a title new to the catalog is now in
      // the pool. Rows pulled from the Worker first count too: a rating made on
      // another device, when Trakt itself had nothing new.
      if (last.rowsPulled || last.itemsChanged + last.itemsRemoved + last.episodesChanged + last.episodesRemoved > 0) setRowsRevision((r) => r + 1);
    } catch (e) {
      // Started for a session that has since gone: nothing of it is this one's to report.
      if (e instanceof StaleSync || !stillCurrent()) {
        setTraktSync((s) => ({ ...s, running: false }));
        return true;
      }
      if (e instanceof ApiError && e.status === 401) {
        setTraktSync((s) => ({ ...s, running: false }));
        onRevoked.current();
        return true;
      }
      // Whatever went wrong, nothing was deleted: see traktSync.ts.
      const needsSignIn = e instanceof TraktAuthError;
      const error =
        needsSignIn ? traktSignInMessage(e, '')
        : e instanceof TraktSyncRefused ? e.message
        : e instanceof ApiError && e.code === 'offline' ? t('No connection. Your library is unchanged.')
        : e instanceof ApiError && e.code === 'budget-exhausted' ? t('Fandex cannot save more changes until tomorrow.')
        : t('The Trakt sync did not finish. Your library is unchanged.');
      console.warn('trakt_sync_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      setTraktSync((s) => ({ ...s, running: false, error, needsSignIn }));
    } finally {
      syncingTrakt.current = false;
    }
    return true;
  }, [db]);

  // ── Steam, synced from this device through the Worker (lib/steamSync.ts) ──
  const [steamSync, setSteamSync] = useState<SteamSyncState>({ running: false, error: null, last: null, syncedAt: null });
  const syncingSteam = useRef(false);

  /** Runs only for an account that has Steam connected; there is no Steam sign-in on this device to need. */
  const runSteamSync = useCallback(async (onlyIfStale: boolean): Promise<void> => {
    if (syncingSteam.current) return;
    if (!profileRef.current?.identities.some((i) => i.provider === 'steam')) return;
    const syncedAt = await steamSyncedAt(db);
    if (onlyIfStale && syncedAt && (Date.now() - syncedAt < TRAKT_STALE_MS || (await siteStatus()).busy)) {
      setSteamSync((s) => ({ ...s, syncedAt }));
      return;
    }
    syncingSteam.current = true;
    setSteamSync((s) => ({ ...s, running: true, error: null }));
    const mine = session.current;
    const stillCurrent = () => session.current === mine;
    try {
      const last = await syncSteam(db, { stillCurrent });
      if (!stillCurrent()) return;
      setSteamSync({ running: false, error: null, last, syncedAt: await steamSyncedAt(db) });
      if (last.itemsChanged + last.itemsRemoved > 0) setRowsRevision((r) => r + 1);
    } catch (e) {
      if (e instanceof StaleSync || !stillCurrent()) { setSteamSync((s) => ({ ...s, running: false })); return; }
      if (e instanceof ApiError && e.status === 401) { setSteamSync((s) => ({ ...s, running: false })); onRevoked.current(); return; }
      // Whatever went wrong, nothing was deleted: see steamSync.ts.
      const error =
        e instanceof TraktSyncRefused ? e.message
        : e instanceof ApiError && e.code === 'steam-private' ? t('Steam did not share your games. In Steam, set your profile’s Game details to Public, then sync again.')
        : e instanceof ApiError && e.code === 'offline' ? t('No connection. Your library is unchanged.')
        : e instanceof ApiError && e.code === 'budget-exhausted' ? t('Fandex cannot ask Steam again until tomorrow.')
        : e instanceof ApiError && e.code === 'not-configured' ? t('Steam sync is not switched on yet.')
        : t('The Steam sync did not finish. Your library is unchanged.');
      console.warn('steam_sync_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      setSteamSync((s) => ({ ...s, running: false, error }));
    } finally {
      syncingSteam.current = false;
    }
  }, [db]);

  const forget = useCallback(async () => {
    setSession(null);
    await Promise.all([secretDelete(SESSION_KEY), clearTraktTokens(), clearState(db), clearTraktSync(db), clearSteamSync(db), clearUpNext(db)]);
    setTraktSync({ running: false, error: null, needsSignIn: false, onDevice: false, last: null, syncedAt: null });
    setSteamSync({ running: false, error: null, last: null, syncedAt: null });
    setProfile(null);
    setPendingMerge(null);
    setLastSignIn(null);
    setOnboarding(false);
    setOnboardingReplay(false);
    setRowsRevision((r) => r + 1);
    setStatus('signedOut');
  }, [db]);
  useEffect(() => { onRevoked.current = () => void forget(); }, [forget]);

  // On start: is there a session, and is it still good?
  useEffect(() => {
    let live = true;
    (async () => {
      const token = await secretGet(SESSION_KEY);
      if (!live) return;
      if (!token) {
        setStatus('signedOut');
        return;
      }
      setSession(token);
      try {
        const me = await api.me();
        if (!live) return;
        setProfile(me);
        profileRef.current = me; // before the syncs below ask whether Steam is connected
        setStatus('signedIn');
        // The Trakt sync pulls the rows itself first, so it replaces the plain
        // pull when there is a Trakt to sync and it is due.
        void pullRows().then(() => runTraktSync(true)).then(() => runSteamSync(true));
        // A widget placed before this build, or after the data was cleared, has no rows yet.
        void publishWidget(db);
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && e.status === 401) {
          // Revoked (signed out on another device) or the account is gone.
          await forget();
        } else {
          // Offline, or the Worker is down. The session may well still be good,
          // and the library on this device is still worth showing.
          setStatus('signedIn');
        }
      }
    })();
    return () => { live = false; };
  }, [db, forget, pullRows, runTraktSync, runSteamSync]);

  const cancelTraktSignIn = useCallback(() => {
    flow.current++;
    setTrakt({ phase: 'idle' });
  }, []);

  /** Trakt said yes: keep its tokens here, trade the access token for a Fandex session, pull the rows. */
  const finish = useCallback(async (tokens: TraktTokens, alive: () => boolean) => {
    setTrakt({ phase: 'finishing' });
    // The Worker first, the tokens second. Since an account can add Trakt while
    // signed in, the Worker can now say "that Trakt belongs to another account".
    // Tokens kept from a refused sign-in would sync that other person's Trakt
    // into this account on the next start.
    let result;
    try {
      result = await api.signInWithTrakt(tokens.accessToken);
    } catch (e) {
      // Not an error to show: Settings now asks which copy to keep.
      if (alive() && adoptMerge(e, tokens)) { setTrakt({ phase: 'idle' }); return; }
      throw e;
    }
    if (!alive()) return;
    await saveTraktTokens(tokens);
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    setProfile(await api.me().catch(() => null));
    setStatus('signedIn');
    signedInAs(result.outcome);
    setTrakt({ phase: 'idle' });
    void pullRows(true).then(() => runTraktSync(false)).then(() => runSteamSync(true));
  }, [adoptMerge, pullRows, runTraktSync, runSteamSync, signedInAs]);

  const startTraktBrowserSignIn = useCallback(() => {
    if (!traktConfigured()) {
      setTrakt({ phase: 'error', message: t('Trakt sign-in is not set up in this build.') });
      return;
    }
    const mine = ++flow.current;
    const alive = () => flow.current === mine;
    setTrakt({ phase: 'starting' });

    (async () => {
      try {
        const asked = await startBrowserSignIn();
        // Trakt's answer reaches the app one of two ways (lib/trakt.ts): the site's
        // https address itself on a Play install (App Links), or fandex:// handed on
        // by that page anywhere else. The auth session waits for the second only,
        // so this listener catches the first. Android resumes the app and delivers
        // the link close together, in either order, hence the short wait.
        let caught: string | null = null;
        const heard = Linking.addEventListener('url', ({ url }) => { if (!caught && isTraktReturn(url)) caught = url; });
        let returned: string | null;
        try {
          const result = await WebBrowser.openAuthSessionAsync(asked.url, TRAKT_APP_RETURN);
          if (result.type !== 'success' && !caught) await new Promise((r) => setTimeout(r, 1000));
          returned = result.type === 'success' ? result.url : caught;
        } finally {
          heard.remove();
        }
        if (!alive()) return;
        // The person closed the tab. Not an error: they are back where they started.
        if (!returned) { setTrakt({ phase: 'idle' }); return; }
        const code = codeFromRedirect(returned, asked.state);
        if (!code) {
          setTrakt({ phase: 'error', message: t('Trakt did not confirm the sign-in. Try again, or use a code instead.') });
          return;
        }
        setTrakt({ phase: 'finishing' });
        await finish(await exchangeCode(code, asked.verifier), alive);
      } catch (e) {
        if (alive()) setTrakt({ phase: 'error', message: signInMessage(e) });
      }
    })();
  }, [finish]);

  const startTraktCodeSignIn = useCallback(() => {
    if (!traktConfigured()) {
      setTrakt({ phase: 'error', message: t('Trakt sign-in is not set up in this build.') });
      return;
    }
    const mine = ++flow.current;
    const alive = () => flow.current === mine;
    setTrakt({ phase: 'starting' });

    (async () => {
      try {
        const code = await requestDeviceCode();
        if (!alive()) return;
        const expiresAt = Date.now() + code.expiresIn * 1000;
        setTrakt({ phase: 'waiting', userCode: code.userCode, verificationUrl: code.verificationUrl, expiresAt });

        let interval = Math.max(1, code.interval) * 1000;
        while (alive() && Date.now() < expiresAt) {
          await new Promise((r) => setTimeout(r, interval));
          if (!alive()) return;
          const poll = await pollDeviceToken(code.deviceCode);
          if (!alive()) return;

          if (poll.state === 'pending') continue;
          if (poll.state === 'slow-down') { interval += 2000; continue; }
          if (poll.state === 'denied') { setTrakt({ phase: 'error', message: t('The sign-in was declined on Trakt.') }); return; }
          if (poll.state === 'expired') break;

          await finish(poll.tokens, alive);
          return;
        }
        if (alive()) setTrakt({ phase: 'error', message: t('The code expired before it was approved. Start again for a new one.') });
      } catch (e) {
        if (alive()) setTrakt({ phase: 'error', message: signInMessage(e) });
      }
    })();
  }, [finish]);

  // A browser tab has no app address for Trakt to send the person back to, so
  // the web build signs in with a code.
  const startTraktSignIn = Platform.OS === 'web' ? startTraktCodeSignIn : startTraktBrowserSignIn;

  // Google has no flow to track here: the page left for Google and this is a
  // fresh page that came back (app/auth/google.tsx), holding what Google sent.
  const finishGoogleSignIn = useCallback(async (idToken: string, secret: string): Promise<SignInResult['outcome'] | null> => {
    let result;
    try {
      result = await api.signInWithGoogle(idToken, secret);
    } catch (e) {
      // The page goes on to Settings, which shows the form.
      if (adoptMerge(e)) return null;
      throw new Error(signInMessage(e, 'Google'));
    }
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    setProfile(await api.me().catch(() => null));
    setStatus('signedIn');
    signedInAs(result.outcome);
    // An account that also has Trakt on this device keeps syncing it; one that does not has nothing to sync.
    void pullRows(true).then(() => runTraktSync(true)).then(() => runSteamSync(true));
    return result.outcome;
  }, [adoptMerge, pullRows, runTraktSync, runSteamSync, signedInAs]);

  const startGoogleSignIn = useCallback(async (returnTo: string) => {
    if (Platform.OS === 'web') {
      await startGoogleWebSignIn(returnTo);
      return;
    }
    // A browser sheet that goes to Google, comes back to the site, and is handed
    // on to fandex://auth/google (lib/google.ts). The secret stays here.
    const { pending, nonce } = await newGoogleSignIn(returnTo, GOOGLE_APP_STATE_PREFIX);
    const url = googleAuthorizeUrl({ clientId: GOOGLE_CLIENT_ID, origin: GOOGLE_SITE_ORIGIN, state: pending.state, nonce });
    const result = await WebBrowser.openAuthSessionAsync(url, GOOGLE_APP_REDIRECT);
    // Closed without an answer: back where they started, not an error.
    if (result.type !== 'success') return;
    const back = readGoogleReturn(result.url.split('#')[1] ?? '', pending);
    if (!back.ok) {
      if (back.reason === 'declined') return;
      throw new Error('Google did not confirm the sign-in. Try again.');
    }
    await finishGoogleSignIn(back.idToken, back.secret);
  }, [finishGoogleSignIn]);

  const finishDiscordSignIn = useCallback(async (accessToken: string): Promise<SignInResult['outcome'] | null> => {
    let result;
    try {
      result = await api.signInWithDiscord(accessToken);
    } catch (e) {
      if (adoptMerge(e)) return null;
      throw new Error(signInMessage(e, 'Discord'));
    }
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    setProfile(await api.me().catch(() => null));
    setStatus('signedIn');
    signedInAs(result.outcome);
    // Discord brings no library. An account that has Trakt on this device keeps syncing it.
    void pullRows(true).then(() => runTraktSync(true)).then(() => runSteamSync(true));
    return result.outcome;
  }, [adoptMerge, pullRows, runTraktSync, runSteamSync, signedInAs]);

  const startDiscordSignIn = useCallback(async (returnTo: string) => {
    if (Platform.OS === 'web') {
      startDiscordWebSignIn(returnTo);
      return;
    }
    // A browser sheet that goes to Discord, comes back to the site, and is handed
    // on to fandex://auth/discord. What is handed on is a code, worth nothing
    // without the verifier this app keeps (lib/discord.ts, since 0.3.84).
    const asked = await startDiscordAppSignIn(DISCORD_CLIENT_ID);
    const result = await WebBrowser.openAuthSessionAsync(asked.url, DISCORD_APP_REDIRECT);
    // Closed without an answer: back where they started, not an error.
    if (result.type !== 'success') return;
    const back = readDiscordCodeReturn(result.url, asked.state);
    if (!back.ok) {
      if (back.reason === 'declined') return;
      throw new Error('Discord did not confirm the sign-in. Try again.');
    }
    let accessToken: string;
    try {
      accessToken = await exchangeDiscordCode(DISCORD_CLIENT_ID, back.code, asked.verifier);
    } catch (e) {
      throw new Error(signInMessage(e, 'Discord'));
    }
    await finishDiscordSignIn(accessToken);
  }, [finishDiscordSignIn]);

  const finishSteamConnect = useCallback(async (params: Record<string, string>, secret: string): Promise<SignInResult['outcome'] | null> => {
    let result;
    try {
      result = await api.connectSteam(params, secret);
    } catch (e) {
      if (adoptMerge(e)) return null;
      if (e instanceof ApiError && e.code === 'unauthorized') throw new Error('Sign in first, then connect Steam.');
      throw new Error(signInMessage(e, 'Steam'));
    }
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    const me = await api.me().catch(() => null);
    setProfile(me);
    profileRef.current = me; // before the sync below asks whether Steam is connected
    setStatus('signedIn');
    signedInAs(result.outcome);
    // The first pull of the Steam library, now and not when it next goes stale.
    void pullRows(true).then(() => runSteamSync(false));
    return result.outcome;
  }, [adoptMerge, pullRows, runSteamSync, signedInAs]);

  const startSteamConnect = useCallback(async (returnTo: string) => {
    if (Platform.OS === 'web') {
      await startSteamWebConnect(returnTo);
      return;
    }
    // A browser sheet that goes to Steam, comes back to the site, and is handed
    // on to fandex://auth/steam: Steam's answer names the page it was made for,
    // and the Worker accepts only our own site's.
    const pending = await newSteamConnect(returnTo, STEAM_APP_STATE_PREFIX);
    const url = steamOpenIdUrl({ origin: STEAM_SITE_ORIGIN, state: pending.state });
    const result = await WebBrowser.openAuthSessionAsync(url, STEAM_APP_REDIRECT);
    // Closed without an answer: back where they started, not an error.
    if (result.type !== 'success') return;
    const back = readSteamReturn(result.url.split('?')[1] ?? '', pending);
    if (!back.ok) {
      if (back.reason === 'declined') return;
      throw new Error('Steam did not confirm the sign-in. Try again.');
    }
    await finishSteamConnect(back.params, back.secret);
  }, [finishSteamConnect]);

  /**
   * Become an account that has no provider behind it: a test account or the
   * reviewer's. No Trakt tokens are kept, on purpose: with none, a rating goes
   * to that account and nowhere else.
   */
  const adoptPlainSession = useCallback(async (ask: () => Promise<SignInResult>) => {
    const result = await ask();
    await clearTraktTokens();
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    setProfile(await api.me().catch(() => null));
    setStatus('signedIn');
    signedInAs(result.outcome);
    // Its Trakt tokens were cleared above, so Settings can say so at once.
    setTraktSync((s) => ({ ...s, onDevice: false }));
    void pullRows(true);
  }, [pullRows, signedInAs]);

  const reviewSignIn = useCallback(
    (username: string, password: string) => adoptPlainSession(() => api.reviewSignIn(username, password)),
    [adoptPlainSession],
  );

  /** Sign in as a test account, on a developer's Worker (worker/src/devLogin.ts). */
  const devSignIn = useCallback(async (account: string) => {
    setTrakt({ phase: 'finishing' });
    try {
      await adoptPlainSession(() => api.devSignIn(account));
      setTrakt({ phase: 'idle' });
    } catch (e) {
      setTrakt({ phase: 'error', message: e instanceof ApiError && e.status === 404 ? t('This Worker has no test accounts. Start it with DEV_LOGIN=1 in .dev.vars.') : t('The test sign-in did not work.') });
    }
  }, [adoptPlainSession]);

  const devConnect = useCallback(async (account: string) => {
    let result;
    try {
      result = await api.devConnect(account);
    } catch (e) {
      if (adoptMerge(e)) return;
      throw new Error(signInMessage(e, 'Discord'));
    }
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    setProfile(await api.me().catch(() => null));
    void pullRows(true);
  }, [adoptMerge, pullRows]);

  const signOut = useCallback(async (options?: { everywhere?: boolean }) => {
    flow.current++;
    // Tell the Worker first, while the token still works. If that fails (no
    // connection) the device still forgets everything: signing out must not be
    // something that can fail. Only "everywhere" ends the other devices'
    // sessions (Nils, 2026-10-23); this device's is the token it forgets.
    await api.logout(!!options?.everywhere).catch(() => undefined);
    await forget();
    setTrakt({ phase: 'idle' });
  }, [forget]);

  const fallbackRegion = useMemo(deviceRegion, []);
  const region = profile?.user.country ?? fallbackRegion;

  const savePrefs = useCallback(async (patch: PrefsPatch) => {
    setProfile(await api.savePrefs(patch));
  }, []);

  const disconnect = useCallback(async (provider: string) => {
    // The old token dies on the Worker the moment it handles this, so a pull in
    // flight can come back 401 before this answer does. Moving the session on
    // first makes that pull stale instead of a sign-out.
    session.current++;
    const out = await api.disconnect(provider);
    // The old token died with the disconnect. The answer carries its replacement.
    await secretSet(SESSION_KEY, out.token);
    setSession(out.token);
    if (provider === 'trakt') {
      await Promise.all([clearTraktTokens(), clearTraktSync(db), clearUpNext(db)]);
      setTraktSync({ running: false, error: null, needsSignIn: false, onDevice: false, last: null, syncedAt: null });
    }
    if (provider === 'steam') {
      await clearSteamSync(db);
      setSteamSync({ running: false, error: null, last: null, syncedAt: null });
    }
    setProfile(await api.me().catch(() => null));
    await pullRows(true);
  }, [db, pullRows]);

  const deleteAccount = useCallback(async () => {
    flow.current++;
    const id = profileRef.current?.user.id;
    await api.deleteAccount();
    // Signing out keeps the account's own gains for the next sign-in (db.ts); a deleted account has none.
    if (id) await db.runAsync('DELETE FROM meta WHERE key = ?', [ownGainsAccountKey(id)]).catch(() => undefined);
    await forget();
    setTrakt({ phase: 'idle' });
  }, [db, forget]);

  const completeMerge = useCallback(async (resolution: MergeResolution) => {
    const pending = pendingMerge;
    if (!pending) return;
    let result;
    // The join deletes the account the old token names (see disconnect).
    session.current++;
    try {
      result = await api.merge(pending.mergeToken, resolution);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'merge-invalid') {
        setPendingMerge(null);
        throw new Error(`The request to join the accounts expired. Connect ${providerName(pending.provider)} again to start over.`);
      }
      throw new Error(signInMessage(e, providerName(pending.provider) as 'Trakt' | 'Google' | 'Discord'));
    }
    // The session is now for the SURVIVING account; the old token named one
    // that no longer exists. Then this device's copy of the rows is replaced
    // whole by the joined account's (a forced pull replaces, never mixes).
    await secretSet(SESSION_KEY, result.token);
    setSession(result.token);
    if (pending.traktTokens) {
      await saveTraktTokens(pending.traktTokens);
      setTraktSync((t) => ({ ...t, onDevice: true }));
    }
    await clearUpNext(db);
    setPendingMerge(null);
    setProfile(await api.me().catch(() => null));
    setStatus('signedIn');
    void pullRows(true).then(() => runTraktSync(!pending.traktTokens)).then(() => runSteamSync(true));
  }, [db, pendingMerge, pullRows, runTraktSync, runSteamSync]);

  const cancelMerge = useCallback(() => setPendingMerge(null), []);

  const syncRows = useCallback(() => void pullRows(true), [pullRows]);
  // The Sync button on an account with Trakt. On a device that has not signed in
  // to Trakt there is nothing to sync from here, and the button used to do
  // nothing at all, not even fetch what other devices had saved (SM77).
  const syncTraktNow = useCallback(() => {
    void runTraktSync(false).then((ran) => { if (!ran) void pullRows(true); });
  }, [runTraktSync, pullRows]);
  const syncSteamNow = useCallback(() => void runSteamSync(false), [runSteamSync]);
  const rowsChanged = useCallback(() => setRowsRevision((r) => r + 1), []);

  // The widget's tick writes your rows with no screen mounted. When the app is
  // open behind it, this is how the lists find out.
  useEffect(() => onRowsChangedElsewhere(rowsChanged), [rowsChanged]);

  // Back on screen: ask whether another device changed your rows. The first
  // question is one small request and fetches nothing when the answer is no,
  // and it runs at most once a minute, because in a browser this fires on every
  // switch back to the tab. Before this, a running app saw another device's
  // ratings only after a restart (SM77).
  useEffect(() => {
    if (status !== 'signedIn') return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' || Date.now() - lastPull.current < FOREGROUND_PULL_MS) return;
      // A start without a connection never learned the profile, so the country
      // fell back to the device's for the whole session. Ask again here.
      if (!profileRef.current) void api.me().then(setProfile).catch(() => undefined);
      void pullRows().then(() => runTraktSync(true)).then(() => runSteamSync(true));
    });
    return () => sub.remove();
  }, [status, pullRows, runTraktSync, runSteamSync]);

  // Hand the widget its rows again once the app has left the screen.
  //
  // ⚠️ Not tidiness. Android DEFERS a widget update sent while the launcher is
  // hidden, which is whenever this app is in front, and on this launcher the
  // deferred frame did not replace the old one: the rows changed and the taps
  // did not. After the app had been force-stopped or updated (either cancels
  // every tap the widget had registered) the widget showed the right episodes
  // and every tap on it failed, with nothing in any log but the launcher's
  // generic "cannot send pending intent". A frame sent while the launcher is
  // showing is applied at once, so one is sent a moment after leaving.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = AppState.addEventListener('change', (next) => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (next === 'background') timer = setTimeout(() => void publishWidget(db), 1500);
    });
    return () => { sub.remove(); if (timer) clearTimeout(timer); };
  }, [db]);

  return (
    <Ctx.Provider value={{
      status, profile, trakt, startTraktSignIn, startTraktCodeSignIn, cancelTraktSignIn, startGoogleSignIn, finishGoogleSignIn,
      startDiscordSignIn, finishDiscordSignIn, startSteamConnect, finishSteamConnect, reviewSignIn, devSignIn, devConnect, signOut,
      rowsSyncing, rowsError, rowsRevision, syncRows, rowsChanged, traktSync, syncTraktNow, steamSync, syncSteamNow,
      region, savePrefs, disconnect, deleteAccount, pendingMerge, completeMerge, cancelMerge,
      lastSignIn, onboarding, onboardingReplay, endOnboarding, replayOnboarding,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth(): Auth {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
