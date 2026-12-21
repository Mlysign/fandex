// Discovery: what Fandex would pick for you, and why. A tab of the bottom bar
// since 0.3.71, in Search's place (Nils, 2026-11-29); Search is a button at the
// top of Home, the calendar and this page. The address stays /recommendations,
// where Home's "Recommended for you" leads with See all: /discover is Search's.
//
// Two kinds of rail:
//
//   Your best matches     Home's rail, twice as long: the titles your Fandex
//                         Score puts above your usual (lib/useHomeRails.ts).
//   Because you like X    one per tag, person, studio or franchise Fandex
//                         highly or very highly recommends (lib/recommend.ts),
//                         stronger ones higher in a daily weighted shuffle:
//                         the titles carrying it that you
//                         have not been through. The page scrolls on through
//                         all of them, each rail built as it comes near
//                         (`railFeed`, lib/seekOut.ts; Nils, 2026-12-20).
//
// The facet picks, the score gates: no rail carries a title the score puts
// below your usual (`seekRails`, lib/seekOut.ts).
//
// Every state says which it is. A page of rails that is empty reads as broken,
// and "still working it out", "too little to go by" and "nothing left to
// recommend" are different answers.

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { dayISO } from '@/lib/dailyRotation';
import { CardRail } from '~/components/cards';
import { Button, EmptyState, Eyebrow } from '~/components/kit';
import { SignIn } from '~/components/SignIn';
import { SubBar } from '~/components/SubBar';
import { Screen } from '~/components/ui';
import { useAuth } from '~/lib/AuthProvider';
import { useCandidatePool } from '~/lib/CandidatePoolProvider';
import type { CardItem } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { useHiddenIds } from '~/lib/hidden';
import { usePageTitle } from '~/lib/pageTitle';
import { discoveryFacets, recSentence, type DiscoveryFacet } from '~/lib/recommend';
import { useRecommend } from '~/lib/RecommendProvider';
import { facetIndex, type FacetIndex } from '~/lib/related';
import { useScores } from '~/lib/ScoreProvider';
import { railFeed, seekHref, type RailFeed, type SeekRail } from '~/lib/seekOut';
import { useTypeFilter } from '~/lib/typeFilter';
import { useHomeRails } from '~/lib/useHomeRails';
import { breakpoint, color, type } from '~/theme';
import { t } from '~/lib/i18n';

/** How many titles "Your best matches" holds here: twice Home's rail. */
const BEST_SIZE = 30;
/** Rails built before the reader scrolls, and how many more each time the end comes near. */
const FIRST_RAILS = 6;
const MORE_RAILS = 4;

const NO_IDS: ReadonlySet<string> = new Set();

/** The titles on your wishlist: a rail may carry a couple of them, never be made of them. */
function useWishlistedIds(): ReadonlySet<string> {
  const db = useSQLiteContext();
  const { rowsRevision, status } = useAuth();
  const [ids, setIds] = useState<ReadonlySet<string>>(NO_IDS);
  useEffect(() => {
    let live = true;
    if (status !== 'signedIn') { setIds(NO_IDS); return; }
    void db.getAllAsync<{ id: string }>("SELECT DISTINCT media_item_id AS id FROM item_state WHERE relation = 'wishlist'")
      .then((rows) => { if (live) setIds(rows.length ? new Set(rows.map((r) => r.id)) : NO_IDS); });
    return () => { live = false; };
  }, [db, rowsRevision, status]);
  return ids;
}

export default function DiscoveryScreen() {
  usePageTitle(t('Discovery'));
  const router = useRouter();
  const db = useSQLiteContext();
  const auth = useAuth();
  const catalog = useCatalogSync();
  const { taxonomy, center, ready } = useScores();
  const types = useTypeFilter();
  const hidden = useHiddenIds();
  const wishlisted = useWishlistedIds();
  const rec = useRecommend();
  const pool = useCandidatePool();
  const { recommendation, personalPending, withoutHidden, failed, feed, load } = useHomeRails({ recommended: BEST_SIZE });
  const { width } = useWindowDimensions();
  const roomy = width >= breakpoint.md;
  const signedIn = auth.status === 'signedIn';

  // The screen stays mounted when you leave it. The facet index is a pass over
  // the whole catalog copy, so it is read only while this screen is in front.
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));

  // Today's facets: the very highly recommended ones, in today's order. The day is read on focus, so a page left open overnight moves on.
  const [day, setDay] = useState(dayISO);
  useFocusEffect(useCallback(() => { setDay(dayISO()); }, []));
  const facets = useMemo(() => (rec.recs ? discoveryFacets(rec.recs, day) : null), [rec.recs, day]);

  // Which titles carry a facet: the index the title pages' rails already keep (lib/related.ts).
  const [index, setIndex] = useState<FacetIndex | null>(null);
  const wantsIndex = focused && signedIn && !!facets?.length;
  useEffect(() => {
    let live = true;
    if (!wantsIndex || !taxonomy) return;
    facetIndex(db, catalog.revision, taxonomy)
      .then((built) => { if (live) setIndex(built); })
      .catch((e: unknown) => console.warn('fandex_discovery_index_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e)));
    return () => { live = false; };
  }, [db, wantsIndex, taxonomy, catalog.revision]);

  const cardById = useMemo(() => new Map((pool?.cards ?? []).map((c) => [c.id as string, c])), [pool]);
  const typesKey = types.shown.join(',');
  // The rails as a feed: built only as far as the reader scrolls.
  const feedOfRails = useMemo<RailFeed<CardItem, DiscoveryFacet> | null>(() => {
    if (!index || !pool || !facets?.length) return null;
    return railFeed({
      facets,
      carriers: (facetId) => (index.byFacet.get(facetId) ?? []).map((at) => index.ids[at]),
      card: (id) => cardById.get(id),
      scoreOf: (id) => pool.scores.get(id),
      hidden, wishlisted,
      types: typesKey.split(',').filter(Boolean),
      day,
    });
  }, [index, pool, cardById, facets, hidden, wishlisted, typesKey, day]);
  // How far down the reader has come. A new feed is built to the same depth, so a rating made far down the page
  // does not throw the reader back to the top (mobile/CLAUDE.md, "keeps what is on screen").
  const [shownCount, setShownCount] = useState(FIRST_RAILS);
  const rails = useMemo<SeekRail<CardItem, DiscoveryFacet>[] | null>(
    () => (feedOfRails ? feedOfRails.upTo(shownCount) : null),
    [feedOfRails, shownCount],
  );
  // Read after `upTo` above: the feed learns it is through only by trying for one more rail.
  const moreToCome = !!feedOfRails && !feedOfRails.exhausted;
  const showMore = useCallback(() => {
    if (!feedOfRails || feedOfRails.exhausted) return;
    setShownCount((n) => n + MORE_RAILS);
  }, [feedOfRails]);

  const best = useMemo(
    () => (recommendation ? withoutHidden(recommendation).filter((c) => types.isVisible(c.type)) : []),
    [recommendation, withoutHidden, types],
  );

  const head = (
    <View style={{ marginBottom: 4 }}>
      <Eyebrow>{t('Picked for you')}</Eyebrow>
      <Text accessibilityRole="header" style={[type.serifXl, { marginTop: 4 }]}>{t('Discovery')}</Text>
    </View>
  );

  if (auth.status === 'signedOut') {
    return (
      <Screen wide>
        <SubBar searchButton />
        <View style={[styles.main, styles.page]}>
          {head}
          <SignIn title={t('Sign in to see what Fandex picks for you')} hint={t('These are chosen from what you rate and what you pick. Sign in and they fill themselves in.')} />
        </View>
      </Screen>
    );
  }

  const busy = (text: string) => (
    <View style={styles.note}>
      <ActivityIndicator color={color.accent} />
      <Text style={[type.caption, { flexShrink: 1 }]}>{text}</Text>
    </View>
  );
  const say = (text: string) => <View style={styles.note}><Text style={[type.caption, { flexShrink: 1, textAlign: 'center' }]}>{text}</Text></View>;

  // Why there is no "Because you like" rail yet, or that there will be none: each its own sentence.
  const railState = !ready || auth.rowsSyncing || rec.status === 'off' || rec.status === 'working' ? busy(t('Working out what Fandex recommends for you…'))
    : rec.status === 'cold' ? say(t('Rate at least three titles, and rails for what Fandex recommends appear here.'))
    : !facets?.length ? say(t('Nothing stands out in what you rate and pick yet. It takes a few titles of one kind.'))
    : center == null ? say(t('Rate at least three titles: these rails leave out what your Fandex Score puts below your usual, and there is no score yet.'))
    : !rails ? busy(t('Finding titles for what you like…'))
    : !rails.length ? say(t('Everything Fandex holds for what it recommends is already in your library, or is not one of the types you are looking at.'))
    : null;

  const feedFailed = failed && !feed;
  const bestRail = personalPending ? busy(t('Scoring the catalog for you…'))
    : best.length ? <CardRail title={t('Your best matches')} items={best} forYou recommended note={t('What your Fandex Score puts above your usual.')} />
    // The best matches wait for the release feed; the rails under them do not.
    : feedFailed ? (
      <View style={styles.note}>
        <Text style={[type.caption, { flexShrink: 1 }]}>{t('The release feed did not answer, so your best matches are missing.')}</Text>
        <Button label={t('Try again')} variant="secondary" size="sm" onPress={load} />
      </View>
    )
    : null;
  const nothingAtAll = !personalPending && !feedFailed && !best.length && railState === null && !rails?.length;

  return (
    <Screen wide>
      <SubBar searchButton />
      {/* A list, so a rail far down the page mounts no posters until it is near (docs/app.md, "Memory is pictures"). */}
      <FlatList
        data={railState === null ? rails ?? [] : []}
        keyExtractor={(rail) => rail.facet.id}
        contentContainerStyle={[styles.main, roomy && { paddingVertical: 32 }]}
        ItemSeparatorComponent={() => <View style={{ height: roomy ? 32 : 24 }} />}
        initialNumToRender={3} maxToRenderPerBatch={2} windowSize={5}
        onEndReached={showMore} onEndReachedThreshold={1.5}
        ListHeaderComponent={(
          <View style={{ gap: roomy ? 32 : 24, marginBottom: roomy ? 32 : 24 }}>
            {head}
            {bestRail}
            {railState}
            {nothingAtAll ? (
              <EmptyState
                title={t('Nothing to recommend right now')}
                hint={t('Nothing Fandex holds scores above your usual for the types you are looking at.')}
                actions={<Button label={t('Search instead')} variant="secondary" size="md" onPress={() => router.push('/discover')} />}
              />
            ) : null}
          </View>
        )}
        renderItem={({ item }) => (
          <CardRail
            title={t('Because you like {label}', { label: item.facet.label })}
            note={recSentence(item.facet)}
            items={item.items}
            seeAllHref={seekHref(item.facet)}
          />
        )}
        ListFooterComponent={railState !== null || !rails?.length ? null : moreToCome ? (
          <View style={styles.note}><ActivityIndicator color={color.accent} /></View>
        ) : (
          <Text style={[type.caption, styles.foot]}>
            {t('That is every rail for now. Each one is something Fandex highly recommends for you, the strongest ones usually first, in a new order every day. A rail holds titles you have not watched, played or read, best match first, and leaves out what your Fandex Score puts below your usual.')}{' '}
            <Text accessibilityRole="link" onPress={() => router.push('/insights')} style={{ color: color.accent, textDecorationLine: 'underline' }}>
              {t('Every recommendation is on Insights')}
            </Text>
            .
          </Text>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Home's column: max-w-5xl, px-5.
  main: { width: '100%', maxWidth: 1024, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 16 },
  page: { gap: 24 },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24 },
  foot: { marginTop: 32, textAlign: 'center' },
});
