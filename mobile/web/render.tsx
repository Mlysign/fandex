// What the website's build renders with React, bundled for Node by build.mjs.
//
// The item page here is the app's own component (src/components/ItemPage.tsx),
// rendered to a string. That is the plan's one-component rule: there is no
// second template for the public page, so it cannot drift from the app's.
//
// Also exported: what goes in an item page's <head>, and the legal documents,
// which the build writes as plain HTML. Both come from the site's own modules
// (src/lib/jsonLd.ts, src/lib/legal), imported through "@/".

import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { AppRegistry, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ArrowLeft, Bookmark, Search, Star } from 'lucide-react-native';
import { AppNav } from '~/components/AppNav';
import { RailFrame, StaticGrid, StaticRail, StaticSeeAll, STATIC_GRID_CSS } from '~/components/cardFace';
import { StaticPersonCard, type PopularPerson } from '~/components/personCardFace';
import { Eyebrow, Panel } from '~/components/kit';
import { loadHomeFeed, upcomingRail } from '~/lib/homeFeed';
import { PEOPLE_RAIL_SIZE, PEOPLE_ROTATION } from '~/lib/popularPeople';
import { rotateRailFresh, rotationSlot, seedFor } from '@/lib/dailyRotation';
import { backButtonStyle, FacetHeader, facetEyebrow, type FacetKind } from '~/components/FacetHeader';
import { ScoreSeal } from '~/components/ScoreSeal';
import { ItemPage } from '~/components/ItemPage';
import { Button } from '~/components/kit';
import { ITEM_PAGE_CSS } from '~/components/itemLayout';
import { AppPage, DeleteAccountPage, PressPage, WhatsNewPage } from '~/components/LaunchPages';
import { LegalLinks } from '~/components/LegalLinks';
import { Screen } from '~/components/ui';
import { hasPlayStore, LAUNCH_PAGES, LAUNCHED, MESSAGE_CALENDAR, MESSAGE_NUMBERS, MESSAGE_TASTE, PLAY_STORE_URL } from '~/lib/launch';
import type { ItemDetail, ItemVector } from '~/lib/api';
import type { CardItem } from '~/lib/cards';
import { creditLine } from '~/lib/creditLine';
import { spokenKey } from '~/lib/facetImpact';
import { prepareTaxonomy, resolveFacets, type ScoreFacet, type Taxonomy, type TaxonomyJson } from '~/lib/fandexScore';
import { indexFacets, pickRelated } from '~/lib/related';
import { byPopularity } from '~/lib/sortCards';
import { color, radius, type } from '~/theme';
import { ipDisplayLabel, personKey } from '@/lib/facets';
import { keyToSlug } from '@/lib/facetUrl';
import { buildEntityJsonLd, jsonLdScript } from '@/lib/jsonLd';
import { cutAtWord, plainDescription } from '@/lib/plainText';
import { everyLegalRoute, getLegalDocument } from '@/lib/legal/registry';

export const SITE = 'https://fandex.org';
/** The item page's wide layout, and the static grid's columns, for a static page's <head>. */
export { ITEM_PAGE_CSS, STATIC_GRID_CSS };

// A server has no screen to measure, so the provider is told its answer.
const NO_INSETS = { frame: { x: 0, y: 0, width: 0, height: 0 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

/** The app's own frame (src/app/(tabs)/_layout.tsx). A server cannot know the
 * window's width, so both bars are here and the page's CSS shows one. */
function Frame({ path, children }: { path: string; children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={NO_INSETS}>
      <View style={{ flex: 1, backgroundColor: '#100E0C' }}>
        <View {...({ dataSet: { nav: 'top' } } as object)}><AppNav variant="top" pathname={path} /></View>
        <View style={{ flex: 1 }}>{children}</View>
        <View {...({ dataSet: { nav: 'bottom' } } as object)}><AppNav variant="bottom" pathname={path} /></View>
      </View>
    </SafeAreaProvider>
  );
}

export interface StaticRails { series?: { label: string; items: CardItem[] } | null; franchise: { label: string; items: CardItem[] } | null; similar: CardItem[] }

function Page({ item, taxonomy, rails }: { item: ItemDetail; taxonomy: Taxonomy | null; rails: StaticRails | null }) {
  const path = `/${item.type}/${item.slug}`;
  return (
    <Frame path={path}>
          <Screen headed wide>
            {/* No handlers: nothing runs on a static page. The back button is a link home. */}
            <ItemPage
              item={item} taxonomy={taxonomy} backHref="/" footer={<LegalLinks />}
              // The app's two rails, picked by the build from the whole pool with the
              // app's own ranker (lib/related.ts). They are the page's links to other
              // titles: what a crawler follows, and the one lever on crawl priority
              // that is ours (docs/archive/old-site/seo.md).
              related={rails && (rails.series?.items.length || rails.franchise?.items.length || rails.similar.length) ? (
                <>
                  {rails.series?.items.length ? <StaticRail title={rails.series.label} items={rails.series.items} /> : null}
                  {rails.franchise?.items.length ? <StaticRail title={`More from ${rails.franchise.label}`} items={rails.franchise.items} /> : null}
                  {rails.similar.length ? <StaticRail title="More like this" items={rails.similar} /> : null}
                </>
              ) : undefined}
              // What a visitor can do, as links: the seal, which says "Sign in",
              // and the two buttons the app shows somebody signed out. Without
              // them the page offered nothing to do, and it is the page a search
              // engine sends people to (SM57). For somebody signed in the app
              // takes the page over and draws their own.
              seal={<ScoreSeal state="anon" fandex={null} signInHref={`/profile?return=${encodeURIComponent(path)}`} />}
              personal={(
                <>
                  {/* The app's signed-out pair. ?return= brings the visitor back here once signed in (lib/returnTo.ts). */}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button label="Sign in to rate" variant="secondary" size="md" href={`/profile?return=${encodeURIComponent(path)}`} icon={<Star size={14} color="#EDE7DC" />} style={{ flex: 1 }} />
                    <Button label="Save" variant="secondary" size="md" href={`/profile?return=${encodeURIComponent(path)}`} icon={<Bookmark size={14} color="#EDE7DC" />} />
                  </View>
                </>
              )}
            />
          </Screen>
    </Frame>
  );
}
AppRegistry.registerComponent('Item', () => Page);

// ── Tag, person and studio pages ─────────────────────────────────────────────

export interface FacetPageData {
  kind: FacetKind;
  /** The catalog's key, spoken: "christopher nolan". */
  key: string;
  slug: string;
  label: string;
  roles: string[];
  /** Every title carrying it, most popular first. The page shows the first FACET_CARD_CAP. */
  cards: CardItem[];
}

/**
 * Cards a static facet page shows. The old site's server-rendered facet pages
 * carried 35 to 40 titles; drawing all of them made "Action" a 10 MB page. The
 * numbers above the grid still count every title, and the app, for somebody
 * signed in, shows the whole list.
 */
export const FACET_CARD_CAP = 36;

const backLink = (
  <Pressable {...({ href: '/' } as object)} accessibilityRole="link" accessibilityLabel="Fandex, home" style={backButtonStyle}>
    <ArrowLeft size={16} color="#9A8F80" />
  </Pressable>
);

/** The app's FacetScreen as a visitor sees it, from the pool: the same header and the same cards. */
function FacetPage({ facet }: { facet: FacetPageData }) {
  const crowd = facet.cards.filter((c) => c.communityScore != null).map((c) => c.communityScore as number);
  const tiles = [
    { label: 'titles', value: String(facet.cards.length) },
    { label: 'crowd average', value: crowd.length ? (crowd.reduce((a, b) => a + b, 0) / crowd.length / 10).toFixed(1) : '-' },
  ];
  return (
    <Frame path={`/${facet.kind}/${facet.slug}`}>
      <Screen wide>
        <StaticGrid
          items={facet.cards.slice(0, FACET_CARD_CAP)}
          header={(
            <FacetHeader back={backLink} eyebrow={facetEyebrow(facet.kind, facet.roles)} name={facet.label}
              tiles={tiles} count={`titles · ${facet.cards.length}`} />
          )}
          footer={(
            <View style={{ marginTop: 24 }}>
              {facet.cards.length > FACET_CARD_CAP ? (
                <Text style={[type.bodySm, { marginBottom: 8 }]}>
                  The {FACET_CARD_CAP} most popular of {facet.cards.length}. Sign in to see every one.
                </Text>
              ) : null}
              <LegalLinks />
            </View>
          )}
        />
      </Screen>
    </Frame>
  );
}
AppRegistry.registerComponent('Facet', () => FacetPage);

export function renderFacet(facet: FacetPageData): { body: string; css: string } {
  const { element, getStyleElement } = webRegistry.getApplication('Facet', { initialProps: { facet } });
  return { body: renderToString(element), css: renderToStaticMarkup(getStyleElement()) };
}

/** The old site's metadata for a facet page (src/components/facet/facetSsr.tsx), word for word. */
export function facetHead(facet: FacetPageData): { title: string; description: string; canonical: string } {
  const label = facet.label;
  const description =
    facet.kind === 'person' ? `Every movie and show ${label} worked on, with ratings and where to watch.`
    : facet.kind === 'studio' ? `Movies, shows and games from ${label}, ranked by rating.`
    : facet.kind === 'franchise' ? `Every ${label} movie, show, game and book in one place, ranked by rating.`
    : `The best ${label} movies, shows, games and books, ranked by rating.`;
  return { title: label, description, canonical: `${SITE}/${facet.kind}/${facet.slug}` };
}

/** A pool title as the delta sends it: its vector and its stored facets. */
export interface PoolTitle { vector: ItemVector; facets: ScoreFacet[] }

const cardOf = (v: ItemVector): CardItem => ({
  key: v.id, id: v.id, type: v.type, title: v.title, slug: v.slug, releaseDate: v.releaseDate,
  posterUrl: v.posterUrl, communityScore: v.communityScore, communityVotes: v.communityVotes,
});
const PAGE_KIND: Record<string, FacetKind> = { tag: 'tag', person: 'person', company: 'studio', ip: 'franchise' };
/** An address the build may write a file for. A tag key can keep punctuation; those stay app-only. */
const SAFE_SLUG = /^[a-z0-9][a-z0-9-]{0,120}$/;

/**
 * Every tag, person and studio carried by at least `min` pool titles, grouped
 * the way the app's FacetScreen matches them: the stored key, spoken, with a
 * company shown as a studio. Fewer than three titles is the old site's thin
 * page, which it marked noindex; here it gets no static page at all and its
 * address loads the app, as it did before.
 */
export function facetPages(pool: PoolTitle[], min = 3, taxonomyJson?: TaxonomyJson): FacetPageData[] {
  // `ids`: each title carrying the facet, with the roles it files the person or studio under.
  const groups = new Map<string, { kind: FacetKind; key: string; label: string; roles: Map<string, number>; ids: Map<string, string[]> }>();
  // A franchise page is the franchise after the taxonomy: bundles folded, hand-made
  // attaches in, detaches out, the chosen name shown. The same facets the app's
  // FacetScreen and the score read (lib/fandexScore.ts, resolveFacets).
  const tax = taxonomyJson ? prepareTaxonomy(taxonomyJson) : null;
  for (const { vector, facets: raw } of pool) {
    const facets = tax ? resolveFacets(raw, vector.id, tax) : raw;
    for (const f of facets) {
      const kind = PAGE_KIND[f.kind];
      if (!kind || !f.key) continue;
      if (kind === 'franchise' && !tax) continue;
      const key = spokenKey(f.key);
      const id = `${kind}:${key}`;
      let g = groups.get(id);
      if (!g) groups.set(id, g = { kind, key, label: kind === 'franchise' ? ipDisplayLabel(f.label || key) : f.label || key, roles: new Map(), ids: new Map() });
      const held = g.ids.get(vector.id) ?? [];
      g.ids.set(vector.id, held);
      const role = (f as { role?: string }).role;
      if (role) {
        held.push(role);
        g.roles.set(role, (g.roles.get(role) ?? 0) + 1);
      }
    }
  }
  const byId = new Map(pool.map((p) => [p.vector.id, p.vector]));
  const out: FacetPageData[] = [];
  for (const g of groups.values()) {
    if (g.ids.size < min) continue;
    const slug = keyToSlug(g.key);
    if (!SAFE_SLUG.test(slug)) continue;
    // The app's FacetScreen writes the same credit under each name.
    const cards = [...g.ids].map(([i, roles]) => ({ v: byId.get(i)!, roles })).filter(({ v }) => v.slug)
      .map(({ v, roles }) => ({ ...cardOf(v), role: creditLine(v.type, roles) }));
    if (cards.length < min) continue;
    out.push({
      kind: g.kind, key: g.key, slug, label: g.label,
      roles: [...g.roles.entries()].sort((a, b) => b[1] - a[1]).map(([r]) => r),
      cards: byPopularity(cards, (c) => ({ type: c.type, score: c.communityScore, votes: c.communityVotes ?? 0 }), true),
    });
  }
  return out;
}

/** For the item page's breadcrumb: given a title's facets, its first tag that has a static page. */
export function tagCrumbs(pages: FacetPageData[]): (facets: ScoreFacet[]) => { name: string; url: string } | null {
  const bySlug = new Map(pages.filter((p) => p.kind === 'tag').map((p) => [p.slug, p]));
  return (facets) => {
    for (const f of facets) {
      if (f.kind !== 'tag' || !f.key) continue;
      const page = bySlug.get(keyToSlug(spokenKey(f.key)));
      if (page) return { name: page.label, url: `${SITE}/tag/${page.slug}` };
    }
    return null;
  };
}

// ── Calendar months ──────────────────────────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const dayOf = (date: string | null) => (date ? `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3)}` : 'TBA');

export interface CalendarPageData { month: string; months: string[]; cards: CardItem[] }

/**
 * The old site's /calendar/{month} (src/app/calendar/[month]/page.tsx): the
 * month's biggest releases across games, movies and shows, ranked by the
 * attention each gets, with the other months as links. Same words, the app's
 * cards. A release the catalog holds links to its page; one it does not opens
 * through /open, which a crawler is kept out of.
 */
function CalendarMonthPage({ page }: { page: CalendarPageData }) {
  const label = monthName(page.month);
  return (
    <Frame path={`/calendar/${page.month}`}>
      <Screen wide>
        <StaticGrid
          items={page.cards}
          dateOf={(c) => dayOf(c.releaseDate)}
          header={(
            <View style={{ paddingBottom: 16 }}>
              <Text accessibilityRole="header" style={[type.serifXl, { marginTop: 6 }]}>Releases in {label}</Text>
              <Text style={[type.bodySm, { marginTop: 8 }]}>
                {page.cards.length
                  ? `The ${page.cards.length} biggest game, movie and show releases this month, ranked by how much attention each is getting. `
                  : `No releases are confirmed for ${label} yet. The providers usually fill a month in about eight weeks ahead of it. `}
                Open the calendar to filter by type or track what you are waiting for.
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
                {page.months.map((m) => (
                  <Pressable
                    key={m} {...({ href: `/calendar/${m}` } as object)} accessibilityRole="link"
                    style={[styles.monthChip, m === page.month && styles.monthChipOn]}>
                    <Text style={[type.label, { color: m === page.month ? '#EDE7DC' : '#9A8F80' }]}>{monthName(m)}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          footer={<View style={{ marginTop: 24 }}><LegalLinks /></View>}
        />
      </Screen>
    </Frame>
  );
}
AppRegistry.registerComponent('CalendarMonth', () => CalendarMonthPage);

export function renderCalendarMonth(page: CalendarPageData): { body: string; css: string } {
  const { element, getStyleElement } = webRegistry.getApplication('CalendarMonth', { initialProps: { page } });
  return { body: renderToString(element), css: renderToStaticMarkup(getStyleElement()) };
}

/** The old site's words and its ItemList, the honest shape for a ranked list of releases. */
export function calendarHead(page: CalendarPageData): { title: string; description: string; canonical: string; jsonLd: string } {
  const label = monthName(page.month);
  const canonical = `${SITE}/calendar/${page.month}`;
  return {
    title: `Game, movie and TV releases in ${label}`,
    description: `Everything coming out in ${label} across games, movies, shows and books, ranked by how much attention each release is getting. Free to browse on Fandex.`,
    canonical,
    jsonLd: jsonLdScript([{
      '@context': 'https://schema.org', '@type': 'ItemList', name: `Releases in ${label}`,
      itemListOrder: 'https://schema.org/ItemListOrderDescending', numberOfItems: page.cards.length,
      itemListElement: page.cards.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.title, ...(c.slug ? { url: `${SITE}/${c.type}/${c.slug}` } : {}) })),
    }]),
  };
}

const styles = StyleSheet.create({
  monthChip: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(237,231,220,0.09)' },
  monthChipOn: { borderColor: 'rgba(237,231,220,0.18)', backgroundColor: '#0B0A09' },
});

// ── The launch pages: /app, /press, /whats-new, /delete-account ──────────────

/** The switch and the Play address, for build.mjs: one constant each, in lib/launch.ts. */
export { LAUNCHED, PLAY_STORE_URL, LAUNCH_PAGES, hasPlayStore, MESSAGE_TASTE, MESSAGE_CALENDAR, MESSAGE_NUMBERS };

export type LaunchPageKind = 'app' | 'press' | 'whats-new' | 'delete-account';

export interface LaunchPageHead { title: string; description: string }

/** Each page's <title> and description, in the same plain words as the page. */
export const LAUNCH_HEAD: Record<LaunchPageKind, LaunchPageHead> = {
  app: { title: 'What Fandex is', description: `${MESSAGE_TASTE} ${MESSAGE_CALENDAR} ${MESSAGE_NUMBERS} Fandex keeps your films, shows, games and books in one list.` },
  press: { title: 'Press', description: 'Facts about Fandex, its icon to download, and a contact for the press.' },
  'whats-new': { title: "What's new", description: 'What changed in the Fandex app, newest first.' },
  'delete-account': { title: 'Delete your account', description: 'How to delete your Fandex account, and what is deleted and what is kept.' },
};

function LaunchPage({ kind, screenshots }: { kind: LaunchPageKind; screenshots: string[] }) {
  return (
    <Frame path={`/${kind}`}>
      <Screen>
        {kind === 'app' ? <AppPage />
          : kind === 'press' ? <PressPage screenshots={screenshots} />
          : kind === 'whats-new' ? <WhatsNewPage />
          : <DeleteAccountPage />}
      </Screen>
    </Frame>
  );
}
AppRegistry.registerComponent('Launch', () => LaunchPage);

export function renderLaunchPage(kind: LaunchPageKind, screenshots: string[] = []): { body: string; css: string } {
  const { element, getStyleElement } = webRegistry.getApplication('Launch', { initialProps: { kind, screenshots } });
  return { body: renderToString(element), css: renderToStaticMarkup(getStyleElement()) };
}

// ── Popular people ───────────────────────────────────────────────────────────

/** The old site's role weights (src/lib/discovery.ts, ROLE_WEIGHT). A book's author is its `creator`. */
const PERSON_ROLE_WEIGHT: Record<string, number> = { director: 1.3, creator: 1.3, writer: 1.0, cast: 0.6 };
/** The old site's index threshold: a person on fewer titles has no static page to link to. */
const PEOPLE_MIN_TITLES = 3;
/**
 * Ranked this deep; the app rotates a shorter rail out of it. Was 60, which
 * with a rail of 20 and a day-seeded draw showed much the same faces every day
 * (Nils, 2026-10-18); the app now deals disjoint hands out of the pool every
 * six hours (`rotateRailFresh`), and 150 is room for a day's four hands.
 */
const PEOPLE_POOL = 150;
/**
 * One medium's own pool, for a Home that shows only some media (the type
 * filter; Nils, 2026-12-13). Four hands of twenty.
 */
const PEOPLE_TYPE_POOL = 80;
/**
 * Two titles in the medium are enough for its own pool (Nils, 2026-12-13). At
 * three, the first build wrote 17 book authors and 59 game people, counting
 * only titles with a page: fewer authors than the rail holds, so Books showed
 * the same faces every time. Such a person may have no static page; the link
 * then opens the app's own person page.
 */
const PEOPLE_TYPE_MIN_TITLES = 2;

export interface PopularPersonOut {
  key: string; name: string; href: string; portraitUrl: string | null; titleCount: number; topRole: string; score: number;
  /** The medium most of their titles are: a book's `creator` is shown as its author. */
  topType: string;
}

/**
 * Home's "Popular people", as the old site ranked it (src/lib/popularPeople.ts):
 * the sum over pool titles of the role's weight times a gentle recency factor,
 * three titles or more. Since 2026-10-18 each title also counts by how many
 * people rated it (the log of its vote count), so somebody on a few titles
 * everybody knows outranks somebody on many nobody has heard of: "actually
 * popular people" (Nils), without asking TMDB for a popularity per face. Book
 * authors are in it by the same sum (their role is `creator`); their portraits
 * are Open Library's, fetched by the build (build.mjs, `authorPortraits`).
 * The screen portraits come from the titles' cast lists, which the build
 * already holds, so neither the build nor the app asks TMDB per face.
 */
export function popularPeople(pool: PoolTitle[], details: Iterable<ItemDetail>, now = new Date(), limit = PEOPLE_POOL, minTitles = PEOPLE_MIN_TITLES): PopularPersonOut[] {
  const thisYear = now.getUTCFullYear();
  const recency = (date: string | null) => {
    const age = thisYear - Number(date?.slice(0, 4));
    if (!Number.isFinite(age)) return 1;
    return age <= 1 ? 1.6 : age <= 3 ? 1.35 : age <= 8 ? 1.15 : age <= 20 ? 1 : 0.85;
  };
  // A title's reach, 0.3 for one nobody rated to about 1.5 for one with a hundred thousand votes.
  const reach = (votes: number | null | undefined) => 0.3 + 0.25 * Math.log10(1 + Math.max(0, votes ?? 0));
  const acc = new Map<string, { name: string; score: number; items: Set<string>; roles: Map<string, number>; types: Map<string, number> }>();
  for (const { vector, facets } of pool) {
    const boost = recency(vector.releaseDate) * reach(vector.communityVotes);
    for (const f of facets as (ScoreFacet & { role?: string; prominence?: number })[]) {
      if (f.kind !== 'person' || !f.role || !f.key) continue;
      const weight = (PERSON_ROLE_WEIGHT[f.role] ?? 1) * (f.prominence ?? 1);
      const cur = acc.get(f.key) ?? { name: f.label || f.key, score: 0, items: new Set<string>(), roles: new Map<string, number>(), types: new Map<string, number>() };
      cur.score += weight * boost;
      cur.items.add(vector.id);
      cur.roles.set(f.role, (cur.roles.get(f.role) ?? 0) + weight);
      cur.types.set(vector.type, (cur.types.get(vector.type) ?? 0) + 1);
      if (f.label && f.label.length > cur.name.length) cur.name = f.label;
      acc.set(f.key, cur);
    }
  }
  const portraits = new Map<string, string>();
  for (const item of details) {
    for (const c of item.merged.cast ?? []) {
      if (c.profileUrl && !portraits.has(personKey(c.name))) portraits.set(personKey(c.name), c.profileUrl);
    }
  }
  const out: PopularPersonOut[] = [];
  for (const [key, a] of acc) {
    if (a.items.size < minTitles) continue;
    const slug = keyToSlug(key);
    if (!SAFE_SLUG.test(slug)) continue;
    const topRole = [...a.roles.entries()].sort((x, y) => y[1] - x[1])[0][0];
    const topType = [...a.types.entries()].sort((x, y) => y[1] - x[1])[0][0];
    out.push({ key, name: a.name, href: `/person/${slug}`, portraitUrl: portraits.get(key) ?? null, titleCount: a.items.size, topRole, topType, score: a.score });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}

/**
 * The same ranking once per medium, over that medium's titles alone: a game's
 * directors and writers, a book's authors, a show's creators and cast. Two
 * titles or more IN that medium, and the count on the card is that medium's.
 * Written to /catalog/people-by-type.json; the app deals the rail out of these
 * when the type filter leaves some media out (lib/popularPeople.ts). A medium
 * with no credited people (board games) has no entry.
 */
export function popularPeopleByType(pool: PoolTitle[], details: Iterable<ItemDetail>, now = new Date()): Record<string, PopularPersonOut[]> {
  const held = [...details];
  const byType = new Map<string, PoolTitle[]>();
  for (const p of pool) byType.set(p.vector.type, [...(byType.get(p.vector.type) ?? []), p]);
  const out: Record<string, PopularPersonOut[]> = {};
  for (const [type, titles] of byType) {
    const ranked = popularPeople(titles, held, now, PEOPLE_TYPE_POOL, PEOPLE_TYPE_MIN_TITLES);
    if (ranked.length) out[type] = ranked;
  }
  return out;
}

/** Both rails for every pool title, picked as the app picks them (lib/related.ts). Build once, ask per title. */
export function relatedPicker(pool: PoolTitle[], taxonomyJson: TaxonomyJson): (id: string, rawFacets: ScoreFacet[]) => StaticRails {
  const tax = prepareTaxonomy(taxonomyJson);
  const index = indexFacets(pool.map((p) => ({ id: p.vector.id, type: p.vector.type, votes: p.vector.communityVotes ?? 0, addon: !!p.vector.addon, facets: p.facets })), tax);
  const vectors = new Map(pool.map((p) => [p.vector.id, p.vector]));
  return (id, rawFacets) => {
    const picked = pickRelated({ id, facets: resolveFacets(rawFacets, id, tax), rawFacets, index, vectors, tax });
    const cards = (ids: string[]) => ids.map((i) => vectors.get(i)).filter((v): v is ItemVector => !!v && !!v.slug).map(cardOf);
    return {
      series: picked.series ? { label: picked.series.label, items: cards(picked.series.ids) } : null,
      franchise: picked.franchise ? { label: picked.franchise.label, items: cards(picked.franchise.ids) } : null,
      similar: cards(picked.similar),
    };
  };
}

// ── The home page, for a visitor ─────────────────────────────────────────────

export interface HomePageData {
  trending: CardItem[];
  upcoming: CardItem[];
  people: PopularPerson[];
  /** The Play listing, when there is one: the "Fandex for Android" card, shown in an Android browser only. */
  playStoreUrl: string | null;
}

/** The country the home page's dates are for. The calendar month pages use the same (build.mjs). */
export const HOME_REGION = 'US';

/**
 * Home's rails as the app builds them for somebody signed out, asked once by the
 * build instead of by every visitor (lib/homeFeed.ts, the same function). The
 * people rail is this six hours' hand out of the pool the build ranked.
 */
export async function homePageData(people: PopularPersonOut[], playStoreUrl: string | null): Promise<HomePageData> {
  const feed = await loadHomeFeed(HOME_REGION);
  const plain = (c: CardItem & { genres?: string[] }): CardItem => { const { genres: _g, ...card } = c; return card; };
  return {
    trending: feed.trending.map(plain),
    upcoming: upcomingRail(feed.candidates).map(plain),
    people: rotateRailFresh(people, PEOPLE_RAIL_SIZE, (epoch) => seedFor('people', epoch), rotationSlot(), PEOPLE_ROTATION),
    playStoreUrl,
  };
}

/**
 * The app's Home as a visitor sees it (src/app/(tabs)/index.tsx, signed out):
 * the guest card, "Popular right now", "Upcoming" and "Popular people". Every
 * control is a link, so a click opens the app on the page it names. The type
 * filter is left out: it is a setting kept on the device, and a static page
 * cannot hold it.
 */
function HomePage({ data }: { data: HomePageData }) {
  return (
    <Frame path="/">
      <Screen wide>
        {/* SubBar's Search button, which the app shows on a phone only. */}
        <View {...({ dataSet: { nav: 'bottom' } } as object)} style={homeStyles.bar}>
          <Pressable {...({ href: '/discover' } as object)} accessibilityRole="link" accessibilityLabel="Search titles" style={homeStyles.circle}>
            <Search size={16} color={color.textSecondary} />
          </Pressable>
        </View>
        <ScrollView>
          <View {...({ dataSet: { home: 'main' } } as object)} style={homeStyles.main}>
          <Text accessibilityRole="header" {...({ 'aria-level': 1 } as object)} style={homeStyles.hidden}>Fandex: your index of every game, movie, show &amp; book</Text>
          <Panel style={homeStyles.guest}>
            <Eyebrow>Guest mode</Eyebrow>
            <Text style={[type.serifLg, { marginTop: 6, marginBottom: 12 }]}>Sign in to unlock your Fandex Score</Text>
            <View style={homeStyles.guestActions}>
              <Button label="Sign in" variant="primary" pill href="/profile" />
              <Text {...({ href: '/discover' } as object)} accessibilityRole="link" style={[type.label, { color: color.textSecondary }]}>
                Browse without an account →
              </Text>
            </View>
          </Panel>
          {data.playStoreUrl ? (
            <View {...({ dataSet: { getapp: '' } } as object)}>
              <Panel style={homeStyles.guest}>
                <Eyebrow>Fandex for Android</Eyebrow>
                <Text style={[type.body, { marginTop: 6, marginBottom: 12 }]}>Reminders on release day, and it works offline.</Text>
                <View style={homeStyles.guestActions}>
                  <Button label="Get it on Google Play" variant="primary" pill href={data.playStoreUrl} />
                </View>
              </Panel>
            </View>
          ) : null}
          {data.trending.length ? <StaticRail title="Popular right now" items={data.trending} seeAllHref="/discover" /> : null}
          {data.upcoming.length ? <StaticRail title="Upcoming" items={data.upcoming} seeAllHref="/calendar" /> : null}
          {data.people.length ? (
            <RailFrame title="Popular people" action={<StaticSeeAll href="/discover" />}>
              {data.people.map((p) => <StaticPersonCard key={p.key} person={p} />)}
            </RailFrame>
          ) : null}
          <LegalLinks />
          </View>
        </ScrollView>
      </Screen>
    </Frame>
  );
}
AppRegistry.registerComponent('Home', () => HomePage);

export function renderHome(data: HomePageData): { body: string; css: string } {
  const { element, getStyleElement } = webRegistry.getApplication('Home', { initialProps: { data } });
  return { body: renderToString(element), css: renderToStaticMarkup(getStyleElement()) };
}

const homeStyles = StyleSheet.create({
  // Home's own (src/app/(tabs)/index.tsx), at a phone's padding; the wide one is HOME_CSS in build.mjs.
  main: { width: '100%', maxWidth: 1024, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 16, gap: 24 },
  guest: { paddingHorizontal: 16, paddingVertical: 16 },
  guestActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  // SubBar's bar and circle (components/SubBar.tsx).
  bar: { backgroundColor: color.surface, borderBottomWidth: 1, borderBottomColor: color.border, paddingHorizontal: 24, paddingVertical: 12, flexDirection: 'row', justifyContent: 'flex-end' },
  circle: { width: 40, height: 40, borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong, alignItems: 'center', justifyContent: 'center' },
  // The page's one heading for a search engine and a screen reader; the app's Home has none on screen.
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});

// `getApplication` is react-native-web's server-rendering entry. React Native's
// own types, which are the ones this package compiles against, do not have it.
const webRegistry = AppRegistry as unknown as {
  getApplication(key: string, params: { initialProps: object }): { element: ReactElement; getStyleElement(): ReactElement };
};

let prepared: { json: TaxonomyJson; taxonomy: Taxonomy } | null = null;

export function renderItem(item: ItemDetail, taxonomyJson: TaxonomyJson | null, rails: StaticRails | null = null): { body: string; css: string } {
  // The taxonomy is the same object for every page of a build. Prepare it once.
  if (taxonomyJson && prepared?.json !== taxonomyJson) prepared = { json: taxonomyJson, taxonomy: prepareTaxonomy(taxonomyJson) };
  const taxonomy = taxonomyJson ? prepared!.taxonomy : null;
  const { element, getStyleElement } = webRegistry.getApplication('Item', { initialProps: { item, taxonomy, rails } });
  return { body: renderToString(element), css: renderToStaticMarkup(getStyleElement()) };
}

export interface ItemHead {
  title: string;
  description: string;
  canonical: string;
  image: string | null;
  /** Ready for a <script type="application/ld+json">: already escaped. */
  jsonLd: string;
}

/** The old site's metadata for an item page (src/app/[type]/[slug]/page.tsx), word for word. */
export function itemHead(item: ItemDetail, tagCrumb: { name: string; url: string } | null = null): ItemHead {
  const m = item.merged;
  const canonical = `${SITE}/${item.type}/${item.slug}`;
  const year = m.releaseDate ? m.releaseDate.slice(0, 4) : null;
  const image = m.posterUrl ?? m.backdropUrl ?? null;
  // No aggregateRating, on purpose: see the note in src/lib/jsonLd.ts.
  const entity = buildEntityJsonLd({ ...m, type: item.type } as never, canonical);
  // The old site's three steps: the middle one is the title's first tag. Only
  // when that tag has a static page, because a crumb must lead somewhere.
  const steps = [{ name: 'Fandex', item: `${SITE}/` }, ...(tagCrumb ? [{ name: tagCrumb.name, item: tagCrumb.url }] : []), { name: m.title, item: canonical }];
  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((s, i) => ({ '@type': 'ListItem', position: i + 1, ...s })),
  };
  return {
    title: year ? `${m.title} (${year})` : m.title,
    // Cut at a word, not mid-word, and with the Markdown out (2026-10-23).
    description: m.description ? cutAtWord(plainDescription(m.description), 200) : `${m.title}. Release date, ratings and details, on Fandex.`,
    canonical,
    image,
    jsonLd: jsonLdScript([entity, breadcrumb]),
  };
}

export function legalDocuments() {
  return everyLegalRoute().map(({ locale, doc }) => ({ locale, doc, content: getLegalDocument(locale, doc) }));
}
