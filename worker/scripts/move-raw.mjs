// Move the providers' raw answers from media_links.raw_data (fandex) to
// link_raw (fandex-raw). → src/catalog/rawStore.ts
//
//   node worker/scripts/move-raw.mjs --local|--remote [--persist-to <dir>]
//        copy every text still in the main database, read each one back and
//        compare it. Changes nothing in the main database.
//   … --empty
//        the same, and then blanks the main copy of every text that compared
//        equal. ⚠️ Only once the deployed Worker reads fandex-raw: an older one
//        takes a blank text for an empty answer.
//   … --limit <n>   stop after about n texts. A copy is one row write in
//                   fandex-raw and a blanking one in fandex, and the account's
//                   100,000 writes a day are also everybody's ratings.
//
// Safe to stop and to run again: it goes by what is left, not by a cursor.
//
// The Worker may be writing meanwhile. It stores a text in fandex-raw first and
// blanks the main copy after, so a main text beside a raw one stored in the
// last minute may be the older of the two, and is left for the next run.

import { d1Client, linkKey, MAIN_DB, q, RAW_DB, rawTexts } from "./d1.mjs";

const args = process.argv.slice(2);
const opt = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : null);
const where = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
if (!where) {
  console.error("usage: node worker/scripts/move-raw.mjs --local|--remote [--persist-to dir] [--empty] [--limit n]");
  process.exit(2);
}
const empty = args.includes("--empty");
const limit = Number(opt("--limit") ?? Infinity);
const client = d1Client(where, opt("--persist-to"));

const PAGE = 400;
const SETTLE_SECONDS = 60;
/** D1 refuses a statement over 100,000 bytes. */
const MAX_STATEMENT = 95_000;

const total = { read: 0, copied: 0, same: 0, blanked: 0, left: [] };
let after = ["", "", ""];
for (;;) {
  const page = client.query(MAIN_DB, `
    SELECT source, source_id, media_type, last_synced, LENGTH(raw_data) len, raw_data, unixepoch() now FROM media_links
     WHERE (source, source_id, media_type) > (${after.map(q).join(", ")}) AND raw_data <> ''
     ORDER BY source, source_id, media_type LIMIT ${Math.min(PAGE, limit - total.read)}`);
  if (!page.length) break;
  total.read += page.length;
  const last = page[page.length - 1];
  after = [last.source, last.source_id, last.media_type];

  let texts = rawTexts(client, page);
  const stale = page.filter((l) => texts.get(linkKey(l)) !== l.raw_data);
  if (stale.length) {
    const statements = stale.map((l) => `INSERT INTO link_raw (source, source_id, media_type, raw_data, stored_at) VALUES (${q(l.source)}, ${q(l.source_id)}, ${q(l.media_type)}, ${q(l.raw_data)}, unixepoch()) ON CONFLICT(source, source_id, media_type) DO UPDATE SET raw_data = excluded.raw_data, stored_at = excluded.stored_at WHERE link_raw.stored_at < ${l.now - SETTLE_SECONDS};`);
    const long = statements.find((s) => Buffer.byteLength(s) > MAX_STATEMENT);
    if (long) throw new Error(`one text is over D1's statement limit: ${long.slice(0, 160)}`);
    client.script(RAW_DB, `${statements.join("\n")}\n`);
    // Read back, all of them: what the second database holds, not what was sent.
    for (const [k, text] of rawTexts(client, stale)) texts.set(k, text);
  }
  const equal = page.filter((l) => texts.get(linkKey(l)) === l.raw_data);
  const equalKeys = new Set(equal.map(linkKey));
  total.copied += stale.filter((l) => equalKeys.has(linkKey(l))).length;
  total.same += page.length - stale.length;
  total.left.push(...page.map(linkKey).filter((k) => !equalKeys.has(k)));

  if (empty && equal.length) {
    // Only the very text that was compared: same sync, same length, still there.
    const keys = q(JSON.stringify(equal.map((l) => [l.source, l.source_id, l.media_type, l.last_synced, l.len])));
    total.blanked += client.query(MAIN_DB, `
      UPDATE media_links SET raw_size = LENGTH(raw_data), raw_data = '' FROM json_each(${keys}) j
       WHERE media_links.source = j.value ->> 0 AND media_links.source_id = j.value ->> 1 AND media_links.media_type = j.value ->> 2
         AND media_links.last_synced = j.value ->> 3 AND LENGTH(media_links.raw_data) = j.value ->> 4 AND media_links.raw_data <> ''
       RETURNING 1`).length;
  }
  process.stdout.write(`\r${total.read} read, ${total.copied} copied, ${total.same} already there${empty ? `, ${total.blanked} blanked` : ""}   `);
  if (total.read >= limit) break;
}
console.log(`\n${where.slice(2)}: ${total.read} texts in the main database, ${total.copied} copied and read back equal, ${total.same} already there and equal${empty ? `, ${total.blanked} blanked` : ""}.`);
if (total.left.length) {
  console.log(`${total.left.length} left (written while this ran; run it again in a minute): ${total.left.slice(0, 20).join(", ")}`);
  process.exit(1);
}

const [state] = client.query(MAIN_DB, "SELECT COUNT(*) links, SUM(raw_data <> '') texts FROM media_links");
const [raw] = client.query(RAW_DB, "SELECT COUNT(*) n FROM link_raw");
console.log(`now: ${state.links} links, ${state.texts ?? 0} texts still in fandex, ${raw.n} in fandex-raw.`);
