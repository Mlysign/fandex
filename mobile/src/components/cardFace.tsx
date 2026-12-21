// What a poster card and a rail look like, with nothing that needs the app.
//
// components/cards.tsx is the app's: its cards follow a link through the
// router and act on your rows. This module is the half a server can render:
// the card's face, a rail's frame, and the static card, rail and grid the
// website's build draws with them (mobile/web/render.tsx). No router, no
// database, no session, no hooks but useState and useRef (the press scale in
// components/pressFeel.ts, plain react-native). ⚠️ Keep it that way: importing
// anything that reaches expo-router here breaks the site's build.

import { Bookmark, ChevronLeft, ChevronRight, Star } from 'lucide-react-native';
import { Children, isValidElement, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { Animated, FlatList, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent, type NativeScrollEvent, type NativeSyntheticEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Img } from '~/components/Img';
import { CommunityScore } from '~/components/kit';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { RecIcon, recIconWidth, SEAL_BAND_TONE } from '~/components/RecSeal';
import { TypeIcon } from '~/components/Logo';
import { cardHref } from '~/lib/cardHref';
import type { CardItem, CardMatch } from '~/lib/cards';
import { cardDate } from '~/lib/dates';
import { REC_NAME } from '~/lib/recommend';
import { TYPE_ICONS } from '~/lib/typeIcons';
import type { MediaType } from '@/types';
import { breakpoint, color, font, radius, type, TYPE_LABEL, TYPE_NOUN } from '~/theme';
import { t } from '~/lib/i18n';

/** Fewer crowd votes than this is no crowd rating on a card: an unreleased film read 9.0 off a handful of festival votes (2026-10-23). */
const MIN_CROWD_VOTES = 20;

/**
 * Whether a card prints its title under the poster. Off since 0.3.43, a trial
 * Nils kept the same day (2026-11-07): the poster names the title almost always, the line
 * was often cut short, and the card is a line shorter without it. The title
 * stays in the card's label for a screen reader and in the poster's alt text,
 * and a card with no poster prints it on the blank poster. Set true to undo.
 */
export const CARD_TITLE = false;

/** The seal on a card: 36 px, half on the poster and half on the card (Nils's D5, 2026-11-28). */
const CARD_SEAL = 36;
/**
 * Every seal's centre, from the card's right edge: the plain seal's edge 11 px in from the
 * card's side, as Nils's pick D4 drew it (2026-11-29, "on the edge on the right side"). VERY
 * HIGH's tails (1.6 times the width) then end at the card's side.
 */
const SEAL_CENTRE = 11 + CARD_SEAL / 2;

/** What PosterCard and StaticPosterCard share: everything but how the card is followed and its bar. */
export function CardFace({ item, match, link, bar, style, dateText, explain }: {
  item: CardItem;
  /** In place of the month and year: a calendar page names the day. */
  dateText?: string;
  /** Your match for it, when there is one. The crowd's rating is shown otherwise. */
  match: CardMatch | null;
  link: { anchor: object | null; onPress?: (e?: GestureResponderEvent) => void };
  bar: ReactNode;
  style?: StyleProp<ViewStyle>;
  /**
   * The app's score explainer (cards.tsx): told when the pointer rests on the
   * card or leaves it, with the card's place on screen, and when it is long
   * pressed. A static page has none.
   */
  explain?: { hover: (on: boolean, at?: { left: number; right: number; top: number }) => void; longPress: () => void };
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const box = useRef<View>(null);
  const placeOf = () => {
    const r = (box.current as unknown as { getBoundingClientRect?: () => DOMRect } | null)?.getBoundingClientRect?.();
    return r ? { left: r.left, right: r.right, top: r.top } : undefined;
  };
  // The whole card sinks under the finger, the bar with it, and pops on a tap (components/pressFeel.ts).
  const press = usePressScale(PRESS.card);
  const TypeGlyph = TYPE_ICONS[item.type as MediaType] as typeof TYPE_ICONS[MediaType] | undefined;
  // A new season's card (lib/cards.ts premiereCard) and a trending show whose
  // season is out (lib/useHomeRails.ts) both say "Season n". It goes in the
  // type chip, never as a line under the poster: that made the card taller
  // than its neighbours and broke the grid's rows.
  const season = item.season ? t('Season {n}', { n: item.season }) : item.role && /^Season \d+$/.test(item.role) ? item.role : null;
  // In a franchise's rail the same place says which part of its series the title is: "Part 2",
  // "Novella", "Spin-off" (lib/seriesParts.ts, 2026-11-29). A card prints no title, so without
  // it nothing on the card says which comes first.
  const chipNote = season ?? item.part?.label ?? null;
  const sealWidth = match ? recIconWidth(match.level ?? null, CARD_SEAL) : 0;
  // The seal's lower half hangs into the card's body: the lines there end before it.
  const sealRoom = match ? { marginRight: SEAL_CENTRE + sealWidth / 2 + 6 - cardStyles.body.paddingHorizontal } : null;
  return (
    <Animated.View ref={box} style={[cardStyles.card, hovered && { borderColor: color.borderStrong }, style, { transform: [{ scale: press.scale }] }]}>
      <Pressable
        {...link.anchor}
        onPress={link.onPress ? (e) => { press.pop(); link.onPress?.(e); } : undefined}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onLongPress={explain?.longPress}
        onHoverIn={() => { setHovered(true); explain?.hover(true, placeOf()); }}
        onHoverOut={() => { setHovered(false); explain?.hover(false); }}
        accessibilityRole="link"
        accessibilityLabel={t('{title}, view details', { title: `${item.title}${item.part ? `, ${item.part.label}` : ''}` })}>
        <View style={cardStyles.poster}>
          {item.posterUrl && !imgFailed ? (
            <Img uri={item.posterUrl} width={200} alt={item.title} style={cardStyles.fill} onError={() => setImgFailed(true)} />
          ) : (
            <View style={[cardStyles.fill, cardStyles.posterEmpty]}>
              <TypeIcon type={item.type} size={28} tint={color.textMuted} />
              {CARD_TITLE
                ? <Text style={{ fontFamily: font.sansBold, fontSize: 24, color: color.textMuted }}>{item.title[0]}</Text>
                // No poster and no title line: the blank poster is the only place left to name it.
                : <Text numberOfLines={4} style={[type.serifSm, cardStyles.posterTitle]}>{item.title}</Text>}
            </View>
          )}
          {/* The type in its colour as an icon, then its word; a new season rides in the same chip (Nils's C2, 2026-11-07). */}
          <View style={cardStyles.typeChip}>
            {TypeGlyph ? <TypeGlyph size={11} color={color.media[item.type] ?? color.textSecondary} strokeWidth={2.2} /> : null}
            <Text style={[type.micro, { color: color.textPrimary }]}>{TYPE_NOUN[item.type] ?? item.type}</Text>
            {chipNote ? (
              <>
                <View style={cardStyles.chipRule} />
                <Text style={[type.micro, { color: color.textPrimary }]}>{chipNote}</Text>
              </>
            ) : null}
          </View>
        </View>
        <View style={cardStyles.body}>
          {/* Your score, in the seal that says how strongly Fandex recommends the title, across the poster's
              lower edge (Nils's D5, 2026-11-28). Every seal's centre is on one line, with or without tails. */}
          {match ? (
            <View pointerEvents="none" style={[cardStyles.seal, { right: SEAL_CENTRE - sealWidth / 2 }]}>
              <RecIcon
                level={match.level ?? null} text={String(Math.round(match.score))} size={CARD_SEAL} tone={SEAL_BAND_TONE[match.band]}
                says={`${t('Your Fandex Score {score}', { score: Math.round(match.score) })}${match.level != null ? `. ${REC_NAME[match.level]}` : ''}`}
              />
            </View>
          ) : null}
          {CARD_TITLE ? <Text numberOfLines={1} style={type.serifSm}>{item.title}</Text> : null}
          {item.role && item.role !== season ? <Text numberOfLines={1} style={[type.caption, cardStyles.role, !CARD_TITLE && { marginTop: 0 }, sealRoom]}>{item.role}</Text> : null}
          <View style={[cardStyles.metaRow, sealRoom]}>
            <Text numberOfLines={1} style={[type.meta, { flexShrink: 1 }]}>{dateText ?? cardDate(item.releaseDate)}</Text>
            {!match && item.communityScore != null && (item.communityVotes == null || item.communityVotes >= MIN_CROWD_VOTES) ? <CommunityScore score={item.communityScore} /> : null}
          </View>
        </View>
      </Pressable>
      <View style={cardStyles.barWrap}>{bar}</View>
    </Animated.View>
  );
}

/**
 * A rail's title row: serif title, an optional FOR YOU pill, and whatever goes on the right.
 * `note`: one quiet line under it, for a rail that owes a reason (the Recommendations page's "Because you seek out …").
 */
export function RailTitle({ title, forYou, action, note }: { title: string; forYou?: boolean; action?: ReactNode; note?: string }) {
  return (
    <>
      <View style={[cardStyles.railHead, note ? { marginBottom: 2 } : null]}>
        <View style={cardStyles.railTitle}>
          {/* An <h2> on the web: as a bare header it was a third <h1> on every title page (2026-10-23). */}
          <Text accessibilityRole="header" {...({ 'aria-level': 2 } as object)} style={type.serifMd}>{title}</Text>
          {forYou ? <View style={cardStyles.forYou}><Text style={[type.micro, { color: color.accent }]}>{t('For you')}</Text></View> : null}
        </View>
        {action}
      </View>
      {note ? <Text style={[type.caption, cardStyles.railNote]}>{note}</Text> : null}
    </>
  );
}

/** A titled row that scrolls sideways. `headless`: the page already titles it, so `title` only names the arrows. */
export function RailFrame({ title, forYou, action, headless, note, children }: { title: string; forYou?: boolean; action?: ReactNode; headless?: boolean; note?: string; children: ReactNode }) {
  // The site's chevrons (Rail.tsx): on a wide window, fading in while the
  // pointer is over the rail, each a step of 320 px. A phone scrolls by finger.
  const { width } = useWindowDimensions();
  const wide = width >= breakpoint.md;
  const [hovering, setHovering] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const list = useRef<FlatList<ReactNode>>(null);
  const x = useRef(0);
  const step = (dir: 1 | -1) => {
    const to = Math.max(0, x.current + dir * 320);
    if (list.current) list.current.scrollToOffset({ offset: to, animated: true });
    else scroller.current?.scrollTo({ x: to, animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => { x.current = e.nativeEvent.contentOffset.x; };
  // On a device a rail is a windowed list: only the cards near the screen are
  // mounted and hold a decoded poster. Home drew 65 cards at once, three a
  // rail in view, and their posters queued ahead of the ones on screen (RV31,
  // 2026-10-23). A browser and a server render every card: the static page's
  // HTML needs them all, and a browser loads an image only when it is near.
  const cells = Platform.OS === 'web' ? null : Children.toArray(children);
  return (
    <View>
      {headless ? null : <RailTitle title={title} forYou={forYou} action={action} note={note} />}
      <View
        style={{ position: 'relative' }}
        {...(wide ? ({ onPointerEnter: () => setHovering(true), onPointerLeave: () => setHovering(false) } as object) : null)}>
        {cells ? (
          <FlatList
            ref={list} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={cardStyles.railList}
            data={cells} keyExtractor={(cell, i) => (isValidElement(cell) && cell.key != null ? String(cell.key) : String(i))}
            renderItem={({ item }) => item as ReactElement}
            // A spacer, not the row's gap: the list's stand-ins for unmounted cards would take a gap too.
            ItemSeparatorComponent={RailGap}
            initialNumToRender={4} maxToRenderPerBatch={4} windowSize={3}
            onScroll={onScroll} scrollEventThrottle={64}
          />
        ) : (
          <ScrollView
            ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={cardStyles.railRow}
            onScroll={onScroll} scrollEventThrottle={64}>
            {children}
          </ScrollView>
        )}
        {wide ? (
          <>
            <RailArrow dir={-1} title={title} shown={hovering} onPress={() => step(-1)} />
            <RailArrow dir={1} title={title} shown={hovering} onPress={() => step(1)} />
          </>
        ) : null}
      </View>
    </View>
  );
}

function RailGap() {
  return <View style={{ width: cardStyles.railRow.gap }} />;
}

function RailArrow({ dir, title, shown, onPress }: { dir: 1 | -1; title: string; shown: boolean; onPress: () => void }) {
  const Icon = dir < 0 ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={dir < 0 ? t('Scroll {title} left', { title }) : t('Scroll {title} right', { title })}
      pointerEvents={shown ? 'auto' : 'none'}
      style={[cardStyles.railArrow, dir < 0 ? { left: -18 } : { right: -18 }, { opacity: shown ? 1 : 0 }]}>
      <Icon size={16} color={color.textPrimary} />
    </Pressable>
  );
}

/**
 * The card for a page with no app behind it: the website's static pages, which
 * a server renders and nothing runs on. The same face, a plain link, and the
 * bar a signed-out visitor sees, whose two buttons lead to sign-in (/profile).
 */
export function StaticPosterCard({ item, style, dateText }: { item: CardItem; style?: StyleProp<ViewStyle>; dateText?: string }) {
  const bar = (
    <View style={cardStyles.bar}>
      <Pressable {...({ href: '/profile' } as object)} accessibilityRole="link" accessibilityLabel={t('Sign in to rate this')}
        style={[cardStyles.barBtn, { flex: 1 }, cardStyles.barBtnIdle]}>
        <Star size={14} color={color.textPrimary} fill="none" />
        <Text style={[type.label, { color: color.textPrimary }]}>{t('Rate')}</Text>
      </Pressable>
      <Pressable {...({ href: '/profile' } as object)} accessibilityRole="link" accessibilityLabel={t('Sign in to add this to your wishlist')}
        style={[cardStyles.barBtn, { width: 32 }, cardStyles.barBtnIdle]}>
        <Bookmark size={14} color={color.textSecondary} fill="none" />
      </Pressable>
    </View>
  );
  return <CardFace item={item} match={null} link={{ anchor: { href: cardHref(item) } }} style={style} bar={bar} dateText={dateText} />;
}

/** The rail's quiet "See all" pill as a plain link: cards.tsx's SeeAll, without the router. */
export function StaticSeeAll({ href }: { href: string }) {
  return (
    <Pressable {...({ href } as object)} accessibilityRole="link" style={cardStyles.seeAll}>
      <Text style={[type.caption, { color: color.textSecondary }]}>{t('See all')}</Text>
    </Pressable>
  );
}

/** A rail of static cards, 150 px each: the item page's rails and the home page's on the website's static pages. */
export function StaticRail({ title, items, seeAllHref }: { title: string; items: CardItem[]; seeAllHref?: string }) {
  return (
    <RailFrame title={title} action={seeAllHref ? <StaticSeeAll href={seeAllHref} /> : undefined}>
      {items.map((item) => <StaticPosterCard key={item.key} item={item} style={{ width: 150 }} />)}
    </RailFrame>
  );
}

/**
 * The grid for a static page: StaticPosterCards in rows that wrap, inside the
 * same content box PosterGrid uses. A server cannot measure the window, so the
 * column count comes from STATIC_GRID_CSS, which the page must carry.
 */
export function StaticGrid({ items, header, footer, dateOf }: { items: CardItem[]; header?: ReactNode; footer?: ReactNode; dateOf?: (item: CardItem) => string }) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={cardStyles.gridContent}>
      {header}
      <View {...({ dataSet: { grid: 'static' } } as object)} style={cardStyles.staticGrid}>
        {items.map((item) => <StaticPosterCard key={item.key} item={item} dateText={dateOf?.(item)} />)}
      </View>
      {footer}
    </ScrollView>
  );
}

/** gridColumns (cards.tsx) as CSS: 2 columns, then 3, 4, 5 and 6 at the same widths, with PosterGrid's 16 px gap. */
export const STATIC_GRID_CSS = [[0, 2], [breakpoint.sm, 3], [breakpoint.md, 4], [breakpoint.lg, 5], [breakpoint.xl, 6]]
  .map(([min, n]) => {
    const rule = `[data-grid="static"]>*{width:calc((100% - ${(n - 1) * 16}px)/${n})}`;
    return min ? `@media (min-width:${min}px){${rule}}` : rule;
  }).join('');

/** The card's and the rail's styles. cards.tsx spreads these into its own. */
export const cardStyles = StyleSheet.create({
  seeAll: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.full, borderWidth: 1, borderColor: color.border },
  fill:{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  card: { backgroundColor: color.surfaceElevated, borderWidth: 1, borderColor: color.border, borderRadius: radius.md },
  poster: {
    width: '100%', aspectRatio: 2 / 3, overflow: 'hidden', backgroundColor: color.neutral800,
    borderTopLeftRadius: radius.md - 1, borderTopRightRadius: radius.md - 1,
  },
  posterEmpty: { alignItems: 'center', justifyContent: 'center', gap: 4 },
  posterTitle: { color: color.textSecondary, textAlign: 'center', paddingHorizontal: 12, marginTop: 6 },
  typeChip: {
    position: 'absolute', top: 8, left: 8, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingLeft: 6, paddingRight: 8, paddingVertical: 4, borderRadius: radius.full, backgroundColor: color.scrimChip,
  },
  // The thin line between the type and a season inside the type chip.
  chipRule: { width: 1, height: 9, backgroundColor: color.borderStrong },
  body: { paddingHorizontal: 10, paddingTop: 10, gap: 7 },
  // Half above the body's top edge, which is the poster's lower edge.
  seal: { position: 'absolute', top: -CARD_SEAL / 2, zIndex: 1 },
  // Under the name, in the body's own gap: the part somebody had in the title (a person's or a studio's page).
  role: { marginTop: -3, color: color.textSecondary },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 21 },
  barWrap: { paddingHorizontal: 10, paddingTop: 7, paddingBottom: 10 },
  bar: { flexDirection: 'row', gap: 6 },
  barBtn: { height: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.sm, borderWidth: 1 },
  barBtnIdle: { backgroundColor: color.fillIdle, borderColor: color.fillIdleBorder },
  railHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12, paddingHorizontal: 4 },
  railTitle: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  railNote: { marginBottom: 12, paddingHorizontal: 4 },
  forYou: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.full, backgroundColor: color.accentSubtle },
  railRow: { gap: 12, paddingBottom: 4 },
  railList: { paddingBottom: 4 },
  railArrow: {
    position: 'absolute', top: '50%', marginTop: -18, width: 36, height: 36, borderRadius: radius.full, zIndex: 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: color.surfaceOverlay, borderWidth: 1, borderColor: color.border,
    shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
  },
  gridContent: { width: '100%', maxWidth: 1152, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 16, paddingBottom: 44 },
  staticGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
});
