// /dev/analytics, shown as "Website": pageviews on fandex.org and where they came
// from. The two gates are on the Overview, the account numbers on Accounts.
// The numbers come from the Worker's /v1/admin/analytics, which answers an admin only.
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdminOnly, DashHeader, DaySeriesChart, devStyles, num, Panel, RangeTabs, RankedBars, Stat } from '~/components/dev/parts';
import { Screen } from '~/components/ui';
import { api, type AnalyticsSnapshot } from '~/lib/api';
import { usePageTitle } from '~/lib/pageTitle';
import { color, radius } from '~/theme';

const RANGES = [7, 30, 90] as const;

function Dashboard() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AnalyticsSnapshot | null>(null);
  const [error, setError] = useState<{ days: number; message: string } | null>(null);
  const stale = !data || data.days !== days;
  const failed = error?.days === days;

  const load = useCallback(async (d: number) => {
    try {
      setData(await api.adminAnalytics(d));
      setError(null);
    } catch (e) {
      setError({ days: d, message: e instanceof Error ? e.message : String(e) });
    }
  }, []);
  useEffect(() => { void load(days); }, [days, load]);

  const pageviews = data ? data.series.reduce((a, p) => a + p.total, 0) : 0;
  const anon = data ? data.series.reduce((a, p) => a + p.anon, 0) : 0;
  const anonShare = pageviews > 0 ? Math.round((anon / pageviews) * 100) : null;
  const covered = data ? data.series.length : days;
  const clamped = data ? covered < data.days : false;

  return (
    <Screen wide>
      <ScrollView contentContainerStyle={devStyles.main}>
        <DashHeader title="Website" subtitle="Pages opened on fandex.org in a browser, and how people got there. The Android app is counted on App." here="website">
          <RangeTabs value={days} options={RANGES} onChange={setDays} />
        </DashHeader>

        {failed && error ? (
          <View style={styles.note}><Text style={[devStyles.small, { color: color.danger }]}>Could not load telemetry: {error.message}</Text></View>
        ) : null}
        {stale && !failed && !data ? <Text style={devStyles.small}>Loading…</Text> : null}

        {data ? (
          <>

            {clamped || data.excluded.inRange || data.gap || data.crawler.since === null ? (
              <View style={styles.note}>
                <Text style={devStyles.tiny}>
                  {clamped ? `Showing ${covered} of the ${data.days} days asked for: nothing before 2026-08-21 is trusted. ` : ''}
                  {data.excluded.inRange
                    ? `Anonymous views up to ${data.excluded.throughDay} are left out (kept, not deleted), and so are where they came from: they were mostly crawlers posing as browsers. Signed-in views are kept on every day. Since then a view counts only after a person touches, clicks, types or scrolls, and never from a data centre. `
                    : ''}
                  {data.gap
                    ? `Nothing was counted from ${data.gap.from} through ${data.gap.through}: the site had moved and the new counter was not built yet. Those days read as zero and mean "not measured". `
                    : ''}
                  {data.crawler.since === null
                    ? 'No crawler rejections recorded yet: that counter started on deploy, so a zero on an older range means not measured rather than none.'
                    : ''}
                </Text>
              </View>
            ) : null}

            <View style={devStyles.grid}>
              <Stat
                label={`Pageviews · ${covered}d`} value={num(pageviews)} sub={anonShare != null ? `${anonShare}% anonymous` : undefined}
                hint="Every page opened in a real browser during the selected range, signed-in and anonymous together. One person opening five pages counts five times: this is pageviews, not visitors."
              />
              <Stat
                label={`Crawlers blocked · ${covered}d`} value={num(data.crawler.blockedInRange)}
                sub={data.crawler.sharePct != null ? `${data.crawler.sharePct < 1 && data.crawler.blockedInRange > 0 ? '<1' : Math.round(data.crawler.sharePct)}% of beacons` : undefined}
                hint="Beacons rejected by the filter, so this is what the pageview count above is NOT counting. Read it as a pair: a share near zero on a public site means the filter has stopped matching, and a share near 100 means it is eating real visitors. Crawlers that never run JS never reach the beacon at all, so they are absent from both numbers and belong in Search Console."
              />
              <Stat
                label="Heaviest crawl day" value={data.crawler.busiestDay ? num(data.crawler.busiestDay.count) : '-'} sub={data.crawler.busiestDay?.day ?? 'none in range'}
                hint="The single day in range with the most rejected beacons. A crawl is spiky rather than steady, so one tall day here explains a quiet week better than any average would."
              />
            </View>

            <Panel
              title={`Pageviews · last ${covered} days`}
              hint="The split is the whole point. Ads monetize the anonymous half and a subscription monetizes the signed-in half, so this ratio decides which way to grow before either is built."
              note="A beacon fires this on each page opened in a browser. The Android app is not counted here. A crawler that renders the page and posts like a browser is turned away by the shape of its request and counted beside it; one that never runs JS is invisible to both, and belongs in Search Console."
            >
              <DaySeriesChart
                series={data.series.map((d) => ({ day: d.day, a: d.anon, b: d.authed }))} labelA="anonymous" labelB="signed in"
                emptyNote="No pageviews recorded in this window."
              />
            </Panel>

            <View style={devStyles.grid}>
              <Panel
                title={`Top pages · ${covered}d`}
                hint="Route templates, not raw URLs: every tag page counts under /tag/[slug]. A per-slug key set would grow a row per slug per day, so the template is what keeps the table bounded."
                note="The admin pages are excluded, so looking at this dashboard cannot inflate it."
              >
                <RankedBars rows={data.topPages.map((p) => ({ label: p.pathKey, count: p.count }))} emptyNote="No pageviews yet in this window." />
              </Panel>
              <Panel
                title={`How they arrived · ${covered}d`}
                hint="Only the class is stored, never the referring URL, which can carry someone's search query. 'internal' is in-app navigation; 'direct' means no referrer at all, which also covers most app and bookmark opens."
                note="'search' is the number that tells you whether the public item pages are pulling their weight."
              >
                <RankedBars rows={data.referrers.map((r) => ({ label: r.refClass, count: r.count }))} emptyNote="No referrers recorded yet in this window." />
              </Panel>
            </View>

            <Text style={devStyles.tiny}>
              Generated {data.generatedAt.replace('T', ' ').slice(0, 19)} UTC. Counters are a trend instrument: the beacon endpoint is public, so treat
              the totals as directional rather than auditable. Visitors who found fandex.org through Google, and what they searched for, are in
              Google Search Console, not here.
            </Text>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

export default function DevAnalyticsScreen() {
  usePageTitle('Website');
  return <AdminOnly><Dashboard /></AdminOnly>;
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceInset },
});
