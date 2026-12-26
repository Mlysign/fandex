// One title on the device: the shared page (components/ItemPage) with what is
// yours slotted in: your state, your Fandex Score, the rating row.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { Bookmark, Eye, EyeOff, Star } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { displayTitle } from '@/lib/titles';
import { t, useT } from '~/lib/i18n';
import { CardRail } from '~/components/cards';
import { SavePopGlyph, StarPicker, useSavePop } from '~/components/feel';
import { EpisodeTracker } from '~/components/EpisodeTracker';
import { RecMedallion, SEAL_BAND_TONE } from '~/components/RecSeal';
import { SEAL_SIZE, ScoreSeal, WhySheet, type ScorePanelState } from '~/components/ScoreSeal';
import { levelOf, REC_NAME, type TitleLabel } from '~/lib/recommend';
import { useTitleRecs } from '~/lib/RecommendProvider';
import { haptics } from '~/lib/feel';
import { facetId } from '~/lib/fandexScore';
import { ItemPage, SOURCE_LABEL } from '~/components/ItemPage';
import { BrandGlyph } from '~/components/BrandGlyph';
import { Button } from '~/components/kit';
import { useToast } from '~/components/Toast';
import { LegalLinks, SITE_URL } from '~/components/LegalLinks';
import { Screen, StateBlock, T } from '~/components/ui';
import { useSQLiteContext } from 'expo-sqlite';
import { ipKey } from '@/lib/facets';
import { keyToSlug } from '@/lib/facetUrl';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { toggled } from '~/lib/a11y';
import { api, ApiError, type ItemDetail } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import type { CardItem } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { catalogHas, itemStateFor } from '~/lib/db';
import { shortDate } from '~/lib/dates';
import { holdCards } from '~/lib/homeFeed';
import { setReturnTo } from '~/lib/returnTo';
import type { ScoreFacet } from '~/lib/fandexScore';
import { rateItem, removeFromLibrary, setFollow, setHidden, setWishlist, type ActionTarget } from '~/lib/itemActions';
import { askForReviewOnce } from '~/lib/ratePrompt';
import { usePageTitle } from '~/lib/pageTitle';
import { dropItemPrerender } from '~/lib/prerender';
import { relatedRails, type RelatedRails } from '~/lib/related';
import { useScores } from '~/lib/ScoreProvider';
import { titleIndex } from '~/lib/titleIdentity';
import { bookPart, numberedPart, orderByPart, ownPartNote, SPIN_OFF, type CardPart } from '~/lib/seriesParts';
import { tmdbCollectionFor, tmdbCollectionNamed } from '~/lib/tmdb';
import { count as countUsage } from '~/lib/usageCounts';
import { saveErrorText } from '~/lib/actionError';
import { useTagVotesOn } from '~/lib/features';
import { isReviewAccount } from '~/lib/reviewAccount';
import { nameTag } from '~/lib/itemTags';
import { standingOf } from '~/lib/tagVoting';
import { useTagVotes } from '~/lib/useTagVotes';
import { TagVoteSheet } from '~/components/TagVoteSheet';
import { color, font, radius, space } from '~/theme';

const PUBLIC_TYPES = new Set(['movie', 'show', 'game', 'book', 'boardgame']);

/**
 * "More from {franchise}" and "More like this", picked on the device from its
 * catalog copy (lib/related.ts). Nothing until they are ready, and nothing at
 * all for a title with no franchise and too few titles like it: an empty shelf
 * reads as a broken one.
 */
function Related({ itemId, self, facets, tmdbMovieId, igdbId, bookSeries }: {
  itemId: string; facets: ScoreFacet[]; tmdbMovieId: string | null; igdbId: string | null;
  /** The page's own title as a card: it sits in its franchise's rails too, at its place. */
  self: CardItem;
  /** A book's series name: its other books come from Open Library. */
  bookSeries?: string | null;
}) {
  const db = useSQLiteContext();
  const catalog = useCatalogSync();
  const { taxonomy } = useScores();
  const { region } = useAuth();
  const [rails, setRails] = useState<RelatedRails | null>(null);

  // The rails go blank only for another title. Re-picked for the same one (the
  // catalog copy changed: rating a card in a rail brings that title in), the old
  // rails stay until the new ones are ready. Blanking them shrank the page under
  // a reader near its foot, and the browser threw them up it (2026-10-18).
  const railsFor = useRef<string | null>(null);
  /** The title whose rails are on screen now, held-only or complete. */
  const shownFor = useRef<string | null>(null);
  // Read when the rails are made, never a reason to make them again: the card is a new object every render.
  const selfRef = useRef(self);
  selfRef.current = self;
  useEffect(() => {
    let live = true;
    const fresh = railsFor.current !== itemId;
    if (fresh) {
      railsFor.current = itemId;
      setRails(null);
    }
    if (!taxonomy) return;
    // The page's own title is in its franchise's rails, at its place (Nils, 2026-11-29: on Dune: Part Two
    // "that part is currently missing in the rail, and I just want to see the entire thing"). Never a rail
    // of that one card alone.
    const withSelf = (items: CardItem[], part?: CardPart): CardItem[] => {
      const me = selfRef.current.id === itemId ? selfRef.current : null;
      return me && items.length ? orderByPart([...items, part ? { ...me, part } : me]) : items;
    };
    const selfIn = (rr: RelatedRails): RelatedRails => ({
      ...rr,
      series: rr.series ? { ...rr.series, items: withSelf(rr.series.items) } : null,
      franchise: rr.franchise ? { ...rr.franchise, items: withSelf(rr.franchise.items) } : null,
    });
    relatedRails(db, catalog.revision, taxonomy, itemId, facets)
      .then(async (r) => {
        // A new title shows what the device holds at once. The same title re-picked
        // keeps its old rails until the provider extras are back too: setting the
        // held-only rails first dropped "More from" for a moment on every rating,
        // and the page jumped (2026-10-23 review).
        if (live && shownFor.current !== itemId) { shownFor.current = itemId; setRails(selfIn(r)); }
        // The titles of its franchise the catalog does not hold, after the ones
        // it does: the site's franchise_members, which D1 does not have. A film's
        // TMDB collection; a game's IGDB franchise or collection, by its name.
        // One card a title (lib/titleIdentity.ts): by name and year now, by id once the Worker has said.
        const have = titleIndex(r.franchise?.items ?? []);
        let label = r.franchise?.label ?? null;
        let parts: CardItem[] = [];
        // Which part of its series this title is, and whether a film beside the numbered ones is a spin-off (lib/seriesParts.ts).
        let own: CardPart | undefined;
        let spinOffs = false;
        if (tmdbMovieId) {
          let collection = await tmdbCollectionFor(tmdbMovieId);
          if (collection) own = collection.ownNumber ? numberedPart(collection.ownNumber) : undefined;
          // A film in no collection of its own (Rogue One) still shows its franchise's numbered films.
          else if (label) collection = await tmdbCollectionNamed(label);
          label ??= collection?.name ?? null;
          // The numbered films are the franchise's own series, so a film attached beside them by hand is a spin-off.
          // Not inside a bundle: The Dark Knight's three films number themselves, and say nothing about another Batman film.
          spinOffs = !!collection && !!r.franchise?.key && ipKey(collection.name) === r.franchise.key;
          if (spinOffs && !own && !facets.some((f) => f.kind === 'ip')) own = SPIN_OFF;
          parts = (collection?.parts ?? []).map((p) => ({
            key: `tmdb:movie:${p.sourceId}`, id: null, source: 'tmdb', sourceId: p.sourceId, type: 'movie', title: p.title,
            releaseDate: p.releaseDate, posterUrl: p.posterUrl, communityScore: null, communityVotes: p.votes,
            ...(p.number ? { part: numberedPart(p.number) } : {}),
          }));
        } else if (bookSeries) {
          label ??= bookSeries;
          const books = await api.facetBooks('franchise', bookSeries, region).then((b) => b.results, () => []);
          parts = books.map((b) => {
            const part = bookPart(b.seriesPart);
            return {
              // The card's own source: a series member only Hardcover lists opens by its Hardcover id.
              key: `${b.source}:book:${b.sourceId}`, id: null, source: b.source, sourceId: b.sourceId, type: 'book' as const, title: b.title,
              releaseDate: b.releaseDate, posterUrl: b.posterUrl, communityScore: b.rating, communityVotes: b.votes,
              ...(part ? { part } : {}),
            };
          });
        } else if (igdbId) {
          const ip = label ?? facets.find((f) => f.kind === 'ip')?.label ?? null;
          label ??= ip;
          const games = ip ? await api.facetGames('franchise', ip).then((g) => g.results, () => []) : [];
          parts = games.filter((g) => g.sourceId !== igdbId).map((g) => ({
            key: `igdb:game:${g.sourceId}`, id: null, source: 'igdb', sourceId: g.sourceId, type: 'game', title: g.title,
            releaseDate: g.releaseDate, posterUrl: g.posterUrl, communityScore: g.rating, communityVotes: g.votes,
          }));
        }
        if (!live) return;
        const extra = label ? parts.filter((p) => !have.has(p)) : [];
        if (!label) { setRails(selfIn(r)); return; }
        // A part Fandex holds outside the device's copy is scored from Fandex's facets, as its page is.
        if (extra.length) await holdCards(extra, (ids) => catalogHas(db, ids));
        if (!live) return;
        // A held card takes its place from the provider's card of the same title; a film attached by hand is a spin-off.
        const placed = titleIndex(parts.filter((p) => p.part));
        const loose = new Set(r.franchise?.loose ?? []);
        const mark = (c: CardItem): CardItem => {
          const part = placed.find(c)?.part ?? (spinOffs && c.type === 'movie' && c.id && loose.has(c.id) ? SPIN_OFF : undefined);
          return part ? { ...c, part } : c;
        };
        // A book's own place is on the series' card of it, which the lookup has just named.
        own ??= extra.find((c) => c.id === itemId)?.part;
        // The provider's card of the page's own title is dropped: the page's own card stands for it (`withSelf`).
        // A part the lookup named is dropped when the rail already holds that id under another name or year.
        // The numbered parts first, then what sits between them, then the rest oldest first (2026-11-29).
        const items = withSelf(orderByPart([...(r.franchise?.items ?? []).map(mark), ...extra.filter((c) => c.id !== itemId && !have.has(c))]), own);
        const series = r.series ? { ...r.series, items: withSelf(orderByPart(r.series.items.map(mark)), own) } : null;
        setRails({
          ...r,
          // Every one of its titles a placed part: the franchise rail opens with exactly these, in the same order.
          series: series && series.items.every((c) => c.part) ? null : series,
          franchise: items.length ? { key: r.franchise?.key ?? null, label, items, loose: r.franchise?.loose, note: ownPartNote(own) } : null,
        });
      })
      .catch((e: unknown) => console.warn('related_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e)));
    return () => { live = false; };
  }, [db, catalog.revision, taxonomy, itemId, facets, tmdbMovieId, igdbId, bookSeries, region]);

  if (!rails || (!rails.series?.items.length && !rails.franchise?.items.length && !rails.similar.length)) return null;
  return (
    <View style={{ gap: 40 }}>
      {/* The provider's own series of this medium, in order, before the whole franchise (lib/related.ts, seriesForItem). */}
      {rails.series?.items.length ? <CardRail title={rails.series.label} items={rails.series.items} /> : null}
      {/* See all opens the franchise's page, split into its series (Nils, 2026-10-18). */}
      {rails.franchise?.items.length ? (
        <CardRail
          title={t('More from {label}', { label: rails.franchise.label })} items={rails.franchise.items} note={rails.franchise.note}
          seeAllHref={rails.franchise.key ? `/franchise/${keyToSlug(rails.franchise.key)}` : undefined}
        />
      ) : null}
      {rails.similar.length ? <CardRail title={t('More like this')} items={rails.similar} /> : null}
    </View>
  );
}

export default function ItemScreen() {
  // Two addresses lead here. `/item/{id}` is the app's own. `/{type}/{slug}` is
  // the public one, the address the website's static pages live at and the one
  // Share hands out (src/app/[type]/[slug].tsx re-exports this screen). The
  // Worker answers both under /v1/items/.
  const params = useLocalSearchParams<{ id?: string; type?: string; slug?: string }>();
  const known = params.id != null || PUBLIC_TYPES.has(params.type ?? '');
  const address = params.id ?? `${params.type}/${params.slug}`;
  const auth = useAuth();
  const region = auth.region;
  const titleKey = useT().titleLangs.join(',');
  const router = useRouter();
  // The hero runs under the status bar and the page under Android's navigation
  // buttons, so the hero's buttons and the last line each have to clear one.
  const { top } = useSafeAreaInsets();
  const [item, setItem] = useState<ItemDetail | null>(null);
  const [error, setError] = useState<{ title: string; detail: string; gone?: boolean } | null>(null);

  /** Each load's number. A slower answer for an earlier title (or region) is dropped, not shown under this address. */
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++loadSeq.current;
    setError(null);
    // This screen stays mounted between titles, so the last one must not show under the next one's address.
    setItem(null);
    // An address that is not a title's shape (a mistyped link, a probe) is
    // answered here, without asking the Worker.
    if (!known) {
      setError({ title: t('Nothing here'), detail: t('Fandex has no page at this address.'), gone: true });
      return;
    }
    try {
      const got = await api.item(address, region);
      // Titled in the account's language, everywhere on the page (src/lib/titles.ts, 2026-11-21).
      const title = displayTitle(got.merged, titleKey.split(','));
      if (mine === loadSeq.current) setItem(title === got.merged.title ? got : { ...got, merged: { ...got.merged, title } });
    } catch (e) {
      if (mine !== loadSeq.current) return;
      const code = e instanceof ApiError ? e.code : '';
      setError(
        code === 'offline'
          ? { title: t('No connection'), detail: t('This page needs a connection to load.') }
          : code === 'not-found'
            ? { title: t('Not in the catalog'), detail: t('Fandex does not hold a title at this address.'), gone: true }
            // The Worker refuses an id that is not an id at all (`/item/not-a-uuid`).
            // Asking again cannot change that, so no Try again (SM82).
            : code === 'bad-request'
            ? { title: t('Nothing here'), detail: t('Fandex has no page at this address.'), gone: true }
            : { title: t('Could not load this title'), detail: t('Something went wrong.') },
      );
    }
  }, [address, known, region, titleKey]);

  useEffect(() => {
    void load();
  }, [load]);

  // On the website this screen may have started under a static copy of the
  // same page. Once the item is on screen the copy goes (lib/prerender.ts).
  // An effect runs after the page is in the document, so the next frame the
  // browser paints already has it. Not requestAnimationFrame: that never fires
  // in a tab nobody is looking at, and the copy would sit there until they did.
  // The static page's own title: the name and the year. The site's title while it loads.
  usePageTitle(item ? `${item.merged.title}${item.merged.releaseDate ? ` (${item.merged.releaseDate.slice(0, 4)})` : ''}` : null);
  const loaded = item != null;
  useEffect(() => {
    if (loaded) dropItemPrerender();
  }, [loaded]);

  // What this device knows about you and this title. Keyed by the item's own
  // id, which the public address does not carry.
  const itemId = item?.id ?? null;
  const db = useSQLiteContext();
  const [mine, setMine] = useState<Awaited<ReturnType<typeof itemStateFor>> | null>(null);
  const [hidden, setHiddenHere] = useState(false);
  useEffect(() => {
    let live = true;
    if (auth.status !== 'signedIn' || !itemId) {
      setMine(null);
      setHiddenHere(false);
      return;
    }
    void itemStateFor(db, itemId).then((s) => { if (live) setMine(s); });
    void db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM hidden_item WHERE media_item_id = ?', [itemId])
      .then((row) => { if (live) setHiddenHere((row?.n ?? 0) > 0); });
    return () => { live = false; };
  }, [db, itemId, auth.status, auth.rowsRevision]);

  const scores = useScores();
  // How strongly Fandex recommends a title, from the labels of what it carries (lib/recommend.ts).
  const titleRecs = useTitleRecs();
  const catalog = useCatalogSync();
  const [busy, setBusy] = useState(false);
  /** Remove from library pressed, and its Undo still on screen: nothing is removed until the toast ends. */
  const [removing, setRemoving] = useState(false);
  const { toast } = useToast();
  const [picking, setPicking] = useState(false);
  /** The Why sheet, opened from the seal. One sheet for the page: the seal is drawn twice on a wide window. */
  const [why, setWhy] = useState(false);
  const save = useSavePop();
  // Votes on the tags (docs/community-votes.md): yours, and the counts once they are needed.
  const votesOn = useTagVotesOn() && !isReviewAccount(auth.profile);
  const [voting, setVoting] = useState(false);
  const { taxonomy } = scores;
  const tagVotes = useTagVotes({ itemId, on: votesOn && auth.status === 'signedIn', revision: auth.rowsRevision, taxonomy });
  const pageTags = useMemo(
    () => (item ? [...item.merged.tags, ...(item.merged.keywords ?? [])].map((x) => nameTag(x, taxonomy)) : []),
    [item, taxonomy],
  );
  // A tag only you see says how many votes it still needs, so then the counts are asked for with the page.
  const { mine: myVotes, tallies, loadTallies } = tagVotes;
  const alone = useMemo(() => {
    const listed = new Set(pageTags.map((x) => x.key));
    return pageTags.length > 0 && [...myVotes].some(([key, v]) => v.vote > 0 && !listed.has(key));
  }, [pageTags, myVotes]);
  useEffect(() => { if (alone && !tallies) void loadTallies(); }, [alone, tallies, loadTallies]);
  const closeVoting = () => {
    setVoting(false);
    // Once for the whole visit, not per vote: your scores are worked out again.
    if (tagVotes.takeChanged()) auth.rowsChanged();
  };
  const [actionError, setActionError] = useState<string | null>(null);
  /** Run one action; say why if it failed. A failed step wrote nothing after it. */
  const act = useCallback((run: () => Promise<void>) => {
    setBusy(true);
    setActionError(null);
    run()
      .then(() => auth.rowsChanged())
      .catch((e: unknown) => {
        console.warn('item_action_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
        setActionError(saveErrorText(e));
      })
      .finally(() => setBusy(false));
  }, [auth]);

  if (error) {
    return (
      <Screen headed>
        {/* Trying again cannot bring back a title that is not there. Search can find the one that was meant. */}
        <StateBlock
          title={error.title} detail={error.detail}
          action={error.gone ? { label: t('Search the catalog'), onPress: () => router.replace('/discover' as never) } : { label: t('Try again'), onPress: () => void load() }}
        />
      </Screen>
    );
  }
  if (!item) {
    return (
      <Screen headed>
        <StateBlock loading />
      </Screen>
    );
  }

  // Scored from the facets the Worker sent with the page, so a title that is
  // not in the device's catalog copy (one just opened from search) scores too.
  const fandex = scores.score(item.id, item.facets, item.type);
  // Which of its faces the seal shows. Null while the session or the taste
  // profile is still being read: the seal's empty ring holds its place.
  //
  // ⚠️ No number while your rows or the catalog copy are still arriving: the
  // seal says it is reading your library instead. The
  // profile is rebuilt as they land, so a score read in the middle is made from
  // part of your library: on the live site a second tab, which downloads both
  // again, showed 79, then 85, then 83 for one film (2026-10-11).
  const settling = auth.rowsSyncing || catalog.state === 'syncing';
  const panel: ScorePanelState | null =
    auth.status === 'signedOut' ? 'anon'
    : auth.status !== 'signedIn' || !scores.ready ? null
    : settling ? 'settling'
    : fandex ? 'scored'
    : scores.center == null ? 'cold' : 'none';
  // The recommendation label, once there is a score to hold and the labels are known: the seal
  // changes from the plain score seal to the medallion, in the same place at the same size.
  const recommended = ((): TitleLabel | null => {
    if (panel !== 'scored' || !titleRecs.rate) return null;
    const rec = titleRecs.rate(item.facets, item.id);
    return { rec, level: levelOf(titleRecs.cuts, rec.score) };
  })();
  const openWhy = () => { haptics.tap(); countUsage('why'); setWhy(true); };
  const target: ActionTarget = { id: item.id, type: item.type, sources: item.vector.sources };

  // A signed-out Rate or Save goes to You to sign in, and comes back here after (lib/returnTo.ts).
  const signInFirst = () => {
    setReturnTo(`/${item.type}/${item.slug ?? item.id}`);
    router.push('/profile' as never);
  };

  // The library line, under the Rate and Save pair since 0.3.50 (Nils's B3b mockup).
  const libraryLine = mine && (mine.inLibrary || mine.inWishlist) ? (
    <View style={styles.mine}>
      <T variant="label" style={{ color: color.accent }}>
        {[
          mine.inLibrary ? (mine.status ? t('In your library · {status}', { status: mine.status }) : t('In your library')) : null,
          mine.inWishlist ? t('On your wishlist') : null,
        ].filter(Boolean).join(' · ')}
      </T>
      {/* The site's RatingsSection: the status names the accounts that report it, and when. */}
      {mine.status ? (
        <T variant="label">
          ✓ {mine.status}
          {mine.statusSources.length ? ` ${t('on {sources}', { sources: mine.statusSources.map((s) => SOURCE_LABEL[s] ?? s).join(' · ') })}` : ''}
          {mine.reviewedAt ? ` · ${shortDate(mine.reviewedAt)}` : ''}
        </T>
      ) : null}
    </View>
  ) : null;

  const personal = (
    <>
      <WhySheet
        open={why} onClose={() => setWhy(false)} fandex={panel === 'scored' ? fandex : null} title={item.merged.title} type={item.type} recommended={recommended}
        categoryLabel={scores.categoryLabel} follows={scores.follows} onOpenFacet={(href) => router.push(href as never)}
        onFollow={auth.status === 'signedIn' ? (reason, mode) => act(() => setFollow(db, [{ facetId: facetId(reason), label: reason.label }], mode)) : undefined}
      />

      {votesOn && auth.status === 'signedIn' ? <TagVoteSheet open={voting} onClose={closeVoting} page={pageTags} votes={tagVotes} taxonomy={taxonomy} /> : null}

      {auth.status === 'signedIn' && mine ? (
        <View style={styles.actionsBlock}>
          {/* The site's pair (PersonalSection.tsx): Rate it, which opens the ten stars, and Save.
              The rating shows on the button itself, once. */}
          <View style={styles.pair}>
            <Button
              label={mine.rating != null ? `${mine.rating}/10` : t('Rate it')} variant={mine.rating != null ? 'outline' : 'secondary'} size="md" disabled={busy}
              icon={<Star size={14} color={mine.rating != null ? color.accent : color.textPrimary} fill={mine.rating != null ? color.accent : 'none'} />}
              onPress={() => setPicking((v) => !v)} style={{ flex: 1 }}
            />
            <Button
              label={t('Save')} variant={mine.inWishlist ? 'outline' : 'secondary'} size="md" disabled={busy}
              icon={(
                <SavePopGlyph pop={save}>
                  <Bookmark size={14} color={mine.inWishlist ? color.accent : color.textPrimary} fill={mine.inWishlist ? color.accent : 'none'} />
                </SavePopGlyph>
              )}
              onPressIn={save.pressIn} onPressOut={save.pressOut}
              onPress={() => { save.fire(!mine.inWishlist); act(() => setWishlist(db, target, !mine.inWishlist)); }}
              // Not dimmed while the save is on its way to Trakt: the pop is the answer, and it plays at full strength.
              style={{ opacity: 1 }}
            />
          </View>
          {picking ? (
            // The star that is already your rating takes it away. Rated the moment the
            // finger lifts; the panel closes once the pop has played. Not dimmed while it
            // saves, or the pop plays at half strength.
            <View style={styles.starsPanel} pointerEvents={busy ? 'none' : 'auto'}>
              <StarPicker rating={mine.rating} onPick={(n) => act(() => rateItem(db, target, n).then(() => { if (n != null) void askForReviewOnce(db); }))} onSettled={() => setPicking(false)} />
            </View>
          ) : null}
          {libraryLine}
          {mine.review ? <T variant="bodySm" style={{ fontStyle: 'italic' }}>“{mine.review}”</T> : null}
          {/* Each account's own number, when more than one holds a rating: the one above is their average. */}
          {mine.ratings.length > 1 ? (
            <View style={styles.breakdown}>
              {mine.ratings.map((r) => (
                <View key={r.source} style={styles.breakdownItem}>
                  <BrandGlyph source={r.source} size={11} />
                  <T variant="caption">{SOURCE_LABEL[r.source] ?? r.source}</T>
                  <T variant="caption" style={{ color: color.textPrimary }}>{r.rating % 1 === 0 ? r.rating : r.rating.toFixed(1)}</T>
                </View>
              ))}
            </View>
          ) : null}
          {/* The two advanced options, as on the site: one quiet line under the pair, never
              buttons that compete with it. "Remove from library" only when there is a
              library entry, because un-rating deliberately does not remove one. Hidden reads
              as a state when it is on: the tinted pill with the crossed eye. */}
          <View style={styles.advanced}>
            {mine.inLibrary ? (
              // One tap used to drop a rated title for good (2026-10-23). The removal now
              // waits for the toast: Undo keeps everything, a timeout or the cross removes.
              <Pressable
                onPress={() => {
                  setRemoving(true);
                  toast(mine.rating != null ? t('Removed {title} and your rating from your library.', { title: item.merged.title }) : t('Removed {title} from your library.', { title: item.merged.title }), 'info', {
                    action: { label: t('Undo') },
                    onEnd: (how) => {
                      if (how === 'action') { setRemoving(false); return; }
                      act(() => removeFromLibrary(db, target).finally(() => setRemoving(false)));
                    },
                  });
                }}
                disabled={busy || removing} hitSlop={12} accessibilityRole="button" style={(busy || removing) && { opacity: 0.4 }}>
                <Text style={styles.quiet}>{removing ? t('Removing…') : t('Remove from library')}</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => act(() => setHidden(db, item.id, !hidden))} disabled={busy} hitSlop={12}
              accessibilityRole="button" {...toggled(hidden)}
              accessibilityLabel={hidden
                ? t('Hidden from your recommendations and progress. Press to unhide.')
                : t('Stop showing this in recommendations and progress. It stays searchable.')}
              style={[styles.hide, hidden && styles.hideOn, busy && { opacity: 0.4 }]}>
              {hidden ? <EyeOff size={14} color={color.accent} /> : <Eye size={14} color={color.textSecondary} />}
              <Text style={[styles.quiet, hidden && { color: color.accent }]}>{hidden ? t('Hidden, unhide') : t('Hide from suggestions')}</Text>
            </Pressable>
          </View>
          {actionError ? <T variant="caption" style={{ color: color.warning }}>{actionError}</T> : null}
        </View>
      ) : auth.status === 'signedOut' ? (
        // Shown to everybody, as on the site: a control that is missing reads as a feature that is missing.
        <View style={styles.pair}>
          <Button label={t('Sign in to rate')} variant="secondary" size="md" icon={<Star size={14} color={color.textPrimary} />} onPress={signInFirst} style={{ flex: 1 }} />
          <Button label={t('Save')} variant="secondary" size="md" icon={<Bookmark size={14} color={color.textPrimary} />} onPress={signInFirst} />
        </View>
      ) : null}
    </>
  );

  // The address somebody else can open: the website's page for this title.
  const share = () => {
    const url = `${SITE_URL}/${item.type}/${item.slug ?? item.id}`;
    void Share.share(Platform.OS === 'ios' ? { url, title: item.merged.title } : { message: url, title: item.merged.title }).catch(() => {});
  };

  return (
    <Screen headed wide>
      <ItemPage
        item={item}
        personal={personal}
        tagVotes={votesOn && auth.status !== 'loading' ? {
          mine: myVotes,
          progress: (key) => standingOf({ listed: false, counts: true, tally: tallies?.get(key), mine: 1 }).progress,
          // Shown to everybody: signed out, it asks for the sign-in.
          onVote: auth.status === 'signedIn' ? () => { haptics.tap(); setVoting(true); } : signInFirst,
        } : undefined}
        seal={recommended && fandex ? (
          <RecMedallion
            level={recommended.level} value={String(Math.round(fandex.score))} caption={t('Fandex Score')} size={SEAL_SIZE} backed onWhy={openWhy}
            tone={SEAL_BAND_TONE[fandex.band]}
            says={t('Your Fandex Score {score}. {level}. Show why', { score: Math.round(fandex.score), level: REC_NAME[recommended.level] })}
          />
        ) : (
          <ScoreSeal state={panel} fandex={fandex} onSignIn={signInFirst} onWhy={openWhy} />
        )}
        yourRating={auth.status === 'signedIn' ? mine?.rating ?? null : null}
        progress={item.type === 'show' ? <EpisodeTracker mediaItemId={item.id} sources={item.vector.sources} onSignIn={() => router.push('/profile' as never)} /> : undefined}
        related={<Related itemId={item.id} facets={item.facets}
          self={{
            key: item.id, id: item.id, type: item.type, title: item.merged.title, slug: item.slug,
            releaseDate: item.vector.releaseDate, posterUrl: item.vector.posterUrl,
            communityScore: item.vector.communityScore, communityVotes: item.vector.communityVotes,
            links: item.vector.sources.map((s) => `${s.source}:${s.sourceId}`),
          }}
          tmdbMovieId={item.type === 'movie' ? item.vector.sources.find((s) => s.source === 'tmdb')?.sourceId ?? null : null}
          igdbId={item.type === 'game' ? item.vector.sources.find((s) => s.source === 'igdb')?.sourceId ?? null : null}
          bookSeries={item.type === 'book' ? item.merged.collection ?? null : null} />}
        // The static page ends with the legal links, so in a browser this one does too.
        footer={Platform.OS === 'web' ? <LegalLinks /> : undefined}
        taxonomy={scores.taxonomy}
        onOpenFacet={(href) => router.push(href as never)}
        topInset={top}
        // The navigation bar is below this screen and clears the phone's own buttons itself.
        bottomInset={0}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        onShare={share}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The page sets the gutter and the gap between blocks; these only shape themselves.
  mine: {
    flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm,
    padding: space.md, borderRadius: radius.md, backgroundColor: color.accentSubtle,
  },
  advanced: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md, paddingTop: 4 },
  quiet: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: color.textSecondary },
  hide: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hideOn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, borderColor: color.accentSubtle, backgroundColor: color.accentSubtle },
  actionsBlock: { gap: space.sm },
  // Ten across a 360 px screen: flex shares the row, the height is the tap target.
  stars: { flexDirection: 'row', gap: space.xs },
  star: {
    flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.sm, borderWidth: 1, borderColor: color.borderStrong,
  },
  starOn: { backgroundColor: color.accent, borderColor: color.accent },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pair: { flexDirection: 'row', gap: space.sm },
  breakdown: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4 },
  breakdownItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  starsPanel: {
    maxWidth: 440, borderRadius: radius.lg, backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
  },
  action: {
    paddingHorizontal: space.md, minHeight: 44, justifyContent: 'center',
    borderRadius: radius.md, borderWidth: 1, borderColor: color.borderStrong,
  },
  actionOn: { borderColor: color.accent },
});
