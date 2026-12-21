// Search. The site's Discover page (src/app/discover/DiscoverPageClient.tsx):
// one field, one grid, one sort. Typing searches the catalog on the device at
// once and the film, show and game databases a moment later, and both land in
// the same grid under the chosen sort.
//
// With nothing typed the grid is the catalog on this device, opening on Picks
// (a fresh hand of strong titles each visit, lib/picks.ts), and below it the
// site's provider-fed feed of upcoming titles: films and shows from TMDB, asked
// from the device, and games from the Worker (/v1/browse/games), a page of each
// at a time as the list reaches its end. Typing also shows the people and
// tags in the catalog whose names match, above the titles, as the site did.

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { keyToSlug } from '@/lib/facetUrl';
import { searchKey } from '@/lib/normalize';
import { PosterGrid, type CardSection } from '~/components/cards';
import { countActive, FilterSheet, FiltersButton, noFilters, useFiltered } from '~/components/Filters';
import { EmptyState } from '~/components/kit';
import { SubBar } from '~/components/SubBar';
import { Screen, StateBlock } from '~/components/ui';
import { api, ApiError, type ProviderResult } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import { cardFromCatalog, useCardStates, type CardItem } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { tmdbConfigured } from '~/lib/config';
import { currentMonth, monthLabel } from '~/lib/dates';
import { usePageTitle } from '~/lib/pageTitle';
import { onSearchQuery, takeWaitingQuery } from '~/lib/searchHandoff';
import { boardgamesOn } from '~/lib/features';
import { catalogCards, catalogHas } from '~/lib/db';
import { holdCards } from '~/lib/homeFeed';
import { catalogSearchNames } from '~/lib/localTitles';
import { useHiddenIds, withoutHidden } from '~/lib/hidden';
import { drawPicks } from '~/lib/picks';
import { byPopularity, byRating } from '~/lib/sortCards';
import { byRecommendation, useRowRecs } from '~/lib/RecommendProvider';
import { useRowScores, useScores } from '~/lib/ScoreProvider';
import { titleIndex } from '~/lib/titleIdentity';
import { t, useT } from '~/lib/i18n';
import { searchTmdb, tmdbLanguage, tmdbUpcoming, type ProviderCard } from '~/lib/tmdb';
import { useTypeFilter } from '~/lib/typeFilter';
import { FUZZY_BELOW, fuzzyMatches } from '~/lib/fuzzySearch';
import { facetVocab, matchVocab, type VocabEntry } from '~/lib/facetVocab';
import { spokenKey } from '~/lib/facetImpact';
import { color, radius, type } from '~/theme';

// src/components/discovery/types.ts, SORTS, and Picks (lib/picks.ts), the one
// the grid opens on with nothing typed. A search has no use for it: typing
// sorts by Popularity until another sort is chosen.
type Sort = 'picks' | 'releaseDate' | 'popularity' | 'rating' | 'fandexScore' | 'recommendation';
const SORTS = (): [Sort, string][] => [['fandexScore', t('Fandex Score')], ['recommendation', t('Recommendation')], ['picks', t('Picks')], ['releaseDate', t('Release date')], ['popularity', t('Popularity')], ['rating', t('Rating')]];
/** Away from Search this long, and Picks deals a new hand on the way back. Back from a title is quicker than this. */
const PICKS_AWAY_MS = 10 * 60 * 1000;
const newSeed = () => Math.floor(Math.random() * 2 ** 32);

const DEBOUNCE_MS = 300;
const QUERY_KEY = 'fandex.search.q';
/** How many cards are drawn at first, and how many more each time the end is reached. */
const STEP = 60;

type Remote = { state: 'idle' | 'loading' | 'done' | 'error'; rows: CardItem[] };
/** The upcoming feed: pages loaded so far, and whether there is more. */
type Feed = { rows: CardItem[]; page: number; done: boolean; loading: boolean; failed: boolean };
const FEED_START: Feed = { rows: [], page: 0, done: false, loading: false, failed: false };
/** Pages of each source the feed goes to. The Worker serves ten of games. */
const FEED_PAGES = 5;
const IDLE: Remote = { state: 'idle', rows: [] };

const fromProvider = (r: ProviderCard & { addon?: boolean }): CardItem => ({
  key: `${r.source}:${r.type}:${r.sourceId}`, id: null, source: r.source, sourceId: r.sourceId, type: r.type, title: r.title,
  releaseDate: r.releaseDate, posterUrl: r.posterUrl, communityScore: r.rating ?? null, communityVotes: r.votes,
  ...(r.addon ? { addon: true } : {}),
});
/** A search puts DLC, bundles and packs after every title of its own, keeping the sort within each (Nils, 2026-10-23). */
const addonsLast = (list: CardItem[]) => [...list.filter((c) => !c.addon), ...list.filter((c) => c.addon)];
/** The site's FacetMatchGroup: an eyebrow and a row of chips, each a link to its page. */
function MatchGroup({ title, matches }: { title: string; matches: VocabEntry[] }) {
  const router = useRouter();
  if (!matches.length) return null;
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[type.eyebrow, { color: color.textSecondary, marginBottom: 8 }]}>{title}</Text>
      <View style={styles.chips}>
        {matches.map((m) => {
          const href = m.kind === 'person' ? `/person/${keyToSlug(m.key)}` : `/tag/${keyToSlug(spokenKey(m.key))}`;
          return (
            <Pressable
              key={`${m.kind}|${m.key}`}
              {...(Platform.OS === 'web' ? ({ href } as object) : null)}
              onPress={(e) => { (e as unknown as { preventDefault?: () => void })?.preventDefault?.(); router.push(href as never); }}
              accessibilityRole="link"
              style={(state: { pressed: boolean; hovered?: boolean }) => [styles.chip, state.hovered && { borderColor: color.borderStrong }]}>
              <Text style={[type.label, { color: color.textPrimary }]}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const crowdOf = (c: CardItem) => ({ type: c.type, score: c.communityScore, votes: c.communityVotes ?? 0 });

export default function DiscoverScreen() {
  usePageTitle(t('Search'));
  const db = useSQLiteContext();
  const sync = useCatalogSync();
  const types = useTypeFilter();
  const { center, ready: scoresReady, scoresFor } = useScores();
  // Kept for the browser tab, as the site kept it (rr_discover_q): Back already
  // returns to the mounted screen with its query and scroll, and this covers a
  // reload.
  const [query, setQuery] = useState(() => {
    // Typed into the nav bar's search box before this screen existed (components/NavSearch.tsx).
    const handed = takeWaitingQuery();
    if (handed != null) return handed;
    try { return Platform.OS === 'web' ? globalThis.sessionStorage?.getItem(QUERY_KEY) ?? '' : ''; } catch { return ''; }
  });
  // And while it is mounted: the nav bar hands the text over on Enter.
  useEffect(() => onSearchQuery(setQuery), []);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try { globalThis.sessionStorage?.setItem(QUERY_KEY, query); } catch { /* storage refused: nothing kept */ }
  }, [query]);
  const [sort, setSort] = useState<Sort>('picks');
  const [pool, setPool] = useState<CardItem[] | null>(null);
  const [otherNames, setOtherNames] = useState<Map<string, string[]>>(() => new Map());
  const [screen, setScreen] = useState<Remote>(IDLE);
  const [games, setGames] = useState<Remote>(IDLE);
  // Books and board games (worker/src/shelves.ts). Board games answer "not switched on" without a BGG token, which is not an error.
  const [shelf, setShelf] = useState<Remote>(IDLE);
  const [shown, setShown] = useState(STEP);
  const auth = useAuth();
  const { titleLangs } = useT();
  const router = useRouter();
  const [filters, setFilters] = useState(noFilters);
  const [sheet, setSheet] = useState(false);
  const [feed, setFeed] = useState<Feed>(FEED_START);
  const feedBusy = useRef(false);

  // A provider's cards are shown as they arrive, then asked about once: the
  // ones Fandex holds come back with its id and, where the device's copy lacks
  // the title, its stored facets, so they carry your state and a score
  // (`holdCards`). Before 2026-12-13 a search never asked, and a title the
  // server held showed no number here while its own page had one.
  const held = useCallback((rows: CardItem[], land: (known: Map<string, CardItem>) => void) => {
    if (!rows.length) return;
    const copies = rows.map((c) => ({ ...c }));
    void holdCards(copies, (ids) => catalogHas(db, ids)).then(() => {
      const known = new Map(copies.filter((c) => c.id).map((c) => [c.key, c]));
      if (known.size) land(known);
    });
  }, [db]);

  // One page of upcoming titles from each source. A source that fails is a
  // shorter page, never an empty feed: each answers on its own.
  const loadFeed = useCallback((page: number) => {
    if (feedBusy.current) return;
    feedBusy.current = true;
    setFeed((f) => ({ ...f, loading: true }));
    const settle = <T,>(p: Promise<T[]>) => p.then((v) => ({ ok: true, v }), () => ({ ok: false, v: [] as T[] }));
    void Promise.all([
      settle(tmdbUpcoming('movie', page, auth.region)),
      settle(tmdbUpcoming('show', page, auth.region)),
      settle(api.browseGames(page).then((r) => r.results)),
      // What is popular in books and board games: one page of each, with the first page.
      settle(page === 1 ? api.browseShelf('books', auth.region).then((r) => r.results) : Promise.resolve([])),
      settle(page === 1 ? boardgamesOn().then((on) => (on ? api.browseShelf('boardgames').then((r) => r.results, () => []) : [])) : Promise.resolve([])),
    ]).then((parts) => {
      const rows = parts.flatMap((part) => (part.v as ProviderCard[]).map(fromProvider));
      held(rows, (known) => setFeed((f) => ({ ...f, rows: f.rows.map((c) => known.get(c.key) ?? c) })));
      setFeed((f) => ({
        rows: [...f.rows, ...rows], page, loading: false,
        done: page >= FEED_PAGES || rows.length === 0,
        failed: parts.every((part) => !part.ok),
      }));
    }).finally(() => { feedBusy.current = false; });
  }, [auth.region, held]);
  // Another country has other dates: start the feed again.
  useEffect(() => setFeed(FEED_START), [auth.region]);

  useEffect(() => {
    let live = true;
    void catalogCards(db).then((rows) => { if (live) setPool(rows.map(cardFromCatalog)); }, (e: unknown) => {
      // A failed read must end the spinner: what was on screen stays, or nothing.
      console.warn('catalog_cards_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      if (live) setPool((p) => p ?? []);
    });
    // The other names a title is found by: "Kimi no Na wa" finds Your Name. (lib/localTitles.ts).
    void catalogSearchNames(db).then((m) => { if (live) setOtherNames(m); }, () => undefined);
    return () => { live = false; };
  }, [db, sync.revision]);

  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) {
      setScreen(IDLE);
      setGames(IDLE);
      setShelf(IDLE);
      return;
    }
    const abort = new AbortController();
    let live = true;
    const timer = setTimeout(() => {
      setScreen({ state: 'loading', rows: [] });
      setGames({ state: 'loading', rows: [] });
      setShelf({ state: 'loading', rows: [] });
      // Each source answers on its own: one of them being down must not empty the other.
      const landed = (set: typeof setScreen) => (rows: CardItem[]) => {
        if (!live) return;
        set({ state: 'done', rows });
        held(rows, (known) => { if (live) set((r) => ({ ...r, rows: r.rows.map((c) => known.get(c.key) ?? c) })); });
      };
      searchTmdb(term, abort.signal, tmdbLanguage(auth.region, titleLangs[0]))
        .then((rows) => landed(setScreen)(rows.map(fromProvider)))
        .catch((e) => { if (live && e?.name !== 'AbortError') setScreen({ state: 'error', rows: [] }); });
      api.searchGames(term)
        .then((res) => landed(setGames)(res.results.map((g) => fromProvider({ ...g, votes: g.votes }))))
        .catch(() => { if (live) setGames({ state: 'error', rows: [] }); });
      void Promise.all([
        api.searchShelf('books', term, auth.region).then((r) => ({ ok: true, rows: r.results }), () => ({ ok: false, rows: [] })),
        boardgamesOn().then((on) => (on
          ? api.searchShelf('boardgames', term).then((r) => ({ ok: true, rows: r.results }), (e: unknown) => ({ ok: e instanceof ApiError && e.code === 'not-configured', rows: [] as ProviderResult[] }))
          : { ok: true, rows: [] })),
      ]).then(([books, boardgames]) => {
        if (!live) return;
        if (books.ok || boardgames.ok) landed(setShelf)([...books.rows, ...boardgames.rows].map(fromProvider));
        else setShelf({ state: 'error', rows: [] });
      });
    }, DEBOUNCE_MS);
    return () => { live = false; clearTimeout(timer); abort.abort(); };
  }, [term, auth.region, held, titleLangs]);

  // searchKey, not normalizeName: an accent must not stop "pokemon" finding Pokémon (SM78).
  const norm = searchKey(term);
  const hidden = useHiddenIds();
  // The catalog's people and tags, read once the first time somebody types.
  const [vocab, setVocab] = useState<VocabEntry[] | null>(null);
  const typing = norm.length >= 2;
  useEffect(() => {
    if (!typing) return;
    let live = true;
    void facetVocab(db, sync.revision).then((v) => { if (live) setVocab(v); }, () => undefined);
    return () => { live = false; };
  }, [db, sync.revision, typing]);
  const vocabMatches = useMemo(() => (vocab ? matchVocab(vocab, norm) : { people: [], tags: [] }), [vocab, norm]);
  useEffect(() => { if (!norm && pool !== null && feed.page === 0 && !feed.loading) loadFeed(1); }, [norm, pool, feed.page, feed.loading, loadFeed]);
  // Each title's key once per pool, not once per keystroke.
  // A title's shown name first, then the others it is found by (the original, English, a romanization).
  const keyed = useMemo(() => (pool ?? []).map((c) => {
    const key = searchKey(c.title);
    const more = (c.id ? otherNames.get(c.id) ?? [] : []).map(searchKey).filter((k) => k && k !== key);
    return { c, key, keys: [key, ...more] };
  }), [pool, otherNames]);
  const matches = useMemo(() => {
    let local = norm ? keyed.filter((k) => k.keys.some((x) => x.includes(norm))).map((k) => k.c) : (pool ?? []);
    // Next to nothing by that exact name: also what is one slip per word away ("witchr", "cyberpnk"), after the exact hits.
    if (norm.length >= 4 && local.length < FUZZY_BELOW) {
      const exact = new Set(local);
      local = [...local, ...keyed.filter((k) => !exact.has(k.c) && k.keys.some((x) => fuzzyMatches(x, norm))).map((k) => k.c)];
    }
    // With nothing typed this list chooses for you, so it leaves out what you
    // hid. A name still finds it: "It stays searchable" is what Hide promises.
    if (!norm) {
      // The catalog's copy of a title wins over the feed's: it has your state and score.
      const held = titleIndex(local);
      const upcoming = feed.rows.filter((c) => (held.has(c) ? false : (held.add(c), true)));
      return withoutHidden([...local, ...upcoming], hidden);
    }
    // What the catalog holds wins over the same title from a provider: it has your state and score.
    // Matched by provider id first (lib/titleIdentity.ts): a held year can be wrong.
    const held = titleIndex(local);
    const fresh = [...screen.rows, ...games.rows, ...shelf.rows].filter((c) => !held.has(c));
    return [...local, ...fresh];
  }, [pool, keyed, norm, hidden, screen.rows, games.rows, shelf.rows, feed.rows]);

  const sortNow: Sort = norm && sort === 'picks' ? 'popularity' : sort;

  // Picks: a hand dealt once per seed and then kept, so rating a card, a sync
  // or a new score never reshuffles the grid under the reader. A new seed on
  // each visit: a fresh mount, or a return after PICKS_AWAY_MS.
  const [seed, setSeed] = useState(newSeed);
  const leftAt = useRef<number | null>(null);
  useFocusEffect(useCallback(() => {
    if (leftAt.current != null && Date.now() - leftAt.current >= PICKS_AWAY_MS) setSeed(newSeed());
    leftAt.current = null;
    return () => { leftAt.current = Date.now(); };
  }, []));
  const [picks, setPicks] = useState<{ seed: number; rank: Map<string, number>; library: Set<string> } | null>(null);
  const signedIn = auth.status === 'signedIn';
  // Your rows and your profile first: a hand dealt before them would show your
  // library and miss your score, and it is kept. An empty catalog copy (a first
  // start, still downloading) is not dealt from: it shows Popularity's order
  // and the download's own state until there is something to deal.
  const picksCanDeal = !!pool?.length && auth.status !== 'loading' && (!signedIn || (scoresReady && !auth.rowsSyncing));
  useEffect(() => {
    if (sortNow !== 'picks' || !picksCanDeal || picks?.seed === seed) return;
    let live = true;
    void (async () => {
      // Titles new to you: none from your library (where ratings live), and no DLC or packs.
      const library = signedIn
        ? new Set((await db.getAllAsync<{ id: string }>("SELECT DISTINCT media_item_id id FROM item_state WHERE relation = 'library'")).map((r) => r.id))
        : new Set<string>();
      const candidates = (pool ?? []).filter((c) => c.id && !c.addon && !library.has(c.id));
      const scores = center != null ? await scoresFor(candidates.map((c) => c.id as string), () => live) : new Map<string, { score: number }>();
      if (!live) return;
      const order = drawPicks(candidates, (c) => ({
        type: c.type, fandexScore: scores.get(c.id as string)?.score ?? null,
        communityScore: c.communityScore, communityVotes: c.communityVotes ?? 0,
      }), seed);
      setPicks({ seed, rank: new Map(order.map((c, i) => [c.key, i])), library });
    })().catch((e: unknown) => {
      // A failed deal must end the spinner: the grid falls back to Popularity's order.
      console.warn('picks_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      if (live) setPicks({ seed, rank: new Map(), library: new Set() });
    });
    return () => { live = false; };
  }, [sortNow, picksCanDeal, seed, picks?.seed, pool, db, signedIn, center, scoresFor]);
  const picksPending = sortNow === 'picks' && picksCanDeal && picks?.seed !== seed;

  const typed = useMemo(() => matches.filter((c) => types.isVisible(c.type)), [matches, types]);
  // Your state for every title is only read while a "your lists" filter is on.
  const listed = Object.values(filters.membership).some(Boolean);
  const stateOf = useCardStates(useMemo(() => (listed ? typed.map((c) => c.id) : []), [listed, typed]));
  const visible = useFiltered(typed, filters, stateOf);
  const allScores = useRowScores(useMemo(
    () => (sortNow === 'fandexScore' || sortNow === 'recommendation' ? visible.map((c) => c.id).filter((id): id is string => !!id) : []), [sortNow, visible],
  ));
  const allRecs = useRowRecs(useMemo(
    () => (sortNow === 'recommendation' ? visible.map((c) => c.id).filter((id): id is string => !!id) : []), [sortNow, visible],
  ));

  const sorted = useMemo(() => {
    const list = [...visible];
    switch (sortNow) {
      case 'picks': {
        if (picksPending) return [];
        const rank = picks?.seed === seed ? picks.rank : null;
        if (!rank?.size) return byPopularity(list, crowdOf, true);
        // The deal first. After it what it did not see, by Popularity: titles
        // that arrived since (a catalog still filling) and the upcoming feed.
        // Your library and DLC stay out, as they did from the deal.
        const dealt = list.filter((c) => rank.has(c.key)).sort((a, b) => rank.get(a.key)! - rank.get(b.key)!);
        const since = list.filter((c) => !rank.has(c.key) && !c.addon && !(c.id && picks!.library.has(c.id)));
        return [...dealt, ...byPopularity(since, crowdOf, true)];
      }
      // Browsing mixes the types by each title's rank among its own; a search keeps the raw count (lib/sortCards.ts).
      case 'popularity': return norm ? addonsLast(byPopularity(list, crowdOf, false)) : byPopularity(list, crowdOf, true);
      case 'rating': return byRating(list, crowdOf);
      case 'fandexScore': return list.sort((a, b) => ((b.id ? allScores.get(b.id)?.score : null) ?? -1) - ((a.id ? allScores.get(a.id)?.score : null) ?? -1));
      case 'recommendation': return byRecommendation(list, (c) => (c.id ? allRecs.get(c.id) : undefined), (c) => (c.id ? allScores.get(c.id)?.score : undefined));
      case 'releaseDate': return list.sort((a, b) => ((b.releaseDate ?? '') < (a.releaseDate ?? '') ? -1 : 1));
    }
  }, [visible, sortNow, allScores, allRecs, norm, picks, picksPending, seed]);

  // A new question starts at the top of its own answer.
  const shownKey = types.shown.join(',');
  useEffect(() => setShown(STEP), [norm, sortNow, shownKey, filters, seed]);
  const page = useMemo(() => sorted.slice(0, shown), [sorted, shown]);
  const more = useCallback(() => {
    if (shown < sorted.length) setShown((n) => n + STEP);
    else if (!norm && !feed.done && !feed.loading) loadFeed(feed.page + 1);
  }, [shown, sorted.length, norm, feed.done, feed.loading, feed.page, loadFeed]);

  const sections = useMemo<CardSection[] | undefined>(() => {
    if (sortNow !== 'releaseDate') return undefined;
    const now = currentMonth();
    const out: CardSection[] = [];
    for (const c of page) {
      const m = c.releaseDate?.slice(0, 7) ?? 'none';
      const last = out[out.length - 1];
      if (last?.key === m) last.items.push(c);
      else out.push({ key: m, label: m === 'none' ? t('No date yet') : monthLabel(m), past: m < now, current: m === now, items: [c] });
    }
    return out;
  }, [sortNow, page]);

  const searching = screen.state === 'loading' || games.state === 'loading' || shelf.state === 'loading';
  const notes = [
    norm && !tmdbConfigured() ? t('Film and show search is not set up in this build.') : null,
    screen.state === 'error' ? t('Film and show search is not answering.') : null,
    games.state === 'error' ? t('Game search is not answering.') : null,
    shelf.state === 'error' ? t('Book search is not answering.') : null,
    !norm && feed.loading && feed.page > 0 ? t('Asking for more upcoming titles…') : null,
    !norm && feed.failed ? t('Upcoming titles from TMDB and IGDB are not answering. Showing the catalog on this device.') : null,
    !norm && sync.state === 'syncing' && sync.written > 0 ? t('Downloading the catalog… {n} so far', { n: sync.total }) : null,
  ].filter(Boolean);

  const empty = pool === null || picksPending ? <StateBlock loading />
    : searching ? <StateBlock loading title={t('Searching')} />
    : norm ? <EmptyState title={t('Nothing found')} hint={term.length < 2 ? t('Type one more letter to search the databases.') : t('Nothing by that name in games, movies, shows, books or board games.')} />
    : sync.state === 'syncing' ? <StateBlock loading title={t('Downloading the catalog')} detail={t('This happens once. After that only changes are fetched.')} />
    : sync.state === 'error' ? <EmptyState title={t('The catalog is not on this device yet')} hint={sync.error} />
    : <EmptyState title={t('Nothing here')} hint={t('No titles of the types you are looking at.')} />;

  return (
    <Screen wide>
      <SubBar
        search={{ value: query, onChange: setQuery, placeholder: t('Search games, movies, shows, books…') }}
        count={pool ? { noun: t('titles'), n: sorted.length } : null}
        sort={{ value: sortNow, options: SORTS().filter(([k]) => ((k !== 'fandexScore' && k !== 'recommendation') || center != null) && (k !== 'picks' || !norm)), onChange: setSort }}
        trailing={<FiltersButton active={countActive(filters)} onPress={() => setSheet(true)} />}
      />
      <PosterGrid
        items={sections ? undefined : page}
        sections={sections}
        empty={empty}
        onEndReached={more}
        header={notes.length || (norm && (vocabMatches.people.length || vocabMatches.tags.length)) ? (
          <View>
            {norm ? (
              <>
                <MatchGroup title={t('People')} matches={vocabMatches.people} />
                <MatchGroup title={t('Tags')} matches={vocabMatches.tags} />
                {vocabMatches.people.length || vocabMatches.tags.length
                  ? <Text style={[type.eyebrow, { color: color.textSecondary, marginBottom: 8 }]}>{t('Titles')}</Text> : null}
              </>
            ) : null}
            {notes.length ? (
              <View style={{ gap: 4, marginBottom: 12 }}>
                {notes.map((n) => <Text key={n} style={[type.caption, { color: color.textSecondary }]}>{n}</Text>)}
              </View>
            ) : null}
          </View>
        ) : null}
      />
      <FilterSheet
        open={sheet} onClose={() => setSheet(false)} filters={filters} onChange={setFilters}
        resultCount={sorted.length} noun="titles" signedIn={auth.status === 'signedIn'}
        items={typed} onEditPlatforms={() => { setSheet(false); router.push('/settings' as never); }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1,
    borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
});
