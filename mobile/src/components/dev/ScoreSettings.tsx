// The two score-settings pages, /dev/weights and /dev/taxonomy (until 2026-12-07
// they were the two tabs of /dev/scoring). Both read the same stored taxonomy:
// what they edit lives in D1 and every device reads it through /v1/taxonomy, so
// a change here reaches everyone.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { DashHeader, devStyles } from '~/components/dev/parts';
import { TaxonomyPanel } from '~/components/dev/TaxonomyPanel';
import { WeightsPanel } from '~/components/dev/WeightsPanel';
import { Screen } from '~/components/ui';
import { api } from '~/lib/api';
import { prepareTaxonomy, type TaxonomyJson } from '~/lib/fandexScore';
import { useScores } from '~/lib/ScoreProvider';
import { color } from '~/theme';

const PAGES = {
  weights: {
    title: 'Weights',
    subtitle: 'How much each kind of tag and person counts towards the Fandex Score. A save changes every user\'s score.',
  },
  taxonomy: {
    title: 'Taxonomy',
    subtitle: 'The tags the score reads: their categories, spellings and franchises. Review holds the suggestions waiting for a yes or no. A save changes every user\'s score.',
  },
} as const;

export function ScoreSettings({ page }: { page: keyof typeof PAGES }) {
  const scores = useScores();
  const [json, setJson] = useState<TaxonomyJson | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const first = useRef(true);

  const load = useCallback(async () => {
    if (!first.current) setRefreshing(true);
    setError(null);
    try {
      setJson(await api.taxonomy());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      first.current = false;
      setRefreshing(false);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // After a save: this page reads what is now stored, and the app's own scores
  // switch to it without waiting for the next app start.
  const saved = useCallback(async () => {
    await Promise.all([load(), scores.reloadTaxonomy()]);
  }, [load, scores]);

  // A taxonomy write answers with the taxonomy as stored. This page and the app's scores both take it.
  const adopt = useCallback(async (next: TaxonomyJson) => {
    setJson(next);
    await scores.adoptTaxonomy(next);
  }, [scores]);

  const taxonomy = json ? prepareTaxonomy(json) : null;
  const { title, subtitle } = PAGES[page];
  return (
    <Screen wide>
      <ScrollView contentContainerStyle={[devStyles.main, { maxWidth: 896 }]} keyboardShouldPersistTaps="handled">
        <DashHeader title={title} subtitle={subtitle} here={page} />
        {!json && !error ? <Text style={devStyles.small}>Loading…</Text> : null}
        {error ? <Text style={[devStyles.small, { color: color.danger }]}>{error}</Text> : null}
        <Text style={[devStyles.small, { height: 16 }]}>{refreshing ? 'Saving…' : ''}</Text>
        {json && taxonomy && page === 'weights' ? (
          // Keyed on the stored version, so a save redraws the panel from what was stored.
          <WeightsPanel key={json.scoring?.version ?? 0} config={taxonomy.config} categories={json.tagCategories} taxonomy={taxonomy} onSaved={saved} />
        ) : null}
        {json && page === 'taxonomy' ? <TaxonomyPanel json={json} onChanged={adopt} /> : null}
      </ScrollView>
    </Screen>
  );
}
