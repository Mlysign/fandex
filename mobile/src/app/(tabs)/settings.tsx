// Settings. A port of the site's src/app/settings/SettingsPageClient.tsx and its
// pickers (src/components/settings/), section for section: connected accounts,
// region, default types, account, your data.
//
// Joining two accounts (MergePanel) since 2026-10-17. Kept from the app: the widget offer and what this device
// holds, which the site had no use for.
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check, ChevronDown, Clapperboard, Gamepad2, Tv } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View, useWindowDimensions } from 'react-native';
import { COUNTRIES } from '@/lib/countries';
import { MEDIA_TYPES, enabledMediaTypes } from '@/lib/mediaTypes';
import { platformMarkName, type PlatformOption } from '@/lib/platformKeys';
import { BrandGlyph } from '~/components/BrandGlyph';
import { GoogleMark } from '~/components/GoogleMark';
import { TmdbMark } from '~/components/TmdbMark';
import { Button, Sheet } from '~/components/kit';
import { LegalLinks } from '~/components/LegalLinks';
import { SignIn, TraktCodeCard, useDiscordSignIn, useGoogleSignIn, useSteamConnect } from '~/components/SignIn';
import { useToast } from '~/components/Toast';
import { Screen, T } from '~/components/ui';
import { toggled } from '~/lib/a11y';
import { foldAt } from '~/lib/foldAt';
import { TYPE_ICONS } from '~/lib/typeIcons';
import { useOfferedTypes } from '~/lib/features';
import { isReviewAccount } from '~/lib/reviewAccount';
import { api, ApiError, type MergeResolution, type MergeSide } from '~/lib/api';
import { usePageTitle } from '~/lib/pageTitle';
import { useAuth } from '~/lib/AuthProvider';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { API_URL, LOCAL_API } from '~/lib/config';
import { catalogCounts, shelfCounts } from '~/lib/db';
import { saveJsonFile } from '~/lib/files';
import { discordAvailable } from '~/lib/discord';
import { googleAvailable } from '~/lib/google';
import { shelfItemIds, usePlatformIndex } from '~/lib/platforms';
import type { SteamSyncResult } from '~/lib/steamSync';
import type { TraktSyncResult } from '~/lib/traktSync';
import { useTypeFilter } from '~/lib/typeFilter';
import { requestWidget, widgetAvailable } from '~/lib/widget';
import { readReminderPrefs, writeReminderPref, type ReminderPrefs } from '~/lib/releaseReminders';
import { reminderPermission, remindersAvailable, sendTestReminders, syncReminders, type ReminderPermission } from '~/lib/reminderScheduler';
import { APP_VERSION, PROVIDER_NOTICES } from '~/lib/about';
import { readUsagePref, usageCountsOn, writeUsagePref } from '~/lib/usageCounts';
import { breakpoint, color, font, radius, space, TYPE_PLURAL } from '~/theme';
import { APP_LANGUAGES, hasTexts, num, t, tn, useT } from '~/lib/i18n';

type Notice = { msg: string; ok: boolean } | null;

const PROVIDER_NAME: Record<string, string> = { trakt: 'Trakt', google: 'Google', discord: 'Discord', steam: 'Steam' };
const TYPE_ICON = TYPE_ICONS;

function ago(ms: number | null): string {
  if (!ms) return t('never');
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return t('just now');
  if (minutes < 60) return t('{n} min ago', { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 48) return t('{n} h ago', { n: hours });
  return t('{n} days ago', { n: Math.round(hours / 24) });
}

function traktSummary(r: TraktSyncResult): string {
  const changed = r.itemsChanged + r.episodesChanged;
  const removed = r.itemsRemoved + r.episodesRemoved;
  const parts = [
    changed ? t('{n} updated', { n: changed }) : null,
    removed ? t('{n} removed', { n: removed }) : null,
    r.deferred ? tn('{n} new title waiting for the next sync', '{n} new titles waiting for the next sync', r.deferred) : null,
    r.watchlistTidied ? tn('{n} rated title taken off your Trakt watchlist', '{n} rated titles taken off your Trakt watchlist', r.watchlistTidied) : null,
    r.wishlistTidied ? tn('{n} rated title taken off your wishlist', '{n} rated titles taken off your wishlist', r.wishlistTidied) : null,
  ].filter(Boolean);
  const what = parts.length ? parts.join(', ') : t('Nothing had changed');
  return r.dryRun ? t('Test run, nothing written. Would be: {what}.', { what }) : `${what}.`;
}

function steamSummary(r: SteamSyncResult): string {
  const parts = [
    r.itemsChanged ? t('{n} updated', { n: r.itemsChanged }) : null,
    r.itemsRemoved ? t('{n} removed', { n: r.itemsRemoved }) : null,
    r.deferred ? tn('{n} new title waiting for the next sync', '{n} new titles waiting for the next sync', r.deferred) : null,
    r.unmatched ? tn('{n} app with no game in the catalog', '{n} apps with no game in the catalog', r.unmatched) : null,
  ].filter(Boolean);
  return `${parts.length ? parts.join(', ') : t('Nothing had changed')}.`;
}

/** Why a save did not happen, in words. */
function failure(e: unknown, fallback: string): string {
  if (e instanceof ApiError && e.code === 'offline') return t('No connection. Nothing was changed.');
  if (e instanceof ApiError && e.code === 'budget-exhausted') return t('Fandex cannot save more changes until tomorrow.');
  return fallback;
}

// ── Parts ────────────────────────────────────────────────────────────────────

function Section({ eyebrow, hint, children }: { eyebrow: string; hint?: string; children?: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <T variant="eyebrow" style={{ color: color.accent }}>{eyebrow}</T>
        {hint ? <T variant="bodySm" style={styles.hint}>{hint}</T> : null}
      </View>
      {children}
    </View>
  );
}

function Card({ children, danger, row }: { children: ReactNode; danger?: boolean; row?: boolean }) {
  return <View style={[styles.card, row && styles.cardRow, danger && styles.cardDanger]}>{children}</View>;
}

function RowText({ title, text, danger }: { title: string; text: string; danger?: boolean }) {
  return (
    <View style={styles.rowText}>
      <T variant="body" style={[styles.rowTitle, danger && { color: color.danger }]}>{title}</T>
      <T variant="bodySm">{text}</T>
    </View>
  );
}

function Line({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <View style={styles.line}>
      <T variant="body" style={{ color: color.textSecondary }}>{label}</T>
      <T variant="body" style={tone ? { color: tone } : undefined}>{value}</T>
    </View>
  );
}

// ── Connected accounts ───────────────────────────────────────────────────────

/** The site's provider list (SettingsPageClient.tsx), for the ones this stack knows. */
const PROVIDERS = (): Record<string, { label: string; description: string; identityOnly?: boolean; readOnly?: boolean }> => ({
  google: { label: 'Google', description: t('Signs you in. No library to import.'), identityOnly: true },
  discord: { label: 'Discord', description: t('Signs you in. No library to import.'), identityOnly: true },
  trakt: { label: 'Trakt.tv', description: t('Movies & TV shows watchlist') },
  steam: { label: 'Steam', description: t('Your games and wishlist'), readOnly: true },
  // The store reviewer's demo account, English like its sign-in page (app/auth/review.tsx).
  review: { label: 'Reviewer access', description: 'Demo account' },
});

/**
 * A sign-in row's head: the name beside its buttons, stacked above them below
 * `breakpoint.sm` as the old site did. Side by side on a phone, the Connected
 * pill, Sync and Disconnect squeezed the name to "Ste…" (2026-10-29).
 */
function useProviderRowStyle() {
  const { width } = useWindowDimensions();
  return width < breakpoint.sm ? [styles.provider, styles.providerStacked] : styles.provider;
}

function ProviderPanel({ provider, onNotice }: { provider: string; onNotice: (n: Notice) => void }) {
  const auth = useAuth();
  const rowStyle = useProviderRowStyle();
  const { traktSync, steamSync } = auth;
  const meta = PROVIDERS()[provider] ?? { label: provider, description: '' };
  const identity = auth.profile?.identities.find((i) => i.provider === provider);
  const [asking, setAsking] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const disconnect = () => {
    setAsking(false);
    setDisconnecting(true);
    auth.disconnect(provider)
      .then(() => onNotice({ msg: t('{label} disconnected.', { label: meta.label }), ok: true }))
      .catch((e: unknown) => onNotice({
        ok: false,
        msg: e instanceof ApiError && e.code === 'only-login'
          ? t('{label} is the only way you sign in to this account, so it cannot be disconnected. To leave Fandex, delete your account below.', { label: meta.label })
          : failure(e, t('Could not disconnect {label}. Nothing was changed.', { label: meta.label })),
      }))
      .finally(() => setDisconnecting(false));
  };

  return (
    <Card>
      <View style={rowStyle}>
        <View style={styles.providerWho}>
          <View style={styles.glyph}>
            {provider === 'google' ? <GoogleMark size={18} /> : <BrandGlyph source={provider} size={18} />}
          </View>
          <View style={styles.rowText}>
            <T variant="body" style={styles.rowTitle} numberOfLines={1}>{meta.label}</T>
            <T variant="bodySm" numberOfLines={1}>
              {identity?.displayName ? `@${identity.displayName}` : meta.description}
            </T>
          </View>
        </View>
        <View style={styles.providerActions}>
          <View style={styles.connected}><T variant="caption" style={{ color: color.success }}>{t('Connected')}</T></View>
          {provider !== 'trakt' ? null : traktSync.onDevice === false
            ? <Button label={t('Sign in to Trakt')} onPress={auth.startTraktSignIn} />
            : traktSync.needsSignIn
            ? <Button label={t('Sign in again')} onPress={auth.startTraktSignIn} />
            : <Button label={traktSync.running ? t('Syncing...') : t('Sync')} onPress={auth.syncTraktNow} disabled={traktSync.running} />}
          {provider === 'steam'
            ? <Button label={steamSync.running ? t('Syncing...') : t('Sync')} onPress={auth.syncSteamNow} disabled={steamSync.running} />
            : null}
          <Button label={disconnecting ? '...' : t('Disconnect')} variant="danger" onPress={() => setAsking(true)} disabled={disconnecting} />
        </View>
      </View>
      {provider === 'trakt' && traktSync.onDevice === false ? (
        <T variant="bodySm">
          {Platform.OS === 'web'
            ? t('Your account is connected to Trakt, but this browser is not signed in to it yet. Sign in once and it stays signed in here until you sign out. Trakt keeps that sign-in on each device, never on Fandex’s server, so every browser and phone needs its own.')
            : t('Your account is connected to Trakt, but this device is not signed in to it yet. Sign in once and it stays signed in here until you sign out. Trakt keeps that sign-in on each device, never on Fandex’s server, so every browser and phone needs its own.')}
        </T>
      ) : provider === 'trakt' ? (
        <>
          <T variant="bodySm">
            {t('Last synced {when}', { when: traktSync.running ? t('now') : ago(traktSync.syncedAt) })}
            {traktSync.last && !traktSync.running
              ? ` · ${t('{watched} watched, {wishlist} on your watchlist, {episodes} episodes.', { watched: traktSync.last.library, wishlist: traktSync.last.wishlist, episodes: traktSync.last.episodes })} ${traktSummary(traktSync.last)}`
              : ''}
          </T>
          {traktSync.error ? <T variant="bodySm" style={{ color: color.warning }}>{traktSync.error}</T> : null}
        </>
      ) : null}
      {provider === 'steam' ? (
        <>
          <T variant="bodySm">
            {t('Last synced {when}', { when: steamSync.running ? t('now') : ago(steamSync.syncedAt) })}
            {steamSync.last && !steamSync.running
              ? ` · ${t('{owned} owned, {wishlist} on your wishlist.', { owned: steamSync.last.library, wishlist: steamSync.last.wishlist })} ${steamSummary(steamSync.last)}`
              : ''}
          </T>
          {steamSync.error ? <T variant="bodySm" style={{ color: color.warning }}>{steamSync.error}</T> : null}
        </>
      ) : null}
      {meta.readOnly ? (
        <T variant="bodySm">
          {t('Read-only. {name} doesn’t support adding to a wishlist via its API, so Fandex only reads your games and wishlist. Your Steam profile’s Game details have to be public for that.', { name: meta.label })}
        </T>
      ) : null}
      {meta.identityOnly ? (
        <T variant="bodySm">
          {/* Google and Discord both sign in on a phone too, through a browser sheet (lib/google.ts, lib/discord.ts). */}
          {t('A way to sign in. It holds no library.')}
        </T>
      ) : null}

      <Sheet open={asking} onClose={() => setAsking(false)} title={t('Disconnect {name}?', { name: meta.label })}>
        <View style={styles.sheetBody}>
          <T variant="serifMd">{t('Disconnect {name}?', { name: meta.label })}</T>
          <T variant="bodySm">
            {meta.identityOnly
              ? t('You will no longer be able to sign in with {label}.', { label: meta.label })
              : t('Items from this source will be removed from your library and wishlist here. Nothing changes on the provider.')}
          </T>
          <View style={styles.sheetActions}>
            <Button label={t('Disconnect')} variant="danger" size="md" onPress={disconnect} style={{ flex: 1 }} />
            <Button label={t('Cancel')} variant="outline" size="md" onPress={() => setAsking(false)} />
          </View>
        </View>
      </Sheet>
    </Card>
  );
}

// ── Joining two accounts ─────────────────────────────────────────────────────

/**
 * A port of the site's src/components/settings/MergePanel.tsx (2026-09-02, Nils:
 * "it should give me a merge form for me to decide and then execute the merge
 * right after"). It shows when a way in the person just added belongs to another
 * Fandex account and both hold some of the same titles. Everything that does not
 * overlap moves either way; the form is only about the titles both hold.
 *
 * ⚠️ NO OPTION IS PRESELECTED, and that is the point. A default would be the
 * silent winner-picking the whole flow exists to replace.
 */
function SideCard({ side, label }: { side: MergeSide; label: string }) {
  const name = PROVIDER_NAME[side.provider] ?? side.provider;
  return (
    <View style={styles.side}>
      <T variant="eyebrow" style={{ color: color.textSecondary }}>{label}</T>
      <View style={styles.sideWho}>
        {side.provider === 'google' ? <GoogleMark size={15} /> : <BrandGlyph source={side.provider} size={15} />}
        <T variant="body" style={styles.rowTitle} numberOfLines={1}>{side.displayName ?? name}</T>
      </View>
      <T variant="bodySm">
        {tn('{n} title', '{n} titles', side.titles)}{side.episodes > 0 ? `, ${tn('{n} episode', '{n} episodes', side.episodes)}` : ''}
      </T>
      {side.providers.length > 0 ? (
        <T variant="meta" style={{ color: color.textMuted }} numberOfLines={1}>
          {side.providers.map((p) => PROVIDER_NAME[p] ?? p).join(', ')}
        </T>
      ) : null}
    </View>
  );
}

function MergePanel({ onNotice }: { onNotice: (n: Notice) => void }) {
  const auth = useAuth();
  const pending = auth.pendingMerge;
  const [busy, setBusy] = useState<MergeResolution | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!pending) return null;

  const { conflicts, mine, theirs } = pending;
  const provider = PROVIDER_NAME[pending.provider] ?? pending.provider;
  const overlap = conflicts.itemState + conflicts.episodeState;

  const choose = (resolution: MergeResolution) => {
    setBusy(resolution);
    setError(null);
    auth.completeMerge(resolution)
      .then(() => onNotice({ msg: t('The accounts are now one, and everything from both is here.'), ok: true }))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : t('The accounts were not joined. Nothing was changed.')))
      .finally(() => setBusy(null));
  };

  // The Worker asks before folding away an account that holds titles, even when
  // nothing overlaps: then there is nothing to pick, only a yes to give.
  if (overlap === 0) {
    return (
      <Section
        eyebrow={t('Join these accounts')}
        hint={t('The {provider} account you just connected belongs to another Fandex account. Join them to have everything in one.', { provider })}
      >
        <View style={[styles.card, styles.cardWarning]}>
          <View style={styles.sides}>
            <SideCard side={mine} label={t('Signed in as')} />
            <SideCard side={theirs} label={t('The other account')} />
          </View>
          <T variant="bodySm">
            {tn('{n} entry moves across. Nothing exists on both, so nothing is lost.', '{n} entries move across. Nothing exists on both, so nothing is lost.', conflicts.cleanRows)}
          </T>
          {error ? <T variant="bodySm" style={{ color: color.danger }}>{error}</T> : null}
          <View style={styles.actions}>
            <Button label={t('Join the accounts')} size="md" onPress={() => choose('keep-theirs')} loading={busy === 'keep-theirs'} disabled={!!busy} />
          </View>
          <Pressable onPress={auth.cancelMerge} disabled={!!busy} accessibilityRole="button" style={styles.textButton}>
            <T variant="bodySm" style={{ color: color.textSecondary }}>{t('Not now, keep them separate')}</T>
          </Pressable>
        </View>
      </Section>
    );
  }

  return (
    <Section
      eyebrow={t('Join these accounts')}
      hint={t('The {provider} account you just connected belongs to another Fandex account. Both have titles saved, so you decide what wins.', { provider })}
    >
      <View style={[styles.card, styles.cardWarning]}>
        <View style={styles.sides}>
          <SideCard side={mine} label={t('Signed in as')} />
          <SideCard side={theirs} label={t('The other account')} />
        </View>
        <T variant="bodySm">
          {tn('{n} entry moves across with nothing to decide.', '{n} entries move across with nothing to decide.', conflicts.cleanRows)}
        </T>
        <T variant="bodySm">
          {tn('{n} entry exists on both accounts. Pick which copy to keep for those.', '{n} entries exist on both accounts. Pick which copy to keep for those.', overlap)}
        </T>
        {conflicts.sampleTitles.length > 0 ? (
          <T variant="meta" style={{ color: color.textMuted }}>
            {conflicts.itemState > conflicts.sampleTitles.length
              ? t('For example: {titles}, and others.', { titles: conflicts.sampleTitles.join(', ') })
              : t('For example: {titles}.', { titles: conflicts.sampleTitles.join(', ') })}
          </T>
        ) : null}
        {error ? <T variant="bodySm" style={{ color: color.danger }}>{error}</T> : null}
        <View style={styles.actions}>
          <Button label={t('Keep this account\'s copies')} size="md" onPress={() => choose('keep-mine')} loading={busy === 'keep-mine'} disabled={!!busy} />
          <Button label={t('Keep the other account\'s copies')} size="md" onPress={() => choose('keep-theirs')} loading={busy === 'keep-theirs'} disabled={!!busy} />
        </View>
        <T variant="meta" style={{ color: color.textMuted }}>
          {t('Either way both accounts become one and nothing else is lost. Only the overlapping entries above are affected.')}
        </T>
        {/* Not in the site's panel, whose decision lived in a cookie that ran out on its own. Here it is held in memory. */}
        <Pressable onPress={auth.cancelMerge} disabled={!!busy} accessibilityRole="button" style={styles.textButton}>
          <T variant="bodySm" style={{ color: color.textSecondary }}>{t('Not now, keep them separate')}</T>
        </Pressable>
      </View>
    </Section>
  );
}

/**
 * A way in that this account does not have yet. Signing in with it while signed
 * in adds it to the account (the Worker links it to whoever the session is).
 * This is what lets an account made with Google get its Trakt library, without
 * signing out and ending up with two accounts.
 */
function AddProvider({ provider }: { provider: 'trakt' | 'google' | 'discord' | 'steam' }) {
  const auth = useAuth();
  const google = useGoogleSignIn();
  const discord = useDiscordSignIn();
  const steam = useSteamConnect();
  const meta = PROVIDERS()[provider];
  const flow = auth.trakt;
  const traktBusy = provider === 'trakt' && (flow.phase === 'starting' || flow.phase === 'finishing');
  const busy = traktBusy || (provider === 'google' && google.leaving) || (provider === 'discord' && discord.leaving) || (provider === 'steam' && steam.leaving);
  const error = provider === 'trakt' ? (flow.phase === 'error' ? flow.message : null) : provider === 'discord' ? discord.error : provider === 'steam' ? steam.error : google.error;
  const rowStyle = useProviderRowStyle();

  if (provider === 'trakt' && flow.phase === 'waiting') return <TraktCodeCard />;
  return (
    <Card>
      <View style={rowStyle}>
        <View style={styles.providerWho}>
          <View style={styles.glyph}>
            {provider === 'google' ? <GoogleMark size={18} /> : <BrandGlyph source={provider} size={18} />}
          </View>
          <View style={styles.rowText}>
            <T variant="body" style={styles.rowTitle} numberOfLines={1}>{meta.label}</T>
            <T variant="bodySm" numberOfLines={1}>{meta.description}</T>
          </View>
        </View>
        <View style={styles.providerActions}>
          <Button
            label={busy ? '...' : t('Connect')} disabled={busy}
            onPress={provider === 'trakt' ? auth.startTraktSignIn : provider === 'discord' ? discord.start : provider === 'steam' ? steam.start : google.start}
          />
        </View>
      </View>
      {error ? <T variant="bodySm" style={{ color: color.danger }}>{error}</T> : null}
    </Card>
  );
}

// ── Region and language ──────────────────────────────────────────────────────

/** One value out of a list: what it is now on the row, the whole list in a sheet. */
function PickRow({ title, text, value, options, onPick, disabled }: {
  title: string; text: string; value: string; disabled?: boolean;
  options: readonly { code: string; name: string; note?: string }[];
  onPick: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Card row>
        <RowText title={title} text={text} />
        <Pressable
          onPress={() => setOpen(true)}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={title}
          style={[styles.select, disabled && { opacity: 0.5 }]}
        >
          <T variant="body" numberOfLines={1}>{options.find((o) => o.code === value)?.name ?? value}</T>
          <ChevronDown size={14} color={color.textSecondary} />
        </Pressable>
      </Card>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <ScrollView style={styles.options} contentContainerStyle={{ paddingVertical: space.sm }}>
          {options.map((o) => (
            <Pressable key={o.code} onPress={() => { setOpen(false); onPick(o.code); }} accessibilityRole="button" style={styles.option}>
              <View style={{ flex: 1 }}>
                <T variant="body">{o.name}</T>
                {o.note ? <T variant="bodySm">{o.note}</T> : null}
              </View>
              {o.code === value ? <Check size={16} color={color.accent} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </Sheet>
    </>
  );
}

function CountryRow({ onNotice }: { onNotice: (n: Notice) => void }) {
  const auth = useAuth();
  const [saving, setSaving] = useState(false);
  const stored = auth.profile?.user.country ?? null;

  const save = (code: string, quiet = false) => {
    setSaving(true);
    auth.savePrefs({ country: code })
      .then(() => { if (!quiet) onNotice({ msg: t('Region updated.'), ok: true }); })
      .catch((e: unknown) => onNotice({ msg: failure(e, t('Could not save your region. Please try again.')), ok: false }))
      .finally(() => setSaving(false));
  };

  // The first visit writes down the country the device reports, as the site did,
  // so every device on this account then agrees.
  const profileLoaded = auth.profile != null;
  useEffect(() => {
    if (profileLoaded && !stored) save(auth.region, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileLoaded]);

  return (
    <PickRow
      title={t('Country')}
      text={t('Release dates and “where to watch” use this region.')}
      value={auth.region}
      options={COUNTRIES}
      onPick={(code) => save(code)}
      disabled={saving || !profileLoaded}
    />
  );
}

// On this device only: the language is not an account's.
function LanguageRow() {
  const { language, setLanguage } = useT();
  return (
    <PickRow
      title={t('Language')}
      text={hasTexts(language.code) ? t('Texts and titles are shown in this language.') : t('Titles in this language, texts in English for now.')}
      value={language.code}
      options={APP_LANGUAGES.map((l) => ({ code: l.code, name: l.name, note: hasTexts(l.code) ? undefined : t('Titles only') }))}
      onPick={setLanguage}
    />
  );
}

function RegionAndLanguage({ onNotice }: { onNotice: (n: Notice) => void }) {
  return (
    <Section eyebrow={t('Region and language')} hint={t('Two separate settings: changing one does not change the other.')}>
      <CountryRow onNotice={onNotice} />
      <LanguageRow />
    </Section>
  );
}

// ── Default types ────────────────────────────────────────────────────────────

function DefaultTypes({ onNotice }: { onNotice: (n: Notice) => void }) {
  const auth = useAuth();
  const filter = useTypeFilter();
  const value = auth.profile?.user.mediaTypes ?? null;
  const [selected, setSelected] = useState(enabledMediaTypes(value));
  const [saving, setSaving] = useState(false);
  const offered = useOfferedTypes();
  const [error, setError] = useState<string | null>(null);
  const valueKey = (value ?? []).join(',');
  useEffect(() => {
    setSelected(enabledMediaTypes(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueKey]);

  const toggle = (type: (typeof MEDIA_TYPES)[number]) => {
    const next = selected.includes(type) ? selected.filter((x) => x !== type) : [...selected, type];
    if (next.length === 0) {
      setError(t('Keep at least one. Fandex has nothing to show otherwise.'));
      return;
    }
    setError(null);
    setSelected(next);
    setSaving(true);
    auth.savePrefs({ mediaTypes: next })
      .then(() => {
        // The chip row remembers a selection on this device, and a selection wins
        // over the default. Dropping it is what makes the new default show.
        filter.reset();
        onNotice({ msg: t('Default types updated.'), ok: true });
      })
      .catch((e: unknown) => {
        setSelected(enabledMediaTypes(value));
        onNotice({ msg: failure(e, t('Could not save what you track. Please try again.')), ok: false });
      })
      .finally(() => setSaving(false));
  };

  const allOn = offered.every((t) => selected.includes(t));
  return (
    <Section
      eyebrow={t('Default types')}
      hint={t('Which types every list starts with. You can still switch one on from the filter row any time.')}
    >
      <Card>
        <View style={styles.chips}>
          {offered.map((t) => {
            const Icon = TYPE_ICON[t];
            const on = selected.includes(t);
            return (
              <Pressable
                key={t}
                onPress={() => toggle(t)}
                disabled={saving}
                accessibilityRole="button"
                {...toggled(on)}
                style={[styles.chip, on && styles.chipOn]}
              >
                <Icon size={16} color={on ? color.textPrimary : color.textMuted} />
                <T variant="label" style={{ color: on ? color.textPrimary : color.textMuted }}>{TYPE_PLURAL[t] ?? t}</T>
              </Pressable>
            );
          })}
        </View>
        {error ? <T variant="caption" style={{ color: color.danger }}>{error}</T> : null}
        <T variant="bodySm">
          {allOn
            ? t('Every list starts with all three.')
            : t('Off by default: {types}. Nothing is deleted or hidden for good. Tap the type in any list’s filter row to bring it back for that visit.', { types: offered.filter((x) => !selected.includes(x)).map((x) => TYPE_PLURAL[x] ?? x).join(', ') })}
          {saving ? ` ${t('Saving…')}` : ''}
        </T>
      </Card>
    </Section>
  );
}

// ── Your platforms ───────────────────────────────────────────────────────────


function PlatformGroup({ label, items, selected, onToggle, collapsible }: {
  label: string; items: PlatformOption[]; selected: string[]; onToggle: (key: string) => void; collapsible: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const { width } = useWindowDimensions();
  const tops = useRef<number[]>([]);
  // The cut for this order and this width. Measured again when either changes.
  const [cut, setCut] = useState<{ key: string; at: number | null } | null>(null);
  // Selected first, in the order they had when the group was last opened or
  // closed: a chip must not jump away under the finger that just tapped it.
  const orderKey = `${items.map((o) => o.key).join('|')}|${expanded}`;
  const order = useMemo(() => {
    const picked = new Set(selected);
    return [...items.filter((o) => picked.has(o.key)), ...items.filter((o) => !picked.has(o.key))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderKey]);
  const measureKey = `${orderKey}|${width}`;
  const measured = cut?.key === measureKey ? cut : null;
  if (items.length === 0) return null;
  const collapsed = collapsible && !expanded;
  const shown = collapsed && measured?.at != null ? order.slice(0, measured.at) : order;
  const measuring = collapsed && !measured;
  const place = (i: number, y: number) => {
    tops.current[i] = y;
    if (!measuring || tops.current.filter((t) => t != null).length < order.length) return;
    setCut({ key: measureKey, at: foldAt(tops.current.slice(0, order.length)) });
  };
  return (
    <View style={{ gap: space.sm }}>
      <T variant="meta">{label}</T>
      <View style={styles.platformChips}>
        {shown.map((o) => {
          const on = selected.includes(o.key);
          return (
            <Pressable
              key={o.key} onPress={() => onToggle(o.key)} accessibilityRole="button" {...toggled(on)}
              onLayout={measuring ? (e) => place(order.indexOf(o), e.nativeEvent.layout.y) : undefined}
              style={[styles.platformChip, on && styles.chipOn]}
            >
              <BrandGlyph source={platformMarkName(o.label)} size={16} tint={on ? color.textPrimary : color.textSecondary} />
              <T variant="label" style={{ color: on ? color.textPrimary : color.textSecondary }} numberOfLines={1}>{o.label}</T>
              <T variant="meta" style={{ color: color.textMuted }}>{o.count}</T>
            </Pressable>
          );
        })}
      </View>
      {collapsible && (expanded || measured?.at != null) ? (
        <Pressable onPress={() => setExpanded((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded }} style={styles.textButton}>
          <T variant="label" style={{ color: color.accent }}>{expanded ? t('Show fewer') : t('Show all {n}', { n: items.length })}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function YourPlatforms({ onNotice }: { onNotice: (n: Notice) => void }) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const index = usePlatformIndex();
  const value = auth.profile?.user.platforms ?? null;
  const [selected, setSelected] = useState<string[]>(value ?? []);
  const [options, setOptions] = useState<PlatformOption[] | null>(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<string[]>(value ?? []);

  const valueKey = (value ?? []).join(',');
  useEffect(() => {
    setSelected(value ?? []);
    latest.current = value ?? [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueKey]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  // What your library and wishlist are on: the survey the site ran on its server.
  useEffect(() => {
    let live = true;
    if (!index) return;
    void shelfItemIds(db).then((ids) => { if (live) setOptions(index.optionsFor(ids)); });
    return () => { live = false; };
  }, [db, index, auth.rowsRevision]);

  const save = (next: string[], wait: number) => {
    latest.current = next;
    setSelected(next);
    if (timer.current) clearTimeout(timer.current);
    setSaving(true);
    timer.current = setTimeout(() => {
      auth.savePrefs({ platforms: next })
        .then(() => onNotice({ msg: next.length ? t('Platforms updated.') : t('Platform filter reset to show everything.'), ok: true }))
        .catch((e: unknown) => {
          setSelected(value ?? []);
          latest.current = value ?? [];
          onNotice({ msg: failure(e, t('Could not save your platforms. Please try again.')), ok: false });
        })
        .finally(() => setSaving(false));
    }, wait);
  };
  const toggle = (key: string) => {
    const current = latest.current;
    save(current.includes(key) ? current.filter((k) => k !== key) : [...current, key], 500);
  };

  const q = query.trim().toLowerCase();
  const shown = (options ?? []).filter((o) => !q || o.label.toLowerCase().includes(q));
  return (
    <Section eyebrow={t('Your platforms')} hint={t('Pick what you subscribe to and own. The “Available on” filter then offers only these.')}>
      <Card>
        {!options ? (
          <T variant="bodySm">{t('Reading your library…')}</T>
        ) : options.length === 0 ? (
          <T variant="bodySm">
            {t('Nothing in your library says where it can be watched or played yet. Sync an account, or add a few titles, and the services they are on will show up here.')}
          </T>
        ) : (
          <>
            <View style={styles.platformHead}>
              <T variant="bodySm" style={{ flex: 1 }}>
                {/* No number for "everything": these are the services YOUR titles are on, and
                    the filter with nothing picked offers every service in the catalog (SM73). */}
                {selected.length === 0 ? t('Nothing selected, so the filter offers every service.') : t('{n} of {total} selected.', { n: selected.length, total: options.length })}
                {saving ? ` ${t('Saving…')}` : ''}
              </T>
              {selected.length > 0 ? (
                <Pressable onPress={() => save([], 0)} accessibilityRole="button" style={styles.textButton}>
                  <T variant="label" style={{ color: color.accent }}>{t('Clear')}</T>
                </Pressable>
              ) : null}
            </View>
            {options.length > 12 ? (
              <TextInput
                value={query} onChangeText={setQuery} placeholder={t('Find a service or console…')} placeholderTextColor={color.textSecondary}
                accessibilityLabel={t('Find a service or console')} autoCapitalize="none" autoCorrect={false} style={[styles.input, { minHeight: 44 }]}
              />
            ) : null}
            {shown.length === 0 ? <T variant="bodySm">{t('Nothing matches “{query}”.', { query })}</T> : (
              <View style={{ gap: space.lg }}>
                <PlatformGroup label={t('Movies & shows')} items={shown.filter((o) => o.group === 'streaming')} selected={selected} onToggle={toggle} collapsible={!q} />
                <PlatformGroup label={t('Games')} items={shown.filter((o) => o.group === 'games')} selected={selected} onToggle={toggle} collapsible={!q} />
              </View>
            )}
          </>
        )}
      </Card>
    </Section>
  );
}

// ── Your data ────────────────────────────────────────────────────────────────

function YourData({ onNotice, counts }: { onNotice: (n: Notice) => void; counts: { library: number; wishlist: number } }) {
  const auth = useAuth();
  const router = useRouter();
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  const exportData = () => {
    setExporting(true);
    api.exportAccount()
      // In a browser a download; on a phone the share sheet, where it saves to Files or Drive.
      .then((data) => saveJsonFile(`fandex-export-${new Date().toISOString().slice(0, 10)}.json`, data))
      .then(() => onNotice({ msg: Platform.OS === 'web' ? t('Your data export has been downloaded.') : t('Your data export is ready.'), ok: true }))
      .catch((e: unknown) => onNotice({ msg: failure(e, t('Could not prepare your export. Please try again.')), ok: false }))
      .finally(() => setExporting(false));
  };

  const deleteAccount = () => {
    setDeleting(true);
    auth.deleteAccount()
      .then(() => {
        // This screen is gone a moment later, so its own notice line would
        // never be read. The toast lives above every screen (SM75).
        toast(t('Your account and everything in it have been deleted.'), 'success');
        router.replace('/' as never);
      })
      .catch((e: unknown) => {
        setShowDelete(false);
        onNotice({ msg: failure(e, t('Could not delete your account. Nothing was changed.')), ok: false });
      })
      .finally(() => setDeleting(false));
  };

  const held: [string, number][] = [
    [t('Library entries (with your ratings and reviews)'), counts.library],
    [t('Wishlist entries'), counts.wishlist],
  ];
  return (
    <Section eyebrow={t('Your data')}>
      <Card row>
        <RowText
          title={t('Download your data')}
          text={t('Everything Fandex stores about you, as a JSON file: library, wishlist, ratings and connected accounts.')}
        />
        <Button label={exporting ? t('Preparing...') : t('Download')} onPress={exportData} disabled={exporting} />
      </Card>
      {/* Here since the Account card went (Nils, Miro board, 2026-11-05). Sign out of this device alone is on the You page. */}
      <Card row>
        <RowText title={t('Sign out everywhere')} text={t('Ends every session on this account, on every device.')} />
        <Button label={t('Sign out')} onPress={() => void auth.signOut({ everywhere: true })} />
      </Card>
      <Card row danger>
        <RowText danger title={t('Delete your account')} text={t('Permanently removes your account and everything in it. This cannot be undone.')} />
        <Button label={t('Delete')} variant="danger" onPress={() => { setConfirm(''); setShowDelete(true); }} />
      </Card>

      <Sheet open={showDelete} onClose={() => { if (!deleting) setShowDelete(false); }} title={t('Delete your account?')}>
        <View style={styles.sheetBody}>
          <T variant="serifMd" style={{ color: color.danger }}>{t('Delete your account?')}</T>
          <T variant="body" style={{ color: color.textSecondary }}>
            {t('This permanently deletes your Fandex account and everything attached to it. It cannot be undone.')}
          </T>
          {held.some(([, n]) => n > 0) ? (
            <View style={styles.footprint}>
              {held.filter(([, n]) => n > 0).map(([label, n]) => (
                <View key={label} style={styles.line}>
                  <T variant="body" style={{ color: color.textSecondary, flex: 1 }}>{label}</T>
                  <T variant="body">{num(n)}</T>
                </View>
              ))}
            </View>
          ) : null}
          <T variant="bodySm">
            {t('Your ratings and lists on Trakt and Steam are not affected. This clears only what Fandex stores. Your data is removed immediately; copies in the backups age out with the backup retention window.')}
          </T>
          <View>
            <T variant="bodySm" style={{ marginBottom: 4 }}>{t('Type DELETE to confirm')}</T>
            <TextInput
              accessibilityLabel={t('Type DELETE to confirm')}
              autoCapitalize="characters"
              autoCorrect={false}
              value={confirm}
              onChangeText={setConfirm}
              style={styles.input}
            />
          </View>
          <View style={styles.sheetActions}>
            <Button
              label={deleting ? t('Deleting...') : t('Delete my account')} variant="danger" size="md" style={{ flex: 1 }}
              disabled={confirm !== 'DELETE' || deleting} onPress={deleteAccount}
            />
            <Button label={t('Cancel')} variant="outline" size="md" disabled={deleting} onPress={() => setShowDelete(false)} />
          </View>
        </View>
      </Sheet>
    </Section>
  );
}

// The site's Import section (SettingsPageClient.tsx). Before it, the import page
// existed and nothing linked to it: "i would have expected an import button in
// my user settings" (Nils, 2026-09-02).
function ImportRow() {
  const router = useRouter();
  return (
    <Section eyebrow={t('Import')} hint={t('Bring ratings and watchlists across from another tracker.')}>
      <Card row>
        <RowText
          title={t('Import from Letterboxd or IMDb')}
          text={t('Both let you download your own data for free. Choose the file and Fandex reads your ratings and watchlist from it.')}
        />
        <Button label={t('Import')} onPress={() => router.push('/import' as never)} />
      </Card>
    </Section>
  );
}

// ── What the app has that the site did not ───────────────────────────────────

/**
 * The three release reminders (lib/releaseReminders.ts), each on or off on this
 * phone. Turning one on asks Android for permission if it has not been given;
 * when Android says no for good, the row says so and opens the app's settings.
 */
function Reminders() {
  const db = useSQLiteContext();
  const auth = useAuth();
  const [prefs, setPrefs] = useState<ReminderPrefs | null>(null);
  const [permission, setPermission] = useState<ReminderPermission | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([readReminderPrefs(db), reminderPermission()]).then(([p, perm]) => {
      if (live) { setPrefs(p); setPermission(perm); }
    }, () => undefined);
    return () => { live = false; };
  }, [db]);
  if (!remindersAvailable || !prefs) return null;

  const set = (kind: keyof ReminderPrefs, on: boolean) => {
    setPrefs({ ...prefs, [kind]: on });
    void writeReminderPref(db, kind, on)
      .then(() => syncReminders(db, auth.status === 'signedIn', { ask: on }))
      .then((run) => setPermission(run.permission), () => undefined);
  };
  const blocked = permission === 'denied' && (prefs.releases || prefs.seasons || prefs.episodes);
  return (
    <Section eyebrow={t('Notifications')} hint={t('On the day itself, in the morning.')}>
      <Card row>
        <RowText title={t('Releases')} text={t('When something on your wishlist comes out.')} />
        <Switch
          value={prefs.releases} onValueChange={(v) => set('releases', v)}
          trackColor={{ false: color.border, true: color.accent }} thumbColor={color.textPrimary}
          accessibilityLabel={t('Release reminders')}
        />
      </Card>
      <Card row>
        <RowText title={t('New seasons')} text={t('When a new season of a show you are caught up on starts.')} />
        <Switch
          value={prefs.seasons} onValueChange={(v) => set('seasons', v)}
          trackColor={{ false: color.border, true: color.accent }} thumbColor={color.textPrimary}
          accessibilityLabel={t('New season reminders')}
        />
      </Card>
      <Card row>
        <RowText title={t('New episodes')} text={t('When a new episode comes out of a show you are caught up on.')} />
        <Switch
          value={prefs.episodes} onValueChange={(v) => set('episodes', v)}
          trackColor={{ false: color.border, true: color.accent }} thumbColor={color.textPrimary}
          accessibilityLabel={t('New episode reminders')}
        />
      </Card>
      {blocked ? (
        <Card row>
          <RowText title={t('Notifications are off for Fandex')} text={t('Android blocks them. Turn them on in the app\'s settings.')} />
          <Button label={t('Open')} onPress={() => void Linking.openSettings()} />
        </Card>
      ) : null}
    </Section>
  );
}

/** The anonymous usage counts (lib/usageCounts.ts), on unless switched off. Not shown until they go live. */
function UsageCountsRow() {
  const db = useSQLiteContext();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (!usageCountsOn) return;
    let live = true;
    void readUsagePref(db).then((v) => { if (live) setOn(v); }, () => undefined);
    return () => { live = false; };
  }, [db]);
  if (!usageCountsOn || on === null) return null;
  return (
    <Section eyebrow={t('Privacy')}>
      <Card row>
        <RowText title={t('Share anonymous usage counts')} text={t('Totals only, like how often the calendar is opened. No account and no device ID is sent.')} />
        <Switch
          value={on} onValueChange={(v) => { setOn(v); void writeUsagePref(db, v).catch(() => undefined); }}
          trackColor={{ false: color.border, true: color.accent }} thumbColor={color.textPrimary}
          accessibilityLabel={t('Share anonymous usage counts')}
        />
      </Card>
    </Section>
  );
}

function WidgetOffer() {
  const [note, setNote] = useState<string | null>(null);
  if (!widgetAvailable) return null;
  return (
    <Section eyebrow={t('Home screen')}>
      <Card row>
        <RowText
          title={t('Up next widget')}
          text={t('The next episode of each show you are watching, with a tick that marks it watched.')}
        />
        <Button
          label={t('Add')}
          onPress={() => setNote(requestWidget()
            ? null
            : t('This home screen cannot add it for you. Long-press the home screen, open Widgets, and pick Fandex.'))}
        />
      </Card>
      {note ? <T variant="bodySm" style={{ color: color.warning }}>{note}</T> : null}
    </Section>
  );
}

function Device() {
  const db = useSQLiteContext();
  const auth = useAuth();
  const sync = useCatalogSync();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [server, setServer] = useState<'checking' | 'up' | 'down'>('checking');

  useEffect(() => {
    void catalogCounts(db).then(setCounts);
  }, [db, sync.revision, sync.state]);
  useEffect(() => {
    let live = true;
    api.health()
      .then(() => { if (live) setServer('up'); })
      .catch(() => { if (live) setServer('down'); });
    return () => { live = false; };
  }, []);

  const status =
    sync.state === 'syncing' ? t('Syncing… {n} written', { n: sync.written })
    : sync.state === 'error' ? t('Last sync failed')
    : t('Up to date, checked {when}', { when: ago(sync.syncedAt) });

  return (
    <Section eyebrow={t('This device')} hint={t('The catalog is kept on the device, so lists and search work without a connection.')}>
      <Card>
        <Line label={t('Titles')} value={num(sync.total)} />
        {/* Every type, books and board games included, and only those the device holds. */}
        {MEDIA_TYPES.filter((t) => (counts[t] ?? 0) > 0 || t === 'game' || t === 'movie' || t === 'show').map((t) => (
          <Line key={t} label={TYPE_PLURAL[t] ?? t} value={num(counts[t] ?? 0)} />
        ))}
        <Line label={t('Status')} value={status} tone={sync.state === 'error' ? color.danger : undefined} />
        {sync.error ? <T variant="bodySm">{sync.error}</T> : null}
        <Line label={t('Release dates for')} value={auth.region} />
        <Line
          label={t('Catalog server')}
          value={server === 'checking' ? t('Checking…') : server === 'up' ? t('Reachable') : t('Not reachable')}
          tone={server === 'down' ? color.danger : undefined}
        />
        {API_URL && API_URL !== '/' ? <T variant="meta" style={{ color: color.textMuted }}>{API_URL.replace(/^https?:\/\//, '')}</T> : null}
        <View style={styles.actions}>
          <Button label={t('Check for changes')} onPress={sync.sync} />
          <Button label={t('Download again')} onPress={sync.resync} />
        </View>
      </Card>
    </Section>
  );
}

/**
 * The version and the notices the providers' terms ask for, last on the page
 * (Nils's pick B on the launch plan, 2026-11-27). The wording is in lib/about.ts.
 */
function About() {
  return (
    <Section eyebrow={t('About')}>
      <Card>
        {APP_VERSION ? <Line label={t('Version')} value={APP_VERSION} /> : null}
        {/* TMDB's terms ask for its logo beside its notice, which is the first line. */}
        <TmdbMark />
        {PROVIDER_NOTICES.map((line) => <T key={line} variant="bodySm">{line}</T>)}
      </Card>
    </Section>
  );
}

/** The admin pages have no link anywhere else: on the site their addresses were typed. */
function AdminLinks() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { toast } = useToast();
  const auth = useAuth();
  // The first-run questions open over Home, where a new account lands.
  const replaySignUp = () => { router.navigate('/' as never); auth.replayOnboarding(); };
  const testReminders = () => {
    sendTestReminders(db)
      .then((n) => toast(n ? tn('{n} test reminder sent.', '{n} test reminders sent.', n) : t('Nothing to make a test reminder from.'), n ? 'success' : 'info'))
      .catch((e: unknown) => toast(e instanceof Error ? e.message : String(e), 'error'));
  };
  return (
    <Section eyebrow="Admin" hint="Only your account sees this.">
      <Card>
        <View style={styles.actions}>
          <Button label="Open admin" onPress={() => router.push('/dev/overview' as never)} />
          <Button label="Replay first sign-up" onPress={replaySignUp} />
          {remindersAvailable ? <Button label="Test reminders" onPress={testReminders} /> : null}
        </View>
      </Card>
    </Section>
  );
}

// ── The screen ───────────────────────────────────────────────────────────────

export default function SettingsScreen() {
  usePageTitle(t('Settings'));
  const db = useSQLiteContext();
  const auth = useAuth();
  const catalog = useCatalogSync();
  const [notice, setNotice] = useState<Notice>(null);
  const [counts, setCounts] = useState({ library: 0, wishlist: 0, missing: 0 });
  useEffect(() => {
    let live = true;
    void shelfCounts(db).then((c) => { if (live) setCounts(c); }, (e: unknown) => {
      console.warn('shelf_counts_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    });
    // The count is of titles the catalog copy holds, so it also moves while that downloads.
    return () => { live = false; };
  }, [db, auth.rowsRevision, catalog.revision, catalog.state]);

  const identities = auth.profile?.identities ?? [];
  // Everybody with the reviewer's password shares that account, so the Worker lets nothing be connected to it.
  const canConnect = !!auth.profile && !isReviewAccount(auth.profile);

  return (
    <Screen wide>
      <ScrollView contentContainerStyle={styles.main}>
        <T variant="serifXl">{t('Settings')}</T>

        {notice ? (
          <View style={[styles.notice, notice.ok ? styles.noticeOk : styles.noticeBad]}>
            <T variant="body" style={{ color: notice.ok ? color.success : color.danger }}>{notice.msg}</T>
          </View>
        ) : null}

        {auth.status === 'loading' ? (
          <ActivityIndicator color={color.accent} />
        ) : auth.status === 'signedOut' ? (
          <>
            {/* The one setting that needs no account; the country is kept with one. */}
            <Section eyebrow={t('App language')}>
              <LanguageRow />
            </Section>
            <SignIn
              title={t('Sign in to open your settings')}
              hint={t('Connections, region, your data export and account deletion all belong to an account. There is nothing here to change without one.')}
            />
          </>
        ) : (
          <>
            {/* Above the account list, as on the site: it is the one thing on the page waiting for an answer. */}
            <MergePanel onNotice={setNotice} />
            <Section eyebrow={t('Connected accounts')} hint={t('How you sign in, and where your library comes from.')}>
              {identities.map((i) => <ProviderPanel key={i.provider} provider={i.provider} onNotice={setNotice} />)}
              {/* "Sign in again" on the Trakt row, in a browser: the code to confirm has to be shown somewhere. */}
              {identities.some((i) => i.provider === 'trakt') ? <TraktCodeCard /> : null}
              {/* Only once the profile has loaded: offline, "not connected" would be a guess. */}
              {canConnect && !identities.some((i) => i.provider === 'trakt') ? <AddProvider provider="trakt" /> : null}
              {canConnect && googleAvailable() && !identities.some((i) => i.provider === 'google') ? <AddProvider provider="google" /> : null}
              {canConnect && discordAvailable() && !identities.some((i) => i.provider === 'discord') ? <AddProvider provider="discord" /> : null}
              {canConnect && !identities.some((i) => i.provider === 'steam') ? <AddProvider provider="steam" /> : null}
              {!auth.profile ? <T variant="bodySm">{t('Offline. Showing what is on this device.')}</T> : null}
              {/* A local Worker only, as on the sign-in card: joining two accounts, tried without a real provider. */}
              {LOCAL_API && auth.profile && !identities.some((i) => i.provider === 'discord') ? (
                <Button
                  label="Connect the third test account"
                  variant="outline"
                  onPress={() => void auth.devConnect('third').catch((e: unknown) => setNotice({ ok: false, msg: e instanceof Error ? e.message : 'Did not connect.' }))}
                  style={{ alignSelf: 'flex-start' }}
                />
              ) : null}
            </Section>

            <ImportRow />
            <RegionAndLanguage onNotice={setNotice} />
            <DefaultTypes onNotice={setNotice} />
            <YourPlatforms onNotice={setNotice} />

            {/* No Account card since 2026-11-05 (Nils: "redundant"): who you are is the list above, the counts are
                the tabs, Refresh is each provider's Sync, Sign out is on the You page, and Sign out everywhere is under Your data. */}
            <YourData onNotice={setNotice} counts={counts} />
            {auth.profile?.admin ? <AdminLinks /> : null}
            <Reminders />
            <UsageCountsRow />
            <WidgetOffer />
            {/* The catalog copy's counts and its re-download, for the admin only since 2026-11-05 (Nils: "remove"). */}
            {auth.profile?.admin ? <Device /> : null}
            <About />
          </>
        )}

        {Platform.OS === 'web' ? null : <LegalLinks />}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  main: { width: '100%', maxWidth: 672, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 40, gap: 32 },

  notice: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  noticeOk: { backgroundColor: color.successSubtle, borderColor: 'rgba(95,227,154,0.4)' },
  noticeBad: { backgroundColor: color.dangerSubtle, borderColor: 'rgba(229,103,76,0.4)' },

  section: { gap: space.md },
  sectionHead: { gap: 4 },
  hint: { color: color.textSecondary },
  card: {
    padding: space.xl, gap: space.sm, borderRadius: radius.lg,
    backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
  },
  cardRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.lg },
  cardDanger: { borderColor: 'rgba(229,103,76,0.4)' },
  cardWarning: { borderColor: 'rgba(240,160,75,0.4)', gap: space.md },
  sides: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  side: {
    flexGrow: 1, flexBasis: 220, minWidth: 0, padding: space.lg, gap: 4, borderRadius: radius.md,
    backgroundColor: color.surfaceInset, borderWidth: 1, borderColor: color.border,
  },
  sideWho: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 0 },
  strong: { fontFamily: font.sansBold, color: color.textPrimary },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: font.sansBold },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingTop: space.xs },

  provider: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.md, marginBottom: 4 },
  providerStacked: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' },
  providerWho: { flexDirection: 'row', alignItems: 'center', gap: space.md, minWidth: 0, flexGrow: 1, flexShrink: 1 },
  providerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  glyph: {
    width: 32, height: 32, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    backgroundColor: color.surface, borderWidth: 1, borderColor: color.border,
  },
  connected: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full,
    backgroundColor: color.successSubtle, borderWidth: 1, borderColor: 'rgba(95,227,154,0.4)',
  },

  select: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, maxWidth: 200,
    paddingHorizontal: space.md, minHeight: 38, borderRadius: radius.md,
    backgroundColor: color.surfaceInset, borderWidth: 1, borderColor: color.borderStrong,
  },
  options: { maxHeight: 420 },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: space.xl },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.lg,
    borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong,
  },
  chipOn: { backgroundColor: color.accentSubtle, borderColor: color.accent },
  platformChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  platformChip: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md,
    borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong,
  },
  platformHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  textButton: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: space.sm },

  sheetBody: { padding: 24, gap: space.lg },
  sheetActions: { flexDirection: 'row', gap: space.sm, paddingTop: 4 },
  footprint: {
    paddingHorizontal: space.lg, paddingVertical: space.md, gap: 4, borderRadius: radius.md,
    backgroundColor: color.surfaceInset, borderWidth: 1, borderColor: color.border,
  },
  input: {
    minHeight: 38, paddingHorizontal: space.md, borderRadius: radius.md, fontFamily: font.sans, fontSize: 13,
    color: color.textPrimary, backgroundColor: color.surfaceInset, borderWidth: 1, borderColor: color.borderStrong,
  },
});
