// /dev/account?id=…: one person, opened from the Accounts table (Nils,
// 2026-12-07): who they are, what they hold, how active they have been, and
// their taste, from the titles they rated. The privacy policy's "Usage
// statistics" says the operator can see each account's name and library.
// The numbers come from the Worker's /v1/admin/users/{id}, read fresh.
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdminOnly, ago, DashHeader, devStyles, Heading, num, Panel, RankedBars, shortId, SplitBars, Stat } from '~/components/dev/parts';
import { Screen } from '~/components/ui';
import { api, type AccountDetail, type AccountFacet } from '~/lib/api';
import { usePageTitle } from '~/lib/pageTitle';
import { color, radius } from '~/theme';

const NONE = 'Nothing yet.';
const day = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);
const avgText = (v: number | null) => (v == null ? '-' : v.toFixed(1));

/** A facet table: the name, how many rated titles carry it, their average rating. */
function Facets({ title, rows }: { title: string; rows: AccountFacet[] }) {
  return (
    <Panel title={title} hint="Among the titles this person rated: how many carry it, and the average rating they gave those. Only facets on two or more rated titles.">
      {rows.length ? (
        <View style={{ gap: 4 }}>
          {rows.map((f) => (
            <View key={`${f.kind}:${f.key}`} style={styles.facetRow}>
              <Text numberOfLines={1} style={[devStyles.small, { flex: 1, color: color.textPrimary }]}>{f.label}</Text>
              <Text style={[devStyles.small, styles.facetNum]}>{num(f.titles)}</Text>
              <Text style={[devStyles.small, styles.facetNum, { color: color.textPrimary }]}>{avgText(f.avg)}</Text>
            </View>
          ))}
        </View>
      ) : <Text style={devStyles.small}>{NONE}</Text>}
    </Panel>
  );
}

function Detail({ id }: { id: string }) {
  const [data, setData] = useState<AccountDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.adminAccount(id).then((d) => { if (live) setData(d); }, (e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [id]);

  const name = data?.names.find((n) => n.name)?.name ?? shortId(id);
  usePageTitle(data ? name : 'Account');
  const library = data ? data.byType.reduce((a, t) => a + t.library, 0) : 0;
  const wishlist = data ? data.byType.reduce((a, t) => a + t.wishlist, 0) : 0;
  const rated = data ? data.ratings.reduce((a, n) => a + n, 0) : 0;
  const ratedSum = data ? data.ratings.reduce((a, n, point) => a + n * point, 0) : 0;
  const subtitle = data
    ? [
      data.names.map((n) => `${n.provider}${n.name ? ` (${n.name})` : ''}`).join(', ') || 'no sign-in provider',
      data.country ?? 'no country set',
      `joined ${day(data.createdAt)}`,
      `last seen ${ago(data.lastSeenAt)}`,
    ].join(' · ')
    : 'Loading…';

  return (
    <Screen wide>
      <ScrollView contentContainerStyle={devStyles.main}>
        <DashHeader title={name} subtitle={subtitle} here="accounts" />
        {error ? <View style={styles.note}><Text style={[devStyles.small, { color: color.danger }]}>Could not load this account: {error}</Text></View> : null}

        {data ? (
          <>
            <View style={devStyles.grid}>
              <Stat label="In their library" value={num(library)} sub={`${num(wishlist)} on the wishlist`} />
              <Stat label="Rated" value={num(rated)} sub={rated ? `average ${(ratedSum / rated).toFixed(1)} out of 10` : undefined} hint="Ratings rounded to the whole point. A title from two sources counts once, at the average of the two." />
              <Stat label="Episodes ticked" value={num(data.episodes)} />
              <Stat label="Hidden titles" value={num(data.hidden)} sub={`${num(data.follows.length)} follows or avoids`} />
            </View>

            <View style={devStyles.grid}>
              <Panel title="By kind" hint="Library, wishlist and rated titles per kind, with the average rating.">
                {data.byType.length ? (
                  <View style={{ gap: 4 }}>
                    {data.byType.map((t) => (
                      <View key={t.type} style={styles.facetRow}>
                        <Text style={[devStyles.small, { flex: 1, color: color.textPrimary, textTransform: 'capitalize' }]}>{t.type}</Text>
                        <Text style={devStyles.small}>{num(t.library)} logged · {num(t.wishlist)} wished · {num(t.rated)} rated · avg {avgText(t.avg)}</Text>
                      </View>
                    ))}
                  </View>
                ) : <Text style={devStyles.small}>{NONE}</Text>}
              </Panel>
              <Panel title="How they rate" hint="How many titles got each rating, rounded to the whole point.">
                <RankedBars rows={data.ratings.map((n, point) => ({ label: `${point}`, count: n })).reverse()} emptyNote={NONE} />
              </Panel>
            </View>

            <Panel title="Activity, last 12 weeks" hint="Titles added and ratings given, per week starting Monday. A sync from Trakt or Steam lands as one big week.">
              <SplitBars rows={data.weeks.map((w) => ({ label: `Week of ${w.week}`, a: w.added, b: w.rated }))} labelA="Added" labelB="Rated" emptyNote="Nothing added or rated in 12 weeks." />
            </Panel>

            <Heading>Taste</Heading>
            <View style={devStyles.grid}>
              <Facets title="Tags" rows={data.facets.tags} />
              <Facets title="People" rows={data.facets.people} />
            </View>
            <View style={devStyles.grid}>
              <Facets title="Studios and companies" rows={data.facets.companies} />
              <Facets title="Series" rows={data.facets.franchises} />
            </View>

            <View style={devStyles.grid}>
              <Panel title="Settings">
                <Text style={devStyles.small}>Kinds shown: {data.mediaTypes?.join(', ') ?? 'all (never set)'}</Text>
                <Text style={devStyles.small}>Platforms: {data.platforms?.join(', ') ?? 'all (never set)'}</Text>
              </Panel>
              <Panel title="Follows and avoids">
                {data.follows.length ? data.follows.map((f) => (
                  <Text key={`${f.mode}:${f.label}`} style={devStyles.small}>{f.mode === 'follow' ? 'Follows' : 'Avoids'} {f.label}</Text>
                )) : <Text style={devStyles.small}>{NONE}</Text>}
              </Panel>
            </View>

            <Text style={devStyles.tiny}>Read {data.generatedAt.replace('T', ' ').slice(0, 19)} UTC from the account's own rows. Nothing is stored by looking.</Text>
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

export default function DevAccountScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <AdminOnly>{id ? <Detail id={id} /> : <Screen wide><Text style={[devStyles.small, { padding: 24 }]}>No account given.</Text></Screen>}</AdminOnly>;
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceInset },
  facetRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  facetNum: { width: 40, textAlign: 'right' },
});
