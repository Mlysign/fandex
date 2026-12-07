// /dev/overview: the admin area's front page (Nils, 2026-12-07). The two gates
// and the launch plan's numbers on one screen, then one line per page saying
// what it answers. Fixed windows, no range tabs: the gates are defined per week
// and per month, and "still active four weeks on" needs ninety days of counts.
// Every number here lives only here; the pages below hold the rest.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdminOnly, DashHeader, devStyles, Gate, Heading, num, Stat } from '~/components/dev/parts';
import { Screen } from '~/components/ui';
import { api, type AnalyticsSnapshot, type UsageSnapshot } from '~/lib/api';
import { usePageTitle } from '~/lib/pageTitle';
import { firstWeekShare, fourWeeksOn, perDay, share, weeklyActive } from '~/lib/usageReport';
import { color, font, radius } from '~/theme';

/** The paid tier starts at this many weekly active accounts (docs/decisions.md, the two gates). */
const FREEMIUM_GATE = 3_500;
/** Enough history for "still active four weeks on". */
const USAGE_DAYS = 90;
const NO_DATA = 'No data yet.';

const PAGES: [string, string, string][] = [
  ['Website', '/dev/analytics', 'Pages opened on fandex.org, which pages, and where visitors came from.'],
  ['App', '/dev/usage', 'What people do in the Android app: screens, reminders, Why?, first start. And server failures.'],
  ['Accounts', '/dev/users', 'Who signed up, how recently they came back, and what their libraries hold.'],
  ['Score check', '/dev/score', 'How close the Fandex Score lands to the ratings people actually give.'],
  ['Weights', '/dev/weights', 'Edit how much each kind of tag and person counts. Changes everyone\'s score.'],
  ['Taxonomy', '/dev/taxonomy', 'Edit tags, categories and franchises, and answer the Review suggestions.'],
];

function Dashboard() {
  const router = useRouter();
  const [traffic, setTraffic] = useState<AnalyticsSnapshot | null>(null);
  const [usage, setUsage] = useState<UsageSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const fail = (e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); };
    api.adminAnalytics(30).then((d) => { if (live) setTraffic(d); }, fail);
    api.adminUsage(USAGE_DAYS).then((d) => { if (live) setUsage(d); }, fail);
    return () => { live = false; };
  }, []);

  const c = usage?.counters ?? [];
  const nowSeconds = Math.floor(Date.now() / 1000);
  const rangeStart = new Date((nowSeconds - (usage?.days ?? USAGE_DAYS) * 86_400) * 1000).toISOString().slice(0, 10);
  const wau = weeklyActive(c, nowSeconds);
  const first = usage ? firstWeekShare(usage.firstWeek, nowSeconds) : { rated5: null, created: null, weeks: 0 };
  const four = usage ? fourWeeksOn(c, usage.firstWeek, nowSeconds, rangeStart) : { kept: null, created: null, weeks: 0 };
  const phoneDays = perDay(c, 'app:day').slice(-30).filter((d) => d.n > 0);
  const phonesPerDay = phoneDays.length ? Math.round(phoneDays.reduce((a, d) => a + d.n, 0) / phoneDays.length) : null;

  return (
    <Screen wide>
      <ScrollView contentContainerStyle={devStyles.main}>
        <DashHeader title="Overview" subtitle="How Fandex is doing, on one screen. The pages below have the detail." here="overview" />

        {error ? <View style={styles.note}><Text style={[devStyles.small, { color: color.danger }]}>Could not load everything: {error}</Text></View> : null}
        {!usage && !traffic && !error ? <Text style={devStyles.small}>Loading…</Text> : null}
        {usage && !usage.on ? <View style={styles.note}><Text style={devStyles.small}>Counting is switched off on the server.</Text></View> : null}

        <Heading>The two gates</Heading>
        <View style={devStyles.grid}>
          <Gate
            label="Weekly active accounts" value={usage ? wau.lastWeek : null} gate={FREEMIUM_GATE} unit="accounts"
            hint="Accounts seen at least once in the last complete week (Monday to Sunday). The paid tier starts at 3,500, as agreed."
            note={usage ? `Week ${wau.week}${wau.thisWeek != null ? `. ${num(wau.thisWeek)} so far this week.` : '.'}` : undefined}
          />
          <Gate
            label="Website page views" value={traffic ? traffic.gates.pageviews30d : null} gate={traffic?.gates.adsGate ?? 10_000} unit="in 30 days"
            hint="Pages opened on fandex.org in a real browser in the last 30 days, crawlers left out. Ads become worth it at 10,000 a month. The Android app is not in this number."
          />
        </View>

        <Heading>Launch numbers</Heading>
        <View style={devStyles.grid}>
          <Stat
            label="5 ratings in the first week" value={share(first.rated5, first.created)}
            sub={first.created != null ? `${num(first.rated5 ?? 0)} of ${num(first.created)} new accounts · ${first.weeks} signup weeks` : NO_DATA}
            hint="New accounts that saved five ratings within seven days of signing up, over the last four signup weeks whose seven days are over. Without ratings there is no score: this is the first hurdle."
          />
          <Stat
            label="Still active 4 weeks on" value={share(four.kept, four.created)}
            sub={four.created != null ? `${num(four.kept ?? 0)} of ${num(four.created)} accounts · ${four.weeks} signup weeks` : 'Not enough weeks counted yet.'}
            hint="Of the accounts created in a week, those seen in the fourth week after it. Only signup weeks whose fourth week is over count, from the last 90 days."
          />
          <Stat
            label="Phones using the app a day" value={phonesPerDay != null ? num(phonesPerDay) : '-'}
            sub={phonesPerDay != null ? `average of the last ${phoneDays.length} days with counts` : NO_DATA}
            hint="Each phone with usage counts on sends 'used today' once a day, signed in or not. Phones that switched the counts off are missing. Installs and store ratings are in Play Console."
          />
        </View>

        <Heading>Where to look</Heading>
        <View style={styles.list}>
          {PAGES.map(([label, href, line], i) => (
            <Pressable key={href} onPress={() => router.push(href as never)} accessibilityRole="link" style={[styles.row, i > 0 && styles.rowLine]}>
              <Text style={styles.rowLabel}>{label}</Text>
              <Text style={[devStyles.small, { flex: 1 }]}>{line}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={devStyles.tiny}>Visitors who found fandex.org through a Google search, and what they searched for, are in Google Search Console.</Text>
      </ScrollView>
    </Screen>
  );
}

export default function DevOverviewScreen() {
  usePageTitle('Admin');
  return <AdminOnly><Dashboard /></AdminOnly>;
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceInset },
  list: { borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16, rowGap: 2, paddingHorizontal: 16, paddingVertical: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: color.border },
  rowLabel: { width: 110, fontFamily: font.sansBold, fontSize: 14, lineHeight: 20, color: color.textPrimary },
});
