// The two databases (wrangler.jsonc: DB = fandex, RAW = fandex-raw) for a
// script on this machine, through wrangler.
//
// Wrangler's own script under node, with no shell: through `npx.cmd` Windows
// splits a SQL argument at its spaces.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WORKER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER = path.join(WORKER, "node_modules", "wrangler", "bin", "wrangler.js");

export const MAIN_DB = "fandex";
export const RAW_DB = "fandex-raw";

/** A SQL literal. Strings double their quotes; everything else is a number or NULL. */
export function q(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") { if (!Number.isFinite(v)) throw new Error(`not a number: ${v}`); return String(v); }
  return `'${String(v).replace(/'/g, "''")}'`;
}

/** `where` is "--local" or "--remote"; `persist` the folder of a local database that is not the usual one. */
export function d1Client(where, persist = null) {
  const exec = (db, args) => {
    const base = ["d1", "execute", db, where, "--json", ...(persist ? ["--persist-to", persist] : [])];
    const out = execFileSync(process.execPath, [WRANGLER, ...base, ...args], {
      cwd: WORKER, encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CI: "1" },
    });
    return JSON.parse(out.slice(out.indexOf("[")));
  };
  /** One statement: `{ results, meta }`. */
  const run = (db, sql) => exec(db, ["--command", sql.trim().replace(/\n\s*/g, " ")])[0];
  return {
    run,
    query: (db, sql) => run(db, sql).results,
    /** A file of statements. ⚠️ --remote holds the database for as long as the import takes. */
    file: (db, file) => exec(db, ["--file", file, "--yes"]),
    /** The same, from a string: what is too long for a command line. */
    script(db, sql) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fandex-d1-"));
      try {
        fs.writeFileSync(path.join(dir, "statements.sql"), sql);
        return exec(db, ["--file", path.join(dir, "statements.sql"), "--yes"]);
      } finally { fs.rmSync(dir, { recursive: true, force: true }); }
    },
  };
}

/** `[[source, source_id, media_type], …]` as a SQL literal, for json_each. */
export const keyList = (links) => q(JSON.stringify(links.map((l) => [l.source, l.source_id, l.media_type])));
export const linkKey = (l) => `${l.source}:${l.source_id}:${l.media_type}`;

/** The texts fandex-raw holds for these links, by `linkKey`. */
export function rawTexts(client, links, page = 400) {
  const texts = new Map();
  for (let i = 0; i < links.length; i += page) {
    for (const r of client.query(RAW_DB, `
      SELECT r.source, r.source_id, r.media_type, r.raw_data FROM json_each(${keyList(links.slice(i, i + page))}) j
       CROSS JOIN link_raw r ON r.source = j.value ->> 0 AND r.source_id = j.value ->> 1 AND r.media_type = j.value ->> 2`)) {
      texts.set(linkKey(r), r.raw_data);
    }
  }
  return texts;
}

/**
 * media_links rows with their text in `raw_data`, wherever it lives (the rule
 * of src/catalog/rawStore.ts). Throws on a row nobody holds a text for: a
 * backup or a derive without it would pass for a whole one.
 */
export function withRawTexts(client, links) {
  const moved = links.filter((l) => !l.raw_data);
  if (!moved.length) return links;
  const texts = rawTexts(client, moved);
  const bare = moved.filter((l) => !texts.get(linkKey(l)));
  if (bare.length) throw new Error(`no text for ${bare.length} link(s) in either database: ${bare.slice(0, 10).map(linkKey).join(", ")}`);
  return links.map((l) => (l.raw_data ? l : { ...l, raw_data: texts.get(linkKey(l)) }));
}
