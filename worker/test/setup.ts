import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import type { D1Migration } from "@cloudflare/vitest-pool-workers";

// Every test file starts from the real schema: the same migration files
// `wrangler d1 migrations apply` runs against production.
const bound = env as unknown as { DB: D1Database; RAW: D1Database; TEST_MIGRATIONS: D1Migration[]; TEST_RAW_MIGRATIONS: D1Migration[] };
await applyD1Migrations(bound.DB, bound.TEST_MIGRATIONS);
await applyD1Migrations(bound.RAW, bound.TEST_RAW_MIGRATIONS);

// A budget a test exhausted stays exhausted in the isolate for the UTC day
// (src/budget.ts), and every test file shares one isolate's modules.
import { beforeEach } from "vitest";
import { forgetExhausted } from "../src/budget";
import { forgetPageViews } from "../src/telemetry";
beforeEach(() => { forgetExhausted(); forgetPageViews(); });
