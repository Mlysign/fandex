// The judged moods as files, and the SQL that brings them to D1.
//
// judged/<type>.<source>.tsv holds one title a line: the provider's id, a tab,
// and its moods by the ids of src/lib/moodPace.ts, calm to intense. A lone "-"
// is "judged, and it suits none". A title with no line has not been judged.
// Provider ids rather than ours, so the files outlive a database.

import { isMood, MOOD_PACE_JSON_KEY, MOODS } from "@/lib/moodPace";

export interface JudgedFile { type: string; source: string; rows: [id: string, moods: string][] }

const FILE = /^(movie|show|game|book|boardgame)\.([a-z]+)\.tsv$/;

/** One file read and checked. Throws on anything it does not understand: a typo must not become a mood. */
export function parseJudged(name: string, text: string): JudgedFile {
  const m = FILE.exec(name);
  if (!m) throw new Error(`${name}: a file is called <type>.<source>.tsv`);
  const seen = new Set<string>();
  const rows = text.split(/\r?\n/).filter(Boolean).map((line, n): [string, string] => {
    const at = `${name}:${n + 1}`;
    const cells = line.split("\t");
    const [id, moods] = cells;
    if (cells.length !== 2 || !/^\w+$/.test(id)) throw new Error(`${at}: needs an id, a tab and the moods`);
    if (seen.has(id)) throw new Error(`${at}: ${id} is there twice`);
    seen.add(id);
    if (moods === "-") return [id, ""];
    const list = moods.split(",");
    const bad = list.find((v) => !isMood(v));
    if (bad !== undefined) throw new Error(`${at}: no mood "${bad}"`);
    // One spelling of a set, so the same answer never writes a row again.
    return [id, MOODS.filter((v) => list.includes(v)).join(",")];
  });
  return { type: m[1], source: m[2], rows };
}

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
/** Titles a statement: about 12 KB, against D1's 100 KB a statement. */
const PER_STATEMENT = 400;

/**
 * The statements that store them. A title nobody holds is skipped, a row that
 * already says it is not written, and one a hand or the community set is never
 * touched. The last one drops the Worker's kept answer, so devices see it.
 */
export function judgedSql(files: readonly JudgedFile[]): string[] {
  const out: string[] = [];
  for (const { type, source, rows } of files) {
    for (let i = 0; i < rows.length; i += PER_STATEMENT) {
      out.push(
        `INSERT INTO item_mood_pace (media_item_id, moods) SELECT l.media_item_id, j.value ->> 1 FROM json_each(${q(JSON.stringify(rows.slice(i, i + PER_STATEMENT)))}) j `
        + `CROSS JOIN media_links l ON l.source = ${q(source)} AND l.source_id = j.value ->> 0 AND l.media_type = ${q(type)} WHERE true `
        + "ON CONFLICT (media_item_id) DO UPDATE SET moods = excluded.moods WHERE moods_source = 'auto' AND moods IS NOT excluded.moods;",
      );
    }
  }
  out.push(`DELETE FROM kv WHERE key = ${q(MOOD_PACE_JSON_KEY)};`);
  return out;
}
