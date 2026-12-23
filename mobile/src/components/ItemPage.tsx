// One title, as everybody sees it. The old site's item page (src/components/
// item/ItemView.tsx and its sections), in its mobile anatomy: a full-bleed 3:4
// hero that is also the image gallery, with the ratings row over the title
// (every rating a circle, your Fandex seal at the right end), the synopsis, the
// facts, then trailer, cast, where to watch, tags and links.
//
// Nothing here knows who is looking. The app's item screen passes its personal
// blocks (your state, the rating row) in as `personal`, and your seal and your
// rating as `seal` and `yourRating`; the
// website renders this same component to HTML for a visitor or a crawler and
// passes nothing. That is the plan's one-component rule (docs/app-plan.md, "The
// website"), so this file must stay free of anything only a device has: no
// database, no session, no router.
//
// The two related rails are worked out on a device from its catalog copy and
// come in as `related`, like `personal`. A static page has none.

import { ArrowLeft, ArrowRight, Globe, Plus, Share2 } from 'lucide-react-native';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { buyLinks } from '@/lib/buyLinks';
import { companyKey, ipDisplayLabel, ipKey, personKey } from '@/lib/facets';
import { keyToSlug } from '@/lib/facetUrl';
import { plainDescription } from '@/lib/plainText';
import { platformLabel } from '@/lib/platformKeys';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { BrandGlyph, hasBrandMark } from '~/components/BrandGlyph';
import { ExtLink } from '~/components/ExtLink';
import { part, useItemPageCss } from '~/components/itemLayout';
import { Img } from '~/components/Img';
import { LuggageTag } from '~/components/LuggageTag';
import { MoodTicket } from '~/components/MoodTicket';
import { TypeIcon } from '~/components/Logo';
import { Trailer } from '~/components/Trailer';
import { T } from '~/components/ui';
import type { CommunityRating, ItemDetail } from '~/lib/api';
import { compactCount, longDate, todayIso } from '~/lib/dates';
import type { Taxonomy } from '~/lib/fandexScore';
import { ITEM_SCROLL_ID } from '~/lib/prerender';
import { nameTag, tagGroups } from '~/lib/itemTags';
import type { MyVotes } from '~/lib/tagVoting';
import { color, font, radius, space, TYPE_LABEL } from '~/theme';
import { t, tn } from '~/lib/i18n';

/** The page gutter. The handoff's 20 px, wider than a list screen's 16. */
const GUTTER = space.xl;
/** Past this many characters a description is cut with "Read more": about six lines on a phone. */
const DESCRIPTION_CLAMP_CHARS = 360;

export const SOURCE_LABEL: Record<string, string> = {
  trakt: 'Trakt', tmdb: 'TMDB', igdb: 'IGDB', steam: 'Steam', rawg: 'RAWG', letterboxd: 'Letterboxd',
  openlibrary: 'Open Library', hardcover: 'Hardcover', bgg: 'BoardGameGeek', local: 'Fandex',
};

/** "2-4 players", "1 player", "up to 5 players". */
export function playersLabel(p: { min: number | null; max: number | null } | null | undefined): string | null {
  if (!p || (p.min == null && p.max == null)) return null;
  const { min, max } = p;
  const range = min != null && max != null && min !== max ? `${min}-${max}` : min ?? max;
  const many = (max ?? min ?? 0) !== 1;
  return min == null
    ? (many ? t('up to {max} players', { max: String(max) }) : t('up to {max} player', { max: String(max) }))
    : (many ? t('{range} players', { range: String(range) }) : t('{range} player', { range: String(range) }));
}

function runtime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function money(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(0)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n}`;
}

function offerLabel(offerType: string | null | undefined): string | null {
  switch (offerType) {
    case 'flatrate': return t('Stream · included');
    case 'free': return t('Stream · free');
    case 'ads': return t('Stream · free with ads');
    case 'rent': return t('Rent');
    case 'buy': return t('Buy');
    default: return null;
  }
}

// ── The hero ─────────────────────────────────────────────────────────────────

/** The bottom scrim: three stops, so the title reads over any artwork. */
function Scrim() {
  return (
    <Svg style={styles.scrim} viewBox="0 0 1 1" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="heroScrim" x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0.06" stopColor={color.surface} stopOpacity="0.98" />
          <Stop offset="0.44" stopColor={color.surface} stopOpacity="0.55" />
          <Stop offset="1" stopColor={color.surface} stopOpacity="0" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="1" height="1" fill="url(#heroScrim)" />
    </Svg>
  );
}

function Hero({ images, title, head, topInset, onBack, backHref, onShare, onHeight }: {
  images: string[];
  title: string;
  /** The title's head over the picture (`TitleBlock`), given the image dots to keep over the media type. */
  head: (dots: ReactNode) => ReactNode;
  topInset: number;
  onBack?: () => void;
  backHref?: string;
  onShare?: () => void;
  /** How tall the hero came out, so the page knows when it has scrolled away. */
  onHeight?: (height: number) => void;
}) {
  // The pager needs the hero's size in pixels, which exists only after layout.
  // Until then (and on a server, always) the first image stands alone, so the
  // page's main picture is in the first paint and in the HTML.
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [active, setActive] = useState(0);
  const [failed, setFailed] = useState<ReadonlySet<number>>(new Set());
  const pager = useRef<ScrollView>(null);
  const paged = images.length > 1 && box.w > 0;
  // The site's desktop gallery (MediaGallery.tsx): arrows over the artwork while
  // the pointer is on it, and a strip of thumbnails under it. Only in a browser
  // window wide enough for the two columns, and only once the pager exists, so
  // a phone never downloads sixteen thumbnails it will not show and a static
  // page never carries a control with no script behind it.
  const { width: windowWidth } = useWindowDimensions();
  const gallery = paged && Platform.OS === 'web' && windowWidth >= 1024;
  const [hovered, setHovered] = useState(false);
  const show = (i: number) => pager.current?.scrollTo({ x: ((i + images.length) % images.length) * box.w, animated: true });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // Rounded, so the dot flips half way through a swipe and feels attached to the finger.
    const i = Math.round(e.nativeEvent.contentOffset.x / box.w);
    setActive((prev) => (prev === i ? prev : Math.max(0, Math.min(i, images.length - 1))));
  };
  const slide = (uri: string, i: number) =>
    failed.has(i) ? null : (
      <Img
        uri={uri}
        width={540}
        alt={i === 0 ? title : ''}
        priority={i === 0}
        style={styles.fill}
        // Tracked by index, not filtered out, so the dots do not renumber mid-swipe.
        onError={() => setFailed((s) => new Set(s).add(i))}
      />
    );

  return (
    // The artwork's column on a wide window: the picture and its thumbnails stay in view together (itemLayout.ts).
    <View {...part('art')} onPointerEnter={gallery ? () => setHovered(true) : undefined} onPointerLeave={gallery ? () => setHovered(false) : undefined}>
    <View
      {...part('hero')}
      style={styles.hero}
      onLayout={(e) => {
        setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
        onHeight?.(e.nativeEvent.layout.height);
      }}>
      {!images.length ? null : paged ? (
        <ScrollView
          ref={pager}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={32}
          style={styles.fill}
          accessibilityLabel={t('{title}, images', { title })}>
          {images.map((uri, i) => (
            <View key={`${uri}-${i}`} style={{ width: box.w, height: box.h }} accessibilityLabel={t('Image {n} of {total}', { n: i + 1, total: images.length })}>
              {/* On a device only the slide on screen and its two neighbours hold a picture. A
                  screenshot decodes at 1920 by 1080, 8 MB and again as a texture, and a game with
                  ten of them took the app from 650 to 950 MB (RV31, 2026-10-23). */}
              {Platform.OS === 'web' || Math.abs(i - active) <= 1 ? slide(uri, i) : null}
            </View>
          ))}
        </ScrollView>
      ) : (
        slide(images[0], 0)
      )}

      <View {...part('hero-scrim')} style={styles.scrimWrap}><Scrim /></View>

      {onBack || backHref || onShare ? (
        <View style={[styles.heroButtons, { top: space.md + topInset }]}>
          {onBack ? (
            <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('Back')} hitSlop={8} style={styles.circle}>
              <ArrowLeft size={20} color={color.textPrimary} />
            </Pressable>
          ) : backHref ? (
            // The same button as a link, for a page with no script behind it.
            // react-native-web renders a view with an `href` as an <a>.
            <Pressable {...({ href: backHref } as object)} accessibilityRole="link" accessibilityLabel={t('Fandex, home')} style={styles.circle}>
              <ArrowLeft size={20} color={color.textPrimary} />
            </Pressable>
          ) : <View />}
          {onShare ? (
            <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={t('Share this title')} hitSlop={8} style={styles.circle}>
              <Share2 size={16} color={color.textPrimary} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Everything over the artwork lets a swipe through, except the dots themselves. */}
      <View {...part('hero-text')} style={styles.heroText}>
        {/* On a wide window the title sits beside the artwork, not on it (itemLayout.ts). */}
        <View {...part('hero-title')} style={{ pointerEvents: 'box-none' }}>
          {head(paged ? (
          <View style={styles.dots}>
            {images.map((_, i) => (
              <Pressable
                key={i}
                onPress={() => pager.current?.scrollTo({ x: i * box.w, animated: true })}
                accessibilityRole="button"
                accessibilityLabel={t('Show image {n} of {total}', { n: i + 1, total: images.length })}
                hitSlop={{ top: 16, bottom: 16, left: 3, right: 3 }}
                style={[styles.dot, i === active && styles.dotOn]}
              />
            ))}
          </View>
          ) : null)}
        </View>
      </View>

      {gallery && hovered ? (
        <>
          <Pressable onPress={() => show(active - 1)} accessibilityRole="button" accessibilityLabel={t('Previous image')} style={[styles.arrow, { left: 8 }]}>
            <ArrowLeft size={16} color="#fff" />
          </Pressable>
          <Pressable onPress={() => show(active + 1)} accessibilityRole="button" accessibilityLabel={t('Next image')} style={[styles.arrow, { right: 8 }]}>
            <ArrowRight size={16} color="#fff" />
          </Pressable>
        </>
      ) : null}
    </View>

    {gallery ? (
      <View style={styles.thumbs}>
        {images.map((uri, i) => (failed.has(i) ? null : (
          <Pressable
            key={`${uri}-${i}`} onPress={() => show(i)} accessibilityRole="button" accessibilityLabel={t('Show image {n}', { n: i + 1 })}
            accessibilityState={{ selected: i === active }} style={[styles.thumb, i === active && { borderColor: color.accent }]}>
            <Img uri={uri} width={64} alt="" style={styles.fill} />
          </Pressable>
        )))}
      </View>
    ) : null}
    </View>
  );
}

// ── Small parts ──────────────────────────────────────────────────────────────

function SectionHeading({ children }: { children: string }) {
  return <T variant="eyebrow" style={styles.sectionHeading}>{children}</T>;
}

/**
 * How a link to a tag, person or studio page is followed. The app's screen gives
 * a function that navigates in place. A static page gives nothing, and the link
 * is then a plain anchor: this file knows no router.
 */
const FacetNav = createContext<((href: string) => void) | undefined>(undefined);

/** A link to a tag, a person or a studio. A real anchor in a browser. */
function FacetLink({ href, label, style, children }: { href: string; label?: string; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const open = useContext(FacetNav);
  // react-native-web renders a pressable with an `href` as an <a>.
  const anchor = Platform.OS === 'web' ? ({ href } as object) : null;
  return (
    <Pressable
      {...anchor}
      onPress={open ? (e?: GestureResponderEvent) => {
        (e as unknown as { preventDefault?: () => void } | undefined)?.preventDefault?.();
        open(href);
      } : undefined}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>
      {children}
    </Pressable>
  );
}

/** One row of the facts table. `linkTo` makes each name in the value a link to its own page. */
function Fact({ label, value, linkTo }: { label: string; value: string | null | undefined; linkTo?: 'person' | 'studio' | 'franchise' }) {
  if (!value) return null;
  // A franchise's name can hold a comma ("Pirates of the Caribbean, Wonders"): it is one link.
  const names = linkTo === 'franchise' ? [value] : linkTo ? value.split(', ').filter(Boolean) : [];
  return (
    <View style={styles.fact}>
      <T variant="caption">{label}</T>
      {linkTo ? (
        <View style={styles.factLinks}>
          {names.map((name) => {
            const key = linkTo === 'person' ? personKey(name) : linkTo === 'franchise' ? ipKey(name) : companyKey(name);
            // A franchise takes the tag's colour: the palette is four colours, on purpose.
            const tint = linkTo === 'person' ? color.facet.person : linkTo === 'franchise' ? color.facet.tag : color.facet.company;
            // A chip, so it reads as something to tap (Nils, Miro board, 2026-11-05: coloured text alone "does not read like a link").
            return key ? (
              <FacetLink key={name} href={`/${linkTo}/${keyToSlug(key)}`}>
                <View style={[styles.factChip, { backgroundColor: `${tint}21`, borderColor: `${tint}55` }]}>
                  <T variant="body" style={[styles.factChipText, { color: tint }]}>{name}</T>
                </View>
              </FacetLink>
            ) : <T key={name} variant="body" style={styles.factValue}>{name}</T>;
          })}
        </View>
      ) : <T variant="body" style={styles.factValue}>{value}</T>}
    </View>
  );
}


/**
 * The age ratings with the viewer's own first. TMDB's certifications are the
 * German FSK and the US rating (normalize.ts), stored in that order, so an
 * American read "FSK 12 · PG-13" (2026-10-23).
 */
export function ratedInOrder(certs: string[], region: string | null | undefined): string[] {
  const german = (c: string) => c.startsWith('FSK ');
  const mine = region === 'DE' || region === 'AT' ? german : (c: string) => !german(c);
  return [...certs.filter(mine), ...certs.filter((c) => !mine(c))];
}

/** A rating's number for its circle: "8.4", "84%", "3.9" (its "/5" is drawn smaller). */
function circleText(r: CommunityRating): string {
  if (r.outOf === 100) return `${Math.round(r.score)}${r.source === 'rt' || r.source === 'steam' ? '%' : ''}`;
  return r.score % 1 === 0 ? String(r.score) : r.score.toFixed(1);
}

/** A provider with no logo is named in its circle, in a word that fits 50 px. */
const CIRCLE_LABEL: Record<string, string> = {
  metacritic: 'META', 'igdb-critics': 'CRITICS', letterboxd: 'LBXD', openlibrary: 'OPEN LIB', hardcover: 'HARDCVR', rt: 'RT',
};

/**
 * One rating as a small round badge, its provider named by its logo (never a
 * colour, mobile/CLAUDE.md). A link to the provider's page when it has one.
 * Bottom-aligned with the seal in `ScoreRow` (Nils's B3b, 2026-11-07).
 */
function RatingCircle({ source, label, value, outOfFive, href, hint, you }: {
  source: string; label: string; value: string; outOfFive?: boolean;
  href?: string | null; hint: string;
  /** Your own rating: in gold, "YOU" over the number. */
  you?: boolean;
}) {
  const inner = (
    <>
      {you ? <Text style={[styles.circleLabel, { color: color.accent }]}>{t('YOU')}</Text>
        : hasBrandMark(source) ? <BrandGlyph source={source} size={11} tint={color.textSecondary} />
        : <Text style={styles.circleLabel} numberOfLines={1}>{CIRCLE_LABEL[source] ?? label.toUpperCase()}</Text>}
      <Text style={[styles.circleValue, you && { color: color.accent }]}>
        {value}{outOfFive ? <Text style={styles.circleOf}>/5</Text> : null}
      </Text>
    </>
  );
  return href
    ? <ExtLink href={href} label={hint} style={[styles.ratingCircle, you && styles.ratingCircleYou]}>{inner}</ExtLink>
    : <View style={[styles.ratingCircle, you && styles.ratingCircleYou]} accessible accessibilityLabel={hint}>{inner}</View>;
}

/** The gap between the title's column and the ratings group beside it. */
const BLOB_GAP = 12;
/**
 * What the media type needs beside the ratings group: its icon, the gap and the
 * word in the eyebrow face (9 px mono, 1.17 tracking, about 6.6 px a letter).
 * Worked out from the word, not one width for all: "BOARD GAME" needs 90, "SHOW"
 * 50, and a fixed 100 put a show's ratings on a line of their own on a phone (0.3.52).
 */
const typeWidth = (label: string) => 13 + space.xs + Math.ceil(label.length * 6.6) + 4;
/** The title's line height (`styles.title`), to count its lines from a measured height. */
const TITLE_LINE = 35;

/**
 * A title's head (Nils's B3b, 2026-11-07, laid out by width the same day): the
 * image dots, the media type, the title and its meta line, with the ratings
 * group at the right: every outside rating as a circle, yours in gold, your
 * Fandex seal last.
 *
 * Where the group sits depends on the screen and the title, measured:
 *   beside   the title fits beside it in two lines or fewer: the group sits on
 *            the title's last line.
 *   stacked  it does not: the group sits on the media type's line, the title
 *            runs the full width under it.
 *   alone    not even the media type fits beside it: the group takes its own
 *            line above.
 * Until the first measurement (and on a server, always) it is `stacked`.
 */
function TitleBlock({ kind, title, metaParts, metaStyle, dots, ratings, yourRating, seal }: {
  kind: string; title: string; metaParts: string[]; metaStyle?: StyleProp<TextStyle>;
  /** The hero's image dots, kept right over the media type. */
  dots?: ReactNode;
  ratings: CommunityRating[]; yourRating?: number | null; seal?: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const [groupWidth, setGroupWidth] = useState(0);
  const [lines, setLines] = useState(0);
  /** The title's longest word, measured: beside the group a word wider than the room breaks in the middle ("Severanc / e"). */
  const [wordWidth, setWordWidth] = useState(0);
  const longestWord = title.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '');
  // IGDB is one circle: its critics' score where there is one, under IGDB's logo, else its players'
  // (Nils, 2026-11-07: "critics 89" under the players' number was too much).
  const igdb = ratings.find((r) => r.source === 'igdb');
  const critics = ratings.find((r) => r.source === 'igdb-critics');
  const crowd = ratings.flatMap((r) =>
    r.source === 'igdb' ? (critics ? [] : [r])
    : r.source === 'igdb-critics' ? [{ ...r, source: 'igdb', url: r.url ?? igdb?.url ?? null }]
    : [r]);
  const circles = crowd.map((r) => {
    const value = circleText(r);
    return (
      <RatingCircle
        key={r.source} source={r.source} label={r.label} value={value} outOfFive={r.outOf === 5} href={r.url}
        hint={`${r.label} ${r.outOf === 5 ? t('{value} out of 5', { value }) : value}${r.votes ? `, ${t('{votes} votes', { votes: compactCount(r.votes) })}` : ''}`}
      />
    );
  });
  if (yourRating != null) {
    const mine = yourRating % 1 === 0 ? String(yourRating) : yourRating.toFixed(1);
    circles.push(<RatingCircle key="you" you source="you" label={t('You')} value={mine} hint={t('Your rating {mine}', { mine })} />);
  }
  const type = (
    <View style={styles.typeLine}>
      <TypeIcon type={kind} size={13} tint={color.media[kind] ?? color.textMuted} />
      <T variant="eyebrow">{TYPE_LABEL[kind] ?? kind}</T>
    </View>
  );
  const heading = <Text accessibilityRole="header" style={styles.title}>{title}</Text>;
  const meta = metaParts.length ? <T variant="meta" style={metaStyle}>{metaParts.join(' · ')}</T> : null;
  const lead = (bottom: number) => (
    <>
      {dots}
      <View style={[styles.typeRow, { marginBottom: bottom }]}>{type}</View>
    </>
  );
  if (!circles.length && !seal) return <View style={{ pointerEvents: 'box-none' }}>{lead(10)}{heading}{meta}</View>;

  const room = width - groupWidth - BLOB_GAP;
  const measured = width > 0 && groupWidth > 0;
  const fits = lines > 0 && lines <= 2 && wordWidth > 0 && wordWidth <= room;
  const mode = !measured ? 'stacked' : fits ? 'beside' : room >= typeWidth(TYPE_LABEL[kind] ?? kind) ? 'stacked' : 'alone';
  const group = (
    <View
      onLayout={(e) => setGroupWidth(Math.round(e.nativeEvent.layout.width))}
      // Sat on the title's baseline, not its line box's foot, beside it; on the type's line otherwise.
      style={[styles.group, { marginBottom: mode === 'beside' ? 7 : 1 }]}>
      {circles}
      {seal}
    </View>
  );
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ pointerEvents: 'box-none' }}>
      {/* How many lines the title takes beside the group, measured off screen. Only once there is a width,
          so a server's page carries the title once. */}
      {measured && room > 0 ? (
        <>
          <Text
            aria-hidden importantForAccessibility="no-hide-descendants"
            onLayout={(e) => setLines(Math.round(e.nativeEvent.layout.height / TITLE_LINE))}
            style={[styles.title, styles.measure, { width: room }]}>
            {title}
          </Text>
          <Text
            aria-hidden importantForAccessibility="no-hide-descendants" numberOfLines={1}
            onLayout={(e) => setWordWidth(Math.ceil(e.nativeEvent.layout.width))}
            style={[styles.title, styles.measure]}>
            {longestWord}
          </Text>
        </>
      ) : null}
      {mode === 'beside' ? (
        // The dots and the type ride on the title's column, so they keep their distance
        // from a one-line title however tall the group beside it is.
        <View style={styles.besideRow}>
          <View style={{ flex: 1, minWidth: 0, pointerEvents: 'box-none' }}>{lead(10)}{heading}</View>
          {group}
        </View>
      ) : mode === 'stacked' ? (
        <>
          <View style={[styles.besideRow, { marginBottom: 10 }]}>
            <View style={{ flex: 1, minWidth: 0, pointerEvents: 'box-none' }}>{lead(0)}</View>
            {group}
          </View>
          {heading}
        </>
      ) : (
        <>
          <View style={[styles.besideRow, { justifyContent: 'flex-end', marginBottom: 12 }]}>{group}</View>
          {lead(10)}
          {heading}
        </>
      )}
      {meta}
    </View>
  );
}

// ── The page ─────────────────────────────────────────────────────────────────

/** `mine` is yes (above 0) or no by tag key. `progress` is "1 of 3" for one only this person sees. */
export interface PageTagVotes { mine: MyVotes; progress: (key: string) => string | null; onVote?: () => void }

export function ItemPage({ item, personal, seal, yourRating, progress, related, footer, taxonomy = null, tagVotes, topInset = 0, bottomInset = 0, onBack, backHref, onShare, onOpenFacet }: {
  item: ItemDetail;
  /** Rendered under the title, before the synopsis. */
  personal?: ReactNode;
  /** Your Fandex seal (components/ScoreSeal.tsx), at the right end of the ratings row. */
  seal?: ReactNode;
  /** Your own rating, a gold circle beside the seal. */
  yourRating?: number | null;
  /** A show's episode tracker. Full width, above the sections, where the site had it. */
  progress?: ReactNode;
  /** "More from" and "More like this": the last sections of the page, where the site had them. */
  related?: ReactNode;
  /** Rendered after the last line of the page. The website's legal links. */
  footer?: ReactNode;
  /** Follow a link to a tag, person or studio page without a page load. Left out on a static page, where the links are anchors. */
  onOpenFacet?: (href: string) => void;
  /** Tag categories, bundles and chosen names. Without it the tags still group, by the built-in rules. */
  taxonomy?: Taxonomy | null;
  /** What this person said about the tags, and the way to say it. A static page has neither. */
  tagVotes?: PageTagVotes;
  /** The status bar's height, on a device whose hero runs under it. */
  topInset?: number;
  /** What the last line has to clear, on a device that draws under its navigation buttons. */
  bottomInset?: number;
  /** The hero's two buttons. A page with no history to go back to passes neither. */
  onBack?: () => void;
  /** Where the back button leads on a static page, which has no handler to call. */
  backHref?: string;
  onShare?: () => void;
}) {
  useItemPageCss();
  const m = item.merged;
  const images = [m.posterUrl, ...m.images].filter((u, i, all): u is string => !!u && all.indexOf(u) === i);

  // A book's author and a board game's designer are its credit, as a film's director is.
  const makers = item.type === 'book' ? m.authors : item.type === 'boardgame' ? m.designers : null;
  // A film's director bare, no "dir." (Nils, Miro board, 2026-11-05).
  const credit = makers?.length ? t('by {names}', { names: makers.slice(0, 2).join(', ') })
    : m.director ? (item.type === 'show' ? t('by {director}', { director: m.director }) : m.director) : null;
  const released = longDate(m.releaseDate);
  const upcoming = !!m.releaseDate && m.releaseDate.slice(0, 10) > todayIso();
  // The one release date on the page, in full and for the country in Settings
  // (`m.releaseDate` is already the region's). It replaced the year here and the
  // "Released … (DE)" line with its per-source list below (Nils, 2026-11-05).
  const metaParts = [
    released ?? (m.releaseDate ? m.releaseDate.slice(0, 4) : t('TBA')),
    item.type === 'show' && m.seasonCount ? tn('{n} season', '{n} seasons', m.seasonCount) : null,
    // "/ep": without it a show's header read as the length of the whole show.
    m.runtimeMinutes ? item.type === 'show' ? t('{runtime}/ep', { runtime: runtime(m.runtimeMinutes) }) : runtime(m.runtimeMinutes) : null,
    credit,
    // Steam's words have no room in its circle, so they are said here (0.3.50).
    m.steamReviewLabel ? t('{steamReviewLabel} on Steam', { steamReviewLabel: m.steamReviewLabel }) : null,
  ].filter((p): p is string => !!p);
  const watchable = item.type === 'movie' || item.type === 'show';
  // In the shop and the language of the country the page was asked for.
  const buy = item.type === 'book' ? buyLinks(m, item.region) : null;
  const mine = tagVotes?.mine;
  // Yours come last in their row: what everybody sees keeps its place.
  const groups = tagGroups(m.tags, m.keywords ?? [], taxonomy, [...(mine ?? [])].filter(([, v]) => v.vote > 0).map(([key, v]) => nameTag(v.label, taxonomy, key)));
  const everybodys = new Set([...m.tags, ...(m.keywords ?? [])].map((x) => nameTag(x, taxonomy).key));
  const gameModes = m.gameModes ?? [];
  const dlc = m.dlc ?? [];
  const offer = offerLabel(m.streamingOfferType);
  const sources = [...new Set(m.dates.map((d) => d.source))];
  // RAWG was retired in 2026-09: its stored number is frozen, so it is not shown as a live rating.
  const ratings = m.communityRatings.filter((r) => r.source !== 'rawg');
  const head = (dots: ReactNode, metaStyle: StyleProp<TextStyle> | undefined) => (
    <TitleBlock kind={item.type} title={m.title} metaParts={metaParts} metaStyle={metaStyle} dots={dots} ratings={ratings} yourRating={yourRating} seal={seal} />
  );
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const description = m.description ? plainDescription(m.description) : null;
  // About six lines on a phone. Measured text would be exact, but a static page has no layout to measure.
  const longDescription = !!description && description.length > DESCRIPTION_CLAMP_CHARS;

  // The hero runs under the status bar on purpose. Once it has scrolled away the
  // page's text would run under the clock too (seen on the phone, 2026-10-05), so
  // from that point the bar gets the page's own colour behind it.
  const [heroHeight, setHeroHeight] = useState(0);
  const [pastHero, setPastHero] = useState(false);
  const onPageScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = heroHeight > 0 && e.nativeEvent.contentOffset.y > heroHeight - topInset;
    setPastHero((prev) => (prev === next ? prev : next));
  };

  return (
    <FacetNav.Provider value={onOpenFacet}>
    <View style={styles.page}>
    <ScrollView
      // How the app finds this element in a static page it takes over from (lib/prerender.ts).
      testID={ITEM_SCROLL_ID}
      contentContainerStyle={{ paddingBottom: space.section + bottomInset }}
      onScroll={topInset > 0 ? onPageScroll : undefined}
      scrollEventThrottle={32}>
      <View {...part('grid')}>
      {/* The two columns of a wide window. Their own box, so the sticky artwork stops where they end. */}
      <View {...part('columns')}>
      <Hero
        images={images} title={m.title} head={(dots) => head(dots, styles.heroMeta)}
        topInset={topInset} onBack={onBack} backHref={backHref} onShare={onShare} onHeight={setHeroHeight}
      />

      <View {...part('upper')} style={styles.body}>
        {/* The wide window's title block. Hidden until 1024 px by itemLayout.ts's rules. */}
        <View {...part('title-wide')} style={styles.titleWide}>
          {/* The same head as over the picture. The seal is the screen's one node, so the Why sheet is opened from either. */}
          {head(null, undefined)}
        </View>

        {personal}
        <MoodTicket moodPace={item.moodPace} />

        {m.tagline ? <Text {...part('prose')} style={styles.tagline}>{m.tagline}</Text> : null}
        {/* Cleaned here too: a stored description predates the normalizer's clean-up until its title is derived again. */}
        {/* A long one is cut at six lines with "Read more" (Nils, Miro board, 2026-11-05). The whole text stays in the page, for a crawler. */}
        {description ? (
          <View {...part('prose')}>
            <Text numberOfLines={longDescription && !descriptionOpen ? 6 : undefined} style={styles.description}>{description}</Text>
            {longDescription ? (
              <Pressable onPress={() => setDescriptionOpen((v) => !v)} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.readMore, pressed && { opacity: 0.6 }]}>
                <T variant="label" style={{ color: color.accent }}>{descriptionOpen ? t('Read less') : t('Read more')}</T>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View>
          <Fact label={item.type === 'show' ? t('Creator') : t('Director')} value={m.director} linkTo="person" />
          <Fact label={(m.authors?.length ?? 0) > 1 ? t('Authors') : t('Author')} value={m.authors?.length ? m.authors.join(', ') : null} linkTo="person" />
          <Fact label={(m.designers?.length ?? 0) > 1 ? t('Designers') : t('Designer')} value={m.designers?.length ? m.designers.join(', ') : null} linkTo="person" />
          <Fact label={t('Developer')} value={m.developer} linkTo="studio" />
          <Fact label={t('Publisher')} value={m.publisher && m.publisher !== m.developer ? m.publisher : null} linkTo="studio" />
          <Fact label={t('Network')} value={m.network} linkTo="studio" />
          <Fact label={t('Rated')} value={m.certification.length ? ratedInOrder(m.certification, item.region).join(' · ') : null} />
          {/* No Runtime: the header says it. Status only when it says more than the date does ("Ended", "In production"). */}
          <Fact label={t('Status')} value={m.status && !/^released$/i.test(m.status) ? m.status : null} />
          <Fact
            label={t('Episodes')}
            // The season count is in the header since 2026-11-05.
            value={item.type === 'show' && m.episodeCount ? String(m.episodeCount) : null}
          />
          <Fact
            label={t('Next episode')}
            value={m.nextEpisode?.airDate
              ? `${m.nextEpisode.season != null && m.nextEpisode.episode != null ? `S${m.nextEpisode.season}E${m.nextEpisode.episode} · ` : ''}${longDate(m.nextEpisode.airDate)}`
              : null}
          />
          <Fact label={t('Pages')} value={m.pageCount ? String(m.pageCount) : null} />
          <Fact label={t('Players')} value={playersLabel(m.players)} />
          <Fact label={t('Play time')} value={m.playTimeMinutes ? runtime(m.playTimeMinutes) : null} />
          <Fact label={t('Age')} value={m.minAge ? `${m.minAge}+` : null} />
          <Fact label={t('Weight')} value={m.weight ? `${m.weight.toFixed(1)} / 5` : null} />
          <Fact label="ISBN" value={m.isbn ?? null} />
          {/* Leads to the franchise's page (2026-10-18), named without the provider's "Collection". */}
          <Fact label={item.type === 'game' ? t('Franchise') : item.type === 'book' || item.type === 'boardgame' ? t('Series') : t('Collection')} value={m.collection ? ipDisplayLabel(m.collection) : null} linkTo="franchise" />
          {/* Whether a dub in your language exists is not shown: no provider we use says (TMDB's translations are titles and synopses, not audio). */}
          <Fact label={t('Original language')} value={m.originalLanguage} />
          <Fact label={t('Country')} value={m.country} />
          <Fact label={t('Avg playtime')} value={m.playtimeHours ? t('{n} h', { n: m.playtimeHours }) : null} />
          <Fact label={t('Time to beat')} value={m.timeToBeat?.normally != null ? t('{n} h', { n: m.timeToBeat.normally }) : null} />
          <Fact label={t('Budget')} value={m.budget ? money(m.budget) : null} />
          <Fact label={t('Box office')} value={m.revenue ? money(m.revenue) : null} />
        </View>
        {/* BGG's terms: a public page using its data says so, linked to BGG
            (src/lib/sources/bgg.ts). Open Library asks for no credit, and gets one;
            so does Hardcover, on a book it contributed to (src/lib/sources/hardcover.ts). */}
        {item.type === 'boardgame' ? (
          <ExtLink href="https://boardgamegeek.com" label={t('Powered by BoardGameGeek')} style={styles.poweredBy}>
            <T variant="caption">{t('Powered by')} <Text style={{ color: color.textPrimary }}>BGG</Text></T>
          </ExtLink>
        ) : item.type === 'book' ? (
          <View style={[styles.poweredBy, { flexDirection: 'row', flexWrap: 'wrap' }]}>
            <ExtLink href="https://openlibrary.org" label={t('Book data from Open Library')}>
              <T variant="caption">{t('Book data from')} <Text style={{ color: color.textPrimary }}>Open Library</Text></T>
            </ExtLink>
            {item.vector.sources.some((s) => s.source === 'hardcover') ? (
              <ExtLink href="https://hardcover.app" label={t('and Hardcover')}>
                <T variant="caption"> {t('and')} <Text style={{ color: color.textPrimary }}>Hardcover</Text></T>
              </ExtLink>
            ) : null}
          </View>
        ) : null}
      </View>
      </View>

      <View {...part('lower')} style={styles.lower}>
        {progress}
        {m.trailerYoutubeKey ? (
          <View>
            <SectionHeading>{t('Trailer')}</SectionHeading>
            <Trailer youtubeKey={m.trailerYoutubeKey} title={m.title} />
          </View>
        ) : m.steamTrailerUrl ? (
          <ExtLink href={m.steamTrailerUrl} style={styles.steamTrailer}>
            <BrandGlyph source="steam" size={18} tint={color.textPrimary} />
            <T variant="body">{t('Watch trailer on Steam →')}</T>
          </ExtLink>
        ) : null}

        {watchable && m.cast?.length ? (
          <View>
            <SectionHeading>{t('Cast')}</SectionHeading>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.castStrip}>
              {m.cast.map((c, i) => (
                <FacetLink key={`${c.name}-${i}`} href={`/person/${keyToSlug(personKey(c.name))}`} label={c.character ? t('{name} as {character}', { name: c.name, character: c.character }) : c.name} style={styles.castCard}>
                  <View style={styles.castPortrait}>
                    {c.profileUrl
                      ? <Img uri={c.profileUrl} width={64} alt={c.name} style={styles.fill} />
                      : <Text style={styles.castInitial}>{c.name?.[0] ?? '?'}</Text>}
                  </View>
                  <T variant="label" numberOfLines={2} style={styles.castName}>{c.name}</T>
                  {c.character ? <Text numberOfLines={1} style={styles.castRole}>{c.character}</Text> : null}
                </FacetLink>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Always there for a film or a show: a missing section could not be told
            from a title nobody checked. A game's places to go are its Links. */}
        {watchable ? (
          <View>
            <SectionHeading>{t('Where to watch')}</SectionHeading>
            {m.streamingProviders.length ? (
              <>
                {m.streamingProviders.map((p) => {
                  const row = (
                    <>
                      <View style={styles.providerLogo}>
                        {p.logoPath
                          ? <Img uri={`https://image.tmdb.org/t/p/w92${p.logoPath}`} width={46} alt="" style={styles.fill} />
                          : <T variant="meta">{p.name.slice(0, 3).toUpperCase()}</T>}
                      </View>
                      <View style={styles.providerBody}>
                        <T variant="title" numberOfLines={1}>{p.name}</T>
                        {offer ? <T variant="meta">{offer}</T> : null}
                      </View>
                    </>
                  );
                  return m.streamingLink
                    ? <ExtLink key={p.providerId} href={m.streamingLink} label={t('{name}: where to watch {title}', { name: p.name, title: m.title })} style={styles.providerRow}>{row}</ExtLink>
                    : <View key={p.providerId} style={styles.providerRow}>{row}</View>;
                })}
                {/* Required: TMDB's watch-provider terms name JustWatch as the source. */}
                <ExtLink href="https://www.justwatch.com" style={styles.attribution}>
                  <T variant="meta">{t('Streaming availability data by JustWatch')}</T>
                </ExtLink>
              </>
            ) : (
              <T variant="body" style={{ color: color.textSecondary }}>
                {upcoming
                  ? t('Not streaming anywhere yet. This hasn\'t been released.')
                  : t('Not available on any streaming service in your region right now.')}
              </T>
            )}
          </View>
        ) : null}

        {/* A book's shops, on every book whether or not it is on a list (Nils, 2026-11-29).
            Plain links: no tag, so no "Affiliate" marker (src/lib/buyLinks.ts). */}
        {buy ? (
          <View>
            <SectionHeading>{t('Where to buy')}</SectionHeading>
            {buy.links.map((l) => (
              <ExtLink key={l.shop} href={l.href} label={`${l.name}: ${buy.title}, ${l.format}`} style={styles.providerRow}>
                <View style={styles.providerLogo}>
                  <T variant="meta">{l.name.slice(0, 3).toUpperCase()}</T>
                </View>
                <View style={styles.providerBody}>
                  <T variant="title" numberOfLines={1}>{l.name}</T>
                  <T variant="meta" numberOfLines={1}>{[buy.title, buy.languageName, l.format].filter(Boolean).join(' · ')}</T>
                </View>
              </ExtLink>
            ))}
            {buy.missingLanguageName && buy.languageName ? (
              <T variant="meta" style={styles.attribution}>
                {t('No {missingLanguageName} edition found. These are the {languageName} ones.', { missingLanguageName: buy.missingLanguageName, languageName: buy.languageName })}
              </T>
            ) : null}
          </View>
        ) : null}

        {dlc.length ? (
          <View>
            <SectionHeading>{t('DLC & expansions')}</SectionHeading>
            <View style={styles.chips}>
              {dlc.map((d) => (
                <View key={d} style={[styles.chip, { backgroundColor: color.surfaceElevated }]}>
                  <Text style={[styles.chipText, { color: color.textSecondary }]}>{d}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {groups.length || m.platforms.length || gameModes.length || tagVotes?.onVote ? (
          <View>
            <View style={styles.tagHead}>
              <T variant="eyebrow" style={{ color: color.accent }}>{groups.length || tagVotes?.onVote ? t('Tags') : t('Details')}</T>
              {tagVotes?.onVote ? (
                <Pressable onPress={tagVotes.onVote} accessibilityRole="button" style={({ pressed }) => [styles.voteButton, pressed && { opacity: 0.6 }]}>
                  <Plus size={17} color={color.accent} />
                  <Text style={styles.voteLabel}>{t('Vote or add')}</Text>
                </Pressable>
              ) : null}
            </View>
            {groups.map((g) => (
              <View key={g.id} style={styles.tagRow}>
                <Text style={styles.tagCategory}>{g.label}</Text>
                <View style={styles.tags}>
                  {g.items.map((it) => {
                    const vote = mine?.get(it.key)?.vote ?? 0;
                    const onlyMine = !everybodys.has(it.key);
                    return (
                      // A tap opens the tag's page, whatever was voted. Voting is behind "Vote or add" (Nils, 2026-12-23).
                      <FacetLink
                        key={it.key} href={`/tag/${keyToSlug(it.key)}`} style={styles.tagLink}
                        label={vote > 0 ? t('{tag}, you said yes', { tag: it.label }) : vote < 0 ? t('{tag}, you said no', { tag: it.label }) : undefined}>
                        <LuggageTag label={it.label} genre={g.id === 'genre'} mine={vote} onlyMine={onlyMine} note={onlyMine ? tagVotes?.progress(it.key) : null} />
                      </FacetLink>
                    );
                  })}
                </View>
              </View>
            ))}
            {/* Platforms by their display name, once each: "PC" and "PC (Microsoft Windows)" were two chips (2026-10-23). */}
            {[[t('Platforms'), [...new Set(m.platforms.map(platformLabel))]], [t('Modes & perspective'), gameModes]].map(([label, list]) =>
              (list as string[]).length ? (
                <View key={label as string} style={styles.tagRow}>
                  <Text style={[styles.tagCategory, { paddingTop: 6 }]}>{label as string}</Text>
                  <View style={[styles.tags, { gap: space.xs, paddingVertical: 4 }]}>
                    {(list as string[]).map((it) => (
                      <View key={it} style={[styles.chip, { backgroundColor: `${color.textSecondary}1F` }]}>
                        <Text style={[styles.chipText, { color: color.textSecondary }]}>{it}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : null,
            )}
          </View>
        ) : null}

        {m.storeLinks.length ? (
          <View style={styles.linksSection}>
            <SectionHeading>{t('Links')}</SectionHeading>
            <View style={styles.links}>
              {m.storeLinks.map((l) => (
                <ExtLink key={`${l.name}:${l.url}`} href={l.url} label={l.name} sponsored={l.affiliate} style={styles.link}>
                  {/* A logo where we hold one, at a size it can be read at. The name otherwise. */}
                  {hasBrandMark(l.name)
                    ? <BrandGlyph source={l.name} size={22} />
                    : <><Globe size={18} color={color.textSecondary} /><T variant="body" style={{ color: color.textSecondary }}>{l.name}</T></>}
                </ExtLink>
              ))}
            </View>
          </View>
        ) : null}

        {related}

        <T variant="meta" style={{ color: color.textMuted }}>
          {t('Data from')} {(sources.length ? sources : item.vector.sources.map((s) => s.source)).map((s) => SOURCE_LABEL[s] ?? s.toUpperCase()).join(', ')}
        </T>

        {footer}
      </View>
      </View>
    </ScrollView>
    {topInset > 0 && pastHero ? <View style={[styles.statusBarCover, { height: topInset }]} /> : null}
    </View>
    </FacetNav.Provider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  statusBarCover: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: color.surface },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },

  // Full-bleed 3:4, capped so a wide window does not get a poster taller than itself.
  hero: { width: '100%', aspectRatio: 3 / 4, maxHeight: 640, backgroundColor: '#2A2521', overflow: 'hidden' },
  scrim: { position: 'absolute', left: 0, bottom: 0, width: '100%', height: '67%', pointerEvents: 'none' },
  scrimWrap: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' },
  // Shown from 1024 px only, by CSS. On a phone and on a server it does not exist.
  titleWide: { display: 'none', gap: 10 },
  heroButtons: {
    position: 'absolute', left: space.lg, right: space.lg,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  circle: {
    width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(11,10,8,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
  },
  heroText: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: GUTTER, paddingBottom: GUTTER, pointerEvents: 'box-none' },
  // Wraps when the ratings group beside it leaves less room than a game's many screenshots need.
  dots: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs, marginBottom: space.md },
  dot: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: 'rgba(237,231,220,0.4)' },
  dotOn: { width: 20, backgroundColor: color.textPrimary },
  arrow: {
    position: 'absolute', top: '50%', marginTop: -16, width: 32, height: 32, borderRadius: radius.full,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)',
  },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  thumb: { width: 64, height: 40, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: color.borderStrong, backgroundColor: color.surfaceElevated },
  typeRow: { marginBottom: 10, pointerEvents: 'none' },
  typeLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs, pointerEvents: 'none' },
  // The ratings group and what it sits beside share a bottom line (B3b, TitleBlock).
  besideRow: { flexDirection: 'row', alignItems: 'flex-end', gap: BLOB_GAP, pointerEvents: 'box-none' },
  group: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, flexShrink: 0, pointerEvents: 'box-none' },
  // The title measured off screen: never seen, never touched.
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0, pointerEvents: 'none' },
  ratingCircle: {
    width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', gap: 1,
    backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.borderStrong,
    shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  ratingCircleYou: { borderColor: color.accent },
  circleLabel: { fontFamily: font.mono, fontSize: 6.5, lineHeight: 9, letterSpacing: 0.9, color: color.textSecondary, maxWidth: 42 },
  circleValue: { fontFamily: font.serif, fontSize: 17, lineHeight: 19, color: color.textPrimary },
  circleOf: { fontFamily: font.mono, fontSize: 8, color: color.textSecondary },  title: { fontFamily: font.serif, fontSize: 34, lineHeight: 35, color: color.textPrimary, pointerEvents: 'none' },
  heroMeta: { color: '#C3B8A8', marginTop: space.sm, pointerEvents: 'none' },

  // One vertical rhythm for everything under the hero: 24 between blocks.
  body: { paddingHorizontal: GUTTER, paddingTop: space.xl, gap: space.xxl },
  // The band below, with more air: 32 between sections.
  lower: { paddingHorizontal: GUTTER, marginTop: 40, gap: 32 },



  tagline: { fontFamily: font.sans, fontStyle: 'italic', fontSize: 16, lineHeight: 23, color: color.textSecondary },
  description: { fontFamily: font.sans, fontSize: 14, lineHeight: 23, color: color.textSecondary },
  readMore: { alignSelf: 'flex-start', marginTop: 6 },

  factLinks: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  poweredBy: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 4 },
  fact: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.lg,
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: color.border,
  },
  factValue: { flexShrink: 1, textAlign: 'right', fontSize: 13, lineHeight: 19 },
  factChip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.full, borderWidth: 1 },
  factChipText: { fontSize: 13, lineHeight: 19 },

  sectionHeading: { color: color.accent, marginBottom: space.md },
  steamTrailer: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, alignSelf: 'flex-start',
    paddingHorizontal: space.lg, paddingVertical: space.sm,
    borderRadius: radius.lg, backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
  },

  castStrip: { gap: space.md, paddingBottom: space.sm },
  castCard: { width: 74, alignItems: 'center' },
  castPortrait: {
    width: 64, height: 64, borderRadius: radius.full, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
  },
  castInitial: { fontFamily: font.sansBold, fontSize: 18, color: color.textMuted },
  castName: { marginTop: space.sm, textAlign: 'center', lineHeight: 15 },
  castRole: { fontFamily: font.sans, fontSize: 10, lineHeight: 14, color: color.textSecondary, textAlign: 'center' },

  providerRow: {
    flexDirection: 'row', alignItems: 'center', gap: space.md,
    paddingVertical: 10, borderTopWidth: 1, borderTopColor: color.border,
  },
  providerLogo: {
    width: 36, height: 36, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center',
    backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border,
  },
  providerBody: { flex: 1, minWidth: 0, gap: space.xxs },
  attribution: { marginTop: space.sm, alignSelf: 'flex-start' },

  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  tagHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 16, marginBottom: space.xs },
  // 44 to touch, without taking 44 from the page.
  voteButton: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 44, marginVertical: -14 },
  voteLabel: { fontFamily: font.sansBold, fontSize: 13, lineHeight: 18, color: color.accent },
  tagRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  tagCategory: { width: 74, paddingTop: 14, fontFamily: font.sans, fontSize: 11, lineHeight: 16, color: color.textSecondary },
  tags: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', columnGap: 7 },
  // 44 to touch around the tag's 32.
  tagLink: { paddingVertical: 6, maxWidth: '100%' },
  // 24 tall with its 16 px line: the smallest a tap target may be (it was 22).
  chip: { paddingHorizontal: space.sm, paddingVertical: 4, borderRadius: radius.full },
  chipText: { fontFamily: font.sans, fontSize: 12, lineHeight: 16 },

  linksSection: { paddingTop: space.sm, borderTopWidth: 1, borderTopColor: color.border },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  link: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 44, paddingHorizontal: space.md,
    borderRadius: radius.lg,
  },
});
