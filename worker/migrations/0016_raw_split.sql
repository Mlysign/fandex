-- The providers' raw answers move to the database `fandex-raw`
-- (migrations-raw/, src/catalog/rawStore.ts). media_links.raw_data stays as an
-- empty string; a text in it is a row that has not moved yet, and wins.
--
-- `raw_size` is the length of the text the link's record was derived from. The
-- write guard (LINKS_TOKEN_SQL) reads it to see that a link changed, which it
-- read off the text itself before. NULL: not written since the split.
ALTER TABLE media_links ADD COLUMN raw_size INTEGER;
-- The second database's size, beside the main one's.
ALTER TABLE db_size_daily ADD COLUMN raw_db_bytes INTEGER;
