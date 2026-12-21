// A tag, a person, a studio or a franchise: what it is, how the crowd and you
// rate it, and every title in the catalog that carries it. The site's facet
// page (src/components/facet/PublicFacetView.tsx), from the catalog on the
// device.
//
// One page per person, tag, studio or franchise, as on the site: a person's
// page shows everything they worked on, whatever the role, `/studio` folds
// developer, publisher, studio and network together, and `/franchise` (since
// 2026-10-18) is the franchise after the taxonomy: bundles folded, hand-made
// attaches in, detaches out.
//
// Since 2026-10-18 the list can be narrowed: a row of media types under the
// numbers, and the same Filters sheet Search has (components/Filters.tsx).
// Nothing is narrowed until somebody taps, so a page opens as it always did.
//
// A franchise page opens with a carousel per series, the rest in the grid under
// them (lib/franchiseSeries.ts, 2026-10-18).
//
// Not carried over: "also known as" for a person.

import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { ipDisplayLabel } from '@/lib/facets';
import { slugToKey } from '@/lib/facetUrl';
import { beyondOwn, keepFilmography, slimCredit } from '~/lib/filmography';
import type { MediaType } from '@/types';
import { CardRail, PosterGrid, RailHeader } from '~/components/cards';
import { countActive, FilterSheet, FiltersButton, noFilters, useFiltered } from '~/components/Filters';
import { Avatar, EmptyState, Sheet, SortMenu } from '~/components/kit';
import { haptics } from '~/lib/feel';
import { backButtonStyle, FacetHeader, facetEyebrow, type FacetKind } from '~/components/FacetHeader';
import { REC_TONE, RecMedallion, RecWhySheet, sealNumber } from '~/components/RecSeal';
import { Screen, StateBlock } from '~/components/ui';
import { useAuth } from '~/lib/AuthProvider';
import { cardFromCatalog, useCardStates, type CardItem } from '~/lib/cards';
import { creditLine } from '~/lib/creditLine';
import { pageCardFacets, spokenKey, type ImpactKind } from '~/lib/facetImpact';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { catalogHas, type CatalogRow } from '~/lib/db';
import { useOfferedTypes } from '~/lib/features';
import { authorSeriesRails, seriesOfFacet, splitSeries, type SeriesKey } from '~/lib/franchiseSeries';
import { tagPageKeys } from '~/lib/tagBundles';
import { tagTitle } from '~/lib/tagLabel';
import { usePageTitle } from '~/lib/pageTitle';
import { dropFacetPrerender } from '~/lib/prerender';
import { byPopularity, byRating } from '~/lib/sortCards';
import { longDate, todayIso } from '~/lib/dates';
import { providerFacet, type FacetPerson, type ProviderFacet, type ProviderHalf } from '~/lib/facetProviders';
import { PROVIDER_LINKS_COLUMN, titleIndex } from '~/lib/titleIdentity';
import { PhotoGallery } from '~/components/PhotoGallery';
import { count } from '~/lib/plural';
import { setFollow } from '~/lib/itemActions';
import { REC_NAME, recFor, recSentence } from '~/lib/recommend';
import { byRecommendation, useRecommend, useRowRecs } from '~/lib/RecommendProvider';
import { useRowScores, useScores } from '~/lib/ScoreProvider';
import { PULL_SHOWN } from '~/lib/scoreReasons';
import { TYPE_ICONS } from '~/lib/typeIcons';
import { color, font, radius, type, TYPE_PLURAL } from '~/theme';
import { num, t, tn, textRecord } from '~/lib/i18n';

export type { FacetKind } from '~/components/FacetHeader';

type Sort = 'popularity' | 'releaseDate' | 'rating' | 'fandexScore' | 'recommendation';
const SORTS = (): [Sort, string][] => [['fandexScore', t('Fandex Score')], ['recommendation', t('Recommendation')], ['popularity', t('Popularity')], ['releaseDate', t('Release date')], ['rating', t('Rating')]];

interface StoredFacet { kind: string; key: string; label: string; role?: string; category?: string; series?: string[] }

/** The profile's kind for a page's kind: a studio page reads `company` entries, a franchise page `ip`. */
const IMPACT_KIND: Record<FacetKind, ImpactKind> = { tag: 'tag', person: 'person', studio: 'company', franchise: 'ip' };

/** The two circles beside the back button (Nils's mockup, "Facet Page Mockups", Version A). */
const CIRCLE = 56;

/** How much of it you have been through: a ring filled to the share, the share inside. */
function CompletionRing({ mine, all }: { mine: number; all: number }) {
  const R = 24;
  const C = 2 * Math.PI * R;
  const share = all ? Math.min(1, mine / all) : 0;
  return (
    <View style={styles.circle} accessible accessibilityLabel={t('In your library: {mine} of {all} titles', { mine, all })}>
      <Svg width={CIRCLE} height={CIRCLE} viewBox="0 0 56 56" style={StyleSheet.absoluteFill}>
        <Circle cx="28" cy="28" r={R} fill="none" stroke="rgba(237,231,220,0.08)" strokeWidth={5} />
        {share > 0 ? <Circle cx="28" cy="28" r={R} fill="none" stroke={color.accent} strokeWidth={5} strokeLinecap="round" strokeDasharray={`${C * share} ${C}`} transform="rotate(-90 28 28)" /> : null}
      </Svg>
      <Text style={styles.circleValue}>{Math.round(share * 100)}%</Text>
    </View>
  );
}

/** What you gave it: your average, or a hyphen with nothing rated. */
function YouCircle({ avg, rated }: { avg: number | null; rated: number }) {
  return (
    <View style={[styles.circle, styles.you]} accessible accessibilityLabel={avg != null ? t('Your average {avg} over {rated} rated', { avg: avg.toFixed(1), rated }) : t('You have not rated any of these')}>
      <Text style={styles.youWord}>{t('YOU')}</Text>
      <Text style={styles.circleValue}>{avg != null ? avg.toFixed(1) : '-'}</Text>
    </View>
  );
}

/** "with this tag", "with Christopher Nolan": how a sentence names what carries the page. */
const WHAT_IT_IS: Record<FacetKind, (name: string) => string> = {
  tag: (n) => t('tagged {n}', { n }), person: (n) => t('with {n}', { n }), studio: (n) => t('from {n}', { n }), franchise: (n) => t('in {n}', { n }),
};

/**
 * What the two circles count, in words (Nils, 2026-11-29): the titles in your
 * library and on your wishlist, how many you rated, how many Fandex holds, and
 * what the two numbers are made of.
 */
function CountsSheet({ open, onClose, name, what, yours, usual, listed }: {
  open: boolean; onClose: () => void; name: string; what: (name: string) => string;
  /** How many titles the page lists, the providers' included. */
  listed: number;
  yours: { held: number; wished: number; all: number; rated: number; avg: number | null; full: boolean }; usual: number | null;
}) {
  const mine = (yours.held === 0 ? t('none of them is in your library') : tn('{n} of them is in your library', '{n} of them are in your library', yours.held))
    + (yours.wished ? t(', with {n} more on your wishlist', { n: yours.wished }) : '');
  const share = yours.all ? Math.round((100 * yours.held) / yours.all) : 0;
  const against = yours.avg == null || usual == null ? ''
    : yours.avg - usual >= 0.3 ? t(', which is above your usual of {usual}', { usual: usual.toFixed(1) })
    : yours.avg - usual <= -0.3 ? t(', which is below your usual of {usual}', { usual: usual.toFixed(1) })
    : t(', about your usual of {usual}', { usual: usual.toFixed(1) });
  const line = (head: string, value: string, body: string) => (
    <View style={styles.countRow}>
      <View style={styles.countHead}>
        <Text style={styles.countTitle}>{head}</Text>
        <Text style={styles.countValue}>{value}</Text>
      </View>
      <Text style={styles.recLine}>{body}</Text>
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title={name}>
      <View style={styles.countsBody}>
        {line(t('Completion'), `${share}%`,
          yours.all
            ? yours.full
              ? `${tn('{n} title {what} is out so far, counting every film and show TMDB lists, and {mine}. That is {share}% of them.', '{n} titles {what} are out so far, counting every film and show TMDB lists, and {mine}. That is {share}% of them.', yours.all, { what: what(name), mine, share })}${listed > yours.all ? ` ${t('The list below also shows titles that are not counted: ones still to come, and books from other sources.')}` : ''}`
              : `${tn('Fandex’s catalog has {n} title {what}, and {mine}. That is {share}% of them.', 'Fandex’s catalog has {n} titles {what}, and {mine}. That is {share}% of them.', yours.all, { what: what(name), mine, share })}${listed > yours.all ? ` ${t('The list below also shows titles from other sources that are not in the catalog yet.')}` : ''}`
            : t('Fandex holds no titles {what} on this device yet.', { what: what(name) }))}
        {line(t('Your average'), yours.avg != null ? yours.avg.toFixed(1) : '-',
          yours.avg != null
            ? tn('You rated {n} title {what}, {avg} on average{against}.', 'You rated {n} titles {what}, {avg} on average{against}.', yours.rated, { what: what(name), avg: yours.avg.toFixed(1), against })
            : t('You have not rated a title {what} yet.', { what: what(name) }))}
        <Text style={styles.countsNote}>{t('Your average counts each rating against what you usually give its kind of title, so a show and a game weigh the same.')}</Text>
      </View>
    </Sheet>
  );
}

/** What each provider half brings, for the line that says one failed. */
const HALF_NOUN = textRecord<ProviderHalf>(() => ({ tmdb: t('films and shows'), books: t('books'), games: t('games') }));

/** "films and shows or books": the halves that failed, in words. */
function failedNouns(failed: ProviderHalf[]): string {
  const nouns = [...new Set(failed)].map((h) => HALF_NOUN[h]);
  return nouns.length <= 1 ? (nouns[0] ?? t('titles')) : t('{some} or {last}', { some: nouns.slice(0, -1).join(', '), last: nouns[nouns.length - 1] });
}

/** A row of media types under the numbers: tap one to keep that type, tap again to drop it, none kept shows every type. */
function TypeRow({ offered, kept, onToggle }: { offered: MediaType[]; kept: Set<string>; onToggle: (t: string) => void }) {
  return (
    <View style={styles.typeRow} accessibilityLabel={t('Show only these types')}>
      {offered.map((t) => {
        const Icon = TYPE_ICONS[t];
        const on = kept.has(t);
        return (
          <Pressable
            key={t} onPress={() => onToggle(t)} accessibilityRole="button" accessibilityLabel={TYPE_PLURAL[t] ?? t}
            accessibilityState={{ selected: on }} {...(Platform.OS === 'web' ? ({ 'aria-pressed': on } as object) : null)} hitSlop={2}
            style={({ pressed }) => [styles.typeChip, on && { backgroundColor: color.media[t], borderColor: color.media[t] }, pressed && { opacity: 0.7 }]}>
            {Icon ? <Icon size={14} color={on ? color.textOnAccent : color.textSecondary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function FacetScreen({ kind }: { kind: FacetKind }) {
  const params = useLocalSearchParams<{ key: string }>();
  const router = useRouter();
  const db = useSQLiteContext();
  const auth = useAuth();
  const sync = useCatalogSync();
  const { center, score, impactsFor, taxonomy, follows } = useScores();
  // The address says "christopher-nolan"; the catalog's key is "christopher nolan".
  // A franchise's or a tag's address may spell a bundled name: its page is the one it is bundled into.
  const spoken = slugToKey(params.key ?? '');
  const tagPage = useMemo(() => (kind === 'tag' ? tagPageKeys(spoken, taxonomy) : null), [kind, spoken, taxonomy]);
  const key = kind === 'franchise' && taxonomy ? (taxonomy.ipAliases.get(spoken) ?? spoken) : (tagPage?.key ?? spoken);  const impacts = useMemo(() => impactsFor(IMPACT_KIND[kind], key), [impactsFor, kind, key]);
  // The recommendation label, as its Insights row shows it (lib/recommend.ts). Being on this page is what asks for the pull fit behind it.
  const recommend = useRecommend();
  const rec = useMemo(() => (recommend.recs ? recFor(recommend.recs, IMPACT_KIND[kind], key) : null), [recommend.recs, kind, key]);
  const [whyOpen, setWhyOpen] = useState(false);
  const [countsOpen, setCountsOpen] = useState(false);
  const [sort, setSort] = useState<Sort>('popularity');
  const [bioOpen, setBioOpen] = useState(false);
  /** The photo the gallery is open on, or null while it is shut. */
  const [photoAt, setPhotoAt] = useState<number | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const [found, setFound] = useState<{
    label: string; category: string | null; roles: string[]; cards: CardItem[];
    /** A franchise page's: each held title's provider keys that belong to this page, which its series are made of. */
    seriesKeys: Map<string, SeriesKey[]>;
  } | null>(null);
  // Narrowing: media types kept (none kept is every type), and the Filters sheet.
  const offered = useOfferedTypes();
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [filters, setFilters] = useState(noFilters);
  const [sheet, setSheet] = useState(false);

  // The other keys this page answers for: every name bundled into the franchise or the tag.
  // A tag's titles, rated count and average then cover every spelling, as its impact does
  // (lib/tagBundles.ts): until 0.3.37 "fantasy" left out the titles tagged "fantasy fiction".
  const memberKeys = useMemo(() => {
    if (tagPage) return tagPage.members;
    if (kind !== 'franchise' || !taxonomy) return [key];
    return [key, ...[...taxonomy.ipAliases.entries()].filter(([, canonical]) => canonical === key).map(([alias]) => alias)];
  }, [kind, key, taxonomy, tagPage]);
  const tagMembers = tagPage?.spoken;
  // Titles attached to this franchise by hand, and titles detached from it.
  const overrides = useMemo(() => {
    const added: string[] = [];
    const removed = new Set<string>();
    if (kind === 'franchise' && taxonomy) {
      for (const [id, list] of taxonomy.ipOverrides) {
        for (const o of list) {
          if ((taxonomy.ipAliases.get(o.ipKey) ?? o.ipKey) !== key) continue;
          if (o.mode === 'add') added.push(id); else removed.add(id);
        }
      }
    }
    return { added, removed };
  }, [kind, key, taxonomy]);

  /** Does a stored facet belong on this page? */
  const matches = (f: StoredFacet) => {
    if (kind === 'franchise') return f.kind === 'ip' && memberKeys.includes(f.key);
    if (kind === 'tag') return f.kind === 'tag' && !!tagMembers?.has(spokenKey(f.key));
    return spokenKey(f.key) === key && (kind === 'studio' ? f.kind === 'company' : f.kind === kind);
  };

  // Blank the page only when it becomes another page. A re-read for the same one
  // (the catalog copy changed: a rating brought a title in, a sync landed) keeps
  // the list on screen until the new one replaces it. Blanking it swapped the
  // grid for a loading screen and the new grid opened at the top: rating a card
  // threw you back up the page (Nils, 2026-10-18).
  const shownFor = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    if (shownFor.current !== `${kind}|${key}`) {
      shownFor.current = `${kind}|${key}`;
      setFound(null);
    }
    (async () => {
      // The key is inside a JSON column. LIKE narrows four thousand rows to a
      // handful; the parse below is what decides.
      // On the key's first word only: the rest may be stored with hyphens where the address has spaces.
      // A bundled spelling with a quote or a backslash (`"adventure"`) is escaped inside the JSON, so it is
      // looked for by its longest run of letters instead; the parse still decides.
      const like = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
      const patterns = [...new Set(memberKeys.map((k) => {
        const first = k.split(' ')[0] ?? '';
        if (!/["\\]/.test(first)) return `%"key":"${like(first)}%`;
        const run = (k.match(/[\p{L}\p{N}]+/gu) ?? []).sort((a, b) => b.length - a.length)[0] ?? '';
        return `%${like(run)}%`;
      }))];
      const columns = `id, type, title, slug, poster_url, release_date, world_date, year, community_score, community_votes, facets, ${PROVIDER_LINKS_COLUMN}`;
      const rows = await db.getAllAsync<CatalogRow & { facets: string }>(
        `SELECT ${columns} FROM catalog WHERE ${patterns.map(() => "facets LIKE ? ESCAPE '\\'").join(' OR ')}`,
        patterns,
      );
      // A franchise's hand-attached titles carry no such facet; they are read by id.
      const attached = overrides.added.length
        ? await db.getAllAsync<CatalogRow & { facets: string }>(`SELECT ${columns} FROM catalog WHERE id IN (${overrides.added.map(() => '?').join(',')})`, overrides.added)
        : [];
      let label = '';
      let category: string | null = null;
      const roles = new Map<string, number>();
      const cards: CardItem[] = [];
      const seriesKeys = new Map<string, SeriesKey[]>();
      const seen = new Set<string>();
      for (const r of [...rows, ...attached]) {
        if (seen.has(r.id) || overrides.removed.has(r.id)) continue;
        let hit: StoredFacet[] = [];
        try { hit = (JSON.parse(r.facets) as StoredFacet[]).filter(matches); } catch { /* an unreadable row is not a match */ }
        if (!hit.length && !overrides.added.includes(r.id)) continue;
        seen.add(r.id);
        // A franchise's or a tag's own spelling wins over a bundled one's ("Batman", not "The Dark Knight Collection").
        const own = hit.find((f) => spokenKey(f.key) === key) ?? hit[0];
        if (own && (!label || spokenKey(own.key) === key)) label = own.label;
        category ??= hit.find((f) => f.category)?.category ?? null;
        for (const f of hit) if (f.role) roles.set(f.role, (roles.get(f.role) ?? 0) + 1);
        // What they did on this one, under its name: "Director · Writer", "Author". A tag or a franchise has no role.
        // A franchise's facet says "ip" in its role, which is no credit.
        const had = kind === 'franchise' ? [] : hit.map((f) => f.role).filter((x): x is string => !!x);
        cards.push({ ...cardFromCatalog(r), role: creditLine(r.type, had), roles: had.length ? [...new Set(had)] : undefined });
        // A hand-attached title carries none of these, and so is in no series.
        if (kind === 'franchise') seriesKeys.set(r.id, hit.flatMap(seriesOfFacet));
      }
      if (kind === 'franchise') label = taxonomy?.labels.get(`ip|${key}`) ?? (label ? ipDisplayLabel(label) : '');
      if (kind === 'tag') label = taxonomy?.labels.get(`tag|${key}`) ?? tagTitle(label);
      if (live) setFound({ label, category, roles: [...roles.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r), cards, seriesKeys });
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, kind, key, memberKeys, tagMembers, overrides, sync.revision]);

  // What the providers have beyond the catalog copy. The device's rows show at once; these join them.
  // A provider half that fails is said under the count with a retry (`failed`), never read as "nothing more":
  // a Worker 502 from Open Library left an author's page at the one book the device held (2026-11-03).
  const [more, setMore] = useState<ProviderFacet | null>(null);
  const [asking, setAsking] = useState(false);
  /** Bumped by "Try again": asks the providers again without blanking what they already gave. */
  const [attempt, setAttempt] = useState(0);
  const askedFor = useRef<string | null>(null);
  const label = found?.label ?? '';
  // The website's static copy of this page lies over the app until the app has the titles.
  useEffect(() => { if (found) dropFacetPrerender(); }, [found]);
  usePageTitle(label || null);
  const ready = found != null;
  useEffect(() => {
    // A retry keeps the cards on screen until the new answer replaces them; another page starts empty.
    if (askedFor.current !== `${kind}|${key}|${label}`) {
      askedFor.current = `${kind}|${key}|${label}`;
      setMore(null);
    }
    if (!ready) return;
    const abort = new AbortController();
    setAsking(true);
    providerFacet(kind, key, label || key, auth.region, abort.signal, (ids) => catalogHas(db, ids))
      .then((p) => {
        if (abort.signal.aborted) return;
        // A half that failed this time keeps what it gave last time: a retry never shrinks the page.
        setMore((prev) => {
          if (!prev || !p.failed.length) return p;
          const fresh = new Set(p.cards.map((c) => c.key));
          return { ...p, cards: [...p.cards, ...prev.cards.filter((c) => !fresh.has(c.key))] };
        });
      })
      .catch(() => {
        // Only an abort or a bug reaches here; each half's failure is in `failed`. Say it, keep what is on screen.
        if (!abort.signal.aborted) setMore((prev) => ({ cards: prev?.cards ?? [], person: prev?.person ?? null, failed: kind === 'person' ? ['tmdb', 'books'] : ['tmdb', 'books', 'games'] }));
      })
      .finally(() => { if (!abort.signal.aborted) setAsking(false); });
    return () => abort.abort();
  }, [db, kind, key, label, ready, attempt, auth.region]);

  const cards = useMemo(() => {
    const own = found?.cards;
    if (!own || !more) return own;
    // The same title is one card (lib/titleIdentity.ts): by Fandex id where the
    // Worker knows it, else by type, name and year. The id can be missing on a
    // title the device took in after the page asked the Worker.
    const held = titleIndex(own);
    // The provider's copy of a title the device holds is dropped, but its credit
    // is kept: the device knows "Cast", TMDB knows "as Tony Stark".
    const twins = titleIndex(more.cards.filter((c) => c.role));
    // Likewise its place in a series, which only the provider's card says (lib/seriesParts.ts):
    // a franchise's own cards, and on an author's page the cards of the author's series.
    const seriesCards = (more.series ?? []).flatMap((s) => s.cards);
    const placed = titleIndex([...more.cards.filter((c) => c.part), ...seriesCards]);
    const withPart = (c: CardItem): CardItem => {
      const part = c.part ?? placed.find(c)?.part;
      return part && part !== c.part ? { ...c, part } : c;
    };
    const credited = own.map((c) => {
      const r = twins.find(c)?.role;
      return withPart(r && r !== c.role ? { ...c, role: r } : c);
    });
    const all = [...credited, ...more.cards.filter((c) => !held.has(c)).map(withPart)];
    // A series holds books the author's own list may not: the volumes of a series somebody else
    // wrote most of, or a book Open Library's list of forty left out. Cards like any other, so
    // the type row, the filters and the sort reach them (lib/franchiseSeries.ts, `authorSeriesRails`).
    const shown = titleIndex(all);
    for (const c of seriesCards) {
      if (shown.has(c)) continue;
      all.push(c);
      shown.add(c);
    }
    return all;
  }, [found, more]);
  const ids = useMemo(() => (cards ?? []).map((c) => c.id), [cards]);
  const stateOf = useCardStates(ids);
  const scores = useRowScores(useMemo(() => ids.filter((i): i is string => !!i), [ids]));
  const recScores = useRowRecs(useMemo(() => (sort === 'recommendation' ? ids.filter((i): i is string => !!i) : []), [sort, ids]));

  // Every card with the score it can have: the catalog copy's for a title the
  // device holds, Fandex's stored facets for one it holds outside the copy, and
  // an estimate from this page's facet only for a title nobody holds (`pageCardFacets`).
  const scored = useMemo(() => (cards ?? []).map((c) => {
    if (center == null || (c.id && scores.has(c.id))) return c;
    const from = pageCardFacets(kind, key, label || key, c);
    const fx = from ? score(from.id, from.facets, c.type) : null;
    return fx == null ? c : { ...c, fandexScore: fx.score, match: { score: fx.score, band: fx.band } };
  }), [cards, scores, center, score, kind, key, label]);

  // Narrowed: the kept types, then the sheet's filters.
  const typed = useMemo(() => (kept.size ? scored.filter((c) => kept.has(c.type)) : scored), [scored, kept]);
  const filtered = useFiltered(typed, filters, stateOf);

  const sorted = useMemo(() => {
    const list = [...filtered];
    const crowdOf = (c: CardItem) => ({ type: c.type, score: c.communityScore, votes: c.communityVotes ?? 0 });
    const fandexOf = (c: CardItem) => (c.id ? scores.get(c.id)?.score : null) ?? c.fandexScore ?? -1;
    switch (sort) {
      case 'popularity': return byPopularity(list, crowdOf, true);
      case 'rating': return byRating(list, crowdOf);
      case 'fandexScore': return list.sort((a, b) => fandexOf(b) - fandexOf(a));
      case 'recommendation': return byRecommendation(list, (c) => (c.id ? recScores.get(c.id) : undefined), fandexOf);
      case 'releaseDate': return list.sort((a, b) => ((b.releaseDate ?? '') < (a.releaseDate ?? '') ? -1 : 1));
    }
  }, [filtered, sort, scores, recScores]);

  // A franchise page: a carousel per provider series, the rest in the grid (lib/franchiseSeries.ts).
  // From the narrowed list, so the type row and the filters reach the carousels too.
  const split = useMemo(() => {
    // An author's page: a carousel per series of the author's, in reading order (2026-11-29).
    if (kind === 'person' && more?.series?.length) return authorSeriesRails(sorted, more.series);
    if (kind !== 'franchise' || !found) return { series: [], rest: sorted };
    return splitSeries({
      cards: sorted,
      // A card the device does not hold came from the providers, asked by this franchise's name.
      // TMDB's collection matches that name exactly, so its films join the series. A game's
      // series is its IGDB collection, which a provider card does not carry: the grid.
      // Open Library's series search is loose (box sets, books ABOUT Harry Potter), so one
      // of its books joins only when the Worker holds it: the real ones are in the catalog,
      // the box sets are not. The device's copy may not have them all yet. Since 2026-11-29
      // a book Hardcover placed in the series joins too, held or not: the Worker's answer
      // keeps only those once Hardcover has placed two.
      seriesOf: (c) => (c.id && found.seriesKeys.get(c.id))
        || (c.type !== 'game' && (c.source === 'tmdb' || c.id || c.part) ? undefined : []),
      franchiseKey: key, franchiseLabel: found.label || key,
    });
  }, [kind, found, sorted, key, more]);

  // What you rated is counted over the device's own titles only, the ones whose
  // stored facets carry this one: the set Taste counts. A provider card can be a
  // title you rated whose stored facets dropped the tag (eight keywords are kept,
  // TMDB filed "planet" eleventh on Star Wars), and counting it made the page say
  // 9 rated where Taste said 4 (2026-11-02).
  // Signed out, and on the website's static page: how many titles and what the crowd gives them.
  const tiles = useMemo(() => {
    const all = cards ?? [];
    const crowd = all.filter((c) => c.communityScore != null);
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    return [
      { label: 'titles', value: String(all.length) },
      { label: t('crowd average'), value: crowd.length ? (avg(crowd.map((c) => c.communityScore as number)) / 10).toFixed(1) : '-' },
    ];
  }, [cards]);
  // Signed in: how much of it is in your library, and what you gave it. Both over the device's own
  // titles (above), which is also what an Insights row counts. Your average is the one the label goes
  // by (each rating moved by its medium's average, lib/recommend.ts), so the circle and the seal beside
  // it never disagree; the plain mean stands in where the label has no entry for this page.
  //
  // A person's completion counts the whole filmography once TMDB has answered (2026-12-14, Nils: Ti West
  // read 100%, 4 of 4, over a list of twenty). The catalog copy holds what somebody acted on, so for one
  // person's library "all" was close to "mine" by construction. TMDB's credits are that person's films
  // and shows by id, so they join the count: the released ones, since nobody can have seen the rest.
  // Only there. A studio's or a tag's provider cards are the first pages of a search, not a full list,
  // and a provider's tag can be one the stored facets dropped. What you RATED stays over the device's own.
  const yours = useMemo(() => {
    const own = found?.cards ?? [];
    const ratings = own.map((c) => stateOf(c.id).rating).filter((r): r is number => r != null && r > 0);
    const full = kind === 'person' && !!more && !more.failed.includes('tmdb') && !!cards;
    // The same rule an Insights row counts by (lib/filmography.ts), so the two never disagree.
    const counted = full ? [...own, ...beyondOwn(own, more.cards, todayIso())] : own;
    return {
      held: counted.filter((c) => stateOf(c.id).inLibrary).length, all: counted.length, rated: rec?.n ?? ratings.length,
      wished: counted.filter((c) => !stateOf(c.id).inLibrary && stateOf(c.id).wishlisted).length,
      avg: rec?.avg ?? (ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null),
      /** The count is over the provider's whole list, not the catalog's part of it. */
      full,
    };
  }, [found, stateOf, rec, kind, more, cards]);
  // What TMDB just said is what the person's Insights row counts by until it is a week old.
  useEffect(() => {
    if (kind !== 'person' || auth.status !== 'signedIn' || !more || more.failed.includes('tmdb')) return;
    void keepFilmography(db, key, more.cards.filter((c) => c.source === 'tmdb').map(slimCredit));
  }, [db, kind, key, more, auth.status]);

  // No "you score X 1.4 lower than the crowd" line any more (Nils, Miro board, 2026-11-05):
  // it compared the crowd on YOUR titles, the tiles compare it on all of them,
  // and side by side the two read as a contradiction.

  // A tag's place in the taxonomy (the site's Q18): its category, and the
  // spellings bundled into it ("Also known as"). A franchise lists its bundled names the same way.
  const tagCategory = kind === 'tag' && taxonomy
    ? taxonomy.categories.get(taxonomy.tagCategoryOverrides.get(key) ?? found?.category ?? 'other')?.label ?? null
    : null;
  const akas = taxonomy
    ? kind === 'tag' ? [...taxonomy.tagAliases.entries()].filter(([alias, canon]) => spokenKey(canon) === key && spokenKey(alias) !== key).map(([alias]) => alias)
    : kind === 'franchise' ? memberKeys.slice(1)
    : []
    : [];

  // What a follow of this page is keyed by: the profile's own ids when you have rated the facet, else the
  // ids the catalog would file it under (one per role for a person or a studio).
  const foundRoles = found?.roles;
  const followIds = useMemo(() => {
    if (impacts.length) return impacts.map((im) => im.facetId);
    if (kind === 'tag') return [`tag||${key}`];
    if (kind === 'franchise') return [`ip|ip|${key}`];
    const roles = foundRoles?.length ? foundRoles : [kind === 'person' ? 'cast' : 'studio'];
    return roles.map((role) => `${kind === 'person' ? 'person' : 'company'}|${role}|${key}`);
  }, [impacts, kind, key, foundRoles]);

  if (!found) return <Screen wide><StateBlock loading /></Screen>;

  const person = more?.person ?? null;
  const name = found.label || person?.name || key.replace(/-/g, ' ');
  const life = person ? [person.birthday ? t('Born {date}', { date: longDate(person.birthday) ?? person.birthday }) : null, person.deathday ? t('died {date}', { date: longDate(person.deathday) ?? person.deathday }) : null, person.placeOfBirth].filter(Boolean).join(' · ') : '';
  const signedIn = auth.status === 'signedIn';
  // A tag's place in the taxonomy rides on the line over its name: "Tag · Mood / Tone".
  const eyebrow = tagCategory ? `${facetEyebrow(kind, found.roles)} · ${tagCategory}` : facetEyebrow(kind, found.roles);
  // Why the seal is empty, when it is: the pull fit or the profile is still on its way, or too little is known.
  const noRec = recommend.status === 'cold' ? t('Rate three titles and this page will say how strongly Fandex recommends {name}.', { name })
    : recommend.status === 'working' ? t('Working out how often you pick things like this.')
    : recommend.status === 'off' ? t('Reading your taste profile.')
    : yours.rated || yours.held ? t('Too few of your titles carry this to say how strongly Fandex recommends it.')
    : t('None of your titles carries this yet, so there is nothing to go by.');
  const followMode = followIds.every((id) => follows.get(id) === 'follow') ? 'follow' : followIds.every((id) => follows.get(id) === 'avoid') ? 'avoid' : null;
  const narrowed = kept.size > 0 || countActive(filters) > 0;
  const typesHere = offered.filter((t) => scored.some((c) => c.type === t));
  const header = (
    <FacetHeader
      back={(
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/discover' as never))} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={8} style={backButtonStyle}>
          <ArrowLeft size={16} color={color.textSecondary} />
        </Pressable>
      )}
      aside={signedIn ? (
        // Both circles are one button: what they count, in words (Nils, 2026-11-29).
        <Pressable
          onPress={() => { haptics.tap(); setCountsOpen(true); }} accessibilityRole="button" accessibilityLabel={t('What these two numbers mean')} hitSlop={6}
          style={({ pressed }) => [styles.circles, pressed && { opacity: 0.7 }]}>
          {/* A person's ring waits for the filmography: it would read 100% first and drop a second later. */}
          {yours.all && (kind !== 'person' || more) ? <CompletionRing mine={yours.held} all={yours.all} /> : null}
          <YouCircle avg={yours.avg} rated={yours.rated} />
        </Pressable>
      ) : undefined}
      eyebrow={eyebrow}
      name={name}
      avatar={person?.profileUrl ? (
        // The portrait opens every photo TMDB holds of them (Nils, 2026-10-17).
        person.photos.length ? (
          <Pressable onPress={() => setPhotoAt(0)} accessibilityRole="button" accessibilityLabel={tn('{n} photo of {name}', '{n} photos of {name}', person.photos.length, { name })}
            style={(s) => [{ borderRadius: 999 }, (s as { hovered?: boolean }).hovered && { opacity: 0.85 }]}>
            <Avatar src={person.profileUrl} name={name} size={84} />
            {person.photos.length > 1 ? <View style={styles.photoCount}><Text style={styles.photoCountText}>{person.photos.length}</Text></View> : null}
          </Pressable>
        ) : <Avatar src={person.profileUrl} name={name} size={84} />
      ) : null}
      life={life || (akas.length ? t('Also known as: {names}', { names: akas.join(', ') }) : undefined)}
      bio={person?.biography ? (
        <Pressable onPress={() => setBioOpen((v) => !v)} accessibilityRole="button" accessibilityLabel={bioOpen ? t('Show less of the biography') : t('Show the whole biography')}>
          <Text numberOfLines={bioOpen ? undefined : 4} style={[type.bodySm, styles.bio]}>{person.biography}</Text>
        </Pressable>
      ) : null}
      tiles={signedIn ? undefined : tiles}
      extra={(
        <>
          {/* One seal for what you rate and what you pick (Nils, 2026-11-28). The number in it is the score
              impact; how often you pick it is said in words beside it, never as points. With no label to
              show, the seal is drawn empty and the line beside it says why. */}
          {signedIn ? (
            <View style={styles.rec}>
              <Text style={[type.eyebrow, { color: color.accent, opacity: 0.75 }]}>{t('Impact & recommendation')}</Text>
              {/* The seal and its words are one button across the page's width (Nils, 2026-11-29). */}
              <Pressable
                disabled={!rec} onPress={() => { haptics.tap(); setWhyOpen(true); }} accessibilityRole="button"
                accessibilityLabel={rec ? `${REC_NAME[rec.level]}. ${recSentence(rec)} ${t('Show why')}` : noRec}
                style={({ pressed }) => [styles.recRow, pressed && { opacity: 0.7 }]}>
                <RecMedallion level={rec ? rec.level : null} value={rec ? sealNumber(rec.imp) : undefined} hint={!!rec} />
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <Text style={[styles.recName, rec && { color: REC_TONE[rec.level] }]}>{rec ? REC_NAME[rec.level] : recommend.status === 'ready' || recommend.status === 'cold' ? t('No recommendation yet') : t('Working it out…')}</Text>
                  <Text style={styles.recLine}>{rec ? recSentence(rec) : noRec}</Text>
                </View>
              </Pressable>
            </View>
          ) : null}
          {/* A follow moves pull and nothing else, so it leaves the page with pull (PULL_SHOWN, scoreReasons.ts). */}
          {PULL_SHOWN && auth.status === 'signedIn' && followIds.length ? (
            // Follow: this counts as the most you could seek out, on every title that carries it. Not interested: the least. Neither touches how you rate it.
            <View style={styles.followRow}>
              {([['follow', t('Follow'), t('Following')], ['avoid', t('Not interested'), t('Avoiding')]] as const).map(([mode, off, on]) => {
                const active = followMode === mode;
                return (
                  <Pressable
                    key={mode} disabled={followBusy} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: active }}
                    accessibilityLabel={active ? t('{state} {name}, undo', { state: on, name }) : `${off}: ${name}`}
                    onPress={() => {
                      setFollowBusy(true);
                      setFollow(db, followIds.map((id) => ({ facetId: id, label: name })), active ? null : mode)
                        .then(() => auth.rowsChanged())
                        .catch((e: unknown) => console.warn('follow_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e)))
                        .finally(() => setFollowBusy(false));
                    }}
                    style={({ pressed }) => [styles.followBtn, active && (mode === 'follow' ? styles.followOn : styles.avoidOn), (pressed || followBusy) && { opacity: 0.6 }]}>
                    <Text style={[type.caption, { color: active ? color.textOnAccent : color.textSecondary }]}>{active ? on : off}</Text>
                  </Pressable>
                );
              })}
              <Text style={[type.caption, { flexShrink: 1 }]}>
                {followMode === 'follow' ? t('Counts as the most you could seek out, on every title with it.') : followMode === 'avoid' ? t('Counts as the least, on every title with it.') : t('Tell the match you seek this out, or that you do not.')}
              </Text>
            </View>
          ) : null}
        </>
      )}
      count={`${t('titles')} · ${narrowed && sorted.length !== (cards ?? []).length ? t('{shown} of {all}', { shown: sorted.length, all: (cards ?? []).length }) : num(sorted.length)}`}
      status={asking ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={color.accent} />
          <Text style={type.caption}>{t('Looking for more titles…')}</Text>
        </View>
      ) : more?.failed.length ? (
        <View style={styles.status} accessibilityLiveRegion="polite">
          <Text style={[type.caption, { flexShrink: 1 }]}>{t('Couldn’t load more {what} just now.', { what: failedNouns(more.failed) })}</Text>
          <Pressable onPress={() => setAttempt((n) => n + 1)} accessibilityRole="button" accessibilityLabel={t('Try loading more {what} again', { what: failedNouns(more.failed) })} hitSlop={6}
            style={({ pressed }) => [styles.followBtn, pressed && { opacity: 0.6 }]}>
            <Text style={[type.caption, { color: color.textPrimary }]}>{t('Try again')}</Text>
          </Pressable>
        </View>
      ) : null}
      sort={(
        <View style={styles.controls}>
          {typesHere.length > 1 ? <TypeRow offered={typesHere} kept={kept} onToggle={(t) => setKept((s) => { const n = new Set(s); if (n.has(t)) n.delete(t); else n.add(t); return n; })} /> : null}
          <FiltersButton active={countActive(filters)} onPress={() => setSheet(true)} />
          <SortMenu value={sort} options={center == null ? SORTS().filter(([k]) => k !== 'fandexScore' && k !== 'recommendation') : SORTS()} onChange={setSort} />
        </View>
      )}
    />
  );

  const grouped = split.series.length > 0;
  return (
    <Screen wide>
      <PosterGrid
        items={split.rest}
        header={grouped ? (
          <>
            {header}
            <View style={styles.series}>
              {split.series.map((s) => <CardRail key={s.id} title={s.label} items={s.items} />)}
              {split.rest.length ? <RailHeader title={t('Everything else')} /> : null}
            </View>
          </>
        ) : header}
        empty={grouped ? undefined : asking ? <StateBlock loading />
          : narrowed ? <EmptyState title={t('Nothing matches these filters')} hint={t('Widen the types or the filters above.')} />
          : <EmptyState title={t('Nothing here yet')} hint={sync.state === 'syncing' ? t('The catalog is still downloading.') : more?.failed.length ? t('Some providers could not be reached. Try again above.') : t('No title in the catalog or at the providers carries this.')} />}
      />
      <FilterSheet
        open={sheet} onClose={() => setSheet(false)} filters={filters} onChange={setFilters}
        resultCount={sorted.length} noun="titles" signedIn={auth.status === 'signedIn'}
        items={typed} onEditPlatforms={() => { setSheet(false); router.push('/settings' as never); }}
      />
      {photoAt != null && person?.photos.length ? <PhotoGallery photos={person.photos} name={name} start={photoAt} onClose={() => setPhotoAt(null)} /> : null}
      <RecWhySheet open={whyOpen} onClose={() => setWhyOpen(false)} rec={rec} recs={recommend.recs} name={name} />
      <CountsSheet open={countsOpen} onClose={() => setCountsOpen(false)} name={name} what={WHAT_IT_IS[kind]} yours={yours} usual={center != null ? center / 10 : null} listed={(cards ?? []).length} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  bio: { marginTop: 12, maxWidth: 720 },
  // The item page's gap between rails.
  series: { gap: 40, paddingTop: 8, paddingBottom: 16 },
  photoCount: {
    position: 'absolute', right: -2, bottom: -2, minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center', backgroundColor: color.surfaceOverlay, borderWidth: 1, borderColor: color.borderStrong,
  },
  photoCountText: { fontFamily: font.mono, fontSize: 10, color: color.textPrimary },
  circles: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center' },
  you: { borderWidth: 1.5, borderColor: color.accent },
  youWord: { fontFamily: font.mono, fontSize: 7, lineHeight: 9, letterSpacing: 0.9, color: color.accent },
  circleValue: { fontFamily: font.sansBold, fontSize: 14, lineHeight: 17, color: color.accent, fontVariant: ['tabular-nums'] },
  rec: { marginTop: 20, gap: 10 },
  recRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  recName: { fontFamily: font.serif, fontSize: 20, lineHeight: 23, color: color.textSecondary },
  recLine: { fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: color.textSecondary },
  status: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 8 },
  countsBody: { padding: 16, gap: 16 },
  countRow: { gap: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: color.border },
  countHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  countTitle: { fontFamily: font.sansBold, fontSize: 13, lineHeight: 17, color: color.textPrimary },
  countValue: { fontFamily: font.serif, fontSize: 20, lineHeight: 23, color: color.accent, fontVariant: ['tabular-nums'] },
  countsNote: { fontFamily: font.sans, fontSize: 11, lineHeight: 16, color: color.textMuted },
  followRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 12 },
  followBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: color.border },
  followOn: { backgroundColor: color.accent, borderColor: color.accent },
  avoidOn: { backgroundColor: color.scoreLow, borderColor: color.scoreLow },
  controls: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 10, flexShrink: 1 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  typeChip: { width: 30, height: 30, borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong, alignItems: 'center', justifyContent: 'center' },
});
