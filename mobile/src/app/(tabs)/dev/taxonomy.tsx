// /dev/taxonomy: the tag taxonomy (Review, Categories, Tags, Franchises).
import { AdminOnly } from '~/components/dev/parts';
import { ScoreSettings } from '~/components/dev/ScoreSettings';
import { usePageTitle } from '~/lib/pageTitle';

export default function DevTaxonomyScreen() {
  usePageTitle('Taxonomy');
  return <AdminOnly><ScoreSettings page="taxonomy" /></AdminOnly>;
}
