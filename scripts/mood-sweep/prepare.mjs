// List the pool titles whose moods nobody has judged yet, best known first.
//
//   node scripts/mood-sweep/prepare.mjs [--limit 600] [--local]
//
// Writes data/mood-sweep/todo.tsv (gitignored): the judged file a title belongs
// in, its provider id, title, year and the tags Fandex holds. brief.md says how
// to judge them. The answers go into judged/, and apply.mjs brings them to D1.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(here, "..", "..");
const at = process.argv.indexOf("--limit");
const limit = at > 0 ? Number(process.argv[at + 1]) : 600;
if (!Number.isInteger(limit) || limit < 1) { console.error("--limit takes a number"); process.exit(2); }

/** The one provider a title of each type is filed under. A book has either of two. */
const SOURCES = { movie: ["tmdb"], show: ["tmdb"], game: ["igdb"], book: ["hardcover", "openlibrary"], boardgame: ["bgg"] };
const pairs = Object.entries(SOURCES).flatMap(([type, list]) => list.map((s, n) => `('${type}','${s}',${n})`)).join(",");
// Judged files count as judged before they are applied, so two runs never list a title twice.
const judged = new Set(fs.readdirSync(path.join(here, "judged")).filter((n) => n.endsWith(".tsv"))
  .flatMap((n) => fs.readFileSync(path.join(here, "judged", n), "utf8").split(/\r?\n/).filter(Boolean).map((l) => `${n}|${l.split("\t")[0]}`)));

const sql = `WITH src(type, source, rank) AS (VALUES ${pairs})
  SELECT m.id, m.type || '.' || l.source || '.tsv' file, l.source_id sid, m.title, substr(m.release_date, 1, 4) year,
         (SELECT group_concat(label, ', ') FROM (SELECT f.value ->> 'label' label FROM json_each(d.facets) f WHERE f.value ->> 'kind' = 'tag' LIMIT 12)) tags
    FROM media_items m JOIN src ON src.type = m.type JOIN media_links l ON l.media_item_id = m.id AND l.source = src.source AND l.media_type = m.type
    JOIN item_doc d ON d.media_item_id = m.id LEFT JOIN item_mood_pace p ON p.media_item_id = m.id
   WHERE m.browsed = 0 AND p.moods IS NULL
   ORDER BY COALESCE(d.vector ->> '$.communityVotes', 0) DESC, m.id, src.rank LIMIT ${limit * 2 + judged.size}`;
const raw = execFileSync(process.execPath, [path.join(REPO, "worker", "node_modules", "wrangler", "bin", "wrangler.js"),
  "d1", "execute", "fandex", process.argv.includes("--local") ? "--local" : "--remote", "--json", "--command", sql.replace(/\s+/g, " ")],
{ cwd: path.join(REPO, "worker"), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const rows = JSON.parse(raw.slice(raw.indexOf("[")))[0].results;

const known = new Set(rows.filter((r) => judged.has(`${r.file}|${r.sid}`)).map((r) => r.id));
const listed = new Set();
const lines = [];
for (const r of rows) {
  if (known.has(r.id) || listed.has(r.id) || lines.length >= limit) continue;
  listed.add(r.id);
  lines.push([r.file, r.sid, r.title, r.year ?? "", r.tags ?? ""].map((v) => String(v).replace(/[\t\r\n]+/g, " ")).join("\t"));
}
const out = path.join(REPO, "data", "mood-sweep", "todo.tsv");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, lines.join("\n") + "\n");
console.log(`${lines.length} titles to judge in ${out}`);
