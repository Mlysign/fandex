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
import { REC_NAME, REC_WORD, type FacetRec, type FacetRecs, type RecLevel } from '~/lib/recommend';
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

export function RecMedallion({ level, value, caption = 'Impact', size = MEDALLION_SIZE, onWhy, says, backed, hint }: {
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
  /** Wear the ? without being the button: a wider block around the seal is the button (a facet's page). */
  hint?: boolean;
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
      {onWhy || hint ? <View style={styles.q}><Text style={styles.qText}>?</Text></View> : null}
    </Animated.View>
  );

  if (!onWhy) return <View accessible={!hint} accessibilityLabel={label}>{face}</View>;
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

const ROLE_WORD: Record<string, string> = { cast: 'Cast', writer: 'Writer', director: 'Director', creator: 'Creator', developer: 'Developer', publisher: 'Publisher', studio: 'Studio', network: 'Network', author: 'Author' };

/** How you rate it, in words: the same steps `recSentence` uses. */
const rateWords = (rec: FacetRec): string => {
  if (rec.impact == null && rec.wouldBe == null) return 'You have not rated anything with it yet.';
  const i = rec.imp;
  return i >= 1 ? 'You rate it well above your usual.'
    : i >= 0.3 ? 'You rate it a little above your usual.'
    : i > -0.3 ? 'You rate it about your usual.'
    : i > -1 ? 'You rate it a little below your usual.'
    : 'You rate it well below your usual.';
};

/** How often you pick it, in words. */
const pickWords = (rec: FacetRec, known: boolean): string => {
  if (!known) return 'How often you pick it is still being measured on this device.';
  if (!rec.pull) return 'You pick it about as often as most people do.';
  return rec.pull >= 4 ? 'You pick it far more often than most people do.' : 'You pick it more often than most people do.';
};

const SO_WORD: Record<RecLevel, string> = { 3: 'very highly recommended', 2: 'highly recommended', 1: 'an average recommendation', 0: 'a low recommendation' };

/** What the level means, in one sentence: where it sits among everything Fandex knows about your taste. */
const LEVEL_MEANS: Record<RecLevel, string> = {
  3: 'That puts it among the top tenth of what Fandex knows about your taste.',
  2: 'That puts it in your top third, just short of the very top.',
  1: 'That is the middle ground, where most things sit.',
  0: 'That puts it among the bottom sixth of what Fandex knows about your taste.',
};

/**
 * How a facet's label came about, as one person would say it to another
 * (Nils, 2026-11-29: "less numbers and more qualitative"): how you rate it,
 * how often you pick it, and what that adds up to. One number stays, the one
 * in the seal, with a sentence on what it is.
 */
export function RecWhySheet({ open, onClose, rec, recs, name }: { open: boolean; onClose: () => void; rec: FacetRec | null; recs: FacetRecs | null; name: string }) {
  if (!rec || !recs) return null;
  const stood = rec.impact == null && rec.wouldBe != null;
  const classWord = rec.kind === 'tag' ? 'tags of this kind' : rec.kind === 'ip' ? 'franchises' : `${(ROLE_WORD[rec.ratedRole ?? ''] ?? 'these').toLowerCase()} credits`;
  const adds = rec.impact == null && rec.wouldBe == null ? null
    : `The ${sealNumber(rec.imp)} in the seal is how much it moves the Fandex Score of a title that has it.${stood ? ` The score leaves ${classWord} out, so this is what it would add if it counted them.` : ''}`;
  const row = (head: string, body: string) => (
    <View style={styles.row}>
      <Text style={styles.rowTitle}>{head}</Text>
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

        {row('How you rate it', adds ? `${rateWords(rec)} ${adds}` : rateWords(rec))}
        {row('How often you pick it', pickWords(rec, recs.pullKnown))}
        {row('So', rec.capped
          ? 'You pick it often, but you rate it too low for Fandex to recommend it.'
          : `${rec.pull && rec.level >= 2 ? 'Both together make' : 'That makes'} it ${SO_WORD[rec.level]}. ${LEVEL_MEANS[rec.level]}`)}

        <Text style={styles.note}>This says how strongly Fandex recommends it. The Fandex Score is a different thing: a guess at what you would rate a title.</Text>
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
  rowTitle: { fontFamily: font.sansBold, fontSize: 13, lineHeight: 17, color: color.textPrimary },
  body: { fontFamily: font.sans, fontSize: 12, lineHeight: 17, color: color.textSecondary },
  note: { fontFamily: font.sans, fontSize: 11, lineHeight: 16, color: color.textMuted, paddingTop: 12, borderTopWidth: 1, borderTopColor: color.border },
});
