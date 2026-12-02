import { env as rawEnv } from "cloudflare:test";
import type { Env } from "../src/env.ts";

/** The test bindings, typed as the Worker's Env. */
export const env = rawEnv as unknown as Env & { TEST_MIGRATIONS: unknown };

/** Storage is shared between tests in a file, so start each test from empty tables. */
export async function resetDb(): Promise<void> {
  await env.DB.batch(
    ["events", "extractions", "checks", "daily_profile", "daily_rollup"].map((t) => env.DB.prepare(`DELETE FROM ${t}`)),
  );
  const keys = await env.KV.list();
  await Promise.all(keys.keys.map((k) => env.KV.delete(k.name)));
}
