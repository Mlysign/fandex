-- Votes on a title's tags (docs/community-votes.md, 2026-12-23): everybody who
-- is signed in says whether a tag describes a title, and a clear enough result
-- changes the title's tags for everybody. src/votes.ts holds every statement.
--
-- `kind` is 'tag' for now. It is in the keys so that voting on something else
-- needs no migration. A tag_key is the bundle's main tag (tag_alias), never one
-- of its other spellings; the daily housekeeping moves votes when a bundle is
-- made later (foldVoteAliases).

-- One vote per person, title and tag: the key makes a second one impossible.
-- The user_id column is what makes the table personal: erasure and a merge find
-- it by that name (account.ts), and the export names its columns by hand there.
CREATE TABLE user_item_votes (
  media_item_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  tag_key       TEXT NOT NULL,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vote          INTEGER NOT NULL CHECK (vote IN (1, -1)),
  updated_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (media_item_id, kind, tag_key, user_id)
) WITHOUT ROWID;
-- The person's own pull, the export and erasure. `vote` is not in it, so
-- changing a vote's direction writes no index row.
CREATE INDEX idx_votes_user ON user_item_votes(user_id);

-- The counts, recounted from the votes in the batch that changed them, never
-- added up. `label` is the tag's name as a provider spells it, for a tag the
-- title's own record does not carry.
CREATE TABLE item_vote_tally (
  media_item_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  tag_key       TEXT NOT NULL,
  label         TEXT NOT NULL,
  up            INTEGER NOT NULL DEFAULT 0,
  down          INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (media_item_id, kind, tag_key)
) WITHOUT ROWID;

-- What changes for everybody. `state`: 'confirmed', 'removed', or 'none', which
-- for the community is a result taken back and waiting to be applied, and for a
-- 'hand' row is "leave this tag as the providers have it". A vote never changes
-- a 'hand' row. `pending` counts the changes the title has not been derived
-- with yet; the cron brings it back to 0 (runCorrectionsStep).
CREATE TABLE item_corrections (
  media_item_id TEXT NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  tag_key       TEXT NOT NULL,
  label         TEXT NOT NULL,
  state         TEXT NOT NULL,
  source        TEXT NOT NULL,
  pending       INTEGER NOT NULL DEFAULT 1,
  updated_at    INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY (media_item_id, kind, tag_key)
) WITHOUT ROWID;
CREATE INDEX idx_corrections_pending ON item_corrections(media_item_id) WHERE pending > 0;

-- Goes up with every change of a person's votes, so their other devices know to
-- pull. Not a count and a date, as the other kinds use: turning a yes into a no
-- within the same second would leave both as they were.
ALTER TABLE users ADD COLUMN votes_rev INTEGER NOT NULL DEFAULT 0;

-- A correction covers every spelling of its bundle, so a derive asks for them.
CREATE INDEX idx_tag_alias_canonical ON tag_alias(canonical_key);
