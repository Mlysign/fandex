// /dev/scoring was the Weights and Taxonomy pages as two tabs until 2026-12-07.
// The address stays so an old bookmark lands somewhere.
import { Redirect } from 'expo-router';

export default function DevScoringScreen() {
  return <Redirect href={'/dev/weights' as never} />;
}
