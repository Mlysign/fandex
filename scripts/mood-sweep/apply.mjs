// Bring the judged moods (judged/*.tsv) to D1.
//
//   node scripts/mood-sweep/apply.mjs            check the files and write the SQL, nothing else
//   node scripts/mood-sweep/apply.mjs --apply    and run it on the live database
//   node scripts/mood-sweep/apply.mjs --local    and run it on this machine's (dev-stack.mjs)
//
// Safe to run again: a row that already says it is not written, and one a hand
// or the community set is never touched (judged.ts). Needs migration 0014.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolve } from "../taxonomy-sweep/hooks.mjs";

registerHooks({ resolve });
const { judgedSql, parseJudged } = await import("./judged.ts");

const here = path.dirname(fileURLToPath(import.meta.url));
const WORKER = path.resolve(here, "..", "..", "worker");
const dir = path.join(here, "judged");
const files = fs.readdirSync(dir).filter((n) => n.endsWith(".tsv")).sort().map((n) => parseJudged(n, fs.readFileSync(path.join(dir, n), "utf8")));
for (const f of files) console.log(`${f.type} (${f.source}): ${f.rows.length} judged`);

const out = path.resolve(here, "..", "..", "data", "mood-sweep.sql"); // data/ is gitignored
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, judgedSql(files).join("\n") + "\n");
console.log(`wrote ${out}`);

const where = process.argv.includes("--apply") ? "--remote" : process.argv.includes("--local") ? "--local" : null;
if (!where) {
  console.log("nothing was run. --apply runs it on the live database, --local on this machine's.");
} else {
  // The wrangler binary by path, so no shell sees an argument.
  execFileSync(process.execPath, [path.join(WORKER, "node_modules", "wrangler", "bin", "wrangler.js"), "d1", "execute", "fandex", where, "--yes", "--file", out], { cwd: WORKER, stdio: "inherit" });
}
