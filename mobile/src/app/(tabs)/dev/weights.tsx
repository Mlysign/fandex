// /dev/weights: the score engine's weights, with an on-device preview.
import { AdminOnly } from '~/components/dev/parts';
import { ScoreSettings } from '~/components/dev/ScoreSettings';
import { usePageTitle } from '~/lib/pageTitle';

export default function DevWeightsScreen() {
  usePageTitle('Weights');
  return <AdminOnly><ScoreSettings page="weights" /></AdminOnly>;
}
