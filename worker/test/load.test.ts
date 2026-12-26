import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import worker from "../src/index";
import { BUILD_AGENT, countInvocation, flushLoad, forgetLoad, loadSnapshot, meteredDb, recordDbSize, whoAsks } from "../src/load";
import { db, env, wipe } from "./helpers";

// The Worker's own count of rows read and written, by who asked. It must count
// what D1 reports, change no query's answer, and cost one row write a tally.

type Row = { who: string; requests: number; rows_read: number; rows_written: number; flushes: number };
async function rows(): Promise<Record<string, Row>> {
  const res = await db.prepare("SELECT who, requests, rows_read, rows_written, flushes FROM load_daily").all<Row>();
  return Object.fromEntries(res.results.map((r) => [r.who, r]));
}

beforeEach(async () => {
  await wipe();
  forgetLoad();
});

describe("who asks", () => {
  it("names the build by its User-Agent, a token as user and the rest as other", () => {
    const req = (headers: Record<string, string>) => new Request("https://api.test/v1/health", { headers });
    expect(whoAsks(req({ "User-Agent": BUILD_AGENT }))).toBe("build");
    expect(whoAsks(req({ Authorization: "Bearer x" }))).toBe("user");
    expect(whoAsks(req({}))).toBe("other");
  });
});

describe("the wrapped database", () => {
  it("counts what D1 reports for run, all, first and batch", async () => {
    const m = meteredDb(db, "cron");
    const w1 = await m.prepare("INSERT INTO kv (key, value) VALUES (?, ?)").bind("a", "1").run();
    const [w2, w3] = await m.batch([
      m.prepare("INSERT INTO kv (key, value) VALUES (?, ?)").bind("b", "2"),
      m.prepare("INSERT INTO kv (key, value) VALUES ('c', '3')"),
    ]);
    const r1 = await m.prepare("SELECT key FROM kv ORDER BY key").all<{ key: string }>();
    expect(r1.results.map((r) => r.key)).toEqual(["a", "b", "c"]);
    // `first` gives no meta of its own: the same query through `all` says what it read.
    const same = await db.prepare("SELECT value FROM kv WHERE key = ?").bind("b").all();
    expect(await m.prepare("SELECT value FROM kv WHERE key = ?").bind("b").first()).toEqual({ value: "2" });

    const written = w1.meta.rows_written + w2.meta.rows_written + w3.meta.rows_written;
    const read = w1.meta.rows_read + w2.meta.rows_read + w3.meta.rows_read + r1.meta.rows_read + same.meta.rows_read;
    expect(written).toBeGreaterThanOrEqual(3);
    expect(await flushLoad(db)).toBe(1);
    const cron = (await rows()).cron;
    expect(cron.rows_written).toBe(written);
    expect(cron.rows_read).toBe(read);
    expect(cron.flushes).toBe(1);
  });

  it("first answers as D1's own does: a row, a column, null, and a throw for a column that is not there", async () => {
    const m = meteredDb(db, "user");
    await db.prepare("INSERT INTO kv (key, value) VALUES ('a', '1'), ('b', '2')").run();
    const sql = "SELECT key, value FROM kv ORDER BY key";
    expect(await m.prepare(sql).first()).toEqual(await db.prepare(sql).first());
    expect(await m.prepare(sql).first("value")).toBe(await db.prepare(sql).first("value"));
    expect(await m.prepare("SELECT key FROM kv WHERE key = 'zz'").first()).toBeNull();
    await expect(m.prepare(sql).first("nope")).rejects.toThrow();
    await expect(db.prepare(sql).first("nope")).rejects.toThrow();
  });

  it("a failed batch still fails whole", async () => {
    const m = meteredDb(db, "user");
    await expect(m.batch([
      m.prepare("INSERT INTO kv (key, value) VALUES ('a', '1')"),
      m.prepare("INSERT INTO kv (key, value) VALUES ('a', '1')"),
    ])).rejects.toThrow();
    expect((await db.prepare("SELECT COUNT(*) n FROM kv").first<{ n: number }>())?.n).toBe(0);
  });
});

describe("writing it down", () => {
  it("is one row per caller, added to on the next write, and the write's own cost is carried", async () => {
    countInvocation("user");
    countInvocation("user");
    countInvocation("other");
    expect(await flushLoad(db)).toBe(2);
    let r = await rows();
    expect(r.user.requests).toBe(2);
    expect(r.other.requests).toBe(1);
    // Nothing new happened: the cost of the last write alone is not written.
    expect(await flushLoad(db)).toBe(0);
    countInvocation("user");
    expect(await flushLoad(db)).toBe(1);
    r = await rows();
    expect(r.user.requests).toBe(3);
    expect(r.user.flushes).toBe(2);
    expect(r.user.rows_written).toBeGreaterThanOrEqual(1);
  });

  it("a request is counted for who sent it, and its rows with it", async () => {
    const ask = async (headers: Record<string, string>) => {
      const ctx = createExecutionContext();
      const res = await worker.fetch(new Request("https://api.test/v1/health", { headers }), env, ctx);
      await waitOnExecutionContext(ctx);
      return res;
    };
    expect((await ask({})).status).toBe(200);
    expect((await ask({ "User-Agent": BUILD_AGENT })).status).toBe(200);
    await flushLoad(db);
    const r = await rows();
    expect(r.other.requests).toBe(1);
    expect(r.build.requests).toBe(1);
    expect(r.user).toBeUndefined();
  });

  it("the snapshot gives the range's rows and the limits", async () => {
    await db.prepare(
      "INSERT INTO load_daily (day, who, requests, rows_read, rows_written, flushes) VALUES ('2020-01-01', 'cron', 1, 2, 3, 1)",
    ).run();
    countInvocation("cron");
    await flushLoad(db);
    const snap = await loadSnapshot(db, 30);
    expect(snap.limits).toEqual({ requests: 100_000, rowsRead: 5_000_000, rowsWritten: 100_000 });
    expect(snap.rows).toHaveLength(1);
    expect(snap.rows[0]).toMatchObject({ who: "cron", requests: 1 });
  });

  it("records the day's size once, with the two big columns measured, and the snapshot carries it", async () => {
    const today = new Date().toISOString().slice(0, 10);
    await recordDbSize(env, today, 1_000_000);
    await recordDbSize(env, today, 2_000_000);
    await db.prepare("INSERT INTO db_size_daily (day, total_bytes) VALUES ('2020-01-01', 5)").run();
    const snap = await loadSnapshot(db, 30);
    expect(snap.size.limitBytes).toBe(500_000_000);
    expect(snap.size.rows).toEqual([{ day: today, totalBytes: 2_000_000, rawBytes: 0, docBytes: 0, rawDbBytes: expect.any(Number) }]);
    await recordDbSize(env, "2020-01-02", 0);
    expect((await db.prepare("SELECT COUNT(*) n FROM db_size_daily").first<{ n: number }>())?.n).toBe(2);
  });
});
