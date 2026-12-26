-- The second database, `fandex-raw`: the providers' raw answers (2026-12-26).
--
-- D1 Free holds 500 MB in ONE database, and these answers were 145 of the main
-- one's 420 MB. They are the input every title's record is derived from and no
-- page reads them directly, so they live on their own, keyed as media_links is.
-- Nothing here names an item or a person: which title a link belongs to, its
-- title, its date and its age are media_links' alone.
--
-- One row write a link. `stored_at` lets the orphan sweep leave a row alone
-- whose link is still being written (src/catalog/rawStore.ts); it sits ahead of
-- the text so that reading it never walks the text's pages.
CREATE TABLE link_raw (
  source     TEXT NOT NULL,
  source_id  TEXT NOT NULL,
  media_type TEXT NOT NULL,
  stored_at  INTEGER NOT NULL DEFAULT (unixepoch()),
  raw_data   TEXT NOT NULL,
  PRIMARY KEY (source, source_id, media_type)
) WITHOUT ROWID;
