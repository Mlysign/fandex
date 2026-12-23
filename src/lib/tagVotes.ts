// Votes on a title's tags: what the Worker, the app and the scripts share
// (docs/community-votes.md). The statements are the Worker's (worker/src/votes.ts).

/** A result needs this many votes more on its side than on the other. */
export const VOTES_TO_CHANGE = 3;

/**
 * How many votes a side needs in all against `against` others: a lead of
 * VOTES_TO_CHANGE, and two of every three. For what the app shows ("2 of 3
 * votes"); the Worker decides (SETTLE_SQL in worker/src/votes.ts, and its test holds the two together).
 */
export const votesNeeded = (against: number): number => Math.max(against + VOTES_TO_CHANGE, against * 2);

/** What the community, or a hand, made of a tag on one title. */
export type TagState = "confirmed" | "removed" | "none";

/** One settled tag of a title, as `mergeLinks` takes it. */
export interface TagCorrection {
  /** The bundle's main tag key. */
  key: string;
  /** Its name, for a tag no provider lists on the title. */
  label: string;
  state: Exclude<TagState, "none">;
  /** The bundle's other keys (`tag_alias`): a provider may list any of them. */
  spellings: readonly string[];
}

/** A title's corrections, the most agreed first. */
export type TagCorrections = readonly TagCorrection[];

/** For a title that cannot have any: one being created, or a test. */
export const NO_CORRECTIONS: TagCorrections = [];

/** One tag's counts, as `GET /v1/items/{id}/votes` and a saved vote answer them. */
export interface TagTally {
  tag: string;
  label: string;
  up: number;
  down: number;
  state: TagState;
}
