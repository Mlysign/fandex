// The recommendation seal (Nils's pick of 2026-11-28, drafts D and D5 on the
// design board "Fandex: recommendation seal drafts"): one element that holds
// the label (LOW, AVERAGE, HIGH, VERY HIGH) and a number.
//
//   RecMedallion  a facet's own page: the level on the rim, the score impact
//                 in the middle, a ? that opens how the label came about.
//                 A title's page (since 0.3.69): the same, holding the
//                 Fandex Score, in the old score seal's place.
//   RecIcon       a row on Insights, and since 0.3.69 a title's card, where
//                 it holds the Fandex Score across the poster's lower edge:
//                 the same seal small. Under about 60 px rim lettering
//                 cannot be read, so the SHAPE carries the level: a beaded
//                 outline for HIGH and VERY HIGH, two tails left and right on
//                 VERY HIGH only, a plain ring for AVERAGE, a dashed ring for LOW.
//
// The colour is the level's, never a score band's and never a medium's.
//
// The lettering on the rim is set letter by letter, not on a text path: a
// centred text path is drawn differently by the browser and by the phone, and
// the few words it has to set are known.
//
// Plain react-native and react-native-svg: no database, router or window.

import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { Sheet } from '~/components/kit';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { REC_BALANCE, REC_NAME, REC_WORD, type FacetRec, type FacetRecs, type RecLevel } from '~/lib/recommend';
import { signed } from '~/lib/scoreReasons';
import { color, font } from '~/theme';

/** The level's colour: two golds for the recommended steps, the baseline grey, the secondary grey. */
export const REC_TONE: Record<RecLevel, string> = { 3: color.accentHover, 2: color.accent, 1: color.scoreBaseline, 0: color.textSecondary };

/** A number as a seal holds it: one decimal, a real minus, no sign on zero. */
export const sealNumber = (n: number): string => (Math.abs(n) < 0.05 ? '0' : signed(n));

// ── Lettering on an arc ──────────────────────────────────────────────────────

/** Advance widths in em of the capitals the rim sets, Space Grotesk SemiBold. A letter not listed takes 0.64. */
const SANS_ADVANCE: Record<string, number> = { A: 0.68, E: 0.58, G: 0.72, H: 0.71, I: 0.28, L: 0.53, O: 0.74, R: 0.63, V: 0.67, W: 0.95, Y: 0.63, ' ': 0.26 };
const MONO_ADVANCE = 0.6;

/**
 * A word along a circle round (60, 60), centred at the top or at the bottom,
 * upright either way: over the top its feet point at the centre, under the
 * bottom its head does.
 */
function ArcWord({ text, radius, size, spacing, family, fill, at }: {
  text: string; radius: number; size: number; spacing: number; family: string; fill: string; at: 'top' | 'bottom';
}) {
  const advance = (ch: string) => (family === font.mono ? MONO_ADVANCE : SANS_ADVANCE[ch] ?? 0.64) * size;
  const chars = [...text];
  const total = chars.reduce((w, ch) => w + advance(ch), 0) + spacing * (chars.length - 1);
  let run = -total / 2;
  return (
    <>
      {chars.map((ch, i) => {
        const centre = run + advance(ch) / 2;
        run += advance(ch) + spacing;
        if (ch === ' ') return null;
        const a = centre / radius;
        const x = 60 + radius * Math.sin(a);
        const y = at === 'top' ? 60 - radius * Math.cos(a) : 60 + radius * Math.cos(a);
        const turn = ((at === 'top' ? a : -a) * 180) / Math.PI;
        return (
          <SvgText key={`${i}${ch}`} x={x} y={y} fontFamily={family} fontSize={size} fill={fill} textAnchor="middle" transform={`rotate(${turn.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`}>
            {ch}
          </SvgText>
        );
      })}
    </>
  );
}

const SPARK = 'M0,-3.6 L1,-1 L3.6,0 L1,1 L0,3.6 L-1,1 L-3.6,0 L-1,-1Z';

// ── The medallion ────────────────────────────────────────────────────────────

/** The medallion's size on a facet's page. */
export const MEDALLION_SIZE = 108;

export function RecMedallion({ level, value, caption = 'Impact', size = MEDALLION_SIZE, onWhy, says, backed }: {
  /** Null: no label to show (still being worked out, or nothing to go by). The seal is drawn empty. */
  level: RecLevel | null;
  /** What the middle holds: "+1.2" on a facet's page, "69" (the Fandex Score) on a title's. Absent while there is no label. */
  value?: string;
  /** The small word over the number. */
  caption?: string;
  size?: number;
  /** Over a picture (a title's page): a disc in the page colour behind the seal, so its beads hold on any poster. */
  backed?: boolean;
  /** Open how the label came about. With it the seal is a button and wears the ?. */
  onWhy?: () => void;
  /** For a screen reader, in place of the default sentence. */
  says?: string;
}) {
  const press = usePressScale(PRESS.person);
  const tone = level == null ? color.textMuted : REC_TONE[level];
  const veryHigh = level === 3;
  const quiet = level != null && level <= 1;
  const onRim = veryHigh ? color.surface : tone;
  const label = says ?? (level == null ? 'No recommendation yet' : `${REC_NAME[level]}${value ? `. ${caption} ${value}` : ''}${onWhy ? '. Show why' : ''}`);

  const face = (
    <Animated.View style={{ width: size, height: size, transform: [{ scale: press.scale }] }}>
      <Svg width={size} height={size} viewBox="0 0 120 120">
        {backed ? <Circle cx="60" cy="60" r="59.5" fill={color.surface} /> : null}
        {/* The beaded edge: every level but LOW. */}
        {level != null && level > 0 ? (
          <Circle cx="60" cy="60" r="54" fill="none" stroke={tone} strokeWidth={6.4} strokeLinecap="round" strokeDasharray="0.01 12.117" opacity={quiet ? 0.5 : 1} />
        ) : null}
        <Circle cx="60" cy="60" r="53" fill={color.surfaceInset} stroke={tone} strokeWidth={1.2} strokeOpacity={quiet || level == null ? 0.7 : 1} strokeDasharray={level == null ? '2.4 3' : undefined} />
        {veryHigh
          // VERY HIGH: the rim is a solid band and its lettering is cut out of it.
          ? <Circle cx="60" cy="60" r="43.5" fill="none" stroke={tone} strokeWidth={14} />
          : <Circle cx="60" cy="60" r="34.5" fill="none" stroke={tone} strokeWidth={1.3} strokeLinecap="round" strokeDasharray="0.01 3.87" opacity={quiet || level == null ? 0.7 : 1} />}
        {level != null ? (
          <>
            <ArcWord text={REC_WORD[level].toUpperCase()} radius={40.5} size={8.4} spacing={2.6} family={font.sansBold} fill={onRim} at="top" />
            <ArcWord text="RECOMMENDATION" radius={46.8} size={6} spacing={2} family={font.mono} fill={onRim} at="bottom" />
            <G transform="translate(16.5 60)"><Path d={SPARK} fill={onRim} /></G>
            <G transform="translate(103.5 60)"><Path d={SPARK} fill={onRim} /></G>
            {value ? (
              <>
                <SvgText x="60" y="47.5" fontFamily={font.mono} fontSize={5.2} letterSpacing={1.6} fill={color.textSecondary} textAnchor="middle">{caption.toUpperCase()}</SvgText>
                <SvgText x="60" y="72.5" fontFamily={font.serif} fontSize={value.length > 4 ? 21 : value.length <= 2 ? 30 : 26} fill={tone} textAnchor="middle">{value}</SvgText>
              </>
            ) : null}
          </>
        ) : null}
      </Svg>
      {onWhy ? <View style={styles.q}><Text style={styles.qText}>?</Text></View> : null}
    </Animated.View>
  );

  if (!onWhy) return <View accessible accessibilityLabel={label}>{face}</View>;
  return (
    <Pressable onPress={() => { press.pop(); onWhy(); }} onPressIn={press.onPressIn} onPressOut={press.onPressOut} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      {face}
    </Pressable>
  );
}

// ── The icon ─────────────────────────────────────────────────────────────────

/** VERY HIGH's two swallowtails, left and right of a disc centred on (32, 20). */
const TAILS = 'M26,14.5 H1 L6,20 L1,25.5 H26Z M38,14.5 H63 L58,20 L63,25.5 H38Z';

/** How wide the icon is for its height: VERY HIGH carries its tails. */
export const recIconWidth = (level: RecLevel | null, size: number): number => (level === 3 ? size * 1.6 : size);

/**
 * The seal at icon size. `text` is what it holds ("+1.2", "75"). Every level's
 * disc is the same size and sits in the middle of its box, so a column of
 * them lines up whether or not a row has tails.
 */
export function RecIcon({ level, text, size = 34, says }: { level: RecLevel | null; text?: string; size?: number; says?: string }) {
  const tone = level == null ? color.textMuted : REC_TONE[level];
  // With no label yet the number is still the number: readable, in the quiet grey, inside a faint plain ring.
  const ink = level == null ? color.textSecondary : tone;
  const wide = level === 3;
  const cx = wide ? 32 : 20;
  const fontSize = !text ? 0 : text.length <= 2 ? 21 : text.length === 3 ? 17 : text.length === 4 ? 14 : 12;
  return (
    <View accessible accessibilityLabel={says ?? (level == null ? 'No recommendation yet' : `${REC_NAME[level]}${text ? `, ${text}` : ''}`)}>
      <Svg width={recIconWidth(level, size)} height={size} viewBox={wide ? '0 0 64 40' : '0 0 40 40'}>
        {wide ? (
          // The tails sit behind the seal, outlined in the page colour so they hold on a light poster too.
          // The outline is its own path under the fill: a stroke on the fill would eat into the tails.
          <>
            <Path d={TAILS} fill="none" stroke={color.surface} strokeWidth={3.2} strokeLinejoin="round" />
            <Path d={TAILS} fill={tone} />
          </>
        ) : null}
        <Circle cx={cx} cy="20" r="20" fill={color.surface} />
        {level != null && level >= 2 ? (
          <>
            <Circle cx={cx} cy="20" r="17.1" fill="none" stroke={tone} strokeWidth={4} strokeLinecap="round" strokeDasharray="0.01 5.969" />
            <Circle cx={cx} cy="20" r="16.5" fill={color.surfaceInset} stroke={tone} strokeWidth={1.6} />
          </>
        ) : level === 1 ? (
          <Circle cx={cx} cy="20" r="17.1" fill={color.surfaceInset} stroke={tone} strokeWidth={1.5} strokeOpacity={0.85} />
        ) : level === 0 ? (
          <Circle cx={cx} cy="20" r="17.1" fill={color.surfaceInset} stroke={tone} strokeWidth={1.3} strokeDasharray="2.3 2.177" />
        ) : (
          <Circle cx={cx} cy="20" r="17.1" fill={color.surfaceInset} stroke={tone} strokeWidth={1} strokeOpacity={0.6} />
        )}
        {text ? <SvgText x={cx} y={20 + fontSize * 0.35} fontFamily={font.serif} fontSize={fontSize} fill={ink} textAnchor="middle">{text}</SvgText> : null}
      </Svg>
    </View>
  );
}

// ── Why this label ───────────────────────────────────────────────────────────

const KIND_WORD: Record<FacetRec['kind'], string> = { tag: 'tags', person: 'people', company: 'studios', ip: 'franchises' };
const ROLE_WORD: Record<string, string> = { cast: 'Cast', writer: 'Writer', director: 'Director', creator: 'Creator', developer: 'Developer', publisher: 'Publisher', studio: 'Studio', network: 'Network', author: 'Author' };

/** How a facet's label came about: its impact, its pull, the two added, and where the cut-offs sit. */
export function RecWhySheet({ open, onClose, rec, recs, name }: { open: boolean; onClose: () => void; rec: FacetRec | null; recs: FacetRecs | null; name: string }) {
  if (!rec || !recs) return null;
  const [low, high, veryHigh] = recs.cuts;
  const stood = rec.impact == null && rec.wouldBe != null;
  const classWord = rec.kind === 'tag' ? 'Tags of this kind' : rec.kind === 'ip' ? 'Franchises' : `${ROLE_WORD[rec.ratedRole ?? ''] ?? 'These'} credits`;
  const shares = REC_BALANCE.shares.map((s) => `${Math.round(s * 100)}%`);
  const row = (head: string, value: string, body: string) => (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Text style={styles.rowTitle}>{head}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title={`Why ${REC_WORD[rec.level].toLowerCase()}?`}>
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={styles.sheet}>
        <View style={styles.lead}>
          <RecMedallion level={rec.level} value={sealNumber(rec.imp)} size={96} />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={[styles.leadName, { color: REC_TONE[rec.level] }]}>{REC_NAME[rec.level]}</Text>
            <Text style={styles.body} numberOfLines={2}>{name}</Text>
          </View>
        </View>

        {row('How you rate it', sealNumber(rec.imp),
          rec.impact != null
            ? `What it adds to the Fandex Score of a title that carries it, from the ${rec.n} you rated${rec.avg != null ? ` at ${rec.avg.toFixed(1)} on average` : ''}.`
            : stood
              ? `${classWord} carry no weight in your Fandex Score. This is what the ${rec.n} you rated${rec.avg != null ? ` at ${rec.avg.toFixed(1)} on average` : ''} would add if they did.`
              : 'You have not rated a title that carries it yet, so this counts as nothing either way.')}

        {row('How often you pick it', rec.pull ? `+${rec.bonus.toFixed(1)}` : '0',
          !recs.pullKnown
            ? 'Not measured on this device yet: the ordinary titles your picks are compared with are still arriving.'
            : rec.pull
              ? `${rec.pull >= 1.95 ? Math.round(rec.pull) : rec.pull.toFixed(1)} times more often than average${rec.picked ? `, on ${rec.picked} of your titles` : ''}. That is worth 1, and up to 1 more for where it stands among the ${KIND_WORD[rec.kind]} you pick${rec.rank != null ? ` (it is ahead of ${Math.round(rec.rank * 100)}% of them)` : ''}.`
              : 'You do not pick it clearly more often than average, so nothing is added.')}

        {row('Together', sealNumber(rec.score),
          `Very high starts at ${sealNumber(veryHigh)}, high at ${sealNumber(high)}, and low is anything under ${sealNumber(low)}. ${recs.placed
            ? `Those lines sit where ${shares[3]} of what you know reads very high, ${shares[2]} high, ${shares[1]} average and ${shares[0]} low.`
            : 'Those are fixed lines for now. With more rated titles they move to fit your own library.'}${rec.capped ? ' Something you rate this far below your average never reads above average, however often you pick it.' : ''}`)}

        <Text style={styles.note}>This says how strongly Fandex recommends it. It is not a guess at your rating, which is what the Fandex Score is for.</Text>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // The ? on the seal's lower right, ringed in the page colour so it reads as its own button (as on ScoreSeal).
  q: {
    position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: color.accent, borderWidth: 3, borderColor: color.surface,
  },
  qText: { fontFamily: font.sansBold, fontSize: 12, lineHeight: 14, color: color.surface },
  sheet: { padding: 16, gap: 16 },
  lead: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  leadName: { fontFamily: font.serif, fontSize: 20, lineHeight: 23 },
  row: { gap: 4, paddingTop: 14, borderTopWidth: 1, borderTopColor: color.border },
  rowHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  rowTitle: { fontFamily: font.sansBold, fontSize: 13, lineHeight: 17, color: color.textPrimary },
  rowValue: { fontFamily: font.mono, fontSize: 13, lineHeight: 17, color: color.textPrimary, fontVariant: ['tabular-nums'] },
  body: { fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: color.textSecondary },
  note: { fontFamily: font.sans, fontSize: 11, lineHeight: 16, color: color.textMuted, paddingTop: 12, borderTopWidth: 1, borderTopColor: color.border },
});
