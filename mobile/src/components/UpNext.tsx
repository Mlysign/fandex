// The next episode of each show you are part way through, with a tick.
// Ports of src/components/EpisodeRow.tsx (the row), ProgressRail.tsx (Home's
// short scroller) and ProgressTabPanel.tsx (the tick's fill, hold and fade).
//
// The data is the device's own (lib/upNext.ts): Trakt is asked show by show,
// and a tick is written to Trakt, the Worker and the device, in that order.

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Check } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Reanimated, { Easing as REasing, LinearTransition } from 'react-native-reanimated';
import { RailHeader } from '~/components/cards';
import { Img } from '~/components/Img';
import { Panel, Skeleton } from '~/components/kit';
import { TypeIcon } from '~/components/Logo';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { ApiError } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import { itemHref } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { FEEL, haptics } from '~/lib/feel';
import { isNetworkError } from '~/lib/network';
import { TraktAuthError, TraktBusyError, traktSignInMessage } from '~/lib/trakt';
import { markEpisodeWatched, refreshUpNext, upNextList, upNextPending, type UpNextEntry } from '~/lib/upNext';
import { color, font, radius, type } from '~/theme';
import { t } from '~/lib/i18n';

export const EPISODE_ROW_H = 76;
export const EPISODE_ROW_GAP = 8;
const MAX_REFRESH_PASSES = 6;
/** Coming back to the screen or the app asks Trakt again at most this often. */
const WAKE_GAP_MS = 60 * 1000;
/** How long a ticked row holds its filled box before it fades, and the fade itself. */
const HOLD_MS = 450;
const FADE_MS = 320;

const NATIVE = Platform.OS !== 'web';

/**
 * How a row moves when the list around it changes: a ticked row leaves and the
 * rest close up, a show's next episode lands in its new place. Quick, and on
 * the curve the app's other motion uses.
 */
export const UP_NEXT_LAYOUT = LinearTransition.duration(FEEL.layoutMs).easing(REasing.bezier(0.2, 0, 0, 1));

export const epLabel =(season: number, episode: number) => t('S.{season} E.{episode}', { season: String(season).padStart(2, '0'), episode: String(episode).padStart(2, '0') });
const entryKey = (e: UpNextEntry) => `${e.mediaItemId}:${e.season}:${e.episode}`;

function describeTrakt(e: unknown): string {
  if (e instanceof TraktAuthError) return traktSignInMessage(e, t('You can do that under You.'));
  // Not "No connection": the device is online and Trakt is the one saying no.
  if (e instanceof TraktBusyError) return t('Trakt is not answering right now: it limits how often it can be asked. Showing what this device already knows.');
  // TMDB and Trakt are fetched directly, the Worker through lib/api.ts: both ways of saying "no answer".
  if (isNetworkError(e) || (e instanceof ApiError && e.code === 'offline')) return t('No connection. Showing what this device already knows.');
  return e instanceof Error ? e.message : t('Trakt did not answer.');
}

// ── The row ──────────────────────────────────────────────────────────────────

export function EpisodeRow({ entry, ticked, exiting, onTick }: {
  entry: UpNextEntry; ticked: boolean; exiting: boolean; onTick: (e: UpNextEntry) => void;
}) {
  const router = useRouter();
  const [imgFailed, setImgFailed] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (exiting) Animated.timing(fade, { toValue: 0, duration: FADE_MS, useNativeDriver: NATIVE }).start();
    else fade.setValue(1);
  }, [exiting, fade]);

  // The tick's small win: the box sinks under the finger and pops, the check
  // springs in, a ring goes out from the box, and a firm click (lib/feel.ts).
  const box = usePressScale(PRESS.tick);
  const ring = useRef(new Animated.Value(1)).current;
  const check = useRef(new Animated.Value(ticked ? 1 : 0)).current;
  useEffect(() => {
    if (ticked) Animated.spring(check, { toValue: 1, friction: 4, tension: 200, useNativeDriver: NATIVE }).start();
    else check.setValue(0);
  }, [ticked, check]);
  const onTickPress = () => {
    box.pop();
    haptics.episode();
    ring.setValue(0);
    Animated.timing(ring, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
    onTick(entry);
  };

  return (
    <Animated.View style={[styles.row, { opacity: fade, transform: [{ scale: fade.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) }] }]}>
      <View style={styles.poster}>
        {entry.posterUrl && !imgFailed
          ? <Img uri={entry.posterUrl} width={56} alt="" style={styles.fill} onError={() => setImgFailed(true)} />
          : <View style={[styles.fill, styles.center]}><TypeIcon type="show" size={16} /></View>}
      </View>
      <Pressable
        onPress={() => router.push(itemHref({ id: entry.mediaItemId, type: 'show', slug: entry.slug }) as never)}
        accessibilityRole="link"
        accessibilityLabel={t('{title}, {x}', { title: entry.title, x: epLabel(entry.season, entry.episode) })}
        style={styles.body}>
        <View style={styles.titleLine}>
          <View style={styles.chip}><Text style={styles.chipText}>{epLabel(entry.season, entry.episode)}</Text></View>
          <Text numberOfLines={1} style={[type.serifSm, { flexShrink: 1 }]}>{entry.title}</Text>
        </View>
        <Text numberOfLines={1} style={type.meta}>{entry.episodeTitle || t('Episode {episode}', { episode: entry.episode })}</Text>
      </Pressable>
      <Pressable
        onPress={onTickPress}
        onPressIn={box.onPressIn}
        onPressOut={box.onPressOut}
        disabled={ticked}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: ticked }}
        accessibilityLabel={t('Mark {title} {x} watched', { title: entry.title, x: epLabel(entry.season, entry.episode) })}
        style={styles.tick}>
        <Animated.View
          pointerEvents="none"
          style={[styles.ring, {
            opacity: ring.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.8, 0] }),
            transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.9] }) }],
          }]}
        />
        <Animated.View style={[styles.box, ticked && { backgroundColor: color.accent, borderColor: color.accent }, { transform: [{ scale: box.scale }] }]}>
          {ticked ? (
            <Animated.View style={{ transform: [{ scale: check }, { rotate: check.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) }] }}>
              <Check size={20} color={color.surface} strokeWidth={3} />
            </Animated.View>
          ) : null}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

// ── The list behind both surfaces ────────────────────────────────────────────

/**
 * The Up next list, kept current. Shows what the device already holds at once,
 * then asks Trakt about the shows that are due. A tick fills its box, holds,
 * fades the row out, and the list is read again with the show's next episode.
 */
export function useUpNext(limit: number, includeHidden = false) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const { rowsChanged } = auth;
  const catalog = useCatalogSync();
  const [entries, setEntries] = useState<UpNextEntry[] | null>(null);
  const [pending, setPending] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());

  const show = useCallback(async () => {
    const [list, waiting] = await Promise.all([upNextList(db, limit, includeHidden), upNextPending(db)]);
    setEntries(list);
    setPending(waiting);
  }, [db, limit, includeHidden]);

  // Ask again when the screen comes back into view or the app comes back to the
  // front. Every tab stays mounted, so without this the list was asked about
  // once per app start, and a phone left running sat a day behind a new episode
  // the website already showed (2026-10-17). A run with nothing due makes no
  // request to Trakt, so this is cheap; the minute apart is for a browser,
  // which reports every switch back to the tab.
  const [wake, setWake] = useState(0);
  const lastWake = useRef(Date.now());
  const wakeUp = useCallback(() => {
    if (Date.now() - lastWake.current < WAKE_GAP_MS) return;
    lastWake.current = Date.now();
    setWake((w) => w + 1);
  }, []);
  useFocusEffect(wakeUp);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => { if (next === 'active') wakeUp(); });
    return () => sub.remove();
  }, [wakeUp]);

  const signedIn = auth.status === 'signedIn';
  useEffect(() => {
    let live = true;
    if (!signedIn) {
      setEntries([]);
      return;
    }
    (async () => {
      await show();
      setRefreshing(true);
      setError(null);
      try {
        for (let pass = 0; pass < MAX_REFRESH_PASSES && live; pass++) {
          const res = await refreshUpNext(db);
          if (!live) return;
          if (res.checked) await show();
          if (!res.waiting || !res.checked) break;
        }
      } catch (e) {
        if (live) {
          setError(describeTrakt(e));
          // A run that stopped half way still learned something: show it.
          await show();
        }
      } finally {
        if (live) setRefreshing(false);
      }
    })();
    return () => { live = false; };
  }, [db, show, signedIn, auth.rowsRevision, catalog.revision, wake]);

  const tick = useCallback(async (entry: UpNextEntry) => {
    const k = entryKey(entry);
    setDone((s) => new Set(s).add(k));
    setError(null);
    try {
      await markEpisodeWatched(db, entry);
      await new Promise((r) => setTimeout(r, HOLD_MS));
      setLeaving((s) => new Set(s).add(k));
      await new Promise((r) => setTimeout(r, FADE_MS));
      await show();
      // Tell every other screen, the show's page included, as a tick there
      // does. Without it the page kept the old ticks until a sync happened to
      // bump the rows (Nocturne, 2026-11-13). Sent after the row has gone:
      // sooner, the reload it starts here would pull the row mid-fade.
      rowsChanged();
    } catch (e) {
      setError(describeTrakt(e));
    } finally {
      setDone((s) => { const n = new Set(s); n.delete(k); return n; });
      setLeaving((s) => { const n = new Set(s); n.delete(k); return n; });
    }
  }, [db, show, rowsChanged]);

  // A show is looked up only once the catalog copy holds it, and only among the
  // rows this device has. While either is still arriving, an empty list means
  // "not known yet", and saying "caught up" then is a claim nobody checked.
  const filling = catalog.state === 'syncing' || auth.rowsSyncing;

  return { entries, pending, refreshing, filling, error, done, leaving, tick, entryKey };
}

// ── Home's rail ──────────────────────────────────────────────────────────────

const VISIBLE_ROWS = 2.5;
const SCROLLER_H = Math.round(EPISODE_ROW_H * VISIBLE_ROWS + EPISODE_ROW_GAP * (Math.ceil(VISIBLE_ROWS) - 1));

/** Two and a half rows, so the half says there is more, scrolling inside the page. */
export function UpNextRail() {
  const up = useUpNext(30);

  if (up.entries === null) {
    return (
      <View aria-hidden>
        <RailHeader title={t('Up next')} />
        <View style={{ height: SCROLLER_H, gap: EPISODE_ROW_GAP, overflow: 'hidden' }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} style={{ height: EPISODE_ROW_H, borderRadius: radius.lg }} />)}
        </View>
      </View>
    );
  }
  if (!up.entries.length) {
    return (
      <View>
        <RailHeader title={t('Up next')} />
        <Panel style={{ paddingHorizontal: 16, paddingVertical: 14 }}>
          <Text style={type.bodySm}>
            {up.refreshing ? t('Checking what is next…')
              : up.error ? up.error
              : up.filling ? t('Loading your shows…')
              : t('You are caught up. A show appears here when it has an episode out that you have not watched.')}
          </Text>
        </Panel>
      </View>
    );
  }
  return (
    <View>
      <RailHeader title={t('Up next')} seeAllHref="/wishlist?tab=progress" />
      <ScrollView nestedScrollEnabled style={{ height: SCROLLER_H }} contentContainerStyle={{ gap: EPISODE_ROW_GAP }}>
        {up.entries.map((e) => {
          const k = up.entryKey(e);
          return (
            <Reanimated.View key={k} layout={UP_NEXT_LAYOUT}>
              <EpisodeRow entry={e} ticked={up.done.has(k)} exiting={up.leaving.has(k)} onTick={(x) => void up.tick(x)} />
            </Reanimated.View>
          );
        })}
      </ScrollView>
      {up.error ? <Text style={[type.caption, { color: color.warning, marginTop: 8 }]}>{up.error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: {
    height: EPISODE_ROW_H, flexDirection: 'row', alignItems: 'stretch', overflow: 'hidden',
    backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg,
  },
  poster: { width: 56, backgroundColor: color.neutral800, overflow: 'hidden' },
  body: { flex: 1, minWidth: 0, paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center', gap: 4 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  chip: { paddingHorizontal: 6, paddingVertical: 4, borderRadius: 6, backgroundColor: color.accentSubtle },
  chipText: { fontFamily: font.mono, fontSize: 12.5, lineHeight: 14, color: color.accent, fontVariant: ['tabular-nums'] },
  tick: { width: 44, marginRight: 8, alignItems: 'center', justifyContent: 'center' },
  box: {
    width: 28, height: 28, borderRadius: radius.sm, borderWidth: 1, borderColor: color.borderStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  ring: { position: 'absolute', width: 28, height: 28, borderRadius: radius.sm, borderWidth: 2, borderColor: color.accent },
});
