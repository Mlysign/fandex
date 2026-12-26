-- Undo for 2026-12-26-0651.sql: the sweep's rows out, the rows it changed back as they were.
DELETE FROM tag_category_override WHERE tag_key = 'short stories' AND category_id = 'audience' AND updated_at = 1798267918 AND source = 'sweep';
DELETE FROM kv WHERE key IN ('taxonomy', 'taxonomy_etag');
