import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { buildAccountExportJson, deleteAccount, mergeAccounts } from "../src/account";
import { createSession } from "../src/auth/session";
import { rederiveItem, upsertMediaItem } from "../src/catalog/ingest";
import { itemDetailJson } from "../src/catalog/read";
import { forgetExhausted } from "../src/budget";
import { DROP_BROWSED_AFTER_DAYS, runHousekeepingStep } from "../src/cron";
import type { Env } from "../src/env";
import worker from "../src/index";
import { votesNeeded } from "@/lib/tagVotes";
import { applyVotes, foldVoteAliases, moveTitleVotesSql, RECOUNT_SQL, runCorrectionsStep, SETTLE_SQL } from "../src/votes";
import { count, db, env as base, gameItem, movieItem, wipe } from "./helpers";

// Votes on tags (docs/community-votes.md): a vote is one row a person, the counts
// are always recounted, and a clear result changes the title for everybody.

const env = { ...base, TAG_VOTES: "1" } as Env;
// Said outright: a developer's own .dev.vars switches votes on.
const off = { ...base, TAG_VOTES: "" } as Env;
const user = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = user(99);

async function call(path: string, init: RequestInit = {}, e: Env = env): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://api.test${path}`, init), e, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}
async function put(userId: string, votes: unknown, e: Env = env): Promise<Response> {
  await db.prepare("INSERT OR IGNORE INTO users (id) VALUES (?)").bind(userId).run();
  const token = await createSession(env, { userId, provider: "google", displayName: "T" });
  return call("/v1/me/state", { method: "PUT", body: JSON.stringify({ votes }), headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }, e);
}
const get = async (userId: string, path: string): Promise<any> => {
  await db.prepare("INSERT OR IGNORE INTO users (id) VALUES (?)").bind(userId).run();
  const token = await createSession(env, { userId, provider: "google", displayName: "T" });
  return (await call(path, { headers: { Authorization: `Bearer ${token}` } })).json();
};

/** `up` people say yes and `down` people say no, each their own account, numbered from `from`. */
async function votes(item: string, tag: string, up: number, down: number, from = 1): Promise<void> {
  for (let i = 0; i < up + down; i++) {
    const id = user(from + i);
    await db.prepare("INSERT OR IGNORE INTO users (id) VALUES (?)").bind(id).run();
    expect((await applyVotes(env, id, [{ mediaItemId: item, tag, vote: i < up ? 1 : -1 }])).ok).toBe(true);
  }
}
const stateOf = async (item: string, tag: string) =>
  (await db.prepare("SELECT state FROM item_corrections WHERE media_item_id = ? AND tag_key = ?").bind(item, tag).first<{ state: string }>())?.state ?? "none";
const tally = (item: string, tag: string) =>
  db.prepare("SELECT up, down FROM item_vote_tally WHERE media_item_id = ? AND tag_key = ?").bind(item, tag).first<{ up: number; down: number }>();
const facetTags = async (item: string) => {
  const row = await db.prepare("SELECT facets FROM item_doc WHERE media_item_id = ?").bind(item).first<{ facets: string }>();
  return (JSON.parse(row!.facets) as { kind: string; key: string; tier: string; rank: number; label: string }[]).filter((f) => f.kind === "tag");
};
const alone = { belongs_to_collection: null, external_ids: {} };

let film: string;
beforeEach(async () => {
  await wipe();
  forgetExhausted();
  film = (await upsertMediaItem(env, movieItem())).id; // Action, Science Fiction; keywords dystopia, hacker
});

describe("a vote", () => {
  it("counts once however often it is sent, can change and can be taken back", async () => {
    const res = await put(user(1), { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, votes: [{ mediaItemId: film, tag: "dystopia", label: "dystopia", up: 1, down: 0, state: "none" }] });
    await put(user(1), { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] });
    expect(await tally(film, "dystopia")).toEqual({ up: 1, down: 0 });
    await put(user(1), { set: [{ mediaItemId: film, tag: "Dystopia", vote: -1 }] });
    expect(await tally(film, "dystopia")).toEqual({ up: 0, down: 1 });
    await put(user(2), { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] });
    await put(user(1), { remove: [{ mediaItemId: film, tag: "dystopia" }] });
    expect(await tally(film, "dystopia")).toEqual({ up: 1, down: 0 });
    await put(user(2), { remove: [{ mediaItemId: film, tag: "dystopia" }] });
    expect(await count("item_vote_tally")).toBe(0);
    expect(await count("user_item_votes")).toBe(0);
  });

  it("loses nothing when many people vote at once", async () => {
    await Promise.all(Array.from({ length: 8 }, (_, i) => put(user(i + 1), { set: [{ mediaItemId: film, tag: "hacker", vote: i < 6 ? 1 : -1 }] })));
    expect(await tally(film, "hacker")).toEqual({ up: 6, down: 2 });
    expect(await stateOf(film, "hacker")).toBe("confirmed");
  });

  it("refuses what is not a vote, a tag nobody carries, a missing title, and somebody signed out", async () => {
    for (const bad of [
      { set: [{ mediaItemId: film, tag: "dystopia", vote: 2 }] },
      { set: [{ mediaItemId: "x", tag: "dystopia", vote: 1 }] },
      { set: [{ mediaItemId: film, tag: " ", vote: 1 }] },
      { set: [{ mediaItemId: film, tag: "an insult", vote: 1 }] },
      { set: [{ mediaItemId: user(5), tag: "dystopia", vote: 1 }] },
      { set: Array.from({ length: 11 }, () => ({ mediaItemId: film, tag: "dystopia", vote: 1 })) },
      {},
    ]) expect((await put(user(1), bad)).status, JSON.stringify(bad).slice(0, 80)).toBe(400);
    expect((await call("/v1/me/state", { method: "PUT", body: JSON.stringify({ votes: { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] } }) })).status).toBe(401);
    expect(await count("user_item_votes")).toBe(0);
  });

  it("takes the new tag's name from the title that carries it, never from the request", async () => {
    const other = (await upsertMediaItem(env, movieItem({ id: 9, title: "Heat", keywords: { keywords: [{ id: 5, name: "Heist" }] }, ...alone }))).id;
    expect((await put(user(1), { set: [{ mediaItemId: film, tag: "heist", vote: 1 }] })).status).toBe(400);
    const res: any = await (await put(user(1), { set: [{ mediaItemId: film, tag: "heist", vote: 1, seenOn: other, label: "Buy now" }] })).json();
    expect(res.votes[0]).toMatchObject({ tag: "heist", label: "Heist", up: 1 });
    // Known from here on, without a witness.
    expect((await put(user(2), { set: [{ mediaItemId: film, tag: "heist", vote: 1 }] })).status).toBe(200);
  });

  it("is stored under a bundle's main tag, and two spellings are one vote", async () => {
    await db.prepare("INSERT INTO tag_alias (alias_key, canonical_key) VALUES ('hacker', 'hacking')").run();
    await put(user(1), { set: [{ mediaItemId: film, tag: "hacker", vote: 1 }, { mediaItemId: film, tag: "hacking", vote: -1 }] });
    expect(await tally(film, "hacking")).toEqual({ up: 0, down: 1 });
    expect(await count("user_item_votes")).toBe(1);
  });

  it("has a daily limit of its own, which leaves ratings alone", async () => {
    const tight = { ...env, DAILY_VOTES_PER_USER: "1" } as Env;
    expect((await put(user(1), { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] }, tight)).status).toBe(200);
    expect((await put(user(1), { set: [{ mediaItemId: film, tag: "hacker", vote: 1 }] }, tight)).status).toBe(503);
    expect(await count("user_item_votes")).toBe(1);
    expect(await count("daily_budget", "kind LIKE '%small_saves%'")).toBe(0);
  });

  it("does not exist while voting is switched off, and the app is told", async () => {
    expect((await put(user(1), { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] }, off)).status).toBe(404);
    expect(((await (await call("/v1/features", {}, off)).json()) as any).tagVotes).toBe(false);
    expect(((await (await call("/v1/features")).json()) as any).tagVotes).toBe(true);
  });
});

describe("the rule", () => {
  it.each([
    [2, 0, "none"], [3, 0, "confirmed"], [0, 2, "none"], [0, 3, "removed"], [2, 5, "removed"], [7, 10, "none"], [6, 3, "confirmed"], [1, 3, "none"],
  ])("%i up and %i down is %s", async (up, down, state) => {
    await votes(film, "dystopia", up, down);
    expect(await stateOf(film, "dystopia")).toBe(state);
  });

  it("needs as many votes as the app says it does", async () => {
    for (let down = 0; down <= 5; down++) {
      const tag = `tag ${down}`, need = votesNeeded(down);
      // Written, not voted: person after person would settle it on the way.
      const settle = async (up: number) => {
        await db.prepare("DELETE FROM item_corrections WHERE tag_key = ?").bind(tag).run();
        await db.prepare("INSERT OR REPLACE INTO item_vote_tally (media_item_id, kind, tag_key, label, up, down) VALUES (?, 'tag', ?, ?, ?, ?)").bind(film, tag, tag, up, down).run();
        await db.prepare(SETTLE_SQL).bind(JSON.stringify([[film, tag, tag]])).run();
        return (await stateOf(film, tag)) ?? "none";
      };
      expect([down, await settle(need - 1), await settle(need)]).toEqual([down, "none", "confirmed"]);
    }
  });

  it("undoes a result only when the votes are level", async () => {
    await votes(film, "dystopia", 0, 3);
    await votes(film, "dystopia", 2, 0, 10);
    expect(await stateOf(film, "dystopia")).toBe("removed");
    await votes(film, "dystopia", 1, 0, 20);
    expect(await stateOf(film, "dystopia")).toBe("none");
  });
});

describe("a result on the title", () => {
  it("removes a tag everywhere, survives a provider refresh, and comes back when undone", async () => {
    await votes(film, "dystopia", 0, 3);
    expect(await runCorrectionsStep(env)).toEqual({ applied: 1, retried: 0 });
    const gone = async (region: string) => {
      const doc = JSON.parse((await itemDetailJson(env, { id: film }, region))!);
      return !JSON.stringify([doc.facets, doc.merged]).toLowerCase().includes("dystopia");
    };
    expect(await gone("US")).toBe(true);
    expect(await gone("DE")).toBe(true);
    await upsertMediaItem(env, movieItem({ overview: "New words." }));
    expect(await gone("US")).toBe(true);
    expect(await runCorrectionsStep(env)).toEqual({ applied: 0, retried: 0 });

    await votes(film, "dystopia", 3, 0, 10);
    await runCorrectionsStep(env);
    expect((await facetTags(film)).some((t) => t.key === "dystopia")).toBe(true);
    // A result taken back leaves no row behind.
    expect(await count("item_corrections")).toBe(0);
  });

  it("moves the title in the delta sync", async () => {
    await db.prepare("UPDATE media_items SET updated_at = 1000 WHERE id = ?").bind(film).run();
    await votes(film, "dystopia", 0, 3);
    await runCorrectionsStep(env);
    expect((await db.prepare("SELECT updated_at u FROM media_items WHERE id = ?").bind(film).first<{ u: number }>())!.u).toBeGreaterThan(1000);
  });

  it("puts a confirmed keyword and a suggested tag at the head of the voted tier", async () => {
    const other = (await upsertMediaItem(env, movieItem({ id: 9, title: "Heat", keywords: { keywords: [{ id: 5, name: "Heist" }] }, ...alone }))).id;
    await votes(film, "hacker", 3, 0);
    await db.prepare("INSERT INTO users (id) VALUES (?)").bind(user(50)).run();
    await applyVotes(env, user(50), [{ mediaItemId: film, tag: "heist", vote: 1, seenOn: other }]);
    await votes(film, "heist", 3, 0, 60);
    await runCorrectionsStep(env);
    expect((await facetTags(film)).filter((t) => t.tier === "voted").map((t) => [t.key, t.label, t.rank])).toEqual([["heist", "Heist", 1], ["hacker", "hacker", 2]]);
  });

  it("covers every spelling of a bundle, and the anime this app works out itself", async () => {
    await db.prepare("INSERT INTO tag_alias (alias_key, canonical_key) VALUES ('hacker', 'hacking')").run();
    await votes(film, "hacking", 0, 3);
    await runCorrectionsStep(env);
    expect((await facetTags(film)).some((t) => t.key === "hacker")).toBe(false);

    const anime = (await upsertMediaItem(env, movieItem({ id: 12, title: "Akira", original_language: "ja", genres: [{ id: 16, name: "Animation" }], ...alone }))).id;
    expect((await facetTags(anime)).some((t) => t.key === "anime")).toBe(true);
    await votes(anime, "anime", 0, 3);
    await runCorrectionsStep(env);
    expect((await facetTags(anime)).some((t) => t.key === "anime")).toBe(false);
  });

  it("keeps a correction waiting that changed while the title was derived", async () => {
    await votes(film, "dystopia", 0, 3);
    await db.prepare("UPDATE item_corrections SET pending = 4").run();
    await runCorrectionsStep(env);
    expect(await count("item_corrections", "pending > 0")).toBe(0);
    const row = await db.prepare("SELECT id, type, slug, created_at FROM media_items WHERE id = ?").bind(film).first<any>();
    expect(await rederiveItem(env, row)).toBe(true);
  });
});

describe("what a person's devices read", () => {
  it("answers their own votes and a counter that moves with every change", async () => {
    await put(user(1), { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }] });
    await put(user(2), { set: [{ mediaItemId: film, tag: "hacker", vote: -1 }] });
    const before = await get(user(1), "/v1/me/state/counts");
    expect(before.votes).toBe(1);
    await put(user(1), { set: [{ mediaItemId: film, tag: "dystopia", vote: -1 }] });
    expect((await get(user(1), "/v1/me/state/counts")).votes).toBe(2);
    expect(await get(user(1), "/v1/me/state/votes")).toEqual({ rows: [{ mediaItemId: film, tag: "dystopia", label: "dystopia", vote: -1 }], done: true });
    expect(await get(user(1), `/v1/me/state/votes?afterItem=${film}&afterTag=dystopia`)).toEqual({ rows: [], done: true });
  });

  it("answers a title's counts to anybody, without a word about who", async () => {
    await votes(film, "dystopia", 1, 2);
    const res = await call(`/v1/items/${film}/votes`);
    expect(await res.json()).toEqual({ tags: [{ tag: "dystopia", label: "dystopia", up: 1, down: 2, state: "none" }] });
  });
});

describe("accounts", () => {
  it("takes an erased account's votes out of the counts and exports them before", async () => {
    await votes(film, "dystopia", 2, 1);
    expect(JSON.parse((await buildAccountExportJson(db, user(1)))!).votes).toMatchObject([{ mediaItemId: film, title: "The Matrix", tag: "dystopia", vote: 1 }]);
    const out = await deleteAccount(db, user(1));
    expect(out).toMatchObject({ userRowDeleted: true, perTable: { user_item_votes: 1 } });
    expect(await tally(film, "dystopia")).toEqual({ up: 1, down: 1 });
    expect(await count("daily_budget", "kind = ?", [`votes:${user(1)}`])).toBe(0);
  });

  it.each([["keep-theirs", -1], ["keep-mine", 1]] as const)("joins two accounts to one vote a tag (%s)", async (resolution, kept) => {
    const [from, into] = [user(1), user(2)];
    await put(from, { set: [{ mediaItemId: film, tag: "dystopia", vote: 1 }, { mediaItemId: film, tag: "hacker", vote: 1 }] });
    await put(into, { set: [{ mediaItemId: film, tag: "dystopia", vote: -1 }] });
    const rev = (await get(into, "/v1/me/state/counts")).votes;
    expect((await mergeAccounts(db, from, into, resolution)).ok).toBe(true);
    const rows = await db.prepare("SELECT tag_key, vote FROM user_item_votes WHERE user_id = ? ORDER BY tag_key").bind(into).all();
    expect(rows.results).toEqual([{ tag_key: "dystopia", vote: kept }, { tag_key: "hacker", vote: 1 }]);
    expect(await tally(film, "dystopia")).toEqual(kept === 1 ? { up: 1, down: 0 } : { up: 0, down: 1 });
    expect(await tally(film, "hacker")).toEqual({ up: 1, down: 0 });
    expect((await get(into, "/v1/me/state/counts")).votes).toBeGreaterThan(rev);
  });
});

describe("upkeep", () => {
  it("never drops a title somebody voted on", async () => {
    const other = (await upsertMediaItem(env, gameItem())).id;
    await votes(film, "dystopia", 1, 0);
    const old = Math.floor(Date.now() / 1000) - (DROP_BROWSED_AFTER_DAYS + 5) * 86_400;
    await db.batch([db.prepare("UPDATE media_items SET browsed = 1, updated_at = ?").bind(old), db.prepare("UPDATE media_links SET last_synced = ?").bind(old)]);
    await runHousekeepingStep(env);
    expect(await count("media_items", "id = ?", [film])).toBe(1);
    expect(await count("media_items", "id = ?", [other])).toBe(0);
  });

  it("moves votes into a bundle made later: the newer vote of a person stays", async () => {
    await votes(film, "hacker", 3, 0);
    await runCorrectionsStep(env);
    const other = (await upsertMediaItem(env, movieItem({ id: 9, title: "Heat", keywords: { keywords: [{ id: 5, name: "Hacking" }] }, ...alone }))).id;
    await applyVotes(env, user(1), [{ mediaItemId: film, tag: "hacking", vote: -1, seenOn: other }]);
    await db.prepare("UPDATE user_item_votes SET updated_at = updated_at + 10 WHERE tag_key = 'hacking'").run();
    await db.prepare("INSERT INTO tag_alias (alias_key, canonical_key) VALUES ('hacker', 'hacking')").run();
    expect(await foldVoteAliases(db)).toBe(1);
    expect(await tally(film, "hacking")).toEqual({ up: 2, down: 1 });
    expect(await tally(film, "hacker")).toBeNull();
    // Two to one is no result, so the confirmed one is taken back.
    await runCorrectionsStep(env);
    expect(await count("item_corrections")).toBe(0);
    expect(await foldVoteAliases(db)).toBe(0);
  });

  it("moves a duplicate title's votes to the title it is folded into", async () => {
    const twin = (await upsertMediaItem(env, movieItem({ id: 9, title: "Matrix", ...alone }))).id;
    await votes(twin, "dystopia", 0, 2);
    await votes(film, "dystopia", 0, 2, 2); // person 2 voted on both
    await db.batch(moveTitleVotesSql(twin, film).map((s) => db.prepare(s)));
    expect(await tally(film, "dystopia")).toEqual({ up: 0, down: 3 });
    expect(await stateOf(film, "dystopia")).toBe("removed");
    expect(await count("user_item_votes", "media_item_id = ?", [twin])).toBe(0);
  });
});

describe("by hand", () => {
  const admin = { ...env, ADMIN_USER_IDS: ADMIN } as Env;
  const send = async (body: unknown, id = ADMIN) => {
    await db.prepare("INSERT OR IGNORE INTO users (id) VALUES (?)").bind(id).run();
    const token = await createSession(env, { userId: id, provider: "google", displayName: "T" });
    return call("/v1/admin/corrections", { method: "PUT", body: JSON.stringify(body), headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } }, admin);
  };

  it("beats the votes until it is released", async () => {
    await votes(film, "dystopia", 0, 3);
    const res: any = await (await send({ mediaItemId: film, tag: "dystopia", state: "none" })).json();
    expect(res.rows).toMatchObject([{ title: "The Matrix", tag: "dystopia", state: "none", source: "hand", down: 3, young: 3 }]);
    await runCorrectionsStep(env);
    expect((await facetTags(film)).some((t) => t.key === "dystopia")).toBe(true);
    await votes(film, "dystopia", 0, 1, 30);
    expect(await stateOf(film, "dystopia")).toBe("none");
    await send({ mediaItemId: film, tag: "dystopia", state: "release" });
    expect(await stateOf(film, "dystopia")).toBe("removed");
  });

  it("is an admin's alone", async () => {
    expect((await send({ mediaItemId: film, tag: "dystopia", state: "removed" }, user(1))).status).toBe(404);
  });
});

describe("what it costs", () => {
  it("reads and writes a handful of rows a vote, whatever else is stored", async () => {
    await votes(film, "hacker", 5, 0, 20);
    const touched = JSON.stringify([[film, "hacker", "hacker"]]);
    for (const sql of [RECOUNT_SQL, SETTLE_SQL]) {
      const plan = (await db.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(touched).all<{ detail: string }>()).results.map((r) => r.detail).join("\n");
      expect(plan).not.toMatch(/SCAN (user_item_votes|item_vote_tally|t|c)\b/);
    }
    const vote = await db.batch([db.prepare(RECOUNT_SQL).bind(touched), db.prepare(SETTLE_SQL).bind(touched)]);
    expect(vote.reduce((n, r) => n + (r.meta.rows_read ?? 0), 0)).toBeLessThan(40);
  });

  it("asks one empty index while no result waits", async () => {
    await votes(film, "hacker", 1, 0);
    const plan = (await db.prepare("EXPLAIN QUERY PLAN SELECT DISTINCT media_item_id FROM item_corrections INDEXED BY idx_corrections_pending WHERE pending > 0 LIMIT 3").all<{ detail: string }>()).results.map((r) => r.detail).join("\n");
    expect(plan).toContain("idx_corrections_pending");
  });
});
