// "Your progress" on a show's page: the seasons, their episodes, and a tick for
// each. A port of the site's src/components/item/EpisodeTracker.tsx, size for
// size.
//
// The seasons come from the Worker; what you have watched is on this device.
// The Worker holds an episode list only for the seasons somebody opened on the
// old site, so a season without one is asked of TMDB when it is opened, which is
// when the site asked. A tick goes to Trakt first when this device has Trakt,
// and to Fandex alone when it does not (lib/upNext.ts).
//
// Two things the site did not have, asked for on 2026-10-10: every episode
// shows its date, and a tap on an episode opens its details. The tick is its
// own target at the end of the row, so one tap has one outcome.
import { useSQLiteContext } from 'expo-sqlite';
import { Check, ChevronDown } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions,
  type StyleProp, type ViewStyle,
} from 'react-native';
import { SavingDots } from '~/components/feel';
import { Img } from '~/components/Img';
import { Button, Sheet, Skeleton } from '~/components/kit';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { useToast } from '~/components/Toast';
import { T } from '~/components/ui';
import { checked, toggled } from '~/lib/a11y';
import { api, ApiError, type ShowEpisodes } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import { shortDate } from '~/lib/dates';
import { haptics } from '~/lib/feel';
import { tmdbEpisode, tmdbSeasonEpisodes, type EpisodeDetail } from '~/lib/tmdb';
import { TraktAuthError, traktSignInMessage } from '~/lib/trakt';
import { setEpisodesWatched } from '~/lib/upNext';
import { breakpoint, color, radius, space } from '~/theme';
import { t } from '~/lib/i18n';

type Episode = ShowEpisodes['episodes'][number];

/** Why a tick did not save, in words. */
function failure(e: unknown): string {
  if (e instanceof TraktAuthError) return traktSignInMessage(e, t('You can do that in Settings.'));
  if (e instanceof ApiError && e.code === 'offline') return t('No connection. Nothing was changed.');
  if (e instanceof ApiError && e.code === 'budget-exhausted') return t('Fandex cannot save more changes until tomorrow.');
  if (e instanceof ApiError) return t('Fandex could not save that. Nothing was changed.');
  return e instanceof Error ? e.message : t('That did not work. Nothing was changed.');
}

export function EpisodeTracker({ mediaItemId, sources, onSignIn }: {
  mediaItemId: string;
  /**
   * The show's provider ids. TMDB's is asked for the seasons the catalog holds
   * no episodes for, and a tick names the show to Trakt by them: a show outside
   * the scoring pool is not in the device's catalog copy.
   */
  sources: { source: string; sourceId: string }[];
  onSignIn: () => void;
}) {
  const tmdbId = sources.find((s) => s.source === 'tmdb')?.sourceId ?? null;
  const db = useSQLiteContext();
  const auth = useAuth();
  const { toast } = useToast();
  const { width } = useWindowDimensions();
  const roomy = width >= breakpoint.sm;

  const [catalog, setCatalog] = useState<ShowEpisodes | null>(null);
  const [failed, setFailed] = useState(false);
  const [watched, setWatched] = useState<Set<string>>(new Set());
  const [watchedCount, setWatchedCount] = useState<Record<number, number>>({});
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [fetched, setFetched] = useState<Record<number, Episode[]>>({});
  const [loadingSeason, setLoadingSeason] = useState<number | null>(null);
  const [detail, setDetail] = useState<Episode | null>(null);

  const signedIn = auth.status === 'signedIn';

  useEffect(() => {
    let live = true;
    setCatalog(null);
    setFailed(false);
    setFetched({});
    setOpen(new Set());
    api.showEpisodes(mediaItemId)
      .then((c) => { if (live) setCatalog(c); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [mediaItemId]);

  /**
   * Ticks shown as done and still on their way to Trakt, by `show|season:episode`,
   * with what each was set to and which save set it. A read of the device lays
   * these over what it found: a tick saved a moment ago would otherwise blink off
   * whenever another save finishes and the rows are read again.
   */
  const pending = useRef(new Map<string, { id: number; on: boolean }>());
  const [inFlight, setInFlight] = useState<ReadonlySet<string>>(new Set());
  const showInFlight = () => setInFlight(new Set(pending.current.keys()));
  /** Saves for this screen go to Trakt one after another, in the order they were tapped. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const saveSeq = useRef(0);
  /** The last season finished by a tap, so its own box can celebrate. */
  const [cheer, setCheer] = useState<{ season: number; n: number } | null>(null);

  // Each read's number: a slower read for the show this screen showed before must not land on this one.
  const watchedSeq = useRef(0);
  const loadWatched = useCallback(async () => {
    const mine = ++watchedSeq.current;
    const rows = await db.getAllAsync<{ season: number; episode: number }>(
      'SELECT season, episode FROM episode_state WHERE media_item_id = ?', [mediaItemId],
    );
    if (mine !== watchedSeq.current) return;
    const seen = new Set(rows.map((r) => t('{season}:{episode}', { season: r.season, episode: r.episode })));
    for (const [key, p] of pending.current) {
      const [show, ep] = key.split('|');
      if (show !== mediaItemId) continue;
      if (p.on) seen.add(ep); else seen.delete(ep);
    }
    setWatched(seen);
    setWatchedCount(countBySeason(seen));
  }, [db, mediaItemId]);

  useEffect(() => {
    if (signedIn) void loadWatched().catch(() => undefined);
    else { setWatched(new Set()); setWatchedCount({}); }
  }, [signedIn, loadWatched, auth.rowsRevision]);

  const bySeason = useMemo(() => {
    const map = new Map<number, Episode[]>();
    for (const e of catalog?.episodes ?? []) map.set(e.season, [...(map.get(e.season) ?? []), e]);
    for (const [season, list] of Object.entries(fetched)) if (!map.has(Number(season))) map.set(Number(season), list);
    return map;
  }, [catalog, fetched]);

  if (auth.status === 'loading' || (!catalog && !failed)) {
    return <Skeleton style={styles.loading} />;
  }

  if (auth.status === 'signedOut') {
    return (
      <View>
        <T variant="eyebrow" style={styles.heading}>{t('Your progress')}</T>
        <Pressable onPress={onSignIn} accessibilityRole="button" style={styles.signIn}>
          <T variant="bodySm">{t('Sign in to track episodes →')}</T>
        </Pressable>
      </View>
    );
  }

  // Empty is said, not hidden: a show with no list here looks exactly like a
  // tracker that failed to load.
  if (failed || !catalog?.seasons.length) {
    return (
      <View>
        <T variant="eyebrow" style={styles.heading}>{t('Your progress')}</T>
        <T variant="bodySm">
          {failed
            ? t('Could not load the episode list. It needs a connection.')
            : t('Fandex has no episode list for this show yet.')}
        </T>
      </View>
    );
  }

  const seasons = catalog.seasons;
  // Counted from your rows, not from the episode list: a season whose list is
  // not loaded yet still knows how many of it you have watched.
  const seen = (season: number) => watchedCount[season] ?? 0;

  /** The season's episodes, asking TMDB when the catalog holds none. */
  const ensureSeason = async (season: number): Promise<Episode[]> => {
    const known = bySeason.get(season);
    if (known?.length) return known;
    if (!tmdbId) return [];
    setLoadingSeason(season);
    try {
      const list = await tmdbSeasonEpisodes(tmdbId, season);
      setFetched((p) => ({ ...p, [season]: list }));
      return list;
    } finally {
      setLoadingSeason(null);
    }
  };
  // Your rows are still on their way (a fresh tab, a new sign-in). What is on
  // the device is not yet what you have watched, and a tick made from it would
  // be a second play on Trakt.
  const settling = auth.rowsSyncing;
  // Every account can tick since 2026-11-07: without Trakt on the device a tick
  // is saved to Fandex alone and reaches Trakt later (lib/upNext.ts). Before
  // that an account with no Trakt got a sentence in place of the boxes (SM74).
  const total = seasons.reduce((n, s) => n + s.episodeCount, 0);
  const totalSeen = seasons.reduce((n, s) => n + Math.min(seen(s.season), s.episodeCount), 0);

  /**
   * Show the change at once and save it behind. The box is ticked in the same
   * frame as the tap; the save waits its turn in `queue` (two saves for one show
   * at once could leave Up next holding the episode just watched, and a tick
   * then an untick must reach Trakt in that order). Returns false when nothing changes.
   */
  const push = (episodes: { season: number; episode: number }[], next: boolean): boolean => {
    // Only what actually changes is sent: an episode already in the state asked
    // for would be a second play on Trakt.
    const changing = episodes.filter((e) => watched.has(`${e.season}:${e.episode}`) !== next);
    if (!changing.length) return false;
    const optimistic = new Set(watched);
    for (const e of changing) {
      if (next) optimistic.add(t('{season}:{episode}', { season: e.season, episode: e.episode }));
      else optimistic.delete(t('{season}:{episode}', { season: e.season, episode: e.episode }));
    }
    setWatched(optimistic);
    setWatchedCount(countBySeason(optimistic));

    const show = mediaItemId;
    const id = ++saveSeq.current;
    const keys = changing.map((e) => `${show}|${e.season}:${e.episode}`);
    for (const k of keys) pending.current.set(k, { id, on: next });
    showInFlight();
    const settle = () => {
      // A later tap on the same episode owns its key now; leave that one.
      for (const k of keys) if (pending.current.get(k)?.id === id) pending.current.delete(k);
      showInFlight();
    };
    queue.current = queue.current
      .then(() => setEpisodesWatched(db, show, changing, next, sources))
      .then(
        () => { settle(); auth.rowsChanged(); },
        (e: unknown) => {
          settle();
          // Read the device again, never put a snapshot back: your rows may have
          // arrived while the request was out, and a snapshot from before that
          // would paint a watched show as unwatched.
          void loadWatched();
          toast(failure(e), 'error');
        },
      );
    return true;
  };

  /** One episode ticked or unticked, from its row or its sheet: the feel, then the save. */
  const toggleEpisode = (e: { season: number; episode: number }, next: boolean) => {
    const finishes = next && seen(e.season) + 1 >= (seasons.find((s) => s.season === e.season)?.episodeCount ?? Infinity);
    if (!push([e], next)) return;
    if (!next) haptics.soft();
    else if (finishes) { haptics.season(); setCheer({ season: e.season, n: Date.now() }); }
    else haptics.episode();
  };

  return (
    <View>
      <T variant="eyebrow" style={styles.heading}>{t('Your progress')}</T>
      <T variant="caption" style={styles.summary}>
        {settling ?t('Fetching what you have watched…') : t('{totalSeen} of {total} watched', { totalSeen, total })}
      </T>
      <View style={styles.list}>
        {seasons.map((s, i) => {
          const isOpen = open.has(s.season);
          const episodes = bySeason.get(s.season) ?? [];
          const done = Math.min(seen(s.season), s.episodeCount);
          const complete = s.episodeCount > 0 && done >= s.episodeCount;
          const seasonSaving = [...inFlight].some((k) => k.startsWith(`${mediaItemId}|${s.season}:`));
          return (
            <View key={s.season} style={[styles.season, i > 0 && styles.divided]}>
              <View style={styles.seasonRow}>
                <Pressable
                  onPress={() => {
                    setOpen((prev) => {
                      const next = new Set(prev);
                      if (next.has(s.season)) next.delete(s.season);
                      else next.add(s.season);
                      return next;
                    });
                    if (!isOpen) void ensureSeason(s.season).catch(() => toast(t('Could not load that season.'), 'error'));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  style={styles.seasonOpen}
                >
                  <View style={isOpen ? styles.turned : undefined}>
                    <ChevronDown size={16} color={color.textSecondary} />
                  </View>
                  <View style={styles.seasonText}>
                    <T variant="bodySm" style={styles.primary} numberOfLines={1}>{s.name || t('Season {season}', { season: s.season })}</T>
                    <View style={styles.metaLine}>
                      <T variant="micro" style={styles.seasonMeta}>
                        {/* A season nobody has listed episodes for yet: "0/0" read as a count. */}
                        {s.episodeCount ? t('{done}/{episodeCount}', { done, episodeCount: s.episodeCount }) : t('No episodes yet')}{s.airDate ? ` · ${shortDate(s.airDate)}` : ''}
                      </T>
                      {seasonSaving && !isOpen ? <SavingDots /> : null}
                    </View>
                  </View>
                  {roomy ? (
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${s.episodeCount ? (done / s.episodeCount) * 100 : 0}%` }]} />
                    </View>
                  ) : null}
                </Pressable>
                {/* Nothing to mark in a season with no episodes. */}
                {s.episodeCount === 0 ? null : (
                  <TickButton
                    on={complete}
                    // Only a season whose episode list must first come from TMDB waits, and shows it.
                    loading={loadingSeason === s.season && !isOpen}
                    cheer={cheer?.season === s.season ? cheer.n : 0}
                    disabled={settling || loadingSeason === s.season}
                    accessibilityRole="button"
                    toggledState={complete}
                    label={complete ? t('Mark season {season} unwatched', { season: s.season }) : t('Mark season {season} watched', { season: s.season })}
                    style={[styles.seasonTick, settling && styles.dim]}
                    onToggle={(next) => {
                      ensureSeason(s.season)
                        .then((list) => {
                          if (!list.length) { toast(t('No episodes known for that season.'), 'error'); return; }
                          if (!push(list.map((e) => ({ season: e.season, episode: e.episode })), next)) return;
                          if (next) { haptics.season(); setCheer({ season: s.season, n: Date.now() }); } else haptics.soft();
                        })
                        .catch(() => toast(t('Could not load that season.'), 'error'));
                    }}
                  />
                )}
              </View>
              {isOpen ? (
                <View style={styles.divided}>
                  {loadingSeason === s.season ? (
                    <T variant="caption" style={styles.none}>{t('Loading episodes…')}</T>
                  ) : episodes.length === 0 ? (
                    <T variant="caption" style={styles.none}>{t('No episode list available for this season.')}</T>
                  ) : episodes.map((e) => {
                    const on = watched.has(`${e.season}:${e.episode}`);
                    const saving = inFlight.has(`${mediaItemId}|${e.season}:${e.episode}`);
                    return (
                      <View key={e.episode} style={[styles.episode, settling && styles.dim]}>
                        <Pressable
                          onPress={() => setDetail(e)}
                          accessibilityRole="button"
                          accessibilityLabel={t('{title}, details', { title: e.title || t('Episode {episode}', { episode: e.episode }) })}
                          style={styles.episodeOpen}
                        >
                          <T variant="micro" style={styles.code}>{e.season}×{String(e.episode).padStart(2, '0')}</T>
                          <View style={styles.episodeText}>
                            <T variant="bodySm" style={styles.primary} numberOfLines={1}>{e.title || t('Episode {episode}', { episode: e.episode })}</T>
                            {/* The date, and while the tick is on its way to Trakt, the saving dots beside it. */}
                            <View style={styles.metaLine}>
                              <T variant="micro" style={styles.episodeDate}>{airLabel(e.airDate)}</T>
                              {saving ? <SavingDots /> : null}
                            </View>
                          </View>
                        </Pressable>
                        <TickButton
                          on={on}
                          disabled={settling}
                          accessibilityRole="checkbox"
                          checkedState={on}
                          label={on ? t('Mark {title} unwatched', { title: e.title || t('episode {episode}', { episode: e.episode }) }) : t('Mark {title} watched', { title: e.title || t('episode {episode}', { episode: e.episode }) })}
                          style={styles.episodeTick}
                          onToggle={(next) => toggleEpisode(e, next)}
                        />
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <EpisodeSheet
        episode={detail}
        tmdbId={tmdbId}
        watched={detail ? watched.has(`${detail.season}:${detail.episode}`) : false}
        busy={settling}
        onClose={() => setDetail(null)}
        onToggle={(e, next) => toggleEpisode(e, next)}
      />
    </View>
  );
}

/** "Oct 7, 2026", "Airs Nov 4, 2026" for one that is not out, "No date yet" when nobody has scheduled it. */
function airLabel(airDate: string | null): string {
  if (!airDate) return t('No date yet');
  const label = shortDate(airDate) ?? airDate;
  return airDate.slice(0, 10) > new Date().toISOString().slice(0, 10) ? t('Airs {label}', { label }) : label;
}

/**
 * One episode, opened: its still, when it aired, how long it runs, what happens
 * in it. The list knows the title and the date; the rest is asked of TMDB when
 * the sheet opens, and the sheet shows what it has until that answers.
 */
function EpisodeSheet({ episode, tmdbId, watched, busy, onClose, onToggle }: {
  episode: Episode | null; tmdbId: string | null; watched: boolean; busy: boolean;
  onClose: () => void; onToggle: (e: Episode, next: boolean) => void;
}) {
  const [more, setMore] = useState<EpisodeDetail | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const season = episode?.season;
  const number = episode?.episode;

  useEffect(() => {
    setMore(null);
    if (season == null || number == null || !tmdbId) { setState('idle'); return; }
    const abort = new AbortController();
    setState('loading');
    tmdbEpisode(tmdbId, season, number, abort.signal)
      .then((d) => { setMore(d); setState('idle'); })
      .catch(() => { if (!abort.signal.aborted) setState('failed'); });
    return () => abort.abort();
  }, [tmdbId, season, number]);

  if (!episode) return null;
  const title = more?.title ?? episode.title ?? t('Episode {episode}', { episode: episode.episode });
  const airDate = more?.airDate ?? episode.airDate;
  const runtime = more?.runtimeMinutes ?? episode.runtimeMinutes;
  const unaired = !airDate || airDate.slice(0, 10) > new Date().toISOString().slice(0, 10);
  const facts = [
    t('Season {season} · Episode {episode}', { season: episode.season, episode: episode.episode }),
    airLabel(airDate),
    runtime ? t('{runtime} min', { runtime }) : null,
    more?.voteAverage != null ? t('{rating}/10 on TMDB', { rating: more.voteAverage.toFixed(1) }) : null,
  ].filter(Boolean).join('  ·  ');

  return (
    <Sheet open onClose={onClose} title={title}>
      <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={styles.sheet}>
        {more?.stillUrl ? <View style={styles.still}><Img uri={more.stillUrl} width={480} alt="" style={styles.fill} /></View> : null}
        <View style={{ gap: space.xs }}>
          <T variant="serifMd">{title}</T>
          <T variant="meta">{facts}</T>
        </View>
        {more?.overview ? <T variant="body" style={{ color: color.textSecondary }}>{more.overview}</T>
          : state === 'loading' ? <ActivityIndicator color={color.accent} />
          : <T variant="bodySm">{state === 'failed' ? t('Could not load more about this episode. It needs a connection.') : t('No synopsis for this episode yet.')}</T>}
        <View style={styles.sheetActions}>
          <Button
            label={watched ? t('Mark unwatched') : t('Mark watched')} variant={watched ? 'outline' : 'primary'} size="md" style={{ flex: 1 }}
            disabled={busy || (unaired && !watched)} onPress={() => { onToggle(episode, !watched); onClose(); }}
          />
          <Button label={t('Close')} variant="outline" size="md" onPress={onClose} />
        </View>
        {unaired && !watched ? <T variant="caption">{t('It has not aired, so it cannot be marked watched yet.')}</T> : null}
      </ScrollView>
    </Sheet>
  );
}

/** Your rows, counted per season. */
function countBySeason(seen: ReadonlySet<string>): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const k of seen) {
    const season = Number(k.split(':')[0]);
    counts[season] = (counts[season] ?? 0) + 1;
  }
  return counts;
}

const NATIVE = Platform.OS !== 'web';

/** The tick's small win: the box pops, the check springs in with a twist, a gold ring goes out. */
function celebrateTick(scale: Animated.Value, ring: Animated.Value, check: Animated.Value) {
  Animated.sequence([
    Animated.timing(scale, { toValue: PRESS.tick.pop, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
    Animated.spring(scale, { toValue: 1, friction: 4, tension: 170, useNativeDriver: NATIVE }),
  ]).start();
  check.setValue(0);
  Animated.spring(check, { toValue: 1, friction: 4, tension: 200, useNativeDriver: NATIVE }).start();
  ring.setValue(0);
  Animated.timing(ring, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE }).start();
}

/**
 * A tick box that answers the finger before anything is saved: it sinks while
 * held, and ticking it pops it at once. The save happens behind (`push`); the
 * row says so with its saving dots. `cheer` changing celebrates without a tap:
 * a season's box when its last episode was ticked in the list.
 */
function TickButton({ on, loading, cheer = 0, disabled, accessibilityRole, toggledState, checkedState, label, style, onToggle }: {
  on: boolean;
  loading?: boolean;
  cheer?: number;
  disabled?: boolean;
  accessibilityRole: 'button' | 'checkbox';
  toggledState?: boolean;
  checkedState?: boolean;
  label: string;
  style: StyleProp<ViewStyle>;
  onToggle: (next: boolean) => void;
}) {
  const press = usePressScale(PRESS.tick);
  const ring = useRef(new Animated.Value(1)).current;
  const check = useRef(new Animated.Value(1)).current;
  const { scale } = press;
  useEffect(() => {
    if (cheer) celebrateTick(scale, ring, check);
  }, [cheer, scale, ring, check]);
  return (
    <Pressable
      onPress={() => {
        const next = !on;
        if (next) celebrateTick(scale, ring, check);
        onToggle(next);
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      {...(toggledState != null ? toggled(toggledState) : checked(!!checkedState))}
      accessibilityLabel={label}
      style={style}
    >
      {loading ? <ActivityIndicator size="small" color={color.textSecondary} /> : (
        <>
          <Animated.View
            pointerEvents="none"
            style={[styles.tickRing, {
              opacity: ring.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.8, 0] }),
              transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.8, 2.2] }) }],
            }]}
          />
          <Animated.View style={[styles.tick, on && styles.tickOn, { transform: [{ scale }] }]}>
            {on ? (
              <Animated.View style={{ transform: [{ scale: check }, { rotate: check.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) }] }}>
                <Check size={14} color={color.surface} strokeWidth={3} />
              </Animated.View>
            ) : null}
          </Animated.View>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  loading: { height: 80, borderRadius: radius.lg },
  heading: { color: color.accent, marginBottom: space.md },
  summary: { marginBottom: space.md },
  primary: { color: color.textPrimary },
  signIn: {
    paddingHorizontal: space.lg, paddingVertical: space.md,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, overflow: 'hidden' },
  season: { backgroundColor: color.surfaceElevated },
  divided: { borderTopWidth: 1, borderTopColor: color.border },
  seasonRow: { flexDirection: 'row', alignItems: 'stretch' },
  seasonOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  turned: { transform: [{ rotate: '180deg' }] },
  seasonText: { flex: 1, minWidth: 0 },
  seasonMeta: { marginTop: 2, textTransform: 'none' },
  bar: { width: 80, height: 4, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.1)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: color.accent },
  seasonTick: { width: 48, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: color.border },
  dim: { opacity: 0.5 },
  none: { paddingHorizontal: space.lg, paddingVertical: space.md },
  episode: { flexDirection: 'row', alignItems: 'stretch', paddingLeft: 44 },
  episodeOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 8 },
  episodeText: { flex: 1, minWidth: 0, gap: 2 },
  episodeDate: { textTransform: 'none' },
  episodeTick: { width: 52, alignItems: 'center', justifyContent: 'center' },
  code: { width: 32, textTransform: 'none' },
  sheet: { padding: 20, gap: space.lg },
  sheetActions: { flexDirection: 'row', gap: space.sm },
  still: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: color.surfaceInset },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  tick: {
    width: 20, height: 20, borderRadius: 2, borderWidth: 1, borderColor: color.borderStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  tickOn: { backgroundColor: color.accent, borderColor: color.accent },
  tickRing: { position: 'absolute', width: 20, height: 20, borderRadius: 3, borderWidth: 2, borderColor: color.accent },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
