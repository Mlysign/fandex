-- What the Discovery picker asks a title (docs/mood-picker.md, 2026-12-23):
-- which moods it suits and how much time it takes. One row a title, so one row
-- write a title and no index: the only list read is the whole pool's, kept in
-- kv (src/moodPace.ts).
--
-- `moods` is a comma list of ids from src/lib/moodPace.ts. '' is "judged, and
-- it suits none", NULL is "nobody has judged it yet", which is what the weekly
-- sweep looks for. `pace` is one id, or NULL where no length is known.
--
-- The sources are 'auto' (the length rule; Claude's judgment), 'community' or
-- 'hand'. An automatic writer changes only an 'auto' value.
CREATE TABLE item_mood_pace (
  media_item_id TEXT NOT NULL PRIMARY KEY REFERENCES media_items(id) ON DELETE CASCADE,
  moods         TEXT,
  moods_source  TEXT NOT NULL DEFAULT 'auto',
  pace          TEXT,
  pace_source   TEXT NOT NULL DEFAULT 'auto'
) WITHOUT ROWID;
