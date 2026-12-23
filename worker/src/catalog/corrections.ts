// A title's corrections as every derive and every merge reads them: what the
// votes (src/votes.ts) or an admin made of its tags. They are applied in one
// place, `mergeTagTiers` (src/lib/merge.ts), so nothing else has to know them.

import type { TagCorrection, TagCorrections } from "@/lib/tagVotes";

export interface CorrectionRow { tag_key: string; label: string; state: string; spellings: string }

/**
 * Binds the title's id. No row read for a title without corrections, which is
 * nearly all of them. A hand's come first, then the most agreed: that is the
 * order confirmed tags stand in.
 */
export const CORRECTIONS_SQL = `
  SELECT c.tag_key, c.label, c.state,
         (SELECT json_group_array(a.alias_key) FROM tag_alias a WHERE a.canonical_key = c.tag_key) spellings
    FROM item_corrections c
    LEFT JOIN item_vote_tally t ON t.media_item_id = c.media_item_id AND t.kind = c.kind AND t.tag_key = c.tag_key
   WHERE c.media_item_id = ? AND c.kind = 'tag' AND c.state <> 'none'
   ORDER BY c.source = 'hand' DESC, COALESCE(t.up - t.down, 0) DESC, c.tag_key`;

export function parseCorrections(rows: CorrectionRow[]): TagCorrections {
  return rows.map((r): TagCorrection => ({
    key: r.tag_key, label: r.label, state: r.state === "removed" ? "removed" : "confirmed", spellings: JSON.parse(r.spellings) as string[],
  }));
}
