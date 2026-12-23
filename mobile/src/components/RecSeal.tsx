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
// The colour is the level's on a facet's seal. A title's seal wears its Fandex
// Score's band since 0.3.73 (`SEAL_BAND_TONE`). Never a medium's.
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
import { t, textRecord } from '~/lib/i18n';

/** The level's colour: two golds for the recommended steps, the baseline grey, the secondary grey. */
export const REC_TONE: Record<RecLevel, string> = { 3: color.accentHover, 2: color.accent, 1: color.scoreBaseline, 0: color.textSecondary };

/** A number as a seal holds it: one decimal, a real minus, no sign on zero. */
export const sealNumber = (n: number): string => (Math.abs(n) < 0.05 ? '0' : signed(n));

// ── Lettering on an arc ──────────────────────────────────────────────────────

/** Advance widths in em of the capitals the rim sets, Space Grotesk SemiBold. A letter not listed takes 0.64. */
const SANS_ADVANCE: Record<string, number> = { A: 0.68, E: 0.58, G: 0.72, H: 0.71, I: 0.28, L: 0.53, O: 0.74, R: 0.63, V: 0.67, W: 0.95, Y: 0.63, ' ': 0.26 };
const MONO_ADVANCE = 0.6;
/** A Chinese or Japanese character is a full em wide in every font. */
const FULL_WIDTH = /[\u3000-\u9fff\uff00-\uff60]/;

/**
 * A word along a circle round (60, 60), centred at the top or at the bottom,
 * upright either way: over the top its feet point at the centre, under the
 * bottom its head does.
 */
function ArcWord({ text, radius, size, spacing, family, fill, at }: {
  text: string; radius: number; size: number; spacing: number; family: string; fill: string; at: 'top' | 'bottom';
}) {
  const advance = (ch: string) => (FULL_WIDTH.test(ch) ? 1 : family === font.mono ? MONO_ADVANCE : SANS_ADVANCE[ch] ?? 0.64) * size;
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

/** VERY HIGH's tails on the medallion, left and right behind the disc (viewBox -30 0 180 120). */
const MEDALLION_TAILS = 'M16,49 H-27 L-18,60 L-27,71 H16Z M104,49 H147 L138,60 L147,71 H104Z';

/** How wide the medallion is for its height: VERY HIGH carries its tails. */
export const medallionWidth = (level: RecLevel | null, size: number): number => (level === 3 ? size * 1.5 : size);

/**
 * The colour a title's seal wears: its Fandex Score's band (since 0.3.73,
 * Nils's round 3 on the design board), so the shape says how strongly Fandex
 * recommends it and the colour how its score sits against your usual. Below
 * usual is a Bordeaux, not the score's orange: beside the gold it read as one
 * more gold. A facet's seal has no score and keeps its level's colour (`REC_TONE`).
 */
export const SEAL_BAND_TONE: Record<'high' | 'usual' | 'low', string> = { high: color.scoreHigh, usual: color.scoreBaseline, low: color.sealLow };

/**
 * The medallion (Nils's G4, 2026-11-29): every level at full strength and full
 * size, so one standing alone on a page reads by itself, and each level one
 * ornament fewer than the one above. VERY HIGH: tails, beads and the solid band.
 * HIGH: beads and the dotted inner ring. AVERAGE: a plain rim and the inner
 * ring. LOW: a dashed rim and nothing inside it. The rim lettering on all four.
 */
export function RecMedallion({ level, value, caption = t('Impact'), size = MEDALLION_SIZE, onWhy, says, backed, hint, tone: toneOver }: {
  /** The colour, in place of the level's: a title's seal wears its score's band (`SEAL_BAND_TONE`). */
  tone?: string;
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
  const tone = level == null ? color.textMuted : toneOver ?? REC_TONE[level];
  const veryHigh = level === 3;
  const beads = level === 3 || level === 2;
  const onRim = veryHigh ? color.surface : tone;
  const width = medallionWidth(level, size);
  const label = says ?? (level == null ? t('No recommendation yet') : `${REC_NAME[level]}${value ? `. ${caption} ${value}` : ''}${onWhy ? `. ${t('Show why')}` : ''}`);

  const face = (
    <Animated.View style={{ width, height: size, transform: [{ scale: press.scale }] }}>
      <Svg width={width} height={size} viewBox={veryHigh ? '-30 0 180 120' : '0 0 120 120'}>
        {veryHigh ? (
          // Behind the disc, outlined in the page colour so they hold on any picture.
          <>
            <Path d={MEDALLION_TAILS} fill="none" stroke={color.surface} strokeWidth={5} strokeLinejoin="round" />
            <Path d={MEDALLION_TAILS} fill={tone} />
          </>
        ) : null}
        {backed || veryHigh ? <Circle cx="60" cy="60" r="59.5" fill={color.surface} /> : null}
        {beads ? <Circle cx="60" cy="60" r="54" fill="none" stroke={tone} strokeWidth={6.4} strokeLinecap="round" strokeDasharray="0.01 12.117" /> : null}
        {/* LOW's rim is dashed, and so is an empty seal's. */}
        <Circle cx="60" cy="60" r="53" fill={color.surfaceInset} stroke={tone} strokeWidth={level === 0 ? 1.4 : 1.2} strokeOpacity={level == null ? 0.7 : 1} strokeDasharray={level === 0 ? '3.2 3' : level == null ? '2.4 3' : undefined} />
        {veryHigh
          // VERY HIGH: the rim is a solid band and its lettering is cut out of it.
          ? <Circle cx="60" cy="60" r="43.5" fill="none" stroke={tone} strokeWidth={14} />
          : level !== 0 ? <Circle cx="60" cy="60" r="34.5" fill="none" stroke={tone} strokeWidth={1.3} strokeLinecap="round" strokeDasharray="0.01 3.87" opacity={level == null ? 0.7 : 1} /> : null}
        {level != null ? (
          <>
            <ArcWord text={REC_WORD[level].toUpperCase()} radius={40.5} size={8.4} spacing={2.6} family={font.sansBold} fill={onRim} at="top" />
            <ArcWord text={t('RECOMMENDATION')} radius={46.8} size={6} spacing={2} family={font.mono} fill={onRim} at="bottom" />
            {beads ? (
              <>
                <G transform="translate(16.5 60)"><Path d={SPARK} fill={onRim} /></G>
                <G transform="translate(103.5 60)"><Path d={SPARK} fill={onRim} /></G>
              </>
            ) : null}
            {value ? (
              <>
                <SvgText x="60" y="47.5" fontFamily={font.mono} fontSize={5.2} letterSpacing={1.6} fill={color.textSecondary} textAnchor="middle">{caption.toUpperCase()}</SvgText>
                <SvgText x="60" y="72.5" fontFamily={font.serif} fontSize={value.length > 4 ? 21 : value.length <= 2 ? 30 : 26} fill={tone} textAnchor="middle">{value}</SvgText>
              </>
            ) : null}
          </>
        ) : null}
      </Svg>
      {/* On the disc's lower right, not at the end of a tail. */}
      {onWhy || hint ? <View style={[styles.q, { right: (width - size) / 2 }]}><Text style={styles.qText}>?</Text></View> : null}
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
 * The seal at icon size (Nils's G3 for a card, 2026-11-29). `text` is what it
 * holds ("+1.2", "75"). Every level's disc is the same size and sits in the
 * middle of its box, so a column of them lines up whether or not a row has
 * tails. Here, where cards stand side by side, AVERAGE and LOW also step back
 * (60% and 40%), their number less so, so it stays readable.
 */
export function RecIcon({ level, text, size = 34, says, tone: toneOver }: {
  level: RecLevel | null; text?: string; size?: number; says?: string;
  /** The colour, in place of the level's: a title's seal wears its score's band (`SEAL_BAND_TONE`). */
  tone?: string;
}) {
  const tone = level == null ? toneOver ?? color.textMuted : toneOver ?? REC_TONE[level];
  // With no label yet the number is still the number: readable inside a faint plain ring.
  const ink = level == null ? toneOver ?? color.textSecondary : tone;
  const ringOp = level === 1 ? 0.6 : level === 0 ? 0.4 : 1;
  const inkOp = level === 1 ? 0.9 : level === 0 ? 0.75 : 1;
  const wide = level === 3;
  const cx = wide ? 32 : 20;
  const fontSize = !text ? 0 : text.length <= 2 ? 21 : text.length === 3 ? 17 : text.length === 4 ? 14 : 12;
  return (
    <View accessible accessibilityLabel={says ?? (level == null ? t('No recommendation yet') : `${REC_NAME[level]}${text ? `, ${text}` : ''}`)}>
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
          <Circle cx={cx} cy="20" r="17.1" fill={color.surfaceInset} stroke={tone} strokeWidth={1.4} strokeOpacity={ringOp} />
        ) : level === 0 ? (
          <Circle cx={cx} cy="20" r="17.1" fill={color.surfaceInset} stroke={tone} strokeWidth={1.3} strokeDasharray="2.3 2.177" strokeOpacity={ringOp} />
        ) : (
          <Circle cx={cx} cy="20" r="17.1" fill={color.surfaceInset} stroke={tone} strokeWidth={1} strokeOpacity={0.6} />
        )}
        {text ? <SvgText x={cx} y={20 + fontSize * 0.35} fontFamily={font.serif} fontSize={fontSize} fill={ink} fillOpacity={inkOp} textAnchor="middle">{text}</SvgText> : null}
      </Svg>
    </View>
  );
}

// ── Why this label ───────────────────────────────────────────────────────────

const ROLE_WORD = textRecord<string>(() => ({ cast: t('Cast'), writer: t('Writer'), director: t('Director'), creator: t('Creator'), developer: t('Developer'), publisher: t('Publisher'), studio: t('Studio'), network: t('Network'), author: t('Author') }));

/** How you rate it, in words: the same steps `recSentence` uses. */
const rateWords = (rec: FacetRec): string => {
  if (rec.impact == null && rec.wouldBe == null) return t('You have not rated anything with it yet.');
  const i = rec.imp;
  return i >= 1 ? t('You rate it well above your usual.')
    : i >= 0.3 ? t('You rate it a little above your usual.')
    : i > -0.3 ? t('You rate it about your usual.')
    : i > -1 ? t('You rate it a little below your usual.')
    : t('You rate it well below your usual.');
};

/** How often you pick it, in words. */
const pickWords = (rec: FacetRec, known: boolean): string => {
  if (!known) return t('How often you pick it is still being measured on this device.');
  if (!rec.pull) return t('You pick it about as often as most people do.');
  return rec.pull >= 4 ? t('You pick it far more often than most people do.') : t('You pick it more often than most people do.');
};

const SO_WORD = textRecord<RecLevel>(() => ({ 3: t('very highly recommended'), 2: t('highly recommended'), 1: t('an average recommendation'), 0: t('a low recommendation') }));

/** What the level means, in one sentence: where it sits among everything Fandex knows about your taste. */
const LEVEL_MEANS = textRecord<RecLevel>(() => ({
  3: t('That puts it among the top tenth of what Fandex knows about your taste.'),
  2: t('That puts it in your top third, just short of the very top.'),
  1: t('That is the middle ground, where most things sit.'),
  0: t('That puts it among the bottom sixth of what Fandex knows about your taste.'),
}));

/**
 * How a facet's label came about, as one person would say it to another
 * (Nils, 2026-11-29: "less numbers and more qualitative"): how you rate it,
 * how often you pick it, and what that adds up to. One number stays, the one
 * in the seal, with a sentence on what it is.
 */
export function RecWhySheet({ open, onClose, rec, recs, name }: { open: boolean; onClose: () => void; rec: FacetRec | null; recs: FacetRecs | null; name: string }) {
  if (!rec || !recs) return null;
  const stood = rec.impact == null && rec.wouldBe != null;
  const classWord = rec.kind === 'tag' ? t('tags of this kind') : rec.kind === 'ip' ? t('franchises') : t('credits as {role}', { role: ROLE_WORD[rec.ratedRole ?? ''] ?? t('these') });
  const adds = rec.impact == null && rec.wouldBe == null ? null
    : `${t('The {number} in the seal is how much it moves the Fandex Score of a title that has it.', { number: sealNumber(rec.imp) })}${stood ? ` ${t('The score leaves {what} out, so this is what it would add if it counted them.', { what: classWord })}` : ''}`;
  const row = (head: string, body: string) => (
    <View style={styles.row}>
      <Text style={styles.rowTitle}>{head}</Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title={t('Why {level}?', { level: REC_WORD[rec.level] })}>
      <ScrollView style={{ maxHeight: 600 }} contentContainerStyle={styles.sheet}>
        <View style={styles.lead}>
          <RecMedallion level={rec.level} value={sealNumber(rec.imp)} size={96} />
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text style={[styles.leadName, { color: REC_TONE[rec.level] }]}>{REC_NAME[rec.level]}</Text>
            <Text style={styles.body} numberOfLines={2}>{name}</Text>
          </View>
        </View>

        {row(t('How you rate it'), adds ? `${rateWords(rec)} ${adds}` : rateWords(rec))}
        {row(t('How often you pick it'), pickWords(rec, recs.pullKnown))}
        {row(t('So'), rec.capped
          ? t('You pick it often, but you rate it too low for Fandex to recommend it.')
          : `${rec.pull && rec.level >= 2 ? t('Both together make it {level}.', { level: SO_WORD[rec.level] }) : t('That makes it {level}.', { level: SO_WORD[rec.level] })} ${LEVEL_MEANS[rec.level]}`)}

        <Text style={styles.note}>{t('This says how strongly Fandex recommends it. The Fandex Score is a different thing: a guess at what you would rate a title.')}</Text>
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
