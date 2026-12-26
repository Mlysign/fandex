// The store reviewer's demo account (worker/src/reviewLogin.ts). Several people
// may share it, so the Worker refuses what would reach past it: connecting a
// provider and voting on tags. The screens leave those out for it.

import type { Profile } from '~/lib/api';

export const isReviewAccount = (profile: Profile | null): boolean =>
  !!profile?.identities.some((i) => i.provider === 'review');
