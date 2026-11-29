// WALKS_OFF parks the cron's catalog walks for a day the limits are tight.
import { beforeEach, describe, expect, it } from "vitest";
import { kvGet } from "../src/budget";
import { runFastScheduled, runScheduled, walksOff } from "../src/cron";
import { db, env, wipe } from "./helpers";

beforeEach(wipe);

/** Every key the cron has written to kv: a walk leaves its cursor or a "done" there. */
const kvKeys = async () =>
  (await db.prepare("SELECT key FROM kv ORDER BY key").all<{ key: string }>()).results.map((r) => r.key);

describe("the cron with WALKS_OFF", () => {
  it("is off unless the value is exactly 1", () => {
    expect(walksOff({})).toBe(false);
    expect(walksOff({ WALKS_OFF: "0" })).toBe(false);
    expect(walksOff({ WALKS_OFF: "true" })).toBe(false);
    expect(walksOff({ WALKS_OFF: "1" })).toBe(true);
  });

  it("the every-minute trigger does nothing at all", async () => {
    const off = { ...env, WALKS_OFF: "1" } as typeof env;
    await runFastScheduled(off, Date.UTC(2026, 10, 29, 9, 1));
    expect(await kvKeys()).toEqual([]);
  });

  it("the ten-minute trigger still runs housekeeping and leaves every walk's cursor alone", async () => {
    const off = { ...env, WALKS_OFF: "1" } as typeof env;
    await runScheduled(off);
    const withSwitch = await kvKeys();
    expect(await kvGet(db, "housekeeping_day")).not.toBeNull();
    await runScheduled(env);
    // Without the switch the walks run and park themselves, which writes more keys.
    expect((await kvKeys()).length).toBeGreaterThan(withSwitch.length);
  });
});
