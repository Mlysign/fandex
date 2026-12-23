// Yes or no to each tag of a title, and adding one (docs/community-votes.md,
// Nils's mockup, 2026-12-23). Opened by "Vote or add" beside the page's Tags.
//
// A row stays where it was when the sheet opened: a vote changes its counts and
// its line, never its place under the finger.

import { Plus, ThumbsDown, ThumbsUp, X, type LucideIcon } from 'lucide-react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { searchKey } from '@/lib/normalize';
import { SearchBar, Sheet } from '~/components/kit';
import { PRESS, usePressScale } from '~/components/pressFeel';
import { toggled } from '~/lib/a11y';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { facetVocab, matchVocab, type VocabEntry } from '~/lib/facetVocab';
import type { Taxonomy } from '~/lib/fandexScore';
import { haptics } from '~/lib/feel';
import { t } from '~/lib/i18n';
import type { NamedTag } from '~/lib/itemTags';
import { foundRows, standingOf, voteSections, type MyVotes, type Tallies, type VoteRow } from '~/lib/tagVoting';
import type { TagVotes } from '~/lib/useTagVotes';
import { color, font, radius, type } from '~/theme';

/** How many unknown tags a search offers. */
const FOUND = 12;

export function TagVoteSheet({ open, onClose, page, votes, taxonomy }: {
  open: boolean;
  onClose: () => void;
  /** The tags the page lists for everybody. */
  page: readonly NamedTag[];
  votes: TagVotes;
  taxonomy: Taxonomy | null;
}) {
  const { height } = useWindowDimensions();
  const db = useSQLiteContext();
  const { revision } = useCatalogSync();
  const { mine, tallies, loadTallies, vote, error } = votes;

  // How things stood when it opened, and what was found by searching since.
  const [start, setStart] = useState<{ mine: MyVotes; tallies: Tallies | null } | null>(null);
  const [added, setAdded] = useState<VoteRow[]>([]);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setStart({ mine, tallies: null }); setAdded([]); setQuery(''); setFailed(false); setAsked(false); }
  }
  useEffect(() => {
    if (!open) return;
    let live = true;
    void loadTallies().then((ok) => { if (live) { setFailed(!ok); setAsked(ok); } });
    return () => { live = false; };
  }, [open, loadTallies]);
  // The counts as they came, once: a vote after that moves a number and no row.
  if (open && asked && start && !start.tallies && tallies) setStart({ ...start, tallies });

  const sections = useMemo(() => (start ? voteSections({ page, taxonomy, ...start }) : []), [page, taxonomy, start]);
  const listed = useMemo(() => [...added, ...sections.flatMap((s) => s.rows)], [added, sections]);

  // The tags of the catalog copy, read once somebody types (lib/facetVocab.ts, shared with Search).
  const [vocab, setVocab] = useState<VocabEntry[] | null>(null);
  const norm = searchKey(query);
  const typing = norm.length > 1;
  useEffect(() => {
    if (!typing) return;
    let live = true;
    void facetVocab(db, revision).then((v) => { if (live) setVocab(v); }, () => { if (live) setVocab([]); });
    return () => { live = false; };
  }, [db, revision, typing]);
  const found = useMemo(() => {
    if (!typing) return null;
    const here = listed.filter((r) => searchKey(r.label).includes(norm));
    const known = new Set(listed.map((r) => r.key));
    // More than are shown: some are spellings of one tag, or of one the title has.
    const others = vocab ? foundRows(matchVocab(vocab, norm, FOUND * 3).tags, known, taxonomy).slice(0, FOUND) : [];
    return { here, others };
  }, [typing, norm, listed, vocab, taxonomy]);

  const give = (row: VoteRow, way: 1 | -1) => {
    haptics.chip();
    if (row.spelling && !added.some((a) => a.key === row.key)) setAdded((a) => [...a, row]);
    vote(row, mine.get(row.key)?.vote === way ? null : way);
  };
  const line = (row: VoteRow) => (
    <Row key={row.key} row={row} mine={mine.get(row.key)?.vote ?? 0} tallies={tallies} onVote={(way) => give(row, way)} />
  );
  const shown: { id: string; label: string; rows: VoteRow[] }[] = found
    ? [{ id: 'here', label: t('On this title'), rows: found.here }, { id: 'others', label: t('Not on this title'), rows: found.others }]
    : [...(added.length ? [{ id: 'added', label: t('Added by you'), rows: added }] : []), ...sections];

  return (
    <Sheet open={open} onClose={onClose} title={t('Do these tags fit?')}>
      <View style={{ height: Math.round(height * 0.84) }}>
        <View style={styles.top}>
          <View style={styles.head}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} accessibilityRole="header">{t('Do these tags fit?')}</Text>
              <Text style={styles.lead}>{t('Yes makes a tag count fully in your Fandex Score. No takes it out of your score.')}</Text>
            </View>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} style={styles.close}><X size={20} color={color.textSecondary} /></Pressable>
          </View>
          <SearchBar value={query} onChange={setQuery} placeholder={t('Find or add a tag')} />
          {error ? <Text style={[styles.note, { color: color.warning }]} accessibilityLiveRegion="polite">{error}</Text>
            : failed ? <Text style={styles.note}>{t('The counts could not be loaded. You can still vote.')}</Text> : null}
        </View>
        <ScrollView style={styles.list} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
          {shown.map((s) => (s.rows.length ? (
            <View key={s.id} style={{ paddingTop: 18 }}>
              <Text style={styles.section} accessibilityRole="header">{s.label}</Text>
              {s.rows.map(line)}
            </View>
          ) : null))}
          {found && vocab && !found.here.length && !found.others.length ? (
            <Text style={styles.nothing}>{t('Fandex knows no tag called “{name}”. Try another word for it.', { name: query.trim() })}</Text>
          ) : null}
        </ScrollView>
      </View>
    </Sheet>
  );
}

function Row({ row, mine, tallies, onVote }: { row: VoteRow; mine: number; tallies: Tallies | null; onVote: (way: 1 | -1) => void }) {
  const tally = tallies?.get(row.key);
  const at = standingOf({ ...row, tally, mine });
  // Nobody has said anything about a tag this title does not have: one plus, not two thumbs.
  const blank = !row.listed && !at.mine && !at.everybody && !at.removed && !tally?.up && !tally?.down;
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, minWidth: 0, paddingVertical: 8 }}>
        <Text style={[styles.name, at.mine < 0 && styles.struck]}>{row.label}</Text>
        {at.note ? <Text style={[styles.note, at.mine > 0 && { color: color.accent }]}>{at.note}</Text> : null}
      </View>
      {blank ? (
        <Pressable onPress={() => onVote(1)} accessibilityRole="button" accessibilityLabel={t('Add {tag}', { tag: row.label })} style={({ pressed }) => [styles.add, pressed && { opacity: 0.6 }]}>
          <Plus size={20} color={color.accent} />
        </Pressable>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Thumb Icon={ThumbsUp} n={tallies ? tally?.up ?? 0 : null} on={at.mine > 0} label={t('Yes, {tag} fits', { tag: row.label })} onPress={() => onVote(1)} />
          <Thumb Icon={ThumbsDown} n={tallies ? tally?.down ?? 0 : null} on={at.mine < 0} label={t('No, {tag} does not fit', { tag: row.label })} onPress={() => onVote(-1)} />
        </View>
      )}
    </View>
  );
}

function Thumb({ Icon, n, on, label, onPress }: { Icon: LucideIcon; n: number | null; on: boolean; label: string; onPress: () => void }) {
  const press = usePressScale(PRESS.chip);
  const ink = on ? color.textOnAccent : color.textPrimary;
  return (
    <Pressable
      onPress={() => { press.pop(); onPress(); }} onPressIn={press.onPressIn} onPressOut={press.onPressOut}
      accessibilityRole="button" accessibilityLabel={n === null ? label : `${label}, ${n}`} {...toggled(on)}>
      <Animated.View style={[styles.thumb, on && styles.thumbOn, { transform: [{ scale: press.scale }] }]}>
        <Icon size={16} color={ink} />
        {n === null ? null : <Text style={[styles.count, { color: ink }]}>{n}</Text>}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, gap: 14, borderBottomWidth: 1, borderBottomColor: color.border },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontFamily: font.serif, fontSize: 25, lineHeight: 30, color: color.textPrimary },
  lead: { fontFamily: font.sans, fontSize: 13.5, lineHeight: 19, color: '#B3A899', marginTop: 4 },
  close: { width: 44, height: 44, marginTop: -6, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  list: { flex: 1, minHeight: 0 },
  section: { ...type.eyebrow, fontSize: 10.5, lineHeight: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, borderBottomWidth: 1, borderBottomColor: color.border },
  name: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, color: color.textPrimary },
  struck: { textDecorationLine: 'line-through', color: color.textSecondary },
  note: { fontFamily: font.sans, fontSize: 11.5, lineHeight: 16, color: '#B3A899' },
  thumb: { minWidth: 58, height: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong },
  thumbOn: { backgroundColor: color.accent, borderColor: color.accent },
  count: { fontFamily: font.mono, fontSize: 12, lineHeight: 16 },
  add: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  nothing: { marginTop: 18, fontFamily: font.sans, fontSize: 14, lineHeight: 21, color: '#B3A899' },
});
