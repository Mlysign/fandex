// The poster card's explainer: the title, your score with its sentence, your
// rating, and the strongest rows behind it. Without a score, the date and the
// type, and why there is none.
//
// On a mouse it opens after the pointer rests on a card (cards.tsx); on a
// phone a long press opens it in a sheet. The rows are worked out on the
// device from the catalog copy, as the item page's panel does.
//
// ⚠️ The number shown is the one the CARD shows, passed in. The site once gave
// its explainer the payload's score instead, and a card reading 78 opened an
// explainer that said there was none (posterCardTooltipScore.test.ts there).

import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { createPortal } from '~/components/portal';
import { bandColor, Sheet } from '~/components/kit';
import { REC_TONE } from '~/components/RecSeal';
import { WhySheet } from '~/components/ScoreSeal';
import { useAuth } from '~/lib/AuthProvider';
import type { CardItem, CardMatch, CardState } from '~/lib/cards';
import { shortDate } from '~/lib/dates';
import type { FandexScore, ScoreFacet } from '~/lib/fandexScore';
import { levelOf, REC_NAME } from '~/lib/recommend';
import { useTitleRecs } from '~/lib/RecommendProvider';
import { axisRows, PULL_SHOWN, pullSentence, scoreSentence, signed, tasteSentence } from '~/lib/scoreReasons';
import { parseFacets, useScores } from '~/lib/ScoreProvider';
import { color, font, radius, type, TYPE_LABEL } from '~/theme';
import { t } from '~/lib/i18n';

/** The whole match for one title, worked out once it is shown. */
function useMatch(item: CardItem, enabled: boolean): FandexScore | null {
  return useMatchState(item, enabled).match;
}

/** The match and whether the device has finished looking: null and done is "nothing to break down". */
function useMatchState(item: CardItem, enabled: boolean): { match: FandexScore | null; facets: ScoreFacet[] | null; done: boolean } {
  const db = useSQLiteContext();
  const { score } = useScores();
  const [match, setMatch] = useState<FandexScore | null>(null);
  // The facets the match was made from, for the recommendation label beside it.
  const [facets, setFacets] = useState<ScoreFacet[] | null>(null);
  // Whose match is held, so another title's never shows while this one's load.
  const [matchFor, setMatchFor] = useState<string | null>(null);
  const id = item.id;
  useEffect(() => {
    if (!enabled || !id) return;
    let live = true;
    void db.getFirstAsync<{ facets: string }>('SELECT facets FROM catalog WHERE id = ?', [id]).then((row) => {
      if (!live) return;
      // A title the catalog copy lacks is broken down from the facets the lookup sent, the ones its card was scored from.
      const from = row ? parseFacets(row.facets) : item.heldFacets?.length ? item.heldFacets : null;
      setMatch(from ? score(id, from, item.type) : null);
      setFacets(from);
      setMatchFor(id);
    }, (e: unknown) => {
      console.warn('score_reasons_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e));
      if (live) { setMatch(null); setFacets(null); setMatchFor(id); }
    });
    return () => { live = false; };
  }, [db, id, item.type, item.heldFacets, enabled, score]);
  return { match: matchFor === id ? match : null, facets: matchFor === id ? facets : null, done: matchFor === id || !id };
}

/**
 * A card's long press on a phone (since 0.3.54, Nils): the item page's Why
 * sheet, the ring and its rows, when the device can break the card's number
 * down. Otherwise, or when its own number would differ from the card's (see the
 * warning at the top), the short explainer in a sheet.
 */
export function CardWhySheet({ item, match: row, state, onClose }: { item: CardItem; match: CardMatch | null; state: CardState; onClose: () => void }) {
  const router = useRouter();
  const { categoryLabel, follows } = useScores();
  const { match, facets, done } = useMatchState(item, row != null);
  const titles = useTitleRecs();
  if (row && !done) return null;
  if (row && match && Math.round(match.score) === Math.round(row.score)) {
    // The label from the same facets as the number. Left out when it would not be the step the card's seal shows.
    const rec = facets && titles.rate ? titles.rate(facets, item.id) : null;
    const level = rec ? levelOf(titles.cuts, rec.score) : null;
    const recommended = rec && level != null && (row.level == null || row.level === level) ? { rec, level } : null;
    return (
      <WhySheet
        open onClose={onClose} fandex={match} title={item.title} type={item.type} recommended={recommended}
        categoryLabel={categoryLabel} follows={follows} onOpenFacet={(href) => router.push(href as never)}
      />
    );
  }
  return (
    <Sheet open onClose={onClose} title={item.title}>
      <ScoreExplainerBody item={item} match={row} state={state} />
    </Sheet>
  );
}

export function ScoreExplainerBody({ item, match: row, state }: { item: CardItem; match: CardMatch | null; state: CardState }) {
  const auth = useAuth();
  const match = useMatch(item, row != null);
  const rated = state.rating != null && state.rating > 0;
  // The three taste rows that moved it most, then the one pull row that stands out most, which is beside the number and not in it.
  const top = match ? [...axisRows(match.reasons, 'taste').slice(0, 3), ...(PULL_SHOWN ? axisRows(match.reasons, 'pull').slice(0, 1) : [])] : [];

  return (
    <View style={styles.body}>
      <Text style={type.serifSm}>{item.title}</Text>
      {row ? (
        <>
          <View style={styles.labelLine}>
            <Text style={[styles.label, { color: bandColor(row.band) }]}>{Math.round(row.score)}</Text>
            <Text style={[type.caption, { flex: 1, minWidth: 0 }]}>{scoreSentence(row, item.type)}</Text>
          </View>
          {/* The seal's shape, in words. */}
          {row.level != null ? <Text style={[type.caption, { color: REC_TONE[row.level] }]}>{REC_NAME[row.level]}</Text> : null}
          {rated || state.wishlisted ? (
            <Text style={type.caption}>
              {rated ? `★ ${state.rating!.toFixed(1)}/10` : ''}{rated && state.wishlisted ? ' · ' : ''}{state.wishlisted ? t('On your wishlist') : ''}
            </Text>
          ) : null}
          {top.length ? (
            <View style={styles.reasons}>
              {top.map((r) => (
                <View key={`${r.axis}|${r.kind}|${r.role ?? ''}|${r.label}`} style={styles.reason}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={type.caption} numberOfLines={1}>{r.label}</Text>
                    <Text style={styles.tiny} numberOfLines={1}>{r.axis === 'pull' ? pullSentence(r) : tasteSentence(r)}</Text>
                  </View>
                  {r.axis === 'taste' ? <Text style={[styles.impact, { color: r.contribution >= 0 ? color.success : color.danger }]}>{signed(r.contribution)}</Text> : null}
                </View>
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <>
          <Text style={type.meta}>{item.releaseDate ? shortDate(item.releaseDate) : t('TBA')} · {TYPE_LABEL[item.type] ?? item.type}</Text>
          {/* Said in words: an explainer showing only what the card already says reads as broken (the site, 2026-09-03). */}
          <Text style={type.caption}>
            {auth.status !== 'signedIn' ? t('Sign in and rate a few titles to see what you would probably rate this.')
              : !item.id ? t('Not in the catalog yet, so there is nothing to score it on.')
              : t('Not enough about this title, or about your taste yet, to score it.')}
          </Text>
        </>
      )}
    </View>
  );
}

const WIDTH = 260;
const MAX_H = 340;

/** The desktop popover: beside the card, on the right unless the window ends first. Never takes the pointer. */
export function ScoreExplainerPopover(props: { item: CardItem; match: CardMatch | null; state: CardState; anchor: { left: number; right: number; top: number } }) {
  if (Platform.OS !== 'web') return null;
  const { anchor } = props;
  let left = anchor.right + 12;
  if (left + WIDTH > window.innerWidth) left = anchor.left - WIDTH - 12;
  const top = Math.max(8, Math.min(anchor.top, window.innerHeight - MAX_H));
  return createPortal(
    <View pointerEvents="none" style={[styles.popover, { left, top } as object]}>
      <ScoreExplainerBody {...props} />
    </View>,
  );
}

const styles = StyleSheet.create({
  body: { padding: 12, gap: 8 },
  labelLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: font.serif, fontSize: 20, lineHeight: 24 },
  reasons: { gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: color.border },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tiny: { fontFamily: font.sans, fontSize: 11, lineHeight: 14, color: color.textMuted },
  impact: { fontFamily: font.sansBold, fontSize: 12 },
  popover: {
    position: 'fixed' as never, zIndex: 9999, width: WIDTH, maxHeight: MAX_H, overflow: 'hidden',
    backgroundColor: color.surfaceOverlay, borderWidth: 1, borderColor: color.borderStrong, borderRadius: radius.xl,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 12 },
  },
});
