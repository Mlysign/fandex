// What the API has switched on (GET /v1/features): board games, and votes on tags.
// Board games need a BGG application token on the Worker; until it has one,
// the board-game chips stay hidden, because a type nothing can be found for
// reads as broken (2026-10-17). Asked once per run; the answer is kept here.

import { useEffect, useState } from 'react';
import { MEDIA_TYPES } from '@/lib/mediaTypes';
import type { MediaType } from '@/types';
import { api } from '~/lib/api';

interface Features { boardgames: boolean; tagVotes: boolean }
let known: Features | null = null;
let asking: Promise<Features> | null = null;
const listeners = new Set<() => void>();

function ask(): Promise<Features> {
  asking ??= api.features()
    .then((f) => ({ boardgames: !!f.boardgames, tagVotes: !!f.tagVotes }))
    // No answer: show what certainly works. A later run asks again.
    .catch(() => ({ boardgames: false, tagVotes: false }))
    .then((f) => { known = f; for (const l of listeners) l(); return f; });
  return asking;
}

function useFeatures(): Features | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    if (!known) void ask();
    return () => { listeners.delete(l); };
  }, []);
  return known;
}

/** The media types to offer as chips: every type, less the ones switched off. */
export function useOfferedTypes(): MediaType[] {
  const on = useFeatures();
  return MEDIA_TYPES.filter((t) => t !== 'boardgame' || on?.boardgames === true);
}

/** Whether people can vote on a title's tags (docs/community-votes.md). Off until the Worker says so. */
export const useTagVotesOn = (): boolean => useFeatures()?.tagVotes === true;

/** Whether to ask the API for board games at all. Asked once; a "no" saves a refused request per screen. */
export async function boardgamesOn(): Promise<boolean> {
  return (known ?? (await ask())).boardgames;
}
