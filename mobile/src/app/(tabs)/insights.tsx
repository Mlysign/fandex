// Insights: your taste in numbers. Nils's own mockup since 2026-11-29 (Miro,
// "Insights mockups", Version B), computed from the rows on the device:
//
//   Overview   a ring of your library by medium (solid: rated, striped: not
//              yet), the count per medium beside it.
//   How you rate   one histogram, narrowed by a row of media types. A bar lists
//              its titles.
//   One facet list   tags, people, studios and franchises on four tabs. A row
//              is the name, how much of it you have been through, what you
//              gave it, and its recommendation seal (lib/recommend.ts).
//   Taste by era   as before.
//
// The one list replaces "What you seek out" and the three rating sections: a
// row's seal holds both what you rate and what you pick (Nils, 2026-11-26:
// "as one facet section"). A person or a studio is one row, whatever the role.
//
// No chart wears a medium's colour unless it is about that medium (Nils, Miro
// board, 2026-11-05): the ring, the media row and since 2026-11-29 the
// histogram are (one medium's colour, or every type's stacked).

import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ChartColumn, Check, Layers } from 'lucide-react-native';
import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { keyToSlug } from '@/lib/facetUrl';
import { MEDIA_TYPES } from '@/lib/mediaTypes';
import { searchKey } from '@/lib/normalize';
import { CardRail } from '~/components/cards';
import { Button, EmptyState, Eyebrow, Panel, Popover, SearchBar, Sheet, useAnchor } from '~/components/kit';
import { TypeIcon } from '~/components/Logo';
import { RecIcon, sealNumber } from '~/components/RecSeal';
import { SignIn } from '~/components/SignIn';
import { Screen } from '~/components/ui';
import type { MediaType } from '~/lib/api';
import { useAuth } from '~/lib/AuthProvider';
import type { CardItem } from '~/lib/cards';
import { useCatalogSync } from '~/lib/CatalogSyncProvider';
import { ROLE_LABEL } from '~/lib/creditLine';
import { pickStates } from '~/lib/db';
import type { Taxonomy } from '~/lib/fandexScore';
import { usePageTitle } from '~/lib/pageTitle';
import { completionOf, REC_NAME, type FacetRec, type FacetRecs } from '~/lib/recommend';
import { useRecommend, type Recommend } from '~/lib/RecommendProvider';
import { facetIndex, type FacetIndex } from '~/lib/related';
import { useScores } from '~/lib/ScoreProvider';
import { peopleToAsk, useFilmographyCounts } from '~/lib/useFilmographyCounts';
import { color, font, radius, type, TYPE_NOUNS, TYPE_PLURAL } from '~/theme';
import { t, textRecord } from '~/lib/i18n';

interface Rated extends CardItem { rating: number }

const bucketOf = (rating: number) => Math.min(10, Math.max(1, Math.round(rating)));

// ── Small parts ──────────────────────────────────────────────────────────────

function PanelHeader({ eyebrow, stat, hint }: { eyebrow: string; stat?: string; hint?: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={styles.headRow}>
        <Eyebrow>{eyebrow}</Eyebrow>
        {stat ? <Text style={type.meta}>{stat}</Text> : null}
      </View>
      {hint ? <Text style={[type.caption, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}

/** One medium's share of your library: how many of its titles you rated, and how many you hold. */
interface MediumShare { type: string; rated: number; held: number }

/**
 * Your library as a ring: an arc per medium in its colour, solid for what you
 * rated and striped for what you hold and have not rated. The number in the
 * middle is everything you rated.
 */
function LibraryRing({ media, rated, size = 132 }: { media: MediumShare[]; rated: number; size?: number }) {
  const id = `lib${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const R = 46;
  const C = 2 * Math.PI * R;
  const total = media.reduce((n, m) => n + m.held, 0);
  const GAP = 2.5;
  let off = 0;
  const arc = (key: string, share: number, stroke: string) => {
    const len = (C * share) / total;
    const drawn = Math.max(0, len - GAP);
    const el = drawn > 0
      ? <Circle key={key} cx="60" cy="60" r={R} fill="none" strokeWidth={13} stroke={stroke} strokeDasharray={`${drawn} ${C}`} strokeDashoffset={-off} transform="rotate(-90 60 60)" />
      : null;
    off += len;
    return el;
  };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={t('{rated} rated of {total} in your library', { rated, total })}>
      <Svg width={size} height={size} viewBox="0 0 120 120" style={StyleSheet.absoluteFill}>
        <Defs>
          {media.map((m) => (
            <Pattern key={m.type} id={`${id}${m.type}`} width={4} height={4} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <Rect width={4} height={4} fill={color.surfaceOverlay} />
              <Rect width={1.6} height={4} fill={color.media[m.type] ?? color.textSecondary} />
            </Pattern>
          ))}
        </Defs>
        <Circle cx="60" cy="60" r={R} fill="none" stroke="rgba(237,231,220,0.06)" strokeWidth={13} />
        {total > 0 ? media.flatMap((m) => [
          arc(`${m.type}r`, m.rated, color.media[m.type] ?? color.textSecondary),
          arc(`${m.type}u`, m.held - m.rated, `url(#${id}${m.type})`),
        ]) : null}
      </Svg>
      <Text style={styles.ringNumber}>{rated}</Text>
      <Text style={styles.ringWord}>{t('rated')}</Text>
    </View>
  );
}

/** A row of media types: "all" first, then each medium by its icon. One is always on. */
function MediaRow({ types, value, onChange }: { types: string[]; value: string | null; onChange: (t: string | null) => void }) {
  const cell = (key: string | null, label: string, icon: ReactNode, first: boolean) => {
    const on = value === key;
    return (
      <Pressable
        key={key ?? 'all'} onPress={() => onChange(key)} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
        style={({ pressed }) => [styles.mediaCell, !first && { borderLeftWidth: 1, borderLeftColor: color.border }, on && { backgroundColor: color.accentSubtle }, pressed && { opacity: 0.7 }]}>
        {icon}
      </Pressable>
    );
  };
  return (
    <View style={styles.mediaRow}>
      {cell(null, t('Every type'), <Layers size={16} color={value === null ? color.accent : color.textSecondary} />, true)}
      {types.map((t) => cell(t, TYPE_PLURAL[t] ?? t, <TypeIcon type={t} size={16} tint={color.media[t] ?? color.textSecondary} />, false))}
    </View>
  );
}

/** One score's bar: how many you rated at it, per medium. */
interface Bucket { bucket: number; count: number; byType: { type: string; count: number }[] }

/**
 * Bars for a count per score, in the colours of the media they count (Nils,
 * 2026-11-29): one medium's colour while one is picked, and with every type
 * on, each bar stacked from its media's colours. Tapping one picks it; the
 * picked one is lit and the rest stand back.
 */
function Histogram({ data, height, selected, onPick }: { data: Bucket[]; height: number; selected: number | null; onPick: (bucket: number) => void }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <View style={[styles.bars, { height }]}>
      {data.map((d) => (
        <Pressable
          key={d.bucket} onPress={d.count ? () => onPick(d.bucket) : undefined} accessibilityRole="button"
          accessibilityLabel={`${t('{n} rated {bucket}', { n: d.count, bucket: d.bucket })}${d.byType.length > 1 ? `: ${d.byType.map((b) => `${b.count} ${TYPE_NOUNS[b.type] ?? b.type}`).join(', ')}` : ''}`}
          accessibilityState={{ selected: selected === d.bucket }} style={styles.barCol}>
          <View style={[styles.barStack, { height: `${(d.count / max) * 84}%`, minHeight: d.count ? 2 : 0, opacity: selected === d.bucket ? 1 : selected == null ? 0.8 : 0.3 }]}>
            {d.byType.map((t) => <View key={t.type} style={{ flex: t.count, backgroundColor: color.media[t.type] ?? color.accent }} />)}
          </View>
          <Text style={[styles.barLabel, selected === d.bucket && { color: color.textPrimary }]}>★{d.bucket}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** The titles behind a tapped bar. */
function Picked({ label, items, onClear }: { label: string; items: CardItem[]; onClear: () => void }) {
  return (
    <View style={{ marginTop: 14 }}>
      <View style={[styles.headRow, { marginBottom: 4 }]}>
        <Text style={type.bodySm}>{label}</Text>
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel={t('Clear')} hitSlop={12} style={styles.pill}><Text style={type.meta}>{t('Clear ✕')}</Text></Pressable>
      </View>
      <CardRail title="" items={items.slice(0, 40)} />
    </View>
  );
}

// ── The facet list ───────────────────────────────────────────────────────────

type Kind = FacetRec['kind'];
const TABS = (): { kind: Kind; label: string }[] => [
  { kind: 'tag', label: t('Tags') }, { kind: 'person', label: t('People') }, { kind: 'company', label: t('Studios') }, { kind: 'ip', label: t('Franchises') },
];
const KIND_WORD = textRecord<Kind>(() => ({ tag: t('Tag'), person: t('Person'), company: t('Studio'), ip: t('Franchise') }));
const ROLE_ORDER: Record<string, string[]> = { person: ['director', 'creator', 'writer', 'cast'], company: ['developer', 'publisher', 'studio', 'network'] };
/** Rows the list shows; the rest open in a sheet. */
const PER_LIST = 5;
const MIN_COUNTS = [1, 2, 3, 5, 10, 20];
/** What the list opens on: on 5 titles or more, highest rated first. */
const DEFAULT_MIN_COUNT = 5;

type SortKey = 'completion' | 'rating' | 'rec';
interface Sort { key: SortKey; down: boolean }
type Completion = (rec: FacetRec) => { mine: number; all: number } | null;

const facetHref = (f: FacetRec) => `/${f.kind === 'company' ? 'studio' : f.kind === 'ip' ? 'franchise' : f.kind}/${keyToSlug(f.key)}`;

/** A tag's category or a person's role: what a row is filed under, and what a chip narrows to. */
const groupOf = (f: FacetRec): string => (f.kind === 'tag' ? f.category ?? 'other' : f.role ?? '');

/** What you gave it against your usual: green well above, gold a little above, grey about it, red below. */
function ratingTone(avg: number, baseline: number): { backgroundColor: string } {
  const d = avg - baseline;
  return { backgroundColor: d >= 0.75 ? color.successSubtle : d >= 0.25 ? color.accentSubtle : d > -0.25 ? color.neutral700 : color.dangerSubtle };
}

const pct = (c: { mine: number; all: number }) => (c.all ? Math.round((100 * c.mine) / c.all) : 0);

/** One row: the name and what it is filed under, then completion, your rating and the seal, each in a fixed column. */
function FacetRow({ f, sub, baseline, completion, striped, onPress }: { f: FacetRec; sub: string; baseline: number; completion: Completion; striped: boolean; onPress: () => void }) {
  const c = completion(f);
  return (
    <Pressable
      onPress={onPress} accessibilityRole="link"
      accessibilityLabel={`${f.label}${sub ? `, ${sub}` : ''}${c ? `, ${t('{mine} of {all}', { mine: c.mine, all: c.all })}` : ''}${f.avg != null ? `, ${t('you rate it {avg}', { avg: f.avg.toFixed(1) })}` : ''}, ${REC_NAME[f.level]}`}
      style={({ pressed }) => [styles.row, striped && { backgroundColor: color.fillIdle }, pressed && { opacity: 0.6 }]}>
      <View style={styles.rowName}>
        <Text numberOfLines={1} style={styles.rowLabel}>{f.label}</Text>
        {sub ? <Text numberOfLines={1} style={styles.rowSub}>{sub}</Text> : null}
      </View>
      <View style={styles.colCompletion}>
        <Text style={styles.rowLabel}>{c ? `${pct(c)}%` : '…'}</Text>
        {c ? <Text numberOfLines={1} style={styles.rowSub}>{t('{mine} of {all}', { mine: c.mine, all: c.all })}</Text> : null}
      </View>
      <View style={styles.colRating}>
        {f.avg != null
          ? <Text style={[styles.rating, ratingTone(f.avg, baseline)]}>★{f.avg.toFixed(1)}</Text>
          : <Text style={[styles.rowSub, { textAlign: 'center' }]}>{t('not rated')}</Text>}
      </View>
      <View style={styles.colRec}>
        <RecIcon level={f.level} text={sealNumber(f.imp)} size={34} />
      </View>
    </Pressable>
  );
}

/** The column heads: each sorts by its column, and a second tap turns the order round. */
function ColumnHeads({ sort, onSort }: { sort: Sort; onSort: (key: SortKey) => void }) {
  const head = (key: SortKey, label: string, style: object) => (
    <Pressable onPress={() => onSort(key)} accessibilityRole="button" accessibilityLabel={t('Sort by {column}', { column: label })} accessibilityState={{ selected: sort.key === key }} hitSlop={{ top: 12, bottom: 12 }} style={style}>
      <Text numberOfLines={1} style={[styles.colHead, sort.key === key && { color: color.accent }]}>{label}{sort.key === key ? (sort.down ? ' ▼' : ' ▲') : ''}</Text>
    </Pressable>
  );
  return (
    <View style={styles.heads}>
      <View style={styles.rowName} />
      {head('completion', t('Completion'), styles.colCompletion)}
      {head('rating', t('Rating'), styles.colRating)}
      {head('rec', t('Recommendation'), styles.colRec)}
    </View>
  );
}

/** "at least 5 titles": the number opens the choices. */
function MinCount({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const a = useAnchor();
  return (
    <View style={styles.minCount}>
      <Text style={type.meta}>{t('at least')}</Text>
      <Pressable
        ref={a.ref} onPress={a.open} accessibilityRole="button" accessibilityLabel={t('Show what is on at least {n} of your titles', { n: value })}
        accessibilityState={{ expanded: a.isOpen }} hitSlop={{ top: 12, bottom: 12 }} style={styles.pill}>
        <Text style={[type.meta, { color: color.textPrimary }]}>{value}</Text>
      </Pressable>
      <Text style={type.meta}>{t('titles')}</Text>
      <Popover anchor={a.anchor} width={120} align="right" onClose={a.close} estimatedHeight={MIN_COUNTS.length * 44 + 8}>
        {MIN_COUNTS.map((n) => (
          <Pressable
            key={n} onPress={() => { onChange(n); a.close(); }} accessibilityRole="menuitem" accessibilityState={{ selected: n === value }}
            style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.menuItem, (pressed || hovered) && { backgroundColor: color.fillIdle }]}>
            <Check size={14} color={color.accent} style={{ opacity: n === value ? 1 : 0 }} />
            <Text style={[type.bodySm, { color: color.textPrimary, flex: 1 }]}>{n}</Text>
          </Pressable>
        ))}
      </Popover>
    </View>
  );
}

const NO_PEOPLE: FacetRec[] = [];

function FacetList({ rec, baseline, taxonomy, completion, onPeople }: { rec: Recommend; baseline: number; taxonomy: Taxonomy | null; completion: Completion; onPeople: (people: FacetRec[]) => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('tag');
  const [group, setGroup] = useState<string | null>(null);
  const [minCount, setMinCount] = useState(DEFAULT_MIN_COUNT);
  const [sort, setSort] = useState<Sort>({ key: 'rating', down: true });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const recs: FacetRecs | null = rec.recs;
  // Typed: every tag, person, studio and franchise whose name holds it, whatever the tab, the chip or the count.
  const q = searchKey(query.trim());
  const searching = q.length > 0;

  // On at least this many of your titles: rated ones, or picked ones for something you seek out.
  const ofKind = useMemo(() => (recs?.list ?? []).filter((f) => (searching
    ? searchKey(f.label).includes(q)
    : f.kind === kind && (f.n >= minCount || (f.pull > 0 && f.picked >= minCount)))), [recs, kind, minCount, searching, q]);
  // The people in this list are the ones whose filmography the screen asks TMDB for (lib/useFilmographyCounts.ts).
  useEffect(() => {
    const people = peopleToAsk(ofKind);
    onPeople(people.length ? people : NO_PEOPLE);
  }, [ofKind, onPeople]);
  const labelOf = useCallback((k: Kind, id: string) => (k === 'tag' ? taxonomy?.categories.get(id)?.label ?? id : ROLE_LABEL[id] ?? id), [taxonomy]);
  const groupLabel = useCallback((id: string) => labelOf(kind, id), [kind, labelOf]);
  /** A row's second line: what it is filed under, and while searching what kind of thing it is. */
  const subOf = useCallback((f: FacetRec) => {
    const g = groupOf(f) ? labelOf(f.kind, groupOf(f)) : '';
    if (!searching) return g;
    const what = KIND_WORD[f.kind];
    return g ? `${what} · ${g}` : what;
  }, [labelOf, searching]);
  // The chips: a tag's categories in the taxonomy's own order, a person's or a studio's roles. Only those with a row.
  const groups = useMemo(() => {
    if (kind === 'ip' || searching) return [];
    const have = new Set(ofKind.map(groupOf));
    const order = kind === 'tag' ? [...(taxonomy?.categories.keys() ?? [])] : ROLE_ORDER[kind];
    return [...order.filter((g) => have.has(g)), ...[...have].filter((g) => g && !order.includes(g))];
  }, [kind, ofKind, taxonomy, searching]);
  const on = group && groups.includes(group) ? group : null;
  const rows = useMemo(() => {
    const list = on ? ofKind.filter((f) => groupOf(f) === on) : [...ofKind];
    const value = (f: FacetRec): number | null => {
      if (sort.key === 'rating') return f.avg;
      if (sort.key === 'rec') return f.score;
      const c = completion(f);
      return c ? (c.all ? c.mine / c.all : 0) : null;
    };
    // What has no value in the sorted column goes last, whichever way the order runs.
    return list.sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x == null || y == null) return x == null && y == null ? b.n - a.n : x == null ? 1 : -1;
      return (sort.down ? y - x : x - y) || b.n - a.n || (a.label < b.label ? -1 : 1);
    });
  }, [ofKind, on, sort, completion]);

  const tab = TABS().find((x) => x.kind === kind) as ReturnType<typeof TABS>[number];
  const pickSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, down: !s.down } : { key, down: true }));
  const row = (f: FacetRec, i: number, then?: () => void) => (
    <FacetRow key={f.id} f={f} sub={subOf(f)} baseline={baseline} completion={completion} striped={i % 2 === 1} onPress={() => { then?.(); router.push(facetHref(f) as never); }} />
  );
  const note = (text: string, busy = false) => (
    <View style={styles.note}>
      {busy ? <ActivityIndicator color={color.accent} /> : null}
      <Text style={[type.caption, { flexShrink: 1 }]}>{text}</Text>
    </View>
  );

  return (
    <View style={styles.section}>
      <View style={{ marginBottom: 12 }}>
        <SearchBar value={query} onChange={setQuery} placeholder={t('Search tags, people, studios, franchises…')} />
      </View>
      <View style={[styles.tabs, searching && { opacity: 0.45 }]} accessibilityRole="tablist">
        {TABS().map((t, i) => (
          <Pressable
            // A tab tapped while searching ends the search there.
            key={t.kind} onPress={() => { setKind(t.kind); setGroup(null); setQuery(''); }} accessibilityRole="tab" accessibilityState={{ selected: !searching && t.kind === kind }}
            style={({ pressed }) => [styles.tab, i > 0 && { borderLeftWidth: 1, borderLeftColor: color.border }, !searching && t.kind === kind && { backgroundColor: color.accentSubtle }, pressed && { opacity: 0.7 }]}>
            <Text numberOfLines={1} style={[styles.tabText, !searching && t.kind === kind && { color: color.accent }]}>{t.label}</Text>
          </Pressable>
        ))}
      </View>

      {groups.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ marginTop: 12 }}>
          {[null, ...groups].map((g) => {
            const sel = g === on;
            return (
              <Pressable key={g ?? 'all'} onPress={() => setGroup(g)} accessibilityRole="button" accessibilityState={{ selected: sel }} style={({ pressed }) => [styles.chip, sel && styles.chipOn, pressed && { opacity: 0.7 }]}>
                <Text style={[styles.chipText, sel && { color: color.textOnAccent }]}>{g === null ? t('All') : groupLabel(g)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <View style={styles.metaRow}>
        <Text numberOfLines={1} style={[type.eyebrow, { color: color.accent, flexShrink: 1 }]}>
          {`${searching ? t('Everything matching “{query}”', { query: query.trim() }) : `${tab.label} · ${on ? groupLabel(on) : t('All')}`} · ${rows.length}${rec.updating ? ` · ${t('updating…')}` : ''}`}
        </Text>
        {searching ? null : <MinCount value={minCount} onChange={setMinCount} />}
      </View>

      {rec.status === 'cold' ? note(t('Rate three titles and this list fills in.'))
        : rec.status !== 'ready' || !recs ? note(rec.status === 'working' ? t('Working out your recommendations…') : t('Reading your taste profile…'), true)
        : !rows.length ? note(searching ? t('Nothing you rated or picked is called “{query}”.', { query: query.trim() }) : t('None of these is on {n} or more of your titles yet.', { n: minCount }))
        : (
          <>
            <ColumnHeads sort={sort} onSort={pickSort} />
            {rows.slice(0, PER_LIST).map((f, i) => row(f, i))}
            {rows.length > PER_LIST ? (
              <Pressable onPress={() => setOpen(true)} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.pill, styles.showAll, pressed && { opacity: 0.6 }]}>
                <Text style={type.meta}>{t('Show all {n}', { n: rows.length })}</Text>
              </Pressable>
            ) : null}
            {!recs.pullKnown ? (
              <Text style={[type.caption, { marginTop: 12 }]}>
                {t('How often you pick things is not measured on this device yet, so every seal goes by your ratings alone. It fills in on its own.')}
              </Text>
            ) : null}
          </>
        )}

      <Sheet open={open} onClose={() => setOpen(false)} title={searching ? t('Matching {query}', { query: query.trim() }) : `${tab.label}${on ? `, ${groupLabel(on)}` : ''}`}>
        <View style={styles.sheetHead}>
          <Text style={type.title}>{searching ? `“${query.trim()}”` : tab.label}</Text>
          <Text style={type.caption}>{on ? `${groupLabel(on)} · ` : ''}{rows.length}</Text>
        </View>
        <View style={{ paddingHorizontal: 14 }}><ColumnHeads sort={sort} onSort={pickSort} /></View>
        {/* A row opens its page, so the sheet closes first or it would cover that page. Windowed: a library has a thousand tags. */}
        <FlatList
          data={rows} keyExtractor={(f) => f.id} style={{ maxHeight: 520 }} contentContainerStyle={styles.sheetBody}
          initialNumToRender={14} windowSize={7}
          renderItem={({ item, index }) => row(item, index, () => setOpen(false))}
        />
      </Sheet>
    </View>
  );
}

// ── The screen ───────────────────────────────────────────────────────────────

export default function InsightsScreen() {
  usePageTitle(t('Insights'));
  const router = useRouter();
  const db = useSQLiteContext();
  const auth = useAuth();
  const sync = useCatalogSync();
  const { taxonomy } = useScores();
  const rec = useRecommend();
  const [rated, setRated] = useState<Rated[] | null>(null);
  const [heldByType, setHeldByType] = useState<Map<string, number>>(new Map());
  const [held, setHeld] = useState<ReadonlySet<string>>(new Set());
  const [medium, setMedium] = useState<string | null>(null);
  const [bucket, setBucket] = useState<number | null>(null);
  const [decade, setDecade] = useState<number | null>(null);

  const signedIn = auth.status === 'signedIn';
  useEffect(() => {
    let live = true;
    if (!signedIn) { setRated(null); return; }
    (async () => {
      const rows = await db.getAllAsync<{
        id: string; type: MediaType; title: string; slug: string | null; poster_url: string | null;
        release_date: string | null; community_score: number | null; community_votes: number; rating: number;
      }>(
        `SELECT c.id, c.type, c.title, c.slug, c.poster_url, c.release_date, c.community_score, c.community_votes,
                AVG(s.rating) AS rating
           FROM item_state s JOIN catalog c ON c.id = s.media_item_id
          WHERE s.relation = 'library' AND s.rating > 0
          GROUP BY c.id`,
      );
      const byType = await db.getAllAsync<{ type: string; n: number }>(
        `SELECT c.type, COUNT(DISTINCT s.media_item_id) n FROM item_state s JOIN catalog c ON c.id = s.media_item_id WHERE s.relation = 'library' GROUP BY c.type`,
      );
      const picks = await pickStates(db);
      if (!live) return;
      setHeldByType(new Map(byType.map((r) => [r.type, r.n])));
      setHeld(new Set([...picks].filter(([, p]) => p.held).map(([id]) => id)));
      setRated(rows.map((r) => ({
        key: r.id, id: r.id, type: r.type, title: r.title, slug: r.slug, posterUrl: r.poster_url, releaseDate: r.release_date,
        communityScore: r.community_score, communityVotes: r.community_votes, rating: r.rating,
      })));
    })();
    return () => { live = false; };
  }, [db, signedIn, auth.rowsRevision, sync.revision]);

  // Which titles carry a facet, for a row's completion: the index the title pages' rails keep (lib/related.ts).
  // A pass over the whole catalog copy, so only while this screen is in front.
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const [index, setIndex] = useState<FacetIndex | null>(null);
  const wantsIndex = focused && signedIn && !!rated?.length;
  useEffect(() => {
    let live = true;
    if (!wantsIndex || !taxonomy) return;
    facetIndex(db, sync.revision, taxonomy)
      .then((built) => { if (live) setIndex(built); })
      .catch((e: unknown) => console.warn('fandex_insights_index_failed', e instanceof Error ? `${e.name}: ${e.message}` : String(e)));
    return () => { live = false; };
  }, [db, wantsIndex, taxonomy, sync.revision]);
  // A person's row counts the filmography, as the person's page does (2026-12-14): the device's own
  // titles plus the released films and shows TMDB lists beyond them. Asked for the people the list
  // is showing; until TMDB has answered the row shows "…", never the device's count first, which read
  // 100% and then dropped. Where TMDB cannot say, the device's count stands.
  const [people, setPeople] = useState<FacetRec[]>(NO_PEOPLE);
  const beyond = useFilmographyCounts(db, index, focused ? people : NO_PEOPLE);
  const asked = useMemo(() => new Set(people.map((p) => p.id)), [people]);
  const completion = useMemo<Completion>(() => {
    const done = new Map<string, { mine: number; all: number } | null>();
    return (f) => {
      if (!index) return null;
      let c = done.get(f.id);
      if (c === undefined) {
        const own = completionOf(f, index, held);
        const more = asked.has(f.id) ? beyond.get(f.id) : null;
        c = more === undefined ? null : more == null ? own : { mine: own.mine, all: own.all + more };
        done.set(f.id, c);
      }
      return c;
    };
  }, [index, held, beyond, asked]);

  const data = useMemo(() => {
    if (!rated?.length) return null;
    const baseline = rated.reduce((a, r) => a + r.rating, 0) / rated.length;
    const ratedByType = new Map<string, number>();
    for (const r of rated) ratedByType.set(r.type, (ratedByType.get(r.type) ?? 0) + 1);
    const media: MediumShare[] = MEDIA_TYPES.filter((t) => heldByType.get(t) || ratedByType.get(t))
      .map((t) => ({ type: t, rated: ratedByType.get(t) ?? 0, held: Math.max(heldByType.get(t) ?? 0, ratedByType.get(t) ?? 0) }));

    const decades = new Map<number, { n: number; sum: number }>();
    for (const r of rated) {
      const y = Number(r.releaseDate?.slice(0, 4));
      if (!Number.isFinite(y) || y < 1900) continue;
      const d = Math.floor(y / 10) * 10;
      const cur = decades.get(d) ?? { n: 0, sum: 0 };
      cur.n++; cur.sum += r.rating;
      decades.set(d, cur);
    }
    return {
      baseline, media, library: media.reduce((n, m) => n + m.held, 0),
      decades: [...decades.entries()].sort(([a], [b]) => a - b).map(([d, v]) => ({ decade: d, count: v.n, avg: v.sum / v.n })),
    };
  }, [rated, heldByType]);

  // The histogram is of one medium while one is picked, else of everything you rated.
  const inMedium = useMemo(() => (rated ?? []).filter((r) => !medium || r.type === medium), [rated, medium]);
  const histogram = useMemo<Bucket[]>(() => Array.from({ length: 10 }, (_, i) => {
    const at = inMedium.filter((r) => bucketOf(r.rating) === i + 1);
    // Stacked in the media row's order, so a colour sits at the same height in every bar.
    const byType = MEDIA_TYPES.map((t) => ({ type: t as string, count: at.filter((r) => r.type === t).length })).filter((t) => t.count > 0);
    return { bucket: i + 1, count: at.length, byType };
  }), [inMedium]);
  const picked = useMemo(() => {
    if (bucket != null) return inMedium.filter((r) => bucketOf(r.rating) === bucket).sort((a, b) => b.rating - a.rating);
    if (decade != null) return (rated ?? []).filter((r) => Math.floor(Number(r.releaseDate?.slice(0, 4)) / 10) * 10 === decade).sort((a, b) => b.rating - a.rating);
    return [];
  }, [rated, inMedium, bucket, decade]);

  const head = (
    <View style={{ marginBottom: 24 }}>
      <Eyebrow>{t('Your taste, in numbers')}</Eyebrow>
      <Text accessibilityRole="header" style={[type.serifXl, { marginTop: 4 }]}>{t('Insights')}</Text>
    </View>
  );

  if (auth.status === 'signedOut') {
    return (
      <Screen wide>
        <ScrollView contentContainerStyle={styles.main}>
          {head}
          <SignIn title={t('Sign in to see your Insights')} hint={t('Every chart here is built from what you have rated. Sign in with Trakt and your taste profile fills itself in.')} />
        </ScrollView>
      </Screen>
    );
  }
  if (rated === null) {
    return <Screen wide><View style={styles.main}>{head}<ActivityIndicator color={color.accent} /></View></Screen>;
  }
  // Still arriving is not the same as none: a fresh tab has to fetch your rows and the catalog first.
  if (!data && (auth.rowsSyncing || sync.state === 'syncing')) {
    return <Screen wide><View style={styles.main}>{head}<ActivityIndicator color={color.accent} /></View></Screen>;
  }
  if (!data) {
    return (
      <Screen wide>
        <View style={styles.main}>
          {head}
          <EmptyState
            icon={<ChartColumn size={20} color={color.accent} />}
            title={t('No rated items in your library yet')}
            hint={t('Rate a few games, movies or shows, then come back. Every chart here is built from your ratings.')}
            actions={<Button label={t('Go to Library')} variant="secondary" size="md" onPress={() => router.push('/wishlist?tab=library' as never)} />}
          />
        </View>
      </Screen>
    );
  }

  const mediumNoun = medium ? TYPE_NOUNS[medium] ?? medium : t('titles');
  return (
    <Screen wide>
      <ScrollView contentContainerStyle={styles.main}>
        {head}

        <View style={styles.section}>
          <PanelHeader eyebrow={t('Overview')} stat={t('{n} in library', { n: data.library })} />
          <View style={styles.overview}>
            <LibraryRing media={data.media} rated={rated.length} />
            <View style={styles.legend}>
              {data.media.map((m) => (
                <View key={m.type} style={styles.legendRow} accessible accessibilityLabel={`${TYPE_PLURAL[m.type] ?? m.type}: ${t('{rated} rated of {held}', { rated: m.rated, held: m.held })}`}>
                  <TypeIcon type={m.type} size={16} tint={color.media[m.type] ?? color.textSecondary} />
                  <Text style={styles.legendValue}>{m.rated}</Text>
                  {m.held > m.rated ? <Text style={type.meta}>{t('of {n}', { n: m.held })}</Text> : null}
                </View>
              ))}
            </View>
          </View>
          <Text style={[type.caption, { marginTop: 10 }]}>{t('Solid: what you rated. Striped: in your library, not rated yet. Your average is {avg}.', { avg: data.baseline.toFixed(1) })}</Text>

          <View style={{ marginTop: 20 }}>
            <MediaRow types={data.media.filter((m) => m.rated).map((m) => m.type)} value={medium} onChange={(t) => { setMedium(t); setBucket(null); }} />
          </View>
          <View style={{ marginTop: 16 }}>
            <Histogram data={histogram} height={150} selected={bucket} onPick={(b) => { setDecade(null); setBucket((cur) => (cur === b ? null : b)); }} />
          </View>
          {bucket != null && picked.length
            ? <Picked label={t('{n} {what} rated ★{bucket}', { n: picked.length, what: mediumNoun, bucket })} items={picked} onClear={() => setBucket(null)} />
            : <Text style={[type.caption, { marginTop: 10 }]}>{t('How many of your ratings fall at each score. Tap a bar to list those titles.')}</Text>}
        </View>

        <View style={styles.rule} />

        <FacetList rec={rec} baseline={data.baseline} taxonomy={taxonomy} completion={completion} onPeople={setPeople} />

        <View style={styles.rule} />

        <View style={styles.section}>
          <PanelHeader eyebrow={t('Taste by era')} hint={t('Average rating you gave by release decade. Tap a bar to list those titles.')} />
          <Panel style={{ padding: 16 }}>
            {/* A rail of fixed-width decades: squeezed into the panel's width, "1900s" broke over two lines (Nils, Miro board). */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.bars, styles.eraRail]}>
              {data.decades.map((d) => (
                <Pressable key={d.decade} onPress={() => { setBucket(null); setDecade((cur) => (cur === d.decade ? null : d.decade)); }} accessibilityRole="button" accessibilityLabel={t('{decade}s, average {avg} over {n}', { decade: String(d.decade), avg: d.avg.toFixed(1), n: d.count })} style={styles.eraCol}>
                  <Text style={styles.barCount}>{d.avg.toFixed(1)}</Text>
                  <View style={{ width: '100%', height: `${(d.avg / 10) * 70}%`, backgroundColor: d.avg >= data.baseline ? color.accent : color.neutral600, opacity: decade != null && decade !== d.decade ? 0.3 : 0.85, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />
                  <Text numberOfLines={1} style={styles.barLabel}>{t('{decade}s', { decade: String(d.decade) })}</Text>
                  <Text numberOfLines={1} style={[styles.barLabel, { fontSize: 9 }]}>×{d.count}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={[type.caption, { marginTop: 8 }]}>{t('Gold = above your {avg} average.', { avg: data.baseline.toFixed(1) })}</Text>
          </Panel>
          {decade != null && picked.length ? <Picked label={t('{n} from the {decade}s', { n: picked.length, decade: String(decade) })} items={picked} onClear={() => setDecade(null)} /> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // max-w-6xl, px-6, py-6
  main: { width: '100%', maxWidth: 1152, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 24 },
  section: { marginBottom: 28 },
  rule: { height: 1, backgroundColor: color.border, marginBottom: 28 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong },
  menuItem: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },

  overview: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28 },
  ringNumber: { fontFamily: font.serif, fontSize: 26, lineHeight: 29, color: color.textPrimary, fontVariant: ['tabular-nums'] },
  ringWord: { fontFamily: font.mono, fontSize: 10, lineHeight: 13, color: color.textSecondary },
  legend: { gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  legendValue: { fontFamily: font.sansBold, fontSize: 15, lineHeight: 19, color: color.textPrimary, fontVariant: ['tabular-nums'] },

  mediaRow: { flexDirection: 'row', borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated, overflow: 'hidden' },
  mediaCell: { flex: 1, height: 36, alignItems: 'center', justifyContent: 'center' },

  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  barCol: { flex: 1, minWidth: 0, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  // Highest medium on top: the media row's first type sits at the foot. A 1 px seam in the page colour between media.
  barStack: { width: '100%', maxWidth: 44, flexDirection: 'column-reverse', gap: 1, overflow: 'hidden', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  eraRail: { height: 160, minWidth: '100%' },
  eraCol: { width: 44, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  barCount: { fontFamily: font.mono, fontSize: 10, lineHeight: 12, color: color.textSecondary, marginBottom: 2 },
  barLabel: { fontFamily: font.mono, fontSize: 10, lineHeight: 12, color: color.textSecondary, marginTop: 4 },

  tabs: { flexDirection: 'row', borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated, overflow: 'hidden' },
  tab: { flex: 1, minWidth: 0, height: 36, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tabText: { fontFamily: font.sans, fontSize: 12, lineHeight: 15, color: color.textSecondary },
  chips: { gap: 8, paddingRight: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong },
  chipOn: { backgroundColor: color.accent, borderColor: color.accent },
  chipText: { fontFamily: font.sans, fontSize: 12, lineHeight: 15, color: color.textPrimary },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 30, marginTop: 14, marginBottom: 6 },
  minCount: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  // Everything right of the name is a fixed width, so every row's numbers stand in one column.
  heads: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, minHeight: 24 },
  // 7.5 with no tracking: "RECOMMENDATION ▼" has to fit its column on a phone.
  colHead: { fontFamily: font.mono, fontSize: 7.5, lineHeight: 10, textTransform: 'uppercase', color: color.textSecondary, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.sm },
  rowName: { flex: 1, minWidth: 0 },
  rowLabel: { fontFamily: font.sans, fontSize: 14, lineHeight: 18, color: color.textPrimary, fontVariant: ['tabular-nums'] },
  rowSub: { fontFamily: font.mono, fontSize: 9, lineHeight: 12, color: color.textMuted },
  colCompletion: { width: 56, alignItems: 'center' },
  colRating: { width: 56, alignItems: 'center' },
  colRec: { width: 80, alignItems: 'center' },
  rating: {
    minWidth: 48, textAlign: 'center', fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: color.textPrimary, fontVariant: ['tabular-nums'],
    paddingHorizontal: 6, paddingVertical: 3, borderRadius: radius.full, overflow: 'hidden',
  },
  showAll: { alignSelf: 'flex-start', marginTop: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 },
  sheetBody: { paddingHorizontal: 14, paddingBottom: 14 },
});
