-- The intake queue (src/intake.ts, 2026-12-13): provider ids the server's own
-- lists name and the catalog does not hold yet, waiting for the every-minute
-- trigger to fetch them. Until now a title was stored only when somebody
-- opened it, so the calendar and Home showed cards the server could not score:
-- 31 of 175 calendar cards over four months were held.
--
-- `lane` is the priority (1 on screen, 2 release calendar, 3 popular, 4 seen
-- by people, 5 series, 6 new and classics), `rank` the order inside a lane. A
-- row a provider failed on is parked by adding 100 to its lane, so the step's
-- read never walks past rows it cannot take; `not_before` says when it comes
-- back, and `tries` when it stops coming back.
--
-- Writes, priced: a row and its index entry in, both out again when the title
-- is stored. Four row writes a title on top of the dozen its resolve costs.
CREATE TABLE intake_queue (
  source     TEXT NOT NULL,
  source_id  TEXT NOT NULL,
  media_type TEXT NOT NULL,
  lane       INTEGER NOT NULL,
  rank       INTEGER NOT NULL DEFAULT 0,
  tries      INTEGER NOT NULL DEFAULT 0,
  not_before INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (source, source_id, media_type)
) WITHOUT ROWID;

-- The step's one read: the next rows of the lowest lane, in order.
CREATE INDEX idx_intake_next ON intake_queue(lane, rank);

-- Which lane stored a title, on the title. NULL for one somebody opened or
-- synced. It decides how a title outside the pool is kept: refreshed like a
-- pool title while a list can name it, and dropped later than an opened one
-- (cron.ts housekeeping, freshness.ts). No index: nothing looks a title up by it.
ALTER TABLE media_items ADD COLUMN intake_lane INTEGER;
