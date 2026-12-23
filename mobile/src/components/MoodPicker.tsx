// Discovery's two questions (docs/mood-picker.md, Nils, 2026-12-23): moods as
// a row of tickets, and time as four growing circles on a ruler. Picking either
// narrows the page; picking the lit one again takes it back.

import { X } from 'lucide-react-native';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { MOODS, PACES, type Mood, type Pace } from '@/lib/moodPace';
import { MoodGlyph, PACE_DOT as DOT } from '~/components/moodGlyph';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { toggled } from '~/lib/a11y';
import { haptics } from '~/lib/feel';
import { MOOD_NAME, PACE_NAME, PACE_RANGE, picked, pickName, type MoodPick } from '~/lib/moodPick';
import { color, font, radius, type } from '~/theme';
import { t } from '~/lib/i18n';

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
          <MoodGlyph mood={mood} size={34} tint={on ? color.textOnAccent : color.accent} />
        </View>
        <View style={styles.stub}><Text numberOfLines={2} style={[styles.name, styles.ticketName, { color: ink }]}>{MOOD_NAME[mood]}</Text></View>
      </Animated.View>
    </Pressable>
  );
}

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
