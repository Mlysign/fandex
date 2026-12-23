// "Start with this": the one title Discovery answers a mood or a length with,
// and the two things to do about it (docs/mood-picker.md).

import { Bookmark, Shuffle } from 'lucide-react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Pace } from '@/lib/moodPace';
import { useCardKit, useLink } from '~/components/cards';
import { cardStyles } from '~/components/cardFace';
import { SavePopGlyph, useSavePop } from '~/components/feel';
import { Img } from '~/components/Img';
import { Button, Eyebrow } from '~/components/kit';
import { TypeIcon } from '~/components/Logo';
import { RecIcon, SEAL_BAND_TONE } from '~/components/RecSeal';
import { toggled } from '~/lib/a11y';
import { cardHref, type CardItem } from '~/lib/cards';
import { classWeightOf, resolveFacets, type ScoreFacet } from '~/lib/fandexScore';
import { haptics } from '~/lib/feel';
import { PACE_NAME, PACE_RANGE, sagaPart } from '~/lib/moodPick';
import { REC_NAME } from '~/lib/recommend';
import { useTitleRecs } from '~/lib/RecommendProvider';
import { readFacetRows, useScores } from '~/lib/ScoreProvider';
import { color, radius, type, TYPE_NOUN } from '~/theme';
import { t } from '~/lib/i18n';

/** What the title is about, and the strongest reason Fandex has for it. Empty until its facets are read. */
function useAbout(id: string | null): { tags: string[]; reason: string | null } {
  const db = useSQLiteContext();
  const { taxonomy } = useScores();
  const { rate } = useTitleRecs();
  const [held, setHeld] = useState<{ id: string; facets: ScoreFacet[] } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true;
    void readFacetRows(db, [id], (row) => { if (live) setHeld({ id, facets: row.facets }); }).catch(() => undefined);
    return () => { live = false; };
  }, [db, id]);
  return useMemo(() => {
    if (!taxonomy || !held || held.id !== id) return { tags: [], reason: null };
    const why = rate?.(held.facets, id).for ?? [];
    // What speaks for it first, then its own order; a tag the score ignores ("sequel") says nothing here either.
    const tags = [...why.filter((r) => r.rec.kind === 'tag').map((r) => r.rec.label), ...resolveFacets(held.facets, id, taxonomy).filter((f) => f.kind === 'tag' && classWeightOf(f, taxonomy).weight > 0).map((f) => f.label)];
    return { tags: [...new Set(tags)].slice(0, 3), reason: why[0]?.rec.label ?? null };
  }, [taxonomy, held, id, rate]);
}

export function MoodStart({ item, pace, onAnother }: {
  item: CardItem; pace: Pace | null;
  /** Null when this is the only title that fits. */
  onAnother: (() => void) | null;
}) {
  const link = useLink(cardHref(item));
  const kit = useCardKit(useMemo(() => [item], [item]));
  const { tags, reason } = useAbout(item.id);
  const save = useSavePop();
  const match = item.id ? kit.scores.get(item.id) : null;
  const saved = kit.stateOf(item).wishlisted;
  const part = sagaPart(item);
  const year = item.releaseDate?.slice(0, 4);
  // A poster that failed belongs to one title: the next one tries its own.
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View style={{ gap: 10 }}>
      <Pressable {...link.anchor} onPress={link.onPress} accessibilityRole="link" accessibilityLabel={t('{title}, view details', { title: item.title })}
        style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
        <View style={styles.poster}>
          {item.posterUrl && failed !== item.posterUrl
            ? <Img uri={item.posterUrl} width={200} alt={item.title} style={cardStyles.fill} onError={() => setFailed(item.posterUrl)} />
            : <View style={[cardStyles.fill, cardStyles.posterEmpty]}><TypeIcon type={item.type} size={28} tint={color.textMuted} /></View>}
        </View>
        <View style={styles.facts}>
          <Eyebrow>{t('Start with this')}</Eyebrow>
          <Text numberOfLines={3} style={type.serifMd}>{item.title}</Text>
          <View style={styles.line}>
            <TypeIcon type={item.type} size={13} tint={color.media[item.type]} />
            <Text style={type.bodySm}>{[TYPE_NOUN[item.type], year].filter(Boolean).join(' · ')}</Text>
          </View>
          {pace ? <Text style={[type.bodySm, { color: color.textPrimary }]}>{`${PACE_NAME[pace]}, ${PACE_RANGE[pace]}`}</Text> : null}
          {part ? <Text style={type.bodySm}>{t('Part {n} of {total}', { n: part.at + 1, total: part.of })}</Text> : null}
          {tags.length ? <Text numberOfLines={2} style={type.bodySm}>{tags.join(' · ')}</Text> : null}
          {match ? (
            <View style={styles.seal}>
              <RecIcon
                level={match.level ?? null} text={String(Math.round(match.score))} size={36} tone={SEAL_BAND_TONE[match.band]}
                says={`${t('Your Fandex Score {score}', { score: Math.round(match.score) })}${match.level != null ? `. ${REC_NAME[match.level]}` : ''}`}
              />
              {reason ? <Text numberOfLines={3} style={[type.caption, { flex: 1 }]}>{t('Because you like {label}', { label: reason })}</Text> : null}
            </View>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.actions}>
        {onAnother ? (
          <Button label={t('Show me another')} variant="primary" size="lg" pill style={{ flex: 1 }} icon={<Shuffle size={15} color={color.textOnAccent} strokeWidth={2.2} />}
            onPress={() => { haptics.tap(); onAnother(); }} />
        ) : null}
        <Pressable
          onPressIn={save.pressIn} onPressOut={save.pressOut} disabled={kit.actions.busy === item.key}
          onPress={() => { save.fire(!saved); kit.actions.toggleWishlist(item, !saved); }}
          accessibilityRole="button" accessibilityLabel={saved ? t('On your wishlist, remove') : t('Add to wishlist')} {...toggled(saved)}
          style={[styles.save, !onAnother && { flex: 1 }, saved && { borderColor: color.accent, backgroundColor: color.accentSubtle }]}>
          <SavePopGlyph pop={save} size={15}><Bookmark size={15} color={saved ? color.accent : color.textPrimary} fill={saved ? color.accent : 'none'} /></SavePopGlyph>
          <Text style={[type.labelLg, saved && { color: color.accent }]}>{saved ? t('Saved') : t('Save')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', gap: 14, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: 'rgba(200,162,75,0.45)', backgroundColor: color.surfaceElevated,
  },
  poster: { width: 128, height: 192, borderRadius: 8, overflow: 'hidden', backgroundColor: color.neutral700 },
  facts: { flex: 1, minWidth: 0, gap: 5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  seal: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto', paddingTop: 6 },
  actions: { flexDirection: 'row', gap: 8, maxWidth: 480 },
  save: {
    height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18,
    borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong,
  },
});
