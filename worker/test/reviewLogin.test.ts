import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { upsertMediaItem } from "../src/catalog/ingest";
import { DEMO_EPISODES, DEMO_TITLES, MISSING_SQL, REVIEW_USER, REVIEW_USERNAME } from "../src/reviewLogin";
import { count, db, env as base, movieItem, showItem, wipe } from "./helpers";

beforeEach(wipe);
afterEach(() => vi.restoreAllMocks());

const PASSWORD = "a-long-test-password-1";
const on: typeof base = { ...base, REVIEW_PASSWORD: PASSWORD, TAG_VOTES: "1" };

async function call(path: string, init: RequestInit = {}, env: typeof base = on): Promise<Response> {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://api.fandex.org${path}`, init), env, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}
const send = (method: string, body: unknown, token?: string): RequestInit => ({
  method, body: JSON.stringify(body),
  headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
});
const login = (password = PASSWORD, username = REVIEW_USERNAME, env = on) => call("/v1/auth/review", send("POST", { username, password }), env);
const signedIn = async () => ((await (await login()).json()) as { token: string }).token;
const mine = (table: string) => count(table, "user_id = ?", [REVIEW_USER.userId]);

describe("the reviewer login", () => {
  it("does not exist without its secret, or with one too short to be one", async () => {
    for (const REVIEW_PASSWORD of [undefined, "", "   ", "short"]) {
      expect((await login(REVIEW_PASSWORD ?? "", REVIEW_USERNAME, { ...on, REVIEW_PASSWORD })).status).toBe(404);
    }
    expect(await count("users")).toBe(0);
  });

  it("refuses a wrong login, writes nothing for it, and meets the sign-in limiter", async () => {
    expect((await login("a-long-test-password-2")).status).toBe(401);
    expect((await login(PASSWORD, "somebody")).status).toBe(401);
    expect((await call("/v1/auth/review", send("POST", { username: REVIEW_USERNAME }))).status).toBe(400);
    expect((await login(PASSWORD, REVIEW_USERNAME, { ...on, RL_AUTH: { limit: async () => ({ success: false }) } as RateLimit })).status).toBe(429);
    expect(await count("users")).toBe(0);
    expect(await count("daily_budget")).toBe(0);
  });

  it("opens the demo account, past a phone keyboard's capital and a secret's line break", async () => {
    const res = await login(PASSWORD, " Fandex-Review ", { ...on, REVIEW_PASSWORD: `${PASSWORD}\r\n` });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    // Never "created": the first-run questions are not the reviewer's to answer.
    expect(body).toMatchObject({ outcome: "signed-in", user: REVIEW_USER });
    const me = (await (await call("/v1/me", { headers: { Authorization: `Bearer ${body.token}` } })).json()) as any;
    expect(me.identities).toEqual([expect.objectContaining({ provider: "review", displayName: "Demo" })]);
    expect(me.admin).toBeUndefined();
  });

  it("ends the sessions it gave out when the secret is taken away", async () => {
    const token = await signedIn();
    const me = (env: typeof base) => call("/v1/me", { headers: { Authorization: `Bearer ${token}` } }, env);
    expect((await me(on)).status).toBe(200);
    expect((await me({ ...on, REVIEW_PASSWORD: undefined })).status).toBe(401);
  });

  it("brings the demo titles the catalog holds, puts back what is gone and leaves the rest alone", async () => {
    const film = await upsertMediaItem(base, movieItem());
    const show = await upsertMediaItem(base, showItem({ id: 136315, name: "The Bear", first_air_date: "2022-06-23" }));
    const token = await signedIn();
    const rating = async () => (await db.prepare("SELECT rating FROM user_item_state WHERE user_id = ? AND media_item_id = ?").bind(REVIEW_USER.userId, film.id).first<{ rating: number }>())?.rating;
    expect(await rating()).toBe(DEMO_TITLES["movie/the-matrix"]);
    expect(await mine("user_item_state")).toBe(2);
    expect(await count("user_episode_state", "media_item_id = ?", [show.id])).toBe(DEMO_EPISODES.episodes.length);

    const row = { mediaItemId: film.id, source: "local", relation: "library" };
    await call("/v1/me/state", send("PUT", { items: { upsert: [{ ...row, status: "watched", rating: 4 }] } }, token));
    await signedIn();
    expect(await rating()).toBe(4);

    await call("/v1/me/state", send("PUT", { items: { delete: [row] } }, token));
    expect(await rating()).toBeUndefined();
    await signedIn();
    expect(await rating()).toBe(DEMO_TITLES["movie/the-matrix"]);
  });

  it("works again after a reviewer deleted the account or signed out everywhere", async () => {
    await upsertMediaItem(base, movieItem());
    const token = await signedIn();
    expect((await call("/v1/me", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } })).status).toBe(200);
    expect(await mine("user_item_state")).toBe(0);
    const again = await signedIn();
    expect(await mine("user_item_state")).toBe(1);
    await call("/v1/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${again}` } });
    expect((await call("/v1/me", { headers: { Authorization: `Bearer ${again}` } })).status).toBe(401);
    expect((await login()).status).toBe(200);
  });

  it("still signs in when the day's writes are spent, with fewer titles", async () => {
    await upsertMediaItem(base, movieItem());
    expect((await login(PASSWORD, REVIEW_USERNAME, { ...on, DAILY_SMALL_SAVES_CAP: "0" })).status).toBe(200);
    expect(await mine("user_item_state")).toBe(0);
  });

  it("cannot take a reviewer's own sign-in, which would open the demo account to it or fold it into theirs", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ application: { id: "1200000000000000001" }, user: { id: "80351110224678912", username: "somebody" }, scopes: ["identify"] }));
    const env = { ...on, DISCORD_CLIENT_ID: "1200000000000000001" };
    const token = ((await (await login()).json()) as any).token;
    const res = await call("/v1/auth/discord", send("POST", { accessToken: "tok" }, token), env);
    expect([res.status, ((await res.json()) as any).error]).toEqual([403, "demo-account"]);
    expect(await count("user_identities")).toBe(1);
    // The same Discord signs in to an account of its own once signed out.
    expect((await call("/v1/auth/discord", send("POST", { accessToken: "tok" }), env)).status).toBe(200);
  });

  it("cannot connect Steam, vote, or move the score's measurement", async () => {
    const film = await upsertMediaItem(base, movieItem());
    const token = await signedIn();
    const steam = await call("/v1/auth/steam", send("POST", { params: {}, secret: "x" }, token));
    expect([steam.status, ((await steam.json()) as any).error]).toEqual([403, "demo-account"]);
    expect((await call("/v1/me/state", send("PUT", { votes: { set: [{ mediaItemId: film.id, tag: "dystopia", vote: 1 }] } }, token))).status).toBe(403);
    expect(await count("user_item_votes")).toBe(0);
    const report = { medium: "movie", rated: 1, bins: [], bands: [], version: 1 };
    await call("/v1/me/score-report", send("PUT", { reports: [report] }, token));
    expect(await count("score_report")).toBe(0);
  });

  it("finds what is missing by key, never by a scan", async () => {
    const plan = await db.prepare(`EXPLAIN QUERY PLAN ${MISSING_SQL}`).bind("[]", REVIEW_USER.userId).all<{ detail: string }>();
    const steps = plan.results.map((r) => r.detail).filter((d) => !/json_each|SCAN j |SUBQUERY/.test(d));
    expect(steps).toHaveLength(3);
    for (const step of steps) expect(step).toMatch(/^SEARCH /);
  });
});
