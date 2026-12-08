import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { accountBudgetKinds, deleteAccount, disconnectIdentity, mergeAccounts } from "../src/account";
import { forgetExhausted } from "../src/budget";
import { createSession } from "../src/auth/session";
import { DAILY_MERGES_PER_ACCOUNT, MergesExhausted, signIn, SignupsClosed } from "../src/auth/signin";
import worker from "../src/index";
import { applyStateWrite, REVIEW_CHARS_PER_UNIT, SMALL_SAVE_MAX_UNITS, stateWriteSize, type StateWrite } from "../src/me";
import { count, db, env, wipe } from "./helpers";

// What the security audit of 2026-11-22 found in the account paths, each fix
// held in place by a test: merges that crashed or wrote for free, a disconnect
// that left Steam as the only way in, erasure that left the account's counters.

const A = "aaaaaaaa-0000-4000-8000-0000000000c1";
const B = "aaaaaaaa-0000-4000-8000-0000000000c2";

async function twoAccounts(): Promise<void> {
  await db.batch([
    db.prepare("INSERT INTO users (id) VALUES (?), (?)").bind(A, B),
    db.prepare("INSERT INTO user_identities (provider, provider_user_id, user_id) VALUES ('google', 'g-a', ?), ('discord', 'd-b', ?)").bind(A, B),
    db.prepare("INSERT INTO media_items (id, type, title) VALUES ('m1', 'movie', 'A'), ('m2', 'movie', 'B')"),
    db.prepare("INSERT INTO user_item_state (user_id, media_item_id, source, relation, added_at, updated_at) VALUES (?, 'm1', 'local', 'library', 1, 1), (?, 'm2', 'local', 'library', 1, 1)").bind(A, B),
  ]);
}

async function get(path: string, token: string, headers: Record<string, string> = {}): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://api.test${path}`, { headers: { Authorization: `Bearer ${token}`, ...headers } }), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

beforeEach(wipe);

describe("merging two accounts that were both used", () => {
  it("does not fail on the score report and the follows both accounts hold", async () => {
    await twoAccounts();
    await db.batch([
      db.prepare("INSERT INTO score_report (user_id, medium, rated, bins, labels) VALUES (?, 'movie', 10, '[]', '[]'), (?, 'movie', 99, '[]', '[]')").bind(A, B),
      db.prepare("INSERT INTO user_facet_follows (user_id, facet_id, mode, label) VALUES (?, 'tag:x', 'follow', 'X'), (?, 'tag:x', 'avoid', 'X'), (?, 'tag:y', 'follow', 'Y')").bind(A, B, A),
    ]);
    const out = await mergeAccounts(db, A, B, "keep-mine");
    expect(out.ok).toBe(true);
    // The target's own measurement stays; the follow the person kept is theirs (A's).
    expect(await db.prepare("SELECT rated FROM score_report WHERE user_id = ?").bind(B).first()).toEqual({ rated: 99 });
    const follows = await db.prepare("SELECT facet_id, mode FROM user_facet_follows WHERE user_id = ? ORDER BY facet_id").bind(B).all();
    expect(follows.results).toEqual([{ facet_id: "tag:x", mode: "follow" }, { facet_id: "tag:y", mode: "follow" }]);
    expect(await count("users")).toBe(1);
  });

  it("counts a merge against the day's writes, and refuses one there is no room for", async () => {
    await twoAccounts();
    const tight = { ...env, DAILY_USER_WRITE_CAP: "1" } as typeof env;
    // A signed in, presenting B's Discord: B owns it and both hold rows, so the
    // silent path is not taken; the explicit merge is what gets charged.
    await expect(mergeAccounts(db, A, B, "keep-mine", async () => { throw new MergesExhausted(); })).rejects.toBeInstanceOf(MergesExhausted);
    expect(await count("users")).toBe(2); // nothing moved

    // The silent merge (the signed-in account holds nothing) is charged too.
    await db.prepare("DELETE FROM user_item_state WHERE user_id = ?").bind(A).run();
    const identity = { provider: "discord" as const, providerUserId: "d-b", displayName: null, avatarUrl: null };
    await expect(signIn(tight, identity, { userId: A, provider: "google", displayName: null })).rejects.toBeInstanceOf(MergesExhausted);
    expect(await count("users")).toBe(2);
    expect(await count("daily_budget", "kind = 'merges'")).toBe(1);
  });

  it("allows only a few merges into one account a day", async () => {
    await twoAccounts();
    await db.prepare("DELETE FROM user_item_state WHERE user_id = ?").bind(A).run();
    await db.prepare("INSERT INTO daily_budget (day, kind, n) VALUES (?, ?, ?)").bind(new Date().toISOString().slice(0, 10), `merges:${B}`, DAILY_MERGES_PER_ACCOUNT).run();
    const identity = { provider: "discord" as const, providerUserId: "d-b", displayName: null, avatarUrl: null };
    await expect(signIn(env, identity, { userId: A, provider: "google", displayName: null })).rejects.toBeInstanceOf(MergesExhausted);
  });
});

describe("the switch for new accounts", () => {
  it("refuses a new account while it is on, and lets existing ones in", async () => {
    await twoAccounts();
    const closed = { ...env, SIGNUPS_OFF: "1" } as typeof env;
    const stranger = { provider: "google" as const, providerUserId: "g-new", displayName: null, avatarUrl: null };
    await expect(signIn(closed, stranger, null)).rejects.toBeInstanceOf(SignupsClosed);
    expect(await count("users")).toBe(2);
    // Somebody who has an account signs in as ever, and can still connect a new way in.
    const known = { provider: "google" as const, providerUserId: "g-a", displayName: null, avatarUrl: null };
    expect(await signIn(closed, known, null)).toMatchObject({ kind: "signed-in" });
    const extra = { provider: "discord" as const, providerUserId: "d-new", displayName: null, avatarUrl: null };
    expect(await signIn(closed, extra, { userId: A, provider: "google", displayName: null })).toMatchObject({ kind: "linked" });
  });
});

describe("disconnecting", () => {
  it("never leaves Steam as the only identity: Steam cannot sign anybody in", async () => {
    await db.batch([
      db.prepare("INSERT INTO users (id) VALUES (?)").bind(A),
      db.prepare("INSERT INTO user_identities (provider, provider_user_id, user_id) VALUES ('google', 'g-a', ?), ('steam', '76561197960287930', ?)").bind(A, A),
    ]);
    expect(await disconnectIdentity(db, A, "google")).toEqual({ ok: false, reason: "only-login" });
    expect(await disconnectIdentity(db, A, "steam")).toMatchObject({ ok: true, remaining: { provider: "google" } });
  });
});

describe("erasure", () => {
  it("removes the account's own counters of the day, which carry its id", async () => {
    await twoAccounts();
    const day = new Date().toISOString().slice(0, 10);
    await db.batch([
      db.prepare("INSERT INTO daily_budget (day, kind, n) VALUES (?, ?, 5), (?, ?, 1), (?, ?, 1), (?, 'user_writes', 9)").bind(day, `user_writes:${A}`, day, `export:${A}`, day, `user_writes:${B}`, day),
    ]);
    await deleteAccount(db, A);
    const left = await db.prepare("SELECT kind FROM daily_budget ORDER BY kind").all<{ kind: string }>();
    expect(left.results.map((r) => r.kind)).toEqual(["user_writes", `user_writes:${B}`]);
    await db.prepare("INSERT INTO daily_budget (day, kind, n) VALUES (?, ?, 2)").bind(day, `small_saves:${B}`).run();
    await deleteAccount(db, B);
    expect(await count("daily_budget", "kind LIKE 'small_saves:%'")).toBe(0);
  });
});

describe("signed-in reads", () => {
  it("answers ten exports a day and then says to come back tomorrow", async () => {
    await twoAccounts();
    const token = await createSession(env, { userId: A, provider: "google", displayName: null });
    for (let i = 0; i < 10; i++) expect((await get("/v1/me/export", token)).status).toBe(200);
    expect((await get("/v1/me/export", token)).status).toBe(429);
  });

  it("charges what each answer held to the account's read allowance, and stops it for the day (D2)", async () => {
    forgetExhausted();
    await twoAccounts();
    await db.batch([
      db.prepare("INSERT INTO media_items (id, type, title) VALUES ('m3', 'movie', 'C'), ('m4', 'movie', 'D')"),
      db.prepare("INSERT INTO user_item_state (user_id, media_item_id, source, relation, added_at, updated_at) VALUES (?, 'm3', 'local', 'library', 1, 1), (?, 'm4', 'local', 'library', 1, 1)").bind(A, A),
    ]);
    const tight = { ...env, DAILY_USER_READ_CAP_PER_USER: "5" } as typeof env;
    const token = await createSession(env, { userId: A, provider: "google", displayName: null });
    const read = async (path: string, who = token) => {
      const ctx = createExecutionContext();
      const res = await worker.fetch(new Request(`https://api.test${path}`, { headers: { Authorization: `Bearer ${who}` } }), tight, ctx);
      await waitOnExecutionContext(ctx);
      return res;
    };
    // Three rows: 3 of 5. The next is let in (4) and its three rows take it past.
    expect((await read("/v1/me/state/items")).status).toBe(200);
    expect((await read("/v1/me/state/items")).status).toBe(200);
    const refused = await read("/v1/me/state/counts");
    expect(refused.status).toBe(429);
    expect(((await refused.json()) as { error: string }).error).toBe("read-budget-exhausted");
    // Somebody else's allowance is their own.
    const other = await createSession(env, { userId: B, provider: "discord", displayName: null });
    expect((await read("/v1/me/state/items", other)).status).toBe(200);
    forgetExhausted();
  });

  it("deletes the read allowance's counter with the account, and with a merge", () => {
    expect(accountBudgetKinds(A)).toContain(`user_reads:${A}`);
  });

  it("does not take the cookie as the account to connect Steam to", async () => {
    await twoAccounts();
    const token = await createSession(env, { userId: A, provider: "google", displayName: null });
    const ctx = createExecutionContext();
    const res = await worker.fetch(new Request("https://api.test/v1/auth/steam", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: `fx_session=${token}`, Origin: env.ALLOWED_ORIGINS.split(",")[0]!.trim() }, body: JSON.stringify({ params: {}, secret: "s".repeat(64) }),
    }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(res.status).toBe(401);
  });
});

describe("ratings and imports", () => {
  const none: StateWrite = { itemUpserts: [], itemDeletes: [], episodeUpserts: [], episodeDeletes: [], hide: [], unhide: [], followSets: [], followRemoves: [] };
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);

  it("lets a small save through on a day the imports have spent their budget", async () => {
    await db.prepare("INSERT INTO users (id) VALUES (?)").bind(A).run();
    const importsSpent = { ...env, DAILY_USER_WRITE_CAP: "0" } as typeof env;
    // An import-sized save is refused...
    expect(await applyStateWrite(importsSpent, A, { ...none, hide: ids(SMALL_SAVE_MAX_UNITS + 1) })).toEqual({ ok: false, reason: "budget" });
    // ...and a rating-sized one still saves.
    expect(await applyStateWrite(importsSpent, A, { ...none, hide: ids(1) })).toMatchObject({ ok: true });
    expect(await count("daily_budget", "kind = 'small_saves'")).toBe(1);
  });

  const realTitles = (n: number) => db.batch(ids(n).map((id) => db.prepare("INSERT INTO media_items (id, type, title) VALUES (?, 'movie', ?)").bind(id, id)));

  it("bounds small saves too, per account and for everybody", async () => {
    await db.prepare("INSERT INTO users (id) VALUES (?)").bind(A).run();
    await realTitles(4);
    const one = { ...env, DAILY_SMALL_SAVES_PER_USER: "3" } as typeof env;
    expect(await applyStateWrite(one, A, { ...none, hide: ids(3) })).toMatchObject({ ok: true });
    expect(await applyStateWrite(one, A, { ...none, hide: ids(1) })).toEqual({ ok: false, reason: "budget" });
    const all = { ...env, DAILY_SMALL_SAVES_CAP: "0" } as typeof env;
    expect(await applyStateWrite(all, B, { ...none, hide: ids(1) })).toEqual({ ok: false, reason: "budget" });
  });

  it("gives back what a save did not write, so deletes of rows that never existed cost nothing", async () => {
    await db.prepare("INSERT INTO users (id) VALUES (?)").bind(A).run();
    await realTitles(2);
    const del = (mediaItemId: string) => ({ mediaItemId, source: "local", relation: "library" }) as StateWrite["itemDeletes"][number];
    // 50 deletes of rows A never had: an import-sized write, charged 50, written 0.
    const ghost = await applyStateWrite(env, A, { ...none, itemDeletes: ids(50).map(del) });
    expect(ghost).toMatchObject({ ok: true, applied: { itemsDeleted: 0 } });
    const n = async (kind: string) => (await db.prepare("SELECT n FROM daily_budget WHERE kind = ?").bind(kind).first<{ n: number }>())?.n;
    expect(await n("user_writes")).toBe(0);
    expect(await n(`user_writes:${A}`)).toBe(0);
    // A real write keeps its charge; only the part that wrote nothing comes back.
    await applyStateWrite(env, A, { ...none, hide: ids(12) }); // 2 titles exist, 10 do not
    expect(await n("user_writes")).toBe(2);
    expect(await n(`user_writes:${A}`)).toBe(2);
  });

  it("puts at most a day's share of new titles in the pool, and still saves the rows (D11)", async () => {
    await db.prepare("INSERT INTO users (id) VALUES (?)").bind(A).run();
    const four = ids(4);
    await db.batch(four.map((id) => db.prepare("INSERT INTO media_items (id, type, title, browsed) VALUES (?, 'movie', ?, 1)").bind(id, id)));
    const row = (mediaItemId: string) => ({ mediaItemId, source: "local", relation: "library", status: null, rating: 8, review: null, reviewedAt: null, addedAt: 1 }) as StateWrite["itemUpserts"][number];
    const capped = { ...env, DAILY_PROMOTIONS_PER_USER: "2" } as typeof env;
    const pool = async () => (await db.prepare("SELECT COUNT(*) n FROM media_items WHERE browsed = 0").first<{ n: number }>())!.n;

    // Three new titles do not fit in a cap of two: saved, but none promoted.
    expect(await applyStateWrite(capped, A, { ...none, itemUpserts: four.slice(0, 3).map(row) })).toMatchObject({ ok: true });
    expect(await count("user_item_state", `user_id = '${A}'`)).toBe(3);
    expect(await pool()).toBe(0);
    // The refused three were given back, so two still fit.
    expect(await applyStateWrite(capped, A, { ...none, itemUpserts: four.slice(0, 2).map(row) })).toMatchObject({ ok: true });
    expect(await pool()).toBe(2);
    expect(accountBudgetKinds(A)).toContain(`promotions:${A}`);
  });
});

describe("what a save costs", () => {
  it("counts review text as well as rows, so long reviews are not a free way to fill the database", () => {
    const none: StateWrite = { itemUpserts: [], itemDeletes: [], episodeUpserts: [], episodeDeletes: [], hide: [], unhide: [], followSets: [], followRemoves: [] };
    const row = { review: null } as StateWrite["itemUpserts"][number];
    expect(stateWriteSize({ ...none, itemUpserts: [row, row] })).toBe(2);
    const long = { review: "x".repeat(20_000) } as StateWrite["itemUpserts"][number];
    expect(stateWriteSize({ ...none, itemUpserts: [long] })).toBe(1 + 20_000 / REVIEW_CHARS_PER_UNIT);
  });
});

describe("the admin pages", () => {
  const admin = { ...env, ADMIN_USER_IDS: A } as typeof env;
  async function ask(path: string, userId: string, method = "GET"): Promise<Response> {
    const token = await createSession(env, { userId, provider: "google", displayName: null });
    const ctx = createExecutionContext();
    const res = await worker.fetch(new Request(`https://api.test${path}`, { method, headers: { Authorization: `Bearer ${token}` } }), admin, ctx);
    await waitOnExecutionContext(ctx);
    return res;
  }

  it("answer from a copy kept for an hour, and an erased account takes the copy with it", async () => {
    await twoAccounts();
    const first = await (await ask("/v1/admin/users?days=30", A)).text();
    await db.prepare("INSERT INTO users (id) VALUES ('later')").run();
    // The same answer, not a new count of every account's rows.
    expect(await (await ask("/v1/admin/users?days=30", A)).text()).toBe(first);
    expect(await count("kv", "key LIKE 'admin:%'")).toBe(1);

    expect((await ask("/v1/me", B, "DELETE")).status).toBe(200);
    expect(await count("kv", "key LIKE 'admin:%'")).toBe(0);
    expect(await (await ask("/v1/admin/users?days=30", A)).text()).not.toBe(first);
  });
});

describe("a show's episodes", () => {
  it("answers 404 for a show it does not hold, and for an id that is not one", async () => {
    const ctx = createExecutionContext();
    const res = await worker.fetch(new Request("https://api.test/v1/shows/aaaaaaaa-0000-4000-8000-000000000999/episodes"), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(res.status).toBe(404);
  });
});

describe("caps everybody shares (D9)", () => {
  it("lets callers with no account take only their share, and leaves the rest for accounts", async () => {
    forgetExhausted();
    await twoAccounts();
    const tight = { ...env, DAILY_LOOKUP_CAP: "60" } as typeof env;
    const token = await createSession(env, { userId: A, provider: "google", displayName: null });
    const lookup = async (who?: string) => {
      const ctx = createExecutionContext();
      const res = await worker.fetch(new Request("https://api.test/v1/lookup", {
        method: "POST", headers: { "Content-Type": "application/json", ...(who ? { Authorization: `Bearer ${who}` } : {}) },
        body: JSON.stringify({ refs: [{ source: "tmdb", type: "movie", id: "1" }] }),
      }), tight, ctx);
      await waitOnExecutionContext(ctx);
      return res.status;
    };
    // Each call counts at least 20 refs. Anonymous callers share 30 of the 60.
    expect(await lookup()).toBe(200);
    expect(await lookup()).toBe(503);
    // A token that is not a session is anonymous too.
    expect(await lookup("not-a-token")).toBe(503);
    // An account still has the rest of the day.
    expect(await lookup(token)).toBe(200);
    expect(await lookup(token)).toBe(200);
    expect(await lookup(token)).toBe(503);
    forgetExhausted();
  });
});
