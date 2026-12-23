// The shared parts of the admin dashboards. A port of the site's
// src/components/dev/AnalyticsParts.tsx, size for size.
//
// One difference a phone forces: the site's "i" opened a floating tooltip on
// hover. Here a tap opens the same sentence in the flow under the label, so it
// can never be clipped by the edge of a small screen.
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EmptyState } from '~/components/kit';
import { Screen } from '~/components/ui';
import { useAuth } from '~/lib/AuthProvider';
import { chartTop, mb, pctText, REQUESTOR_LABEL, REQUESTORS, SIZE_PART_LABEL, SIZE_PARTS, type LimitDay, type Requestor, type SizeDay, type SizePart } from '~/lib/loadReport';
import { color, font, radius, type } from '~/theme';

export function num(n: number): string {
  return n.toLocaleString('en-US');
}

/** An account id short enough for a table cell. */
export function shortId(id: string): string {
  return id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

/** How long ago a moment in seconds was, in a word or two. */
export function ago(ts: number | null): string {
  if (!ts) return 'never';
  const days = Math.floor(Date.now() / 1000 - ts) / 86_400;
  if (days < 1) return 'today';
  if (days < 2) return 'yesterday';
  if (days < 30) return `${Math.floor(days)}d ago`;
  if (days < 365) return `${Math.floor(days / 30)}mo ago`;
  return `${Math.floor(days / 365)}y ago`;
}

/**
 * Only an admin sees an admin page. Everybody else gets what an address that
 * does not exist gets, which is also what the Worker answers them.
 */
export function AdminOnly({ children }: { children: ReactNode }) {
  const auth = useAuth();
  if (auth.status === 'loading' || (auth.status === 'signedIn' && !auth.profile)) return <Screen wide><View /></Screen>;
  if (!auth.profile?.admin) {
    return (
      <Screen wide>
        <View style={{ padding: 24 }}>
          <EmptyState title="Nothing here" hint="Fandex has no page at this address." />
        </View>
      </Screen>
    );
  }
  return <>{children}</>;
}

export function HintMark({ open, onPress, label }: { open: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable
      onPress={onPress} hitSlop={12} accessibilityRole="button" accessibilityState={{ expanded: open }}
      accessibilityLabel={`What "${label}" means`} style={[styles.hintMark, open && { borderColor: color.accent }]}
    >
      <Text style={styles.hintMarkText}>i</Text>
    </Pressable>
  );
}

export function Heading({ children }: { children: string }) {
  return <Text accessibilityRole="header" style={[type.serifSm, { marginTop: 8 }]}>{children}</Text>;
}

/** A number against the threshold it is counted for, as a bar. */
export function Gate({ label, value, gate, unit, hint, note }: {
  label: string; value: number | null; gate: number; unit: string; hint: string; note?: string;
}) {
  const [open, setOpen] = useState(false);
  const v = value ?? 0;
  const pct = Math.min(100, (v / gate) * 100);
  const reached = v >= gate;
  return (
    <View style={styles.gate}>
      <View style={styles.gateHead}>
        <View style={styles.statLabel}>
          <Text style={[type.label, { color: color.textSecondary }]}>{label}</Text>
          <HintMark open={open} onPress={() => setOpen((x) => !x)} label={label} />
        </View>
        <Text style={[styles.small, reached && { color: color.success }]}>{value == null ? '-' : `${pct < 1 && v > 0 ? '<1' : Math.round(pct)}%`}</Text>
      </View>
      {open ? <Text style={[styles.tiny, { color: color.textPrimary }]}>{hint}</Text> : null}
      <View style={styles.gateValue}>
        <Text style={styles.statValue}>{value == null ? '-' : num(v)}</Text>
        <Text style={styles.small}>/ {num(gate)} {unit}</Text>
      </View>
      <View style={styles.gateTrack}>
        <View style={{ height: '100%', borderRadius: radius.full, width: `${Math.max(v > 0 ? 1 : 0, pct)}%`, backgroundColor: reached ? color.success : color.accent }} />
      </View>
      {note ? <Text style={styles.tiny}>{note}</Text> : null}
    </View>
  );
}

export function RangeTabs({ value, options, onChange }: { value: number; options: readonly number[]; onChange: (v: number) => void }) {
  return (
    <View style={styles.tabs}>
      {options.map((r) => {
        const on = value === r;
        return (
          <Pressable key={r} onPress={() => onChange(r)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
            <Text style={[styles.tabText, on && { color: color.accent }]}>{r}d</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stat({ label, value, sub, hint }: { label: string; value: string; sub?: string; hint?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <View style={styles.statLabel}>
        <Text numberOfLines={1} style={[styles.small, { flexShrink: 1 }]}>{label}</Text>
        {hint ? <HintMark open={open} onPress={() => setOpen((v) => !v)} label={label} /> : null}
      </View>
      {sub ? <Text style={styles.tiny}>{sub}</Text> : null}
      {open && hint ? <Text style={styles.hintText}>{hint}</Text> : null}
    </View>
  );
}

export function Panel({ title, children, note, hint }: { title: string; children: ReactNode; note?: string; hint?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.panel}>
      <View style={styles.panelHead}>
        <Text numberOfLines={1} style={[type.label, { color: color.textSecondary, flexShrink: 1 }]}>{title}</Text>
        {hint ? <HintMark open={open} onPress={() => setOpen((v) => !v)} label={title} /> : null}
      </View>
      {open && hint ? <Text style={[styles.hintText, { marginTop: 0, marginBottom: 12 }]}>{hint}</Text> : null}
      {children}
      {note ? <Text style={[styles.tiny, { marginTop: 12 }]}>{note}</Text> : null}
    </View>
  );
}

export interface SeriesPoint { day: string; a: number; b: number }

/** Two stacked values per day: `b` in the accent, `a` in its subtle tone. */
export function DaySeriesChart({ series, labelA, labelB, emptyNote }: { series: SeriesPoint[]; labelA?: string; labelB?: string; emptyNote?: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...series.map((d) => d.a + d.b));
  const empty = series.every((d) => d.a + d.b === 0);
  const shown = picked != null ? series[picked] : null;
  return (
    <View>
      <View style={styles.chart} accessibilityLabel={`Daily values, ${series.length} days`}>
        {series.map((d, i) => (
          <Pressable key={d.day} onPress={() => setPicked(picked === i ? null : i)} onHoverIn={() => setPicked(i)} onHoverOut={() => setPicked(null)} style={styles.chartDay}>
            <View style={{ height: `${(d.b / max) * 100}%`, backgroundColor: color.accent, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
            <View style={{ height: `${(d.a / max) * 100}%`, backgroundColor: color.accentSubtle }} />
          </Pressable>
        ))}
      </View>
      <View style={styles.chartFoot}>
        <Text style={styles.tiny}>{series[0]?.day}</Text>
        {shown ? (
          <Text style={[styles.tiny, { color: color.textPrimary }]} numberOfLines={1}>
            {shown.day}: {num(shown.a + shown.b)}{labelA && labelB ? ` (${num(shown.b)} ${labelB}, ${num(shown.a)} ${labelA})` : ''}
          </Text>
        ) : labelA && labelB ? (
          <View style={styles.legend}>
            <View style={[styles.swatch, { backgroundColor: color.accent }]} /><Text style={styles.tiny}>{labelB}</Text>
            <View style={[styles.swatch, { backgroundColor: color.accentSubtle }]} /><Text style={styles.tiny}>{labelA}</Text>
          </View>
        ) : null}
        <Text style={styles.tiny}>{series[series.length - 1]?.day}</Text>
      </View>
      {empty && emptyNote ? <Text style={[styles.small, { marginTop: 8 }]}>{emptyNote}</Text> : null}
    </View>
  );
}

const REQUESTOR_COLOR: Record<Requestor, string> = {
  past: color.neutral600, cron: color.accent, build: color.success, user: color.scoreBaseline, other: color.neutral400,
};

/**
 * One bar a day, as a percent of a daily limit, in one segment per requestor.
 * The chart's top edge is `chartTop`, printed beside it, so a month far under
 * the limit still shows its segments; the limit itself is a line once the top
 * edge reaches it.
 */
export function LimitBars({ days, limit, unit }: { days: LimitDay[]; limit: number; unit: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const top = chartTop(days);
  const peak = days.reduce((a, d) => (d.pct > a.pct ? d : a), days[0]);
  const shown = picked != null ? days[picked] : null;
  const used = REQUESTORS.filter((w) => days.some((d) => d.parts[w] > 0));
  return (
    <View>
      <View style={styles.limitHead}>
        <Text style={styles.statValue}>{pctText(peak.pct)}</Text>
        <Text style={[styles.small, { flexShrink: 1 }]}>of {num(limit)} {unit} on the highest day, {peak.day}</Text>
      </View>
      <Text style={[styles.tiny, { marginBottom: 2 }]}>{top}% of the limit</Text>
      <View style={[styles.chart, styles.limitChart]} accessibilityLabel={`Share of the daily limit, ${days.length} days`}>
        {top >= 100 ? <View style={[styles.limitLine, { bottom: `${(100 / top) * 100}%` }]} /> : null}
        {days.map((d, i) => (
          <Pressable key={d.day} onPress={() => setPicked(picked === i ? null : i)} onHoverIn={() => setPicked(i)} onHoverOut={() => setPicked(null)} style={styles.chartDay}>
            {[...REQUESTORS].reverse().map((w) => (d.parts[w] > 0 ? (
              <View key={w} style={{ height: `${(d.parts[w] / limit) * 100 * (100 / top)}%`, minHeight: 1, backgroundColor: REQUESTOR_COLOR[w] }} />
            ) : null))}
          </Pressable>
        ))}
      </View>
      <View style={styles.chartFoot}>
        <Text style={styles.tiny}>{days[0]?.day}</Text>
        <Text style={styles.tiny}>{days[days.length - 1]?.day}</Text>
      </View>
      {shown ? (
        <Text style={[styles.tiny, { color: color.textPrimary, marginTop: 6 }]}>
          {shown.day}: {pctText(shown.pct)}, {num(shown.total)} {unit}
          {REQUESTORS.filter((w) => shown.parts[w] > 0).map((w) => ` · ${REQUESTOR_LABEL[w]} ${num(shown.parts[w])}`).join('')}
          {shown.cut ? ' · counting stopped early that day' : ''}
        </Text>
      ) : (
        <View style={[styles.legend, { marginTop: 6, flexWrap: 'wrap' }]}>
          {used.map((w) => (
            <View key={w} style={[styles.legend, { marginRight: 8 }]}>
              <View style={[styles.swatch, { backgroundColor: REQUESTOR_COLOR[w] }]} /><Text style={styles.tiny}>{REQUESTOR_LABEL[w]}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const SIZE_PART_COLOR: Record<SizePart, string> = {
  whole: color.neutral600, raw: color.accent, doc: color.scoreBaseline, rest: color.neutral400,
};

/**
 * The database's size, one bar a day in megabytes, with the limit as a red
 * line. The top edge sits a tenth above the limit (or the largest day, once
 * one passes it), so the line is always on the chart.
 */
export function SizeBars({ days, limitBytes }: { days: SizeDay[]; limitBytes: number }) {
  const [picked, setPicked] = useState<number | null>(null);
  const last = days[days.length - 1];
  const top = Math.max(limitBytes, ...days.map((d) => d.total)) * 1.1;
  const shown = picked != null ? days[picked] : null;
  const used = SIZE_PARTS.filter((p) => days.some((d) => d.parts[p] > 0));
  return (
    <View>
      <View style={styles.limitHead}>
        <Text style={styles.statValue}>{num(mb(last.total))} MB</Text>
        <Text style={[styles.small, { flexShrink: 1 }]}>of {num(mb(limitBytes))} MB, {pctText((last.total / limitBytes) * 100)}, on {last.day}</Text>
      </View>
      <View style={[styles.chart, styles.limitChart]} accessibilityLabel={`Database size, ${days.length} days`}>
        <View style={[styles.limitLine, { bottom: `${(limitBytes / top) * 100}%` }]} />
        {days.map((d, i) => (
          <Pressable key={d.day} onPress={() => setPicked(picked === i ? null : i)} onHoverIn={() => setPicked(i)} onHoverOut={() => setPicked(null)} style={styles.chartDay}>
            {[...SIZE_PARTS].reverse().map((p) => (d.parts[p] > 0 ? (
              <View key={p} style={{ height: `${(d.parts[p] / top) * 100}%`, minHeight: 1, backgroundColor: SIZE_PART_COLOR[p] }} />
            ) : null))}
          </Pressable>
        ))}
      </View>
      <View style={styles.chartFoot}>
        <Text style={styles.tiny}>{days[0]?.day}</Text>
        <Text style={[styles.tiny, { color: color.danger }]}>Red line: {num(mb(limitBytes))} MB</Text>
        <Text style={styles.tiny}>{last.day}</Text>
      </View>
      {shown ? (
        <Text style={[styles.tiny, { color: color.textPrimary, marginTop: 6 }]}>
          {shown.day}: {num(mb(shown.total))} MB
          {SIZE_PARTS.filter((p) => p !== 'whole' && shown.parts[p] > 0).map((p) => ` · ${SIZE_PART_LABEL[p]} ${num(mb(shown.parts[p]))} MB`).join('')}
        </Text>
      ) : (
        <View style={[styles.legend, { marginTop: 6, flexWrap: 'wrap' }]}>
          {used.map((p) => (
            <View key={p} style={[styles.legend, { marginRight: 8 }]}>
              <View style={[styles.swatch, { backgroundColor: SIZE_PART_COLOR[p] }]} /><Text style={styles.tiny}>{SIZE_PART_LABEL[p]}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function RankedBars({ rows, emptyNote, mono = true }: { rows: { label: string; count: number }[]; emptyNote: string; mono?: boolean }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (rows.reduce((a, r) => a + r.count, 0) === 0) return <Text style={styles.small}>{emptyNote}</Text>;
  return (
    <View style={{ gap: 6 }}>
      {rows.filter((r) => r.count > 0).map((r) => (
        <View key={r.label} style={styles.barRow}>
          <Text numberOfLines={1} style={[styles.small, { flex: 1, color: color.textPrimary }, mono && { fontFamily: font.mono }]}>{r.label}</Text>
          <View style={styles.barTrack}><View style={[styles.barFill, { width: `${(r.count / max) * 100}%` }]} /></View>
          <Text style={[styles.small, { width: 56, textAlign: 'right' }]}>{num(r.count)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Bars of two parts each, one colour per part, with a legend: the website and the app on one chart. */
export function SplitBars({ rows, labelA, labelB, emptyNote }: {
  rows: { label: string; a: number; b: number }[]; labelA: string; labelB: string; emptyNote: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.a + r.b));
  if (!rows.some((r) => r.a + r.b > 0)) return <Text style={styles.small}>{emptyNote}</Text>;
  return (
    <View style={{ gap: 6 }}>
      <View style={[styles.legend, { marginBottom: 4 }]}>
        <View style={[styles.swatch, { backgroundColor: SPLIT_A }]} /><Text style={styles.tiny}>{labelA}</Text>
        <View style={[styles.swatch, { backgroundColor: SPLIT_B, marginLeft: 8 }]} /><Text style={styles.tiny}>{labelB}</Text>
      </View>
      {rows.filter((r) => r.a + r.b > 0).map((r) => (
        <View key={r.label} style={styles.barRow}>
          <Text numberOfLines={1} style={[styles.small, { flex: 1, color: color.textPrimary }]}>{r.label}</Text>
          <View style={[styles.barTrack, { width: 140, flexDirection: 'row' }]}>
            <View style={{ height: '100%', width: `${(r.a / max) * 100}%`, backgroundColor: SPLIT_A }} />
            <View style={{ height: '100%', width: `${(r.b / max) * 100}%`, backgroundColor: SPLIT_B }} />
          </View>
          <Text style={[styles.small, { width: 96, textAlign: 'right' }]}>{num(r.a)} · {num(r.b)}</Text>
        </View>
      ))}
    </View>
  );
}
const SPLIT_A = color.accent;
const SPLIT_B = color.scoreBaseline;

export type DevPage = 'overview' | 'website' | 'app' | 'accounts' | 'scorecheck' | 'weights' | 'taxonomy' | 'votes';

/**
 * The admin area in two groups (Nils, 2026-12-07): numbers you only read, and the
 * score's settings, which change every user's score. Every number lives on one
 * page only; the Overview holds the few that answer "how is Fandex doing".
 * The addresses are the old ones where a page only changed its name.
 */
const DEV_GROUPS: { label: string; links: [DevPage, string, string][] }[] = [
  {
    label: 'Numbers',
    links: [
      ['overview', 'Overview', '/dev/overview'], ['website', 'Website', '/dev/analytics'], ['app', 'App', '/dev/usage'],
      ['accounts', 'Accounts', '/dev/users'], ['scorecheck', 'Score check', '/dev/score'],
    ],
  },
  { label: 'Score settings', links: [['weights', 'Weights', '/dev/weights'], ['taxonomy', 'Taxonomy', '/dev/taxonomy'], ['votes', 'Tag votes', '/dev/votes']] },
];

export function DashHeader({ title, subtitle, here, children }: { title: string; subtitle: string; here: DevPage; children?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={{ gap: 16 }}>
      <View style={styles.nav}>
        {DEV_GROUPS.map((g) => (
          <View key={g.label} style={styles.navGroup}>
            <Text style={[styles.tiny, styles.navLabel]}>{g.label}</Text>
            <View style={styles.tabs}>
              {g.links.map(([key, label, href]) => (
                <Pressable key={key} onPress={() => router.push(href as never)} accessibilityRole="link" style={[styles.tab, here === key && styles.tabOn]}>
                  <Text style={[styles.tabText, here === key && { color: color.accent }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </View>
      <View style={styles.header}>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Text style={type.serifLg}>{title}</Text>
          <Text style={[styles.small, { marginTop: 2 }]}>{subtitle}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

export const devStyles = StyleSheet.create({
  main: { width: '100%', maxWidth: 1024, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 24, gap: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  small: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: color.textSecondary },
  tiny: { fontFamily: font.sans, fontSize: 11, lineHeight: 15, color: color.textSecondary },
});

const styles = StyleSheet.create({
  small: devStyles.small,
  tiny: devStyles.tiny,
  hintMark: {
    width: 14, height: 14, borderRadius: radius.full, borderWidth: 1, borderColor: color.borderStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  hintMarkText: { fontFamily: font.sans, fontSize: 9, lineHeight: 11, color: color.textSecondary },
  hintText: { fontFamily: font.sans, fontSize: 11, lineHeight: 15, color: color.textPrimary, marginTop: 8 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  nav: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: color.border },
  navGroup: { gap: 4, flexShrink: 1, minWidth: 0, maxWidth: '100%' },
  navLabel: { textTransform: 'uppercase', letterSpacing: 0.6 },
  tab: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.md, borderWidth: 1, borderColor: color.border },
  tabOn: { borderColor: color.accent, backgroundColor: color.accentSubtle },
  tabText: { fontFamily: font.sans, fontSize: 12, lineHeight: 16, color: color.textSecondary },
  stat: {
    flexGrow: 1, flexBasis: 150, minWidth: 0, paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
  statValue: { fontFamily: font.sansBold, fontSize: 24, lineHeight: 32, color: color.textPrimary },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  panel: {
    flexGrow: 1, flexBasis: 320, minWidth: 0, padding: 16,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
  gate: {
    flexGrow: 1, flexBasis: 320, minWidth: 0, padding: 16, gap: 8,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
  gateHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  gateValue: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6 },
  gateTrack: { height: 6, borderRadius: radius.full, backgroundColor: color.surfaceInset, overflow: 'hidden' },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 1, height: 160 },
  chartDay: { flex: 1, minWidth: 0, height: '100%', justifyContent: 'flex-end' },
  limitHead: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  limitChart: { borderTopWidth: 1, borderTopColor: color.border, borderBottomWidth: 1, borderBottomColor: color.border },
  limitLine: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: color.danger },
  chartFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 6 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  swatch: { width: 8, height: 8, borderRadius: 2 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  barTrack: { width: 96, height: 6, borderRadius: radius.full, backgroundColor: color.surfaceInset, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.full, backgroundColor: color.accent },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
});
