-- The database's size once a UTC day (cron.ts housekeeping, src/load.ts), for
-- the App page's chart against D1 Free's 500 MB a database.
--
-- `total_bytes` is what D1 reports (`meta.size_after`). The two parts are the
-- byte lengths of the columns that hold most of it: the stored provider
-- answers (media_links.raw_data) and the prepared title data (item_doc).
-- NULL where a day's parts were never measured: the days loaded from
-- Cloudflare's own figures. One row a day, so one row write a day.
CREATE TABLE db_size_daily (
  day TEXT NOT NULL PRIMARY KEY,
  total_bytes INTEGER NOT NULL,
  raw_bytes INTEGER,
  doc_bytes INTEGER
) WITHOUT ROWID;
