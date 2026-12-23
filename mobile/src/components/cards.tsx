// The poster card and the three ways the site lays cards out: a rail, a grid,
// and a grid cut into months. Ports of src/components/PosterCard.tsx,
// ActionCells.tsx, Rail.tsx and GroupedView.tsx. Sizes are theirs: a 10 px
// card with a 2:3 poster, a type chip on the poster, a serif title, a mono
// date, a serif score, and a Rate and Bookmark bar 32 px tall.

import { useRouter } from 'expo-router';
import { Bookmark, Star } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions,
  type GestureResponderEvent, type StyleProp, type ViewStyle,
} from 'react-native';
import { CardFace, cardStyles, RailFrame, RailTitle } from '~/components/cardFace';
import { ratingColor, SavePopGlyph, StarPicker, useSavePop } from '~/components/feel';
import { FlipCell, useFlip } from '~/components/flip';
import { Popover, Sheet, useAnchor } from '~/components/kit';
import { CardWhySheet, ScoreExplainerPopover } from '~/components/ScoreExplainer';
import { useToast } from '~/components/Toast';
import { cardHref, useCardActions, useCardStates, type CardItem, type CardMatch, type CardState } from '~/lib/cards';
import { toggled } from '~/lib/a11y';
import { useBarList } from '~/lib/barScroll';
import { titleLevel, useRowMatches, useTitleRecs } from '~/lib/RecommendProvider';
import { useScores } from '~/lib/ScoreProvider';
import { count as countUsage, recKey } from '~/lib/usageCounts';
import type { ScoreFacet } from '~/lib/fandexScore';
import { breakpoint, color, font, radius, type } from '~/theme';
import { t } from '~/lib/i18n';
import { monthShortLabel } from '~/lib/dates';

const fmt = (r: number) => (r % 1 === 0 ? r.toFixed(0) : r.toFixed(1));
export { ratingColor, StarPicker };

/** A tap that is also a link in a browser: follow it inside the app, without a page load. */
export function useLink(href: string, usageKey?: string | null) {
  const router = useRouter();
  const onPress = useCallback((e?: GestureResponderEvent) => {
    (e as unknown as { preventDefault?: () => void } | undefined)?.preventDefault?.();
    if (usageKey) countUsage(usageKey);
    router.push(href as never);
  }, [router, href, usageKey]);
  // react-native-web renders a pressable with an `href` as an <a>, so the
  // address can be copied and opened in a new tab.
  const anchor = Platform.OS === 'web' ? ({ href } as object) : null;
  return { onPress, anchor };
}

// ── The star picker ──────────────────────────────────────────────────────────

/**
 * The picker's width: as wide as the phone allows, so each star is a
 * fingertip (about 38 px on a phone; it was 24 until 0.3.37 and a thumb hit
 * the wrong one). The stars themselves are in components/feel.tsx.
 */
export function starPickerWidth(windowWidth: number) {
  return Math.min(windowWidth - 16, 400);
}
const STAR_PICKER_HEIGHT = 96;

// ── The Rate and Bookmark bar ────────────────────────────────────────────────

export type Actions = ReturnType<typeof useCardActions>;

/** `compact` is the bar a list row carries: the star and your number, no word. */
export function ActionBar({ item, state, actions, compact }: { item: CardItem; state: CardState; actions: Actions; compact?: boolean }) {
  const picker = useAnchor();
  const save = useSavePop();
  const win = useWindowDimensions();
  const rated = actions.signedIn && state.rating != null && state.rating > 0;
  const onList = actions.signedIn && state.wishlisted;
  const busy = actions.busy === item.key;
  return (
    <View ref={picker.ref} style={styles.bar}>
      <Pressable
        // Signed out this leads to sign-in, as on the site: the button is always there.
        onPress={() => (actions.signedIn ? picker.open() : actions.rate(item, null))}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={!actions.signedIn ? t('Sign in to rate this') : rated ? t('Your rating {rating} out of 10, change rating', { rating: fmt(state.rating as number) }) : t('Rate this')}
        hitSlop={{ top: 6, bottom: 6 }}
        style={({ pressed }) => [styles.barBtn, compact ? { width: 56 } : { flex: 1 }, rated ? styles.barBtnOn : styles.barBtnIdle, (pressed || busy) && { opacity: 0.6 }]}>
        {busy ? <ActivityIndicator size="small" color={color.textSecondary} /> : (
          <>
            <Star size={14} color={rated ? color.accent : color.textPrimary} fill={rated ? color.accent : 'none'} />
            {rated || !compact ? <Text style={[type.label, { color: rated ? color.accent : color.textPrimary }]}>{rated ? fmt(state.rating as number) : t('Rate')}</Text> : null}
          </>
        )}
      </Pressable>
      <Pressable
        onPressIn={actions.signedIn ? save.pressIn : undefined}
        onPressOut={actions.signedIn ? save.pressOut : undefined}
        onPress={() => {
          if (actions.signedIn) save.fire(!onList);
          actions.toggleWishlist(item, !onList);
        }}
        disabled={busy}
        accessibilityRole="button"
        {...toggled(onList)}
        accessibilityLabel={!actions.signedIn ? t('Sign in to add this to your wishlist') : onList ? t('On your wishlist, remove') : t('Add to wishlist')}
        hitSlop={{ top: 6, bottom: 6, left: 3, right: 6 }}
        // No dimming while it saves: the pop is the answer to the tap.
        style={[styles.barBtn, { width: 32 }, onList ? styles.barBtnOn : styles.barBtnIdle]}>
        <SavePopGlyph pop={save}>
          <Bookmark size={14} color={onList ? color.accent : color.textSecondary} fill={onList ? color.accent : 'none'} />
        </SavePopGlyph>
      </Pressable>
      <Popover anchor={picker.anchor} width={starPickerWidth(win.width)} align="center" onClose={picker.close} estimatedHeight={STAR_PICKER_HEIGHT}>
        {/* Rated the moment the finger lifts; closed once the pop has played. */}
        <StarPicker rating={state.rating} onPick={(n) => actions.rate(item, n)} onSettled={picker.close} />
      </Popover>
    </View>
  );
}

// ── The card ─────────────────────────────────────────────────────────────────

export const PosterCard = memo(function PosterCard({ item, state, match, actions, style, recommended }: {
  item: CardItem;
  state: CardState;
  /** Your match for it, when there is one. The crowd's rating is shown otherwise. */
  match: CardMatch | null;
  actions: Actions;
  style?: StyleProp<ViewStyle>;
  /** On Home's "Recommended for you": opening it is a usage count (lib/usageCounts.ts). */
  recommended?: boolean;
}) {
  const link = useLink(cardHref(item), recommended ? recKey(item.type) : null);
  const explainer = useExplainer();
  return (
    <>
      <CardFace
        item={item} match={match} link={link} style={style} explain={explainer.explain}
        bar={<ActionBar item={item} state={state} actions={actions} />}
      />
      {explainer.at ? <ScoreExplainerPopover item={item} match={match} state={state} anchor={explainer.at} /> : null}
      {explainer.sheet ? <CardWhySheet item={item} match={match} state={state} onClose={explainer.close} /> : null}
    </>
  );
});

/** How long the pointer rests on a card before the explainer opens: long enough that sweeping across a grid opens nothing. */
const HOVER_INTENT_MS = 350;

/**
 * When a card's explainer is open. On a pointer that can hover, after the
 * pointer rests on the card; anywhere, on a long press, as a sheet.
 *
 * ⚠️ Only a pointer that can hover: a tap on a touch screen fires a hover too,
 * and on the site that popped the explainer whenever a card's buttons were
 * tapped (PosterCard.tsx there, the `(hover: hover)` test).
 */
function useExplainer() {
  const [at, setAt] = useState<{ left: number; right: number; top: number } | null>(null);
  const [sheet, setSheet] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const canHover = Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches;
  const explain = useMemo(() => ({
    hover: (on: boolean, place?: { left: number; right: number; top: number }) => {
      if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      if (!on) { setAt(null); return; }
      if (!canHover || !place) return;
      timer.current = setTimeout(() => setAt(place), HOVER_INTENT_MS);
    },
    longPress: () => { setAt(null); setSheet(true); countUsage('why'); },
  }), [canHover]);
  return { at, sheet, explain, close: () => setSheet(false) };
}

/** What a list of cards needs alongside the cards: your state, your scores, and the two actions. */
export function useCardKit(items: CardItem[]) {
  const { toast } = useToast();
  const onError = useCallback((m: string) => toast(m, 'error'), [toast]);
  const ids = useMemo(() => items.map((i) => i.id), [items]);
  const stateOf = useCardStates(ids);
  // Each title's score and, once the labels are known, how strongly it is recommended: the seal's shape.
  const rowScores = useRowMatches(useMemo(() => ids.filter((id): id is string => !!id), [ids]));
  const { center, score } = useScores();
  const titles = useTitleRecs();
  // A title outside the catalog copy has no row score; one that carries Fandex's facets
  // (lib/homeFeed.ts `attachFacets`) is scored and labelled from them, as its page is.
  const scores = useMemo(() => {
    const extra = items.filter((i) => i.id && i.heldFacets?.length && !rowScores.has(i.id));
    if (!extra.length) return rowScores;
    const out = new Map(rowScores);
    for (const i of extra) {
      const fx = score(i.id as string, i.heldFacets as ScoreFacet[], i.type);
      if (fx) out.set(i.id as string, { score: fx.score, band: fx.band, level: titleLevel(titles, i.heldFacets as ScoreFacet[], i.id) });
    }
    return out;
  }, [items, rowScores, score, titles]);
  const actions = useCardActions(onError);
  return { stateOf, scores, center, actions };
}

// ── Rail ─────────────────────────────────────────────────────────────────────

/** A titled row that scrolls sideways. The header is the site's: serif title, an optional FOR YOU pill, See all. */
export function Rail({ title, forYou, seeAllHref, action, note, children }: {
  // `action` replaces See all: the calendar's day rail puts Close there.
  title: string;
  forYou?: boolean;
  seeAllHref?: string;
  action?: ReactNode;
  /** One quiet line under the title: why this rail is here. */
  note?: string;
  children: ReactNode;
}) {
  return <RailFrame title={title} forYou={forYou} note={note} action={action ?? (seeAllHref ? <SeeAll href={seeAllHref} /> : null)}>{children}</RailFrame>;
}

export function RailHeader({ title, forYou, seeAllHref, action }: { title: string; forYou?: boolean; seeAllHref?: string; action?: ReactNode }) {
  return <RailTitle title={title} forYou={forYou} action={action ?? (seeAllHref ? <SeeAll href={seeAllHref} /> : null)} />;
}

function SeeAll({ href }: { href: string }) {
  const link = useLink(href);
  return (
    // A quiet pill, no arrow (Nils, Miro board, 2026-11-05).
    <Pressable {...link.anchor} onPress={link.onPress} accessibilityRole="link" hitSlop={10} style={({ pressed }) => [styles.seeAll, pressed && { opacity: 0.6 }]}>
      <Text style={[type.caption, { color: color.textSecondary }]}>{t('See all')}</Text>
    </Pressable>
  );
}

const RAIL_CARD_W = 150;
const RAIL_GAP = 12;
const cardKeys = (list: CardItem[]) => list.map((i) => i.key);
/** Where a rail's card number `i` sits: one row, 150 px cards 12 apart. */
const railPlace = (i: number) => ({ x: i * (RAIL_CARD_W + RAIL_GAP), y: 0 });

/**
 * A rail of poster cards, 150 px each. When its titles change (a type filter
 * tapped), the ones going fade out and the rest slide along to close up (components/flip.tsx).
 */
export function CardRail({ title, items, forYou, seeAllHref, recommended, note }: {
  title: string; items: CardItem[]; forYou?: boolean; seeAllHref?: string; recommended?: boolean; note?: string;
}) {
  const { shown, flip } = useFlip(items, cardKeys);
  const kit = useCardKit(shown);
  return (
    <Rail title={title} forYou={forYou} seeAllHref={seeAllHref} note={note}>
      {shown.map((item, i) => (
        <FlipCell key={item.key} id={item.key} index={i} flip={flip} place={railPlace}>
          <PosterCard
            item={item} style={{ width: RAIL_CARD_W }} recommended={recommended}
            state={kit.stateOf(item)} match={(item.id ? kit.scores.get(item.id) : null) ?? item.match ?? null} actions={kit.actions}
          />
        </FlipCell>
      ))}
    </Rail>
  );
}

// ── Grid ─────────────────────────────────────────────────────────────────────

/** The site's grid: 2 columns on a phone, then 3, 4, 5 and 6 as the window widens (GroupedView.tsx). */
export function gridColumns(width: number): number {
  return width >= breakpoint.xl ? 6 : width >= breakpoint.lg ? 5 : width >= breakpoint.md ? 4 : width >= breakpoint.sm ? 3 : 2;
}

export interface CardSection { key: string; label: string; past?: boolean; current?: boolean; items: CardItem[] }

type Row = { kind: 'divider'; key: string; label: string; past?: boolean; current?: boolean } | { kind: 'cards'; key: string; items: CardItem[] };

/** The grid's gap, between columns and under each row (styles.gridRow). */
const GRID_GAP = 16;
const gridKeys = (s: { items?: CardItem[]; sections?: CardSection[] }) =>
  (s.sections ? s.sections.flatMap((x) => x.items) : s.items ?? []).map((i) => i.key);

/**
 * A grid of poster cards, or several under month dividers. One vertical list of
 * rows either way, so two thousand titles cost what is on screen.
 */
export function PosterGrid({ items, sections, header, footer, empty, onEndReached }: {
  items?: CardItem[];
  /** Given instead of `items` when the list is sorted by release date. */
  sections?: CardSection[];
  header?: ReactNode;
  footer?: ReactNode;
  empty?: ReactNode;
  onEndReached?: () => void;
}) {
  const { width } = useWindowDimensions();
  const columns = gridColumns(width);
  // When the cards change (a type filter, a sort, a title taken off the list),
  // the ones going fade, then the rest slide to their new cells (components/flip.tsx).
  const source = useMemo(() => ({ items, sections }), [items, sections]);
  const { shown, flip } = useFlip(source, gridKeys);
  const all = useMemo(() => shown.sections ? shown.sections.flatMap((s) => s.items) : shown.items ?? [], [shown]);
  const index = useMemo(() => new Map(all.map((c, i) => [c.key, i])), [all]);
  const kit = useCardKit(all);
  const bar = useBarList();

  // A plain grid's cell for an index, from one row measured. A grid cut by
  // month dividers has no such sum, and its cards fade instead of sliding.
  const geo = useRef({ step: 0, rowStep: 0 });
  const place = useCallback((i: number) => {
    const g = geo.current;
    if (shown.sections || !g.step || !g.rowStep) return null;
    return { x: (i % columns) * g.step, y: Math.floor(i / columns) * g.rowStep };
  }, [shown.sections, columns]);

  const rows = useMemo<Row[]>(() => {
    const chunk = (list: CardItem[], prefix: string): Row[] => {
      const out: Row[] = [];
      for (let i = 0; i < list.length; i += columns) out.push({ kind: 'cards', key: `${prefix}${list[i].key}`, items: list.slice(i, i + columns) });
      return out;
    };
    if (!shown.sections) return chunk(shown.items ?? [], '');
    return shown.sections.flatMap((s): Row[] => [{ kind: 'divider', key: `d:${s.key}`, label: s.label, past: s.past, current: s.current }, ...chunk(s.items, `${s.key}:`)]);
  }, [shown, columns]);

  // The site's month scrubber (GroupedView.tsx, MonthNav): on a wide window a
  // column of the sections beside the grid, the one in view lit, each a jump.
  const list = useRef<FlatList<Row>>(null);
  const withNav = !!sections && sections.length > 1 && width >= breakpoint.lg;
  const [inView, setInView] = useState<string | null>(null);
  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: Row }[] }) => {
    const first = viewableItems[0]?.item;
    if (first) setInView(first.key.startsWith('d:') ? first.key.slice(2) : first.key.split(':')[0]);
  }).current;
  const jump = (key: string) => {
    const index = rows.findIndex((r) => r.key === `d:${key}`);
    if (index >= 0) list.current?.scrollToIndex({ index, animated: true, viewPosition: 0 });
  };

  const grid = (
    <FlatList
      ref={list}
      style={withNav ? { flex: 1 } : undefined}
      onViewableItemsChanged={withNav ? onViewable : undefined}
      // Rows have no fixed height. A jump past what is drawn goes most of the way, then again.
      onScrollToIndexFailed={(info) => {
        list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
        setTimeout(() => list.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0 }), 60);
      }}
      // The column count is part of each row's shape, so a resize rebuilds the list.
      key={columns}
      data={rows}
      keyExtractor={(r) => r.key}
      contentContainerStyle={styles.gridContent}
      // A View, not a fragment: the list hands these an onLayout, which a fragment cannot take.
      ListHeaderComponent={header || bar.inset ? <View>{bar.inset ? <View style={{ height: bar.inset }} /> : null}{header}</View> : null}
      ListFooterComponent={footer ? <View>{footer}</View> : null}
      ListEmptyComponent={empty ? <View>{empty}</View> : null}
      onEndReached={onEndReached}
      onEndReachedThreshold={0.6}
      onScroll={bar.onScroll}
      scrollEventThrottle={32}
      initialNumToRender={6}
      windowSize={7}
      renderItem={({ item: row }) => row.kind === 'divider' ? (
        <MonthDivider label={row.label} past={row.past} current={row.current} />
      ) : (
        <View
          style={styles.gridRow}
          onLayout={(e) => {
            // Every row of a plain grid is the same size; any one of them gives the steps.
            const { width: w, height: h } = e.nativeEvent.layout;
            geo.current = { step: (w + GRID_GAP) / columns, rowStep: h + GRID_GAP };
          }}>
          {row.items.map((item) => (
            <FlipCell key={item.key} id={item.key} index={index.get(item.key) ?? 0} flip={flip} place={place} style={styles.gridCell}>
              <PosterCard
                item={item}
                state={kit.stateOf(item)} match={(item.id ? kit.scores.get(item.id) : null) ?? item.match ?? null} actions={kit.actions}
              />
            </FlipCell>
          ))}
          {/* Empty cells, so a short last row keeps the column width. */}
          {Array.from({ length: columns - row.items.length }, (_, i) => <View key={`pad${i}`} style={styles.gridCell} />)}
        </View>
      )}
    />
  );
  if (!withNav) return grid;
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      {grid}
      <ScrollView style={styles.sectionNav} contentContainerStyle={{ paddingVertical: 24, gap: 2 }} showsVerticalScrollIndicator={false}>
        {sections!.map((s, i) => {
          const active = (inView ?? sections![0].key) === s.key;
          const at = sections!.findIndex((x) => x.key === (inView ?? sections![0].key));
          // Further from the month in view, smaller and fainter, as the site's did.
          const d = Math.min(Math.abs(i - at) / 4, 1);
          const ease = d * d * (3 - 2 * d);
          return (
            <Pressable key={s.key} onPress={() => jump(s.key)} accessibilityRole="button" accessibilityLabel={t('Jump to {section}', { section: s.label })}
              style={(state) => [styles.sectionNavItem, (state as { hovered?: boolean }).hovered && { backgroundColor: color.neutral800 }]}>
              <Text style={[type.caption, { textAlign: 'right', color: color.textPrimary, opacity: active || s.current ? 1 : 1 - ease * 0.65, transform: [{ scale: 1 - ease * 0.22 }], fontFamily: s.current ? font.sansBold : undefined }]} numberOfLines={1}>
                {/^\d{4}-\d{2}$/.test(s.key) ? monthShortLabel(s.key) : shortSection(s.label)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const MONTH_ABBR: Record<string, string> = { JANUARY: 'Jan', FEBRUARY: 'Feb', MARCH: 'Mar', APRIL: 'Apr', MAY: 'May', JUNE: 'Jun', JULY: 'Jul', AUGUST: 'Aug', SEPTEMBER: 'Sep', OCTOBER: 'Oct', NOVEMBER: 'Nov', DECEMBER: 'Dec' };
/** "OCTOBER 2026" as "Oct 26", the scrubber's form; anything else as it is. */
export function shortSection(label: string): string {
  const m = /^([A-Za-z]+) (\d{4})$/.exec(label.trim());
  const abbr = m ? MONTH_ABBR[m[1].toUpperCase()] : null;
  return abbr ? `${abbr} ${m![2].slice(2)}` : label;
}

/** "OCTOBER 2026" with a rule beside it. The current month is a gold pill. */
export function MonthDivider({ label, past, current }: { label: string; past?: boolean; current?: boolean }) {
  return (
    <View style={styles.divider}>
      {current ? (
        <View style={styles.dividerNow}><Text style={[styles.dividerText, { color: color.textOnAccent }]}>{label}</Text></View>
      ) : (
        <Text style={[styles.dividerText, { color: past ? color.neutral400 : color.textSecondary }]}>{label}</Text>
      )}
      <View style={[styles.dividerRule, { backgroundColor: current ? 'rgba(200,162,75,0.3)' : past ? color.border : color.borderStrong }]} />
    </View>
  );
}

const styles = { ...cardStyles, ...StyleSheet.create({
  barBtnOn: { backgroundColor: color.accentSubtle, borderColor: color.accentSubtle },
  sectionNav: { width: 96, flexGrow: 0, paddingLeft: 16 },
  sectionNavItem: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.sm },
  gridRow: { flexDirection: 'row', gap: GRID_GAP, marginBottom: GRID_GAP },
  gridCell: { flex: 1, minWidth: 0 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8, marginTop: 8, marginBottom: 8 },
  dividerText: { fontFamily: font.sansBold, fontSize: 12, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  dividerNow: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, backgroundColor: color.accent },
  dividerRule: { flex: 1, height: 1 },
}) };
