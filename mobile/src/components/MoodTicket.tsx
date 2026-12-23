// What a title does for you and how much time it takes, as one slim ticket
// under Rate and Save (docs/community-votes.md, Nils's mockup, 2026-12-23).
//
// It only says something. Nothing here is a button: a tap that led to Discovery
// would take people off the page by accident (Nils, 2026-12-23).
//
// Rendered on a server too, for the website's static page.

import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { isPace, parseMoods } from '@/lib/moodPace';
import { MoodGlyph, PACE_DOT } from '~/components/moodGlyph';
import type { ItemDetail } from '~/lib/api';
import { MOOD_DOES, PACE_NAME } from '~/lib/moodPick';
import { color, font, radius } from '~/theme';

const GLYPH_SIZE = 26;
const NOTCH = 14;

/** Nothing for a title whose mood and pace are both unknown: an empty ticket reads as a broken one. */
export function MoodTicket({ moodPace }: { moodPace: ItemDetail['moodPace'] }) {
  const moods = parseMoods(moodPace?.moods);
  const pace = isPace(moodPace?.pace) ? moodPace.pace : null;
  if (!moods.length && !pace) return null;
  const small = moods.length > 3 && styles.small;
  return (
    <View style={styles.ticket}>
      {moods.length ? (
        <View style={styles.moods}>
          {moods.map((m) => (
            <View key={m} style={styles.cell}>
              <MoodGlyph mood={m} size={GLYPH_SIZE} tint={color.accent} stroke={2.2} />
              <Text style={[styles.name, small]}>{MOOD_DOES[m]}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {moods.length && pace ? (
        // The box takes the ticket's height; an Svg in the row would bring a height of its own.
        <View style={styles.tear}>
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Line x1={1} y1={1} x2={1} y2="100%" stroke="rgba(237,231,220,0.24)" strokeWidth={2} strokeDasharray="0 5" strokeLinecap="round" />
          </Svg>
        </View>
      ) : null}
      {pace ? (
        <View style={[styles.cell, moods.length > 0 && styles.pace]}>
          <View style={styles.dotBox}><View style={{ width: PACE_DOT[pace], height: PACE_DOT[pace], borderRadius: radius.full, backgroundColor: color.accent }} /></View>
          <Text style={[styles.name, small]}>{PACE_NAME[pace]}</Text>
        </View>
      ) : null}
      {/* The notches: two circles of the page's own colour, half outside. */}
      <View style={[styles.notch, { left: -NOTCH / 2 }]} />
      <View style={[styles.notch, { right: -NOTCH / 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: { flexDirection: 'row', width: '100%', maxWidth: 480, backgroundColor: '#1B1713', borderRadius: radius.md, overflow: 'hidden' },
  moods: { flex: 1, minWidth: 0, flexDirection: 'row', paddingLeft: 8 },
  cell: { flex: 1, minWidth: 0, alignItems: 'center', gap: 7, paddingVertical: 12, paddingHorizontal: 3 },
  pace: { flexGrow: 0, flexShrink: 0, flexBasis: 100, paddingLeft: 6, paddingRight: 10 },
  // The biggest circle is taller than a glyph: it may stand over its box, never move the name.
  dotBox: { height: GLYPH_SIZE, justifyContent: 'center' },
  name: { fontFamily: font.serif, fontSize: 13, lineHeight: 15, color: color.textPrimary, textAlign: 'center' },
  small: { fontSize: 11.5, lineHeight: 14 },
  tear: { width: 2, marginVertical: 10 },
  notch: { position: 'absolute', top: '50%', marginTop: -NOTCH / 2, width: NOTCH, height: NOTCH, borderRadius: radius.full, backgroundColor: color.surface },
});
