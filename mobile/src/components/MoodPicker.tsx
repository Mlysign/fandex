// Discovery's two questions (docs/mood-picker.md, Nils, 2026-12-23): moods as
// a row of tickets, and time as four growing circles on a ruler. Picking either
// narrows the page; picking the lit one again takes it back.

import { X } from 'lucide-react-native';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { MOODS, PACES, type Mood, type Pace } from '@/lib/moodPace';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { toggled } from '~/lib/a11y';
import { haptics } from '~/lib/feel';
import { MOOD_NAME, PACE_NAME, PACE_RANGE, picked, pickName, type MoodPick } from '~/lib/moodPick';
import { color, font, radius, type } from '~/theme';
import { t } from '~/lib/i18n';

/** One drawing a mood, in a 40 by 40 box. */
const GLYPH: Record<Mood, string[]> = {
  calm: ['M32 8C16 8 8 15 8 25c0 3 1 5 2 6 12 3 22-5 22-23z', 'M6 35c3-8 9-14 17-18'],
  cheer: ['M6 20a14 14 0 1 0 28 0a14 14 0 1 0-28 0', 'M11.5 21h17a8.5 8.5 0 0 1-17 0z', 'M12.5 15.5q2-2.5 4 0', 'M23.5 15.5q2-2.5 4 0'],
  heart: ['M20 34C10 27 5 21 5 14.5A7.5 7.5 0 0 1 20 12a7.5 7.5 0 0 1 15 2.5C35 21 30 27 20 34z'],
  brain: ['M15 28c0-4-5-6-5-12a10 10 0 0 1 20 0c0 6-5 8-5 12z', 'M16 32.5h8', 'M18 36h4', 'M20 28v-8', 'M16.5 17l3.5 3 3.5-3'],
  twist: ['M20 20a2 2 0 0 1 4 0a5 5 0 0 1-9 2a8 8 0 0 1 9-11a11 11 0 0 1 6 17a14 14 0 0 1-22-3a15 15 0 0 1 3-17'],
  away: ['M4 33l11-17 6 9 4-6 11 14z', 'M15 16V6', 'M15 6l8 3-8 3'],
  suspense: ['M4 20h7l3-10 5 21 5-17 3 6h9'],
  scare: ['M8 35V18a12 12 0 0 1 24 0v17l-4-3.5-4 3.5-4-3.5-4 3.5-4-3.5z', 'M15.5 17v3', 'M24.5 17v3', 'M17.5 26q2.5-2.5 5 0'],
  excite: ['M23 4L9 22h9l-2 14 15-19h-10z'],
};

/** Wide enough to read on a phone, where the row swipes; on a desktop all nine fit the page's column, since a mouse has no swipe. */
const TICKET_W = 112;
const TICKET_W_WIDE = 102;
const WIDE_FROM = 1024;
const TICKET_H = 98;
/** Where the ticket tears: the notches in its sides and the dotted line between them. */
const TEAR = 59;
const ticketPath = (w: number) => `M11 1H${w - 11}a10 10 0 0 1 10 10V53a6 6 0 0 0 0 12V87a10 10 0 0 1-10 10H11a10 10 0 0 1-10-10V65a6 6 0 0 0 0-12V11a10 10 0 0 1 10-10Z`;

function Ticket({ mood, on, width, onPress }: { mood: Mood; on: boolean; width: number; onPress: () => void }) {
  const press = usePressScale(PRESS.card);
  const ink = on ? color.textOnAccent : color.textPrimary;
  return (
    <Pressable
      onPress={() => { press.pop(); haptics.chip(); onPress(); }} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      accessibilityRole="button" accessibilityLabel={MOOD_NAME[mood]} {...toggled(on)}>
      <Animated.View style={[styles.ticket, { width, transform: [{ scale: press.scale }] }]}>
        <Svg width={width} height={TICKET_H} viewBox={`0 0 ${width} ${TICKET_H}`} style={StyleSheet.absoluteFill}>
          <Path d={ticketPath(width)} fill={on ? color.accent : color.surfaceElevated} stroke={on ? color.accent : color.borderStrong} />
          <Path d={`M12 ${TEAR}H${width - 12}`} stroke={on ? 'rgba(16,14,12,0.5)' : 'rgba(237,231,220,0.22)'} strokeDasharray="2 4" strokeLinecap="round" />
        </Svg>
        <View style={styles.glyph}>
          <Svg width={34} height={34} viewBox="0 0 40 40">
            {GLYPH[mood].map((d) => <Path key={d} d={d} fill="none" stroke={on ? color.textOnAccent : color.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />)}
          </Svg>
        </View>
        <View style={styles.stub}><Text numberOfLines={2} style={[styles.name, styles.ticketName, { color: ink }]}>{MOOD_NAME[mood]}</Text></View>
      </Animated.View>
    </Pressable>
  );
}

/** How wide each circle is: the time grows, and so does the mark. */
const DOT: Record<Pace, number> = { bite: 12, sitting: 19, weekend: 27, lost: 36 };
const HALO = 4;

function Stop({ pace, on, onPress }: { pace: Pace; on: boolean; onPress: () => void }) {
  const press = usePressScale(PRESS.chip);
  const size = DOT[pace];
  return (
    <Pressable
      onPress={() => { press.pop(); haptics.chip(); onPress(); }} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      accessibilityRole="button" accessibilityLabel={`${PACE_NAME[pace]}, ${PACE_RANGE[pace]}`} {...toggled(on)}
      style={styles.stop}>
      <View style={styles.dotBox}>
        {/* The ring round the circle is the page's colour until it is picked, so the ruler stops short of it. */}
        <Animated.View style={{ padding: HALO, borderRadius: radius.full, backgroundColor: color.surface, transform: [{ scale: press.scale }] }}>
          {on ? <View style={[StyleSheet.absoluteFill, { borderRadius: radius.full, backgroundColor: 'rgba(200,162,75,0.22)' }]} /> : null}
          <View style={{ width: size, height: size, borderRadius: radius.full, borderWidth: 1.5, borderColor: color.accent, backgroundColor: on ? color.accent : color.surface }} />
        </Animated.View>
      </View>
      <Text numberOfLines={2} style={[styles.name, on && { color: color.accent }]}>{PACE_NAME[pace]}</Text>
      <Text numberOfLines={1} style={styles.range}>{PACE_RANGE[pace]}</Text>
    </Pressable>
  );
}

/** The two questions. `bleed`: how far the page's own padding reaches, which the tickets scroll out into. */
export function MoodPicker({ pick, onPick, onClear, moods, paces, bleed }: {
  pick: MoodPick; onPick: (next: MoodPick) => void; onClear: () => void;
  /** Whether the question has any answer to give yet (`MoodPaces`). */
  moods: boolean; paces: boolean; bleed: number;
}) {
  const width = useWindowDimensions().width >= WIDE_FROM ? TICKET_W_WIDE : TICKET_W;
  const clear = picked(pick) ? (
    <Pressable onPress={() => { haptics.tap(); onClear(); }} accessibilityRole="button" accessibilityLabel={t('Clear {choice}', { choice: pickName(pick) })} hitSlop={12}>
      <Text style={[type.labelLg, { color: color.accent }]}>{t('Clear')}</Text>
    </Pressable>
  ) : null;
  return (
    <View style={{ gap: 20 }}>
      {moods ? (
        <View style={{ gap: 10 }}>
          <View style={styles.head}><Text accessibilityRole="header" {...H2} style={styles.question}>{t('What are you in the mood for?')}</Text>{clear}</View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -bleed }} contentContainerStyle={{ gap: 8, paddingHorizontal: bleed }}>
            {MOODS.map((m) => <Ticket key={m} mood={m} width={width} on={pick.mood === m} onPress={() => onPick({ ...pick, mood: pick.mood === m ? null : m })} />)}
          </ScrollView>
        </View>
      ) : null}
      {paces ? (
        <View style={{ gap: 4 }}>
          <View style={styles.head}><Text accessibilityRole="header" {...H2} style={styles.question}>{t('How much time do you have?')}</Text>{moods ? null : clear}</View>
          <View style={styles.scale}>
            <View pointerEvents="none" style={styles.ruler}>
              <Svg width="100%" height={5}><Line x1="0" y1="2.5" x2="100%" y2="2.5" stroke="rgba(237,231,220,0.2)" strokeWidth={5} strokeDasharray="1 7" /></Svg>
            </View>
            {PACES.map((p) => <Stop key={p} pace={p} on={pick.pace === p} onPress={() => onPick({ ...pick, pace: pick.pace === p ? null : p })} />)}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** What the page is narrowed to, in its header once the questions have scrolled away. A tap clears it. */
export function MoodPill({ pick, onClear }: { pick: MoodPick; onClear: () => void }) {
  const press = usePressScale(PRESS.chip);
  return (
    <Pressable
      onPress={() => { haptics.tap(); onClear(); }} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      accessibilityRole="button" accessibilityLabel={t('Clear {choice}', { choice: pickName(pick) })} style={{ flexShrink: 1 }}>
      <Animated.View style={[styles.pill, { transform: [{ scale: press.scale }] }]}>
        <Text numberOfLines={1} style={[type.labelLg, { color: color.textOnAccent, flexShrink: 1 }]}>{pickName(pick)}</Text>
        <X size={14} color={color.textOnAccent} strokeWidth={2.6} />
      </Animated.View>
    </Pressable>
  );
}

/** A heading of the page in a browser, as a rail's title is (components/cardFace.tsx). */
const H2 = { 'aria-level': 2 } as object;

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 20 },
  question: { fontFamily: font.sansBold, fontSize: 13, lineHeight: 20, color: '#C3B8A8' },
  ticket: { height: TICKET_H },
  glyph: { height: TEAR, alignItems: 'center', justifyContent: 'center' },
  stub: { height: TICKET_H - TEAR, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  name: { fontFamily: font.serif, fontSize: 13.5, lineHeight: 16, color: color.textPrimary, textAlign: 'center' },
  ticketName: { lineHeight: 15, ...(Platform.OS === 'web' ? ({ textWrap: 'balance' } as object) : null) },
  // As wide as a phone, on a desktop too: four circles across a thousand pixels no longer read as one scale.
  scale: { flexDirection: 'row', width: '100%', maxWidth: 480, marginHorizontal: -6 },
  // From the first circle's centre to the last one's: each of the four columns is a quarter.
  ruler: { position: 'absolute', left: '12.5%', right: '12.5%', top: 20 },
  stop: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 2, paddingBottom: 6 },
  dotBox: { height: 45, alignItems: 'center', justifyContent: 'center' },
  range: { ...type.meta, fontSize: 9.5, textAlign: 'center', marginTop: 2 },
  pill: { height: 40, maxWidth: 260, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: color.accent },
});
