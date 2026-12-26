// /dev/usage, shown as "App": the usage counters (worker/src/usage.ts, GET
// /v1/admin/usage). Totals per UTC day and nothing else; the account numbers
// (media mix, first week, new media type) come from rows the accounts already
// have. The launch numbers built from the same answer are on the Overview.
//
// A number with no row behind it shows a dash or "No data yet", never a zero:
// the counters start the day they are switched on.
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdminOnly, DashHeader, DaySeriesChart, devStyles, Heading, LimitBars, num, Panel, RangeTabs, RankedBars, SizeBars } from '~/components/dev/parts';
import { Screen } from '~/components/ui';
import { api, type LoadSnapshot, type UsageSnapshot } from '~/lib/api';
import { limitDays, mb, rawDbSize, sizeDays } from '~/lib/loadReport';
import { usePageTitle } from '~/lib/pageTitle';
import { byPrefix, perDay, perWeek, retention, share, total } from '~/lib/usageReport';
import { color, font, radius } from '~/theme';

const RANGES = [7, 30, 90] as const;
const NO_DATA = 'No data yet.';

/** A small table: a header row, then rows of cells. A null cell is a dash. */
function Table({ head, rows }: { head: string[]; rows: { key: string; cells: (string | number | null)[] }[] }) {
  if (!rows.length) return <Text style={devStyles.small}>{NO_DATA}</Text>;
  return (
    <ScrollView horizontal>
      <View>
        <View style={styles.tr}>
          {head.map((h, i) => <Text key={`${h}${i}`} style={[devStyles.small, styles.cell, i ? styles.num : styles.first]}>{h}</Text>)}
        </View>
        {rows.map((r) => (
          <View key={r.key} style={[styles.tr, styles.trBody]}>
            {r.cells.map((v, i) => (
              <Text key={i} style={[devStyles.small, styles.cell, i ? styles.num : [styles.first, { fontFamily: font.mono }], { color: color.textPrimary }]}>
                {v == null ? '-' : typeof v === 'number' ? num(v) : v}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Dashboard() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<UsageSnapshot | null>(null);
  const [load, setLoad] = useState<LoadSnapshot | null>(null);
  const [error, setError] = useState<{ days: number; message: string } | null>(null);
  const failed = error?.days === days;

  const fetchCounts = useCallback(async (d: number) => {
    try {
      setData(await api.adminUsage(d));
      setError(null);
    } catch (e) {
      setError({ days: d, message: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  useEffect(() => { void fetchCounts(days); }, [days, fetchCounts]);
  // Its own request: the limits are counted whether or not the usage counters are on.
  useEffect(() => {
    let live = true;
    api.adminLoad(days).then((l) => { if (live) setLoad(l); }, () => { if (live) setLoad(null); });
    return () => { live = false; };
  }, [days]);
  const written = load ? limitDays(load, 'rowsWritten') : [];
  const read = load ? limitDays(load, 'rowsRead') : [];
  const asked = load ? limitDays(load, 'requests') : [];
  const size = load ? sizeDays(load) : [];
  const rawDb = load ? rawDbSize(load) : null;

  const c = data?.counters ?? [];
  const ret = retention(c);
  const daily = perDay(c, 'active');
  const phones = perDay(c, 'app:day');
  const covered = data?.days ?? days;

  return (
    <Screen wide>
      <ScrollView contentContainerStyle={devStyles.main}>
        <DashHeader title="App" subtitle="What people do in the Android app, and how the server held up. Totals per day: no account, no device and no single event is stored." here="app">
          <RangeTabs value={days} options={RANGES} onChange={setDays} />
        </DashHeader>

        {failed && error ? (
          <View style={styles.note}><Text style={[devStyles.small, { color: color.danger }]}>Could not load the usage counts: {error.message}</Text></View>
        ) : null}
        {!data && !failed ? <Text style={devStyles.small}>Loading…</Text> : null}

        {data && !data.on ? (
          <View style={styles.note}><Text style={devStyles.small}>Counting is switched off on the server.</Text></View>
        ) : null}

        {data ? (
          <>
            <Heading>Do people stay</Heading>
            <View style={devStyles.grid}>
              <Panel
                title="New accounts with 5 ratings in their first week"
                hint="Per signup week, the last 13 weeks whatever the range: accounts created, and how many saved five ratings within seven days. The newest week is still filling."
              >
                <Table
                  head={['Signup week', 'New', 'Rated 5', 'Share']}
                  rows={data.firstWeek.map((w) => ({ key: w.week, cells: [w.week, w.created, w.rated5, share(w.rated5, w.created)] }))}
                />
              </Panel>
              <Panel title={`Weekly active accounts · ${covered}d`} hint="Accounts seen at least once in each ISO week (wactive, summed over the week's days). The first and last week of the range may be cut short.">
                <Table head={['Week', 'Accounts']} rows={perWeek(c, 'wactive').map((w) => ({ key: w.week, cells: [w.week, w.n] }))} />
              </Panel>
            </View>
            <Panel
              title={`Returning accounts per signup week · ${covered}d`}
              hint="Rows are signup weeks, columns the weeks of the range. A cell is the accounts of that signup week seen in that week. A dash is a week before the signup, or one with no row."
            >
              <Table
                head={['Signup week', ...ret.weeks]}
                rows={ret.rows.map((r) => ({ key: r.signup, cells: [r.signup, ...r.cells] }))}
              />
            </Panel>
            <Panel title={`Daily active accounts · ${covered}d`} hint="Distinct signed-in accounts per UTC day, counted on each account's first request of the day.">
              {daily.length ? <DaySeriesChart series={daily.map((d) => ({ day: d.day, a: 0, b: d.n }))} /> : <Text style={devStyles.small}>{NO_DATA}</Text>}
            </Panel>
            <Panel title={`Phones that used the app · ${covered}d`} hint="Phones per UTC day, from the once-a-day 'used today' mark. Includes people who never signed in, so it can be higher than the accounts above.">
              {phones.some((d) => d.n > 0) ? <DaySeriesChart series={phones.map((d) => ({ day: d.day, a: 0, b: d.n }))} /> : <Text style={devStyles.small}>{NO_DATA}</Text>}
            </Panel>

            <Heading>What people use</Heading>
            <View style={devStyles.grid}>
              <Panel title={`Why? and Insights opened · ${covered}d`} hint="Why: every Why? sheet opened, from a title's seal or a card's long press. insights: the Insights screen opened. The share of phone-days is on the Overview.">
                <RankedBars
                  rows={[
                    { label: 'why', count: total(c, 'app:why') ?? 0 },
                    { label: 'insights', count: total(c, 'app:screen:insights') ?? 0 },
                  ].filter((r) => r.count > 0)}
                  emptyNote={NO_DATA}
                />
              </Panel>
              <Panel title={`Recommended titles opened · ${covered}d`} hint="Titles opened from Home's Recommended for you, by type.">
                <RankedBars rows={byPrefix(c, 'app:rec:')} emptyNote={NO_DATA} />
              </Panel>
              <Panel title={`Reminders · ${covered}d`} hint="set: reminders the phone scheduled. tapped: the app opened from one.">
                <RankedBars rows={byPrefix(c, 'app:reminder:')} emptyNote={NO_DATA} />
              </Panel>
              <Panel title={`First-start steps · ${covered}d`} hint="picker: the types question answered. rated5: the rating step left with five ratings. skipped: left with fewer.">
                <RankedBars rows={byPrefix(c, 'app:first:')} emptyNote={NO_DATA} />
              </Panel>
              <Panel title={`Signups per sign-in method · ${covered}d`}>
                <RankedBars rows={byPrefix(c, 'signup:')} emptyNote={NO_DATA} />
              </Panel>
              <Panel title={`Connections and imports · ${covered}d`} hint="steam, trakt, google, discord: a provider connected to an account that already existed. import: a list import finished in the app.">
                <RankedBars
                  rows={[...byPrefix(c, 'link:'), ...(total(c, 'app:import') ? [{ label: 'import', count: total(c, 'app:import') ?? 0 }] : [])]}
                  emptyNote={NO_DATA}
                />
              </Panel>
              <Panel title={`First entry in a new media type · ${covered}d`} hint="Accounts that added their first title of a type more than a day after signing up, by type. From the rows themselves.">
                <RankedBars rows={data.newMediaType.map((t) => ({ label: t.type, count: t.accounts }))} emptyNote={NO_DATA} />
              </Panel>
            </View>

            <Heading>Server</Heading>
            <Panel
              title={`Database size · ${covered}d`}
              hint="The main database's size in megabytes, one reading a UTC day, against Cloudflare's 500 MB for one free database. Past it, writes fail. Provider answers: the raw answers kept from TMDB, IGDB and the others for every title, which have a second database of their own since the end of 2026 (its size is the line under the chart). Title data: the prepared record a page and the score read. Everything else: your rows, episodes, the calendar, indexes and unused space. Not split: the days before 13 Dec 2026, from Cloudflare's own figures. Measured once a day by the cron."
            >
              {size.length ? <SizeBars days={size} limitBytes={load?.size?.limitBytes ?? 0} /> : <Text style={devStyles.small}>{NO_DATA}</Text>}
              {rawDb != null ? <Text style={devStyles.small}>{`Second database (provider answers): ${num(mb(rawDb))} of 500 MB`}</Text> : null}
            </Panel>
            <Panel
              title={`Rows written, share of the daily limit · ${covered}d`}
              hint="One bar a UTC day: the rows the Worker wrote to the database, against Cloudflare's 100,000 a day, past which every query fails until midnight UTC. Coloured by requestor, as on the data fetch page. Cron: walks, refreshes and intake (type A). Build: the nightly site build. User and App: requests with a sign-in token, a tap and a sync together, since nothing in a request says which. No account: requests without a token. Counted by the Worker itself from 13 Dec 2026, so a day can read slightly under Cloudflare's own figure. Not split: the days before that, from Cloudflare's own daily totals, which do not say who asked."
            >
              {written.length ? <LimitBars days={written} limit={load?.limits.rowsWritten ?? 0} unit="rows written" /> : <Text style={devStyles.small}>{NO_DATA}</Text>}
            </Panel>
            <View style={devStyles.grid}>
              <Panel title={`Rows read · ${covered}d`} hint="The rows the Worker's queries read, against Cloudflare's 5 million a day. Same colours and the same count as the rows written.">
                {read.length ? <LimitBars days={read} limit={load?.limits.rowsRead ?? 0} unit="rows read" /> : <Text style={devStyles.small}>{NO_DATA}</Text>}
              </Panel>
              <Panel title={`Requests · ${covered}d`} hint="Requests the Worker answered and cron runs it made, against Cloudflare's 100,000 requests a day. A request Cloudflare's cache or rate limit answered never reaches the Worker and is not here.">
                {asked.length ? <LimitBars days={asked} limit={load?.limits.requests ?? 0} unit="requests" /> : <Text style={devStyles.small}>{NO_DATA}</Text>}
              </Panel>
            </View>
            <View style={devStyles.grid}>
              <Panel title={`Requests per kind · ${covered}d`} hint="Every API request by the kind of route. Health checks, the counters and the admin pages are left out.">
                <RankedBars rows={byPrefix(c, 'req:')} emptyNote={NO_DATA} />
              </Panel>
              <Panel title={`Failures · ${covered}d`} hint="Answers with a 5xx status or a 429, by status.">
                <RankedBars rows={byPrefix(c, 'err:')} emptyNote={NO_DATA} />
              </Panel>
              <Panel title={`What failed · ${covered}d`} hint="The same failures by the kind of request, counted from 6 Dec 2026. A failure on resolve or cover is a data provider that did not answer. Score accuracy is on Score check.">
                <RankedBars rows={byPrefix(c, 'fail:')} emptyNote={NO_DATA} />
              </Panel>
            </View>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

export default function DevUsageScreen() {
  usePageTitle('App');
  return <AdminOnly><Dashboard /></AdminOnly>;
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceInset },
  tr: { flexDirection: 'row', paddingVertical: 6 },
  trBody: { borderTopWidth: 1, borderTopColor: color.border },
  cell: { paddingRight: 12 },
  first: { width: 100 },
  num: { width: 76, textAlign: 'right' },
});
