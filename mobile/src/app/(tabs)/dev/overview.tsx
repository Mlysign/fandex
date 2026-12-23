// /dev/overview: the admin area's front page. Since 2026-12-07 (Nils) it answers
// four questions in order: how many people use Fandex, from which devices, how
// often they come back, and what they do there. Then the launch plan's gates.
// The website's page views and the app's screens are one chart per question
// (lib/pageKinds.ts). Fixed windows, no range tabs: 30 days for what happens,
// 90 for "still active four weeks on". The pages below hold the detail.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdminOnly, DashHeader, devStyles, Gate, Heading, num, Panel, RankedBars, SplitBars, Stat } from '~/components/dev/parts';
import { Screen } from '~/components/ui';
import { api, type AnalyticsSnapshot, type UsageSnapshot, type UsersSnapshot } from '~/lib/api';
import { pagesByKind, pagesByPlace } from '~/lib/pageKinds';
import { usePageTitle } from '~/lib/pageTitle';
import { byPrefix, firstWeekShare, fourWeeksOn, multiMedia, perDay, share, total, weeklyActive } from '~/lib/usageReport';
import { color, font, radius } from '~/theme';

/** The paid tier starts at this many weekly active accounts (docs/decisions.md, the two gates). */
const FREEMIUM_GATE = 3_500;
/** Enough history for "still active four weeks on". */
const USAGE_DAYS = 90;
const WINDOW = 30;
const NO_DATA = 'No data yet.';

const PAGES: [string, string, string][] = [
  ['Website', '/dev/analytics', 'Page views on fandex.org per day, crawlers turned away, where visitors came from.'],
  ['App', '/dev/usage', 'The Android app in detail: retention tables, reminders, first start, server failures.'],
  ['Accounts', '/dev/users', 'Every account by name, what libraries hold. Tap a person for how they use Fandex.'],
  ['Score check', '/dev/score', 'How close the Fandex Score lands to the ratings people actually give.'],
  ['Weights', '/dev/weights', 'Edit how much each kind of tag and person counts. Changes everyone\'s score.'],
  ['Taxonomy', '/dev/taxonomy', 'Edit tags, categories and franchises, and answer the Review suggestions.'],
  ['Tag votes', '/dev/votes', 'What people\'s votes changed on which title, and settling a tag by hand.'],
];

const VISIT_LABEL: Record<string, string> = { under1: 'Under a minute', '1to5': '1 to 5 minutes', '5to15': '5 to 15 minutes', over15: 'Over 15 minutes' };
const VISIT_ORDER = ['under1', '1to5', '5to15', 'over15'];

function Dashboard() {
  const router = useRouter();
  const [traffic, setTraffic] = useState<AnalyticsSnapshot | null>(null);
  const [usage, setUsage] = useState<UsageSnapshot | null>(null);
  const [users, setUsers] = useState<UsersSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const fail = (e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); };
    api.adminAnalytics(WINDOW).then((d) => { if (live) setTraffic(d); }, fail);
    api.adminUsage(USAGE_DAYS).then((d) => { if (live) setUsage(d); }, fail);
    api.adminUsers(WINDOW).then((d) => { if (live) setUsers(d); }, fail);
    return () => { live = false; };
  }, []);

  const nowSeconds = Math.floor(Date.now() / 1000);
  const dayAgo = (d: number) => new Date((nowSeconds - d * 86_400) * 1000).toISOString().slice(0, 10);
  const all90 = usage?.counters ?? [];
  // What happens is read over the last 30 days; the 90 are only for retention.
  const c = all90.filter((x) => x.day > dayAgo(WINDOW));
  const webViews = traffic ? traffic.series.reduce((a, p) => a + p.total, 0) : null;
  const webDays = traffic?.series.length ?? 0;

  const phoneDays = perDay(c, 'app:day').filter((d) => d.n > 0);
  const phonesPerDay = phoneDays.length ? Math.round(phoneDays.reduce((a, d) => a + d.n, 0) / phoneDays.length) : null;
  const wau = weeklyActive(all90, nowSeconds);
  const first = usage ? firstWeekShare(usage.firstWeek, nowSeconds) : { rated5: null, created: null, weeks: 0 };
  const four = usage ? fourWeeksOn(all90, usage.firstWeek, nowSeconds, dayAgo(usage.days ?? USAGE_DAYS)) : { kept: null, created: null, weeks: 0 };
  const deviceDays = total(c, 'app:day');
  const mix = usage ? multiMedia(usage.mediaMix) : { many: null, all: null };
  const e = users?.engagement;
  const visits = byPrefix(c, 'app:session:').sort((a, b) => VISIT_ORDER.indexOf(a.label) - VISIT_ORDER.indexOf(b.label));
  const kinds = traffic || usage ? pagesByKind(traffic?.topPages ?? [], c) : [];
  const places = pagesByPlace(webViews, c);

  return (
    <Screen wide>
      <ScrollView contentContainerStyle={devStyles.main}>
        <DashHeader title="Overview" subtitle={`How Fandex is used, on one screen. The last ${WINDOW} days unless a number says otherwise.`} here="overview" />

        {error ? <View style={styles.note}><Text style={[devStyles.small, { color: color.danger }]}>Could not load everything: {error}</Text></View> : null}
        {!usage && !traffic && !users && !error ? <Text style={devStyles.small}>Loading…</Text> : null}
        {usage && !usage.on ? <View style={styles.note}><Text style={devStyles.small}>Counting is switched off on the server.</Text></View> : null}

        <Heading>How many people use Fandex?</Heading>
        <View style={devStyles.grid}>
          <Stat
            label="Accounts used it today" value={e ? num(e.active1) : '-'}
            sub={e ? `${num(e.active7)} this week · ${num(e.active30)} this month` : undefined}
            hint="Signed-in accounts seen at least once, from each account's last-seen day. People who never sign in are not in this number."
          />
          <Stat
            label="Accounts in all" value={users ? num(users.totals.users) : '-'}
            sub={users ? `${num(users.signups.reduce((a, s) => a + s.count, 0))} new in ${WINDOW} days` : undefined}
            hint="Every account that exists. An account is made the first time someone signs in."
          />
          <Stat
            label="Phones using the app a day" value={phonesPerDay != null ? num(phonesPerDay) : '-'}
            sub={phonesPerDay != null ? `average of ${phoneDays.length} days` : NO_DATA}
            hint="Each phone sends 'used today' once a day, signed in or not. Phones that switched the counts off are missing."
          />
          <Stat
            label="Website page views a day" value={webViews != null && webDays ? num(Math.round(webViews / webDays)) : '-'}
            sub={webViews != null ? `${num(webViews)} in ${webDays} days` : undefined}
            hint="Pages opened on fandex.org in a real browser. Anonymous website visitors carry no id, so the website can count pages but not people."
          />
        </View>

        <Heading>From which devices?</Heading>
        <Panel
          title={`Pages opened, by where · ${WINDOW}d`}
          hint="The Android app's screens and the website's pages. A browser's device is what it says it is, counted since 7 Dec 2026; older website views are under 'device not recorded'."
        >
          <RankedBars mono={false} rows={places} emptyNote={NO_DATA} />
        </Panel>

        <Heading>How often do they come back?</Heading>
        <View style={devStyles.grid}>
          <Stat
            label="Of this month's accounts, used today" value={e?.stickiness != null ? `${Math.round(e.stickiness)}%` : '-'}
            sub={e ? `${num(e.active1)} today of ${num(e.active30)} this month` : undefined}
            hint="Of the accounts used in the last 30 days, the share used today (daily over monthly actives). Around 20% is strong for a consumer app."
          />
          <Stat
            label="Still active 4 weeks on" value={share(four.kept, four.created)}
            sub={four.created != null ? `${num(four.kept ?? 0)} of ${num(four.created)} accounts · ${four.weeks} signup weeks` : 'Not enough weeks counted yet.'}
            hint="Of the accounts created in a week, those seen in the fourth week after it, over the last 90 days."
          />
        </View>
        <View style={devStyles.grid}>
          <Panel title="Accounts by last visit" hint="Each account once, by the last day it was used. 'Never seen' signed up and did not come back after that day.">
            <RankedBars
              mono={false} emptyNote={NO_DATA}
              rows={e ? [
                { label: 'Today', count: e.active1 },
                { label: 'This week', count: e.active7 - e.active1 },
                { label: 'This month', count: e.active30 - e.active7 },
                { label: 'Last 90 days', count: e.active90 - e.active30 },
                { label: 'Longer ago', count: (users?.totals.users ?? 0) - e.active90 - e.neverSeen },
                { label: 'Never seen', count: e.neverSeen },
              ] : []}
            />
          </Panel>
          <Panel title={`How long a visit to the app lasts · ${WINDOW}d`} hint="From the app coming to the front to it going to the background.">
            <RankedBars mono={false} rows={visits.map((v) => ({ label: VISIT_LABEL[v.label] ?? v.label, count: v.count }))} emptyNote={NO_DATA} />
          </Panel>
        </View>

        <Heading>What do they do?</Heading>
        <Panel
          title={`Pages opened · ${WINDOW}d`}
          hint="One bar per kind of page, website and app together. A specific title, tag or person is never recorded, only the kind of page."
        >
          <SplitBars rows={kinds.map((k) => ({ label: k.label, a: k.app, b: k.web }))} labelA="Android app" labelB="Website" emptyNote={NO_DATA} />
        </Panel>
        <View style={devStyles.grid}>
          <Stat
            label="Rated more than one kind" value={share(mix.many, mix.all)}
            sub={mix.all != null ? `${num(mix.many ?? 0)} of ${num(mix.all)} accounts with a rating` : NO_DATA}
            hint="Accounts with ratings in two or more of films, shows, games and books. All time."
          />
          <Stat
            label="Days with a reminder set" value={share(total(c, 'app:day:reminder'), deviceDays)}
            sub={deviceDays != null ? `of ${num(deviceDays)} phone-days` : NO_DATA}
            hint="Share of phone-days on which the phone had at least one release reminder set."
          />
          <Stat
            label="Days a Why? was opened" value={share(total(c, 'app:day:why'), deviceDays)}
            sub={deviceDays != null ? `of ${num(deviceDays)} phone-days` : NO_DATA}
            hint="Share of phone-days on which somebody opened the explanation of a Fandex Score."
          />
          <Stat
            label="5 ratings in the first week" value={share(first.rated5, first.created)}
            sub={first.created != null ? `${num(first.rated5 ?? 0)} of ${num(first.created)} new accounts` : NO_DATA}
            hint="New accounts that saved five ratings within seven days of signing up, over the last four finished signup weeks. Without ratings there is no score."
          />
        </View>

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

        <Heading>Where to look</Heading>
        <View style={styles.list}>
          {PAGES.map(([label, href, line], i) => (
            <Pressable key={href} onPress={() => router.push(href as never)} accessibilityRole="link" style={[styles.row, i > 0 && styles.rowLine]}>
              <Text style={styles.rowLabel}>{label}</Text>
              <Text style={[devStyles.small, { flex: 1 }]}>{line}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={devStyles.tiny}>Visitors who found fandex.org through a Google search, and what they searched for, are in Google Search Console. Installs and store ratings are in Play Console.</Text>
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
