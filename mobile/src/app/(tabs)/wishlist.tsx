// Wishlist, Progress and Library: one screen with three tabs, as on the site
// (src/components/MyStuffView.tsx). The shared header carries the type filter,
// the tabs, a search within the list, the count and the sort; under it a grid
// of poster cards, or the episode rows of the shows you are part way through.
//
// Everything here is on the device, so a search, a sort or a filter touches no network.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Bookmark, CirclePlay, Library } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import { searchKey } from '@/lib/normalize';
import { PosterGrid, type CardSection } from '~/components/cards';
import { countActive, FilterSheet, FiltersButton, noFilters, useFiltered } from '~/components/Filters';
import { Button, EmptyState } from '~/components/kit';
import { SignIn } from '~/components/SignIn';
import { SubBar, Tabs, type TabDef } from '~/components/SubBar';
import { Screen, StateBlock } from '~/components/ui';
import { EPISODE_ROW_GAP, EpisodeRow, UP_NEXT_LAYOUT, useUpNext } from '~/components/UpNext';
import { useBarList } from '~/lib/barScroll';
import { useAuth } from '~/lib/AuthProvider';
import { cardFromCatalog, useCardStates, type CardItem } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { currentMonth, monthLabel } from '~/lib/dates';
import { shelf, shelfCounts, type ShelfRow } from '~/lib/db';
import { usePageTitle } from '~/lib/pageTitle';
import { byPopularity, byRating } from '~/lib/sortCards';
import { byRecommendation, useRowRecs } from '~/lib/RecommendProvider';
import { useRowScores } from '~/lib/ScoreProvider';
import { useTypeFilter } from '~/lib/typeFilter';
import { color, type } from '~/theme';
import { t, textRecord } from '~/lib/i18n';

type Tab = 'wishlist' | 'progress' | 'library';
const TABS = (): TabDef<Tab>[] => [
  { key: 'wishlist', label: t('Wishlist'), Icon: Bookmark },
  { key: 'progress', label: t('Progress'), Icon: CirclePlay },
  { key: 'library', label: t('Library'), Icon: Library },
];
const isTab = (v: unknown): v is Tab => v === 'wishlist' || v === 'progress' || v === 'library';

// The site's sort lists (src/components/discovery/types.ts), in its order and words.
type Sort = 'addedAt' | 'releaseDate' | 'popularity' | 'rating' | 'fandexScore' | 'recommendation';
const LIBRARY_SORTS = (): [Sort, string][] => [
  ['fandexScore', t('Fandex Score')], ['recommendation', t('Recommendation')], ['addedAt', t('Recently added')], ['releaseDate', t('Release date')], ['popularity', t('Popularity')], ['rating', t('Rating')],
];
type ProgressSort = 'upNext' | 'releaseDate' | 'popularity' | 'rating';
const PROGRESS_SORTS = (): [ProgressSort, string][] => [
  ['upNext', t('Up next')], ['releaseDate', t('Release date')], ['popularity', t('Popularity')], ['rating', t('Rating')],
];

const PLACEHOLDER = textRecord<Tab>(() => ({
  wishlist: t('Search your wishlist…'), progress: t('Search shows you’re watching…'), library: t('Search your library…'),
}));
const NOUN: Record<Tab, string> = { wishlist: 'saved', progress: 'shows', library: 'titles' };

/** Cut a date-sorted list into months. Titles with no date go last, under their own heading. */
/** The crowd's rating in whole-star bands, high to low, as the list is already sorted; titles without one last. */
function byRatingBand(rows: CardItem[]): CardSection[] {
  const bands = new Map<number, CardItem[]>();
  const unrated: CardItem[] = [];
  for (const r of rows) {
    if (r.communityScore == null) { unrated.push(r); continue; }
    const b = Math.min(10, Math.max(0, Math.floor(r.communityScore / 10)));
    bands.set(b, [...(bands.get(b) ?? []), r]);
  }
  const sections: CardSection[] = [...bands.entries()].sort((a, b) => b[0] - a[0]).map(([b, items]) => ({ key: `r${b}`, label: `${b}★`, items }));
  if (unrated.length) sections.push({ key: 'unrated', label: t('Unrated'), items: unrated });
  return sections;
}

function byMonth(rows: (CardItem & { releaseDate: string | null })[], newestFirst: boolean): CardSection[] {
  const months = new Map<string, CardItem[]>();
  const undated: CardItem[] = [];
  for (const r of rows) {
    const m = r.releaseDate?.slice(0, 7);
    if (!m || !/^\d{4}-\d{2}$/.test(m)) { undated.push(r); continue; }
    const list = months.get(m);
    if (list) list.push(r); else months.set(m, [r]);
  }
  const now = currentMonth();
  const ordered = [...months.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  if (newestFirst) ordered.reverse();
  const sections = ordered.map(([m, items]): CardSection => ({ key: m, label: monthLabel(m), past: m < now, current: m === now, items }));
  if (undated.length) sections.push({ key: 'none', label: t('No date yet'), items: undated });
  return sections;
}

const GATE_TITLE = textRecord<Tab>(() => ({
  wishlist: t('Sign in to see your wishlist'), progress: t('Sign in to see your progress'), library: t('Sign in to see your library'),
}));

export default function MyStuffScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = isTab(params.tab) ? params.tab : 'wishlist';
  usePageTitle(TABS().find((t) => t.key === tab)?.label ?? t('Wishlist'));
  const auth = useAuth();
  const [query, setQuery] = useState('');
  // A search belongs to the list it was typed over.
  useEffect(() => setQuery(''), [tab]);

  if (auth.status === 'signedOut') {
    return (
      <Screen wide>
        <SubBar />
        <View style={styles.gate}>
          {/* The same card every other gate shows, named after the tab the address asked for. */}
          <SignIn
            title={GATE_TITLE[tab]}
            hint={t('Your wishlist, your library and the shows you are part way through live in your Fandex account.')}
          />
        </View>
      </Screen>
    );
  }

  const tabs = <Tabs tabs={TABS()} active={tab} onChange={(t) => router.setParams({ tab: t === 'wishlist' ? undefined : t })} />;
  return tab === 'progress'
    ? <Progress tabs={tabs} query={query} setQuery={setQuery} />
    : <Shelf key={tab} relation={tab} tabs={tabs} query={query} setQuery={setQuery} />;
}

/**
 * Busy while your rows sync, and while the catalog copy is still filling in titles
 * the shelf holds (`filling`): a spinner on the button, which replaced the
 * "One of your titles is still loading." line (Nils, Miro board, 2026-11-05). Only
 * while the copy is actually syncing: a title missing for good must not leave
 * Sync disabled for good.
 */
function SyncButton({ filling = false }: { filling?: boolean }) {
  const auth = useAuth();
  const catalog = useCatalogSync();
  const trakt = auth.profile?.identities.some((i) => i.provider === 'trakt');
  const busy = auth.rowsSyncing || auth.traktSync.running || (filling && catalog.state === 'syncing');
  return <Button label={t('Sync')} loading={busy} style={{ minWidth: 72 }} onPress={trakt ? auth.syncTraktNow : auth.syncRows} />;
}

// ── Wishlist and Library ─────────────────────────────────────────────────────

function Shelf({ relation, tabs, query, setQuery }: { relation: 'wishlist' | 'library'; tabs: React.ReactNode; query: string; setQuery: (v: string) => void }) {
  const db = useSQLiteContext();
  const auth = useAuth();
  const catalog = useCatalogSync();
  const types = useTypeFilter();
  const router = useRouter();
  const [sort, setSort] = useState<Sort>('addedAt');
  const [rows, setRows] = useState<ShelfRow[] | null>(null);
  const [missing, setMissing] = useState(0);
  const [filters, setFilters] = useState(noFilters);
  const [sheet, setSheet] = useState(false);

  // The whole shelf, once. Every filter and sort below is over what is in memory,
  // because a filter over one page of a list only finds what you already scrolled past.
  useEffect(() => {
    let live = true;
    void Promise.all([shelf(db, relation, null, 'added', 100_000, 0), shelfCounts(db)]).then(([all, counts]) => {
      if (!live) return;
      setRows(all);
      setMissing(counts.missing);
    }, (e: unknown) => {
      // A failed read must end the spinner: what was on screen stays, or nothing.
      console.warn('shelf_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      if (live) setRows((r) => r ?? []);
    });
    return () => { live = false; };
  }, [db, relation, auth.rowsRevision, catalog.revision]);

  const term = searchKey(query.trim());
  const filtered = useMemo(() => (rows ?? []).filter((r) => types.isVisible(r.type) && (!term || searchKey(r.title).includes(term))), [rows, types, term]);
  const scores = useRowScores(useMemo(() => (sort === 'fandexScore' || sort === 'recommendation' ? filtered.map((r) => r.id) : []), [sort, filtered]));
  const recs = useRowRecs(useMemo(() => (sort === 'recommendation' ? filtered.map((r) => r.id) : []), [sort, filtered]));

  const sorted = useMemo(() => {
    const list = [...filtered];
    const crowdOfRow = (r: ShelfRow) => ({ type: r.type, score: r.community_score, votes: r.community_votes ?? 0 });
    switch (sort) {
      case 'addedAt': return list.sort((a, b) => b.added_at - a.added_at);
      case 'popularity': return byPopularity(list, crowdOfRow, true);
      case 'rating': return byRating(list, crowdOfRow);
      case 'fandexScore': return list.sort((a, b) => (scores.get(b.id)?.score ?? -1) - (scores.get(a.id)?.score ?? -1));
      case 'recommendation': return byRecommendation(list, (r) => recs.get(r.id), (r) => scores.get(r.id)?.score);
      // Dated first, in order. What "order" means is decided where the months are cut.
      case 'releaseDate': return list.sort((a, b) => ((a.release_date ?? '9999') < (b.release_date ?? '9999') ? -1 : 1));
    }
  }, [filtered, sort, scores, recs]);

  const allCards = useMemo(() => sorted.map(cardFromCatalog), [sorted]);
  const listed = Object.values(filters.membership).some(Boolean);
  const stateOf = useCardStates(useMemo(() => (listed ? allCards.map((c) => c.id) : []), [listed, allCards]));
  const cards = useFiltered(allCards, filters, stateOf);
  // A wishlist by date is a timeline, oldest first, so what is next is where you look.
  // A library by date is newest first.
  // By rating, the site cut the list into bands (GroupedView.tsx, groupByRating): 10★ down to 0★, then Unrated.
  const sections = useMemo(
    () => (sort === 'releaseDate' ? byMonth(cards, relation === 'library') : sort === 'rating' ? byRatingBand(cards) : undefined),
    [sort, cards, relation],
  );

  const total = rows?.length ?? 0;
  const empty = rows === null ? <StateBlock loading />
    : auth.rowsSyncing && total === 0 ? <StateBlock loading title={t('Fetching your library')} />
    : total === 0 ? (
      <EmptyState
        title={relation === 'wishlist' ? t('Nothing on your wishlist yet') : t('Nothing in your library yet')}
        hint={relation === 'wishlist' ? t('Tap the bookmark on any title and it is saved here.') : t('Titles you watch, play or rate appear here.')}
        actions={<Button label={t('Find something')} variant="secondary" size="md" onPress={() => router.push('/discover')} />}
      />
    ) : <EmptyState title={t('Nothing matches')} hint={term ? t('No title here has that in its name.') : t('No titles of the types you are looking at.')} />;

  return (
    <Screen wide>
      <SubBar
        tabs={tabs}
        search={{ value: query, onChange: setQuery, placeholder: PLACEHOLDER[relation] }}
        count={rows ? { noun: NOUN[relation], n: cards.length } : null}
        sort={{ value: sort, options: LIBRARY_SORTS(), onChange: setSort }}
        actions={<SyncButton filling={missing > 0} />}
        trailing={<FiltersButton active={countActive(filters)} onPress={() => setSheet(true)} />}
      />
      <FilterSheet open={sheet} onClose={() => setSheet(false)} filters={filters} onChange={setFilters} resultCount={cards.length} noun="titles" signedIn items={allCards} onEditPlatforms={() => { setSheet(false); router.push('/settings' as never); }} />
      <PosterGrid
        items={sections ? undefined : cards}
        sections={sections}
        empty={empty}
        header={
          auth.rowsError ? (
            <View style={{ gap: 4, marginBottom: 12 }}>
              <Text style={[type.caption, { color: color.warning }]}>{auth.rowsError}</Text>
            </View>
          ) : null
        }
      />
    </Screen>
  );
}

// ── Progress ─────────────────────────────────────────────────────────────────

function Progress({ tabs, query, setQuery }: { tabs: React.ReactNode; query: string; setQuery: (v: string) => void }) {
  const types = useTypeFilter();
  // The whole list, not the home rail's first thirty.
  // While a name is typed, hidden shows are in the list too: Hide promises they stay findable.
  const up = useUpNext(10_000, query.trim().length > 0);
  const bar = useBarList(up.entries !== null);
  const [sort, setSort] = useState<ProgressSort>('upNext');

  const term = searchKey(query.trim());
  const shown = useMemo(() => {
    const list = (up.entries ?? []).filter((e) => !term || searchKey(e.title).includes(term));
    switch (sort) {
      case 'upNext': return list;
      case 'popularity': return [...list].sort((a, b) => b.votes - a.votes);
      case 'rating': return [...list].sort((a, b) => (b.communityScore ?? -1) - (a.communityScore ?? -1));
      case 'releaseDate': return [...list].sort((a, b) => ((b.releaseDate ?? '') < (a.releaseDate ?? '') ? -1 : 1));
    }
  }, [up.entries, term, sort]);

  const showsVisible = types.isVisible('show');
  return (
    <Screen wide>
      <SubBar
        tabs={tabs}
        search={{ value: query, onChange: setQuery, placeholder: PLACEHOLDER.progress }}
        count={up.entries ? { noun: NOUN.progress, n: showsVisible ? shown.length : 0 } : null}
        sort={{ value: sort, options: PROGRESS_SORTS(), onChange: setSort }}
        actions={<SyncButton />}
      />
      {up.entries === null ? <StateBlock loading /> : (
        <Reanimated.FlatList
          onScroll={bar.onScroll}
          scrollEventThrottle={32}
          // Rows slide to their new places when the list changes (a tick, a re-sort).
          itemLayoutAnimation={UP_NEXT_LAYOUT}
          // The stretch at the top and bottom even when the list fits on the screen,
          // as the grids have. Android shows it only for a list that scrolls by default.
          overScrollMode="always"
          alwaysBounceVertical
          data={showsVisible ? shown : []}
          keyExtractor={up.entryKey}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: EPISODE_ROW_GAP }} />}
          ListHeaderComponent={
            <View>
              {bar.inset ? <View style={{ height: bar.inset }} /> : null}
              {up.error || (up.refreshing && up.pending > 0) ? (
                <Text style={[type.caption, { marginBottom: 12, color: up.error ? color.warning : color.textSecondary }]}>
                  {up.error ?? t('Asking Trakt what is next…')}
                </Text>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            !showsVisible ? <EmptyState title={t('Shows are filtered out')} hint={t('Progress is about shows. Pick Shows, or all types, in the filter above.')} />
              : term ? <EmptyState title={t('Nothing matches')} hint={t('No show you are watching has that in its name.')} />
              : up.refreshing ? <StateBlock loading title={t('Asking Trakt what is next')} />
              : up.filling ? <StateBlock loading title={t('Loading your shows')} />
              : <EmptyState title={t('You are caught up')} hint={t('A show appears here when it has an episode out that you have not watched.')} />
          }
          renderItem={({ item }) => {
            const k = up.entryKey(item);
            return <EpisodeRow entry={item} ticked={up.done.has(k)} exiting={up.leaving.has(k)} onTick={(e) => void up.tick(e)} />;
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gate: { flex: 1, justifyContent: 'center', padding: 24 },
  list: { width: '100%', maxWidth: 1152, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 44 },
});
