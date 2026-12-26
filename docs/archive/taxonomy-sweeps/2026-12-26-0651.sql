-- Taxonomy sweep 2026-12-26-0651 (scripts/taxonomy-sweep). Applied with: npx wrangler d1 execute fandex --remote --file ../docs/archive/taxonomy-sweeps/2026-12-26-0651.sql (from worker/).
INSERT INTO tag_category_override (tag_key, category_id, updated_at, source) VALUES ('short stories', 'audience', 1798267918, 'sweep') ON CONFLICT (tag_key) DO NOTHING;
DELETE FROM kv WHERE key IN ('taxonomy', 'taxonomy_etag');
