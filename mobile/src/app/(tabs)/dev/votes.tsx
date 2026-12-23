// /dev/votes: what people's votes made of titles' tags, newest first, and
// settling one by hand (docs/community-votes.md). A tag settled by hand stays
// that way whatever is voted, until it is given back to the votes.
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AdminOnly, ago, DashHeader, devStyles } from '~/components/dev/parts';
import { Button, EmptyState } from '~/components/kit';
import { Screen } from '~/components/ui';
import { api, type AdminCorrection } from '~/lib/api';
import { usePageTitle } from '~/lib/pageTitle';
import { tagTitle } from '~/lib/tagLabel';
import { color, font, radius, TYPE_LABEL } from '~/theme';

/** This many votes from accounts under a week old, and the result is marked: a handful of new accounts agreeing is what abuse looks like. */
const SUSPICIOUS_YOUNG = 3;

const STATE: Record<AdminCorrection['state'], [string, string]> = {
  confirmed: ['On the title', color.success], removed: ['Off the title', color.warning], none: ['As the providers have it', color.textSecondary],
};

export default function DevVotesScreen() {
  usePageTitle('Tag votes');
  return <AdminOnly><TagVotes /></AdminOnly>;
}

function TagVotes() {
  const router = useRouter();
  const [rows, setRows] = useState<AdminCorrection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback((ask: () => Promise<{ rows: AdminCorrection[] }>) => {
    setBusy(true);
    ask()
      .then((r) => { setRows(r.rows); setError(null); }, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => run(api.adminCorrections), [run]);
  const settle = (r: AdminCorrection, state: Parameters<typeof api.adminCorrect>[0]['state']) => run(() => api.adminCorrect({ mediaItemId: r.mediaItemId, tag: r.tag, state }));

  return (
    <Screen wide>
      <View style={devStyles.main}>
        <DashHeader here="votes" title="Tag votes" subtitle="Tags the votes changed, for everybody. The newest 200." />
        {error ? <Text style={[devStyles.small, { color: color.danger }]}>{error}</Text> : null}
        {rows && !rows.length ? <EmptyState title="Nothing changed yet" hint="A tag shows up here once enough people agree about it." /> : null}
        {rows?.map((r) => {
          const [label, tint] = STATE[r.state];
          return (
            <View key={`${r.mediaItemId}|${r.tag}`} style={styles.row}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 }}>
                <Text style={styles.tag}>{tagTitle(r.label)} <Text style={{ color: tint }}>{label}</Text></Text>
                <Pressable onPress={() => router.push(`/${r.type}/${r.slug ?? r.mediaItemId}` as never)} accessibilityRole="link" hitSlop={6}>
                  <Text style={[devStyles.small, { color: color.accent }]}>{r.title} · {TYPE_LABEL[r.type] ?? r.type}</Text>
                </Pressable>
                <Text style={devStyles.tiny}>
                  {r.up} yes, {r.down} no · {r.source === 'hand' ? 'settled by hand' : 'by votes'} · {ago(r.updatedAt)}{r.pending ? ' · reaching the title within a minute or so' : ''}
                </Text>
                {r.source === 'community' && r.young >= SUSPICIOUS_YOUNG ? <Text style={[devStyles.tiny, { color: color.warning }]}>{r.young} of these votes come from accounts that were under a week old.</Text> : null}
              </View>
              <View style={styles.actions}>
                {r.state !== 'confirmed' ? <Button label="Put on" size="sm" variant="outline" disabled={busy} onPress={() => settle(r, 'confirmed')} /> : null}
                {r.state !== 'removed' ? <Button label="Take off" size="sm" variant="outline" disabled={busy} onPress={() => settle(r, 'removed')} /> : null}
                {r.state !== 'none' ? <Button label="Undo and hold" size="sm" variant="outline" disabled={busy} onPress={() => settle(r, 'none')} /> : null}
                {r.source === 'hand' ? <Button label="Back to the votes" size="sm" variant="ghost" disabled={busy} onPress={() => settle(r, 'release')} /> : null}
              </View>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 14,
    borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surfaceElevated,
  },
  tag: { fontFamily: font.sansBold, fontSize: 14, lineHeight: 20, color: color.textPrimary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
