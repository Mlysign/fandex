// A title's tag, drawn as a luggage tag: pointed at the left, with its hole
// (Nils's mockup, 2026-12-23). Its hole is lit for one you said yes to, a line
// runs through one you said no to, and one only you see so far is fainter.
//
// Rendered on a server too, for the website's static page.

import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { color, font } from '~/theme';

const H = 32;
const POINT = 9;
// Opaque on purpose: the point and the body are two shapes, and see-through ones would show their seam.
const FILL = { genre: '#2F2717', tag: '#27231B', faint: '#1B1916' };
const INK = { genre: '#DDBB6B', tag: '#D3C6A9' };

export function LuggageTag({ label, genre = false, mine = 0, onlyMine = false, note }: {
  label: string; genre?: boolean; mine?: number; onlyMine?: boolean;
  /** "1 of 3", beside one only you see so far. */
  note?: string | null;
}) {
  const fill = onlyMine ? FILL.faint : genre ? FILL.genre : FILL.tag;
  return (
    <View style={styles.tag}>
      <Svg width={POINT + 1} height={H} style={styles.point}><Path d={`M${POINT + 1} 0H${POINT}L0 ${H / 2}L${POINT} ${H}H${POINT + 1}Z`} fill={fill} /></Svg>
      <View style={[styles.body, { backgroundColor: fill }]}>
        <View style={[styles.halo, mine > 0 && { backgroundColor: 'rgba(200,162,75,0.35)' }]}>
          <View style={[styles.hole, mine > 0 && { backgroundColor: color.accent }]} />
        </View>
        <Text numberOfLines={1} style={[styles.label, { color: mine < 0 ? color.textSecondary : genre ? INK.genre : INK.tag }, mine < 0 && styles.struck]}>{label}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', height: H, maxWidth: '100%' },
  // One pixel under the body, so no line shows between them.
  point: { marginRight: -1 },
  body: { flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 1, paddingRight: 11, borderTopRightRadius: 5, borderBottomRightRadius: 5 },
  halo: { width: 12, height: 12, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  hole: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.surface },
  label: { flexShrink: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 18 },
  struck: { textDecorationLine: 'line-through' },
  note: { fontFamily: font.mono, fontSize: 10, lineHeight: 14, color: '#B3A899' },
});
