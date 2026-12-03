import { beforeEach, describe, expect, it, vi } from "vitest";
import { runCheck } from "../src/check/runCheck.ts";
import type { WatcherConfig } from "../src/types/config.ts";
import type { Env } from "../src/env.ts";
import { env, resetDb } from "./helpers.ts";

const W: WatcherConfig = {
  id: "test-watch",
  name: "Test Watch",
  url: "https://test-watch.example/",
  type: "dedicated",
  active: true,
  needs_render: false,
  team_color: "#000",
  ignore: [".views"],
  extract: {
    port_status: { selector: "#status", map: { "^no": "no", "^yes": "yes" } },
    port_leader: { selector: "#leader" },
    leader_completion_pct: { selector: "#pct", parse: "number" },
  },
};

const page = (o: { status?: string; leader?: string; pct?: string; clock?: string; views?: string; body?: string } = {}) =>
  `<html><body><h1>Does GTA VI run on PC?</h1><p id="status">${o.status ?? "NO"}</p><p>Leader: <b id="leader">${o.leader ?? "XCL"}</b> <span id="pct">${o.pct ?? "41%"}</span></p>
   <p class="clock">Last checked ${o.clock ?? "2 min ago"} · ${o.clock ? "12:00:01" : "12:00:00"}</p><p class="views">${o.views ?? "1,204 watching"}</p><p>${o.body ?? "Nothing to report."}</p></body></html>`;

const html = (s: string, status = 200) => async () => new Response(s, { status, headers: { "content-type": "text/html" } });

let clock = Date.parse("2026-12-02T10:07:00Z");
const deps = (fetcher: typeof fetch, extra: object = {}) => ({
  fetcher,
  renderer: null,
  now: () => new Date((clock += 3_600_000)),
  ...extra,
});

async function rows(id = W.id) {
  return (await env.DB.prepare("SELECT * FROM checks WHERE watcher_id = ? ORDER BY id").bind(id).all()).results as Record<string, unknown>[];
}
async function events(id = W.id) {
  return (await env.DB.prepare("SELECT kind, text FROM events WHERE watcher_id = ? ORDER BY id").bind(id).all()).results as {
    kind: string;
    text: string;
  }[];
}

beforeEach(async () => {
  await resetDb();
  await env.KV.put(`robots:${W.id}`, "1");
});

describe("runCheck", () => {
  it("a ticking clock or view counter is not a real change", async () => {
    await runCheck(env, W, deps(html(page()) as typeof fetch));
    const second = await runCheck(env, W, deps(html(page({ clock: "5 hours ago", views: "9,999 watching" })) as typeof fetch));
    expect(second.ok).toBe(true);
    expect(second.real_change).toBe(false);
    const r = await rows();
    expect(r).toHaveLength(2);
    expect(r[0].content_hash).toBe(r[1].content_hash);
    expect(await events()).toEqual([]);
  });

  it("new text is a real change; a % move is announced", async () => {
    await runCheck(env, W, deps(html(page()) as typeof fetch));
    const a = await runCheck(env, W, deps(html(page({ body: "XCL boots to the menu." })) as typeof fetch));
    expect(a.real_change).toBe(true);
    const b = await runCheck(env, W, deps(html(page({ body: "XCL boots to the menu.", pct: "38%" })) as typeof fetch));
    expect(b.real_change).toBe(true);
    const kinds = (await events()).map((e) => e.kind);
    expect(kinds).toEqual(["real_change", "real_change", "pct_regression"]);
    const ex = await env.DB.prepare(
      "SELECT port_status, port_leader, leader_completion_pct, leader_completion_raw, extraction_method FROM extractions ORDER BY check_id DESC",
    ).first();
    expect(ex).toEqual({ port_status: "no", port_leader: "XCL", leader_completion_pct: 38, leader_completion_raw: "38%", extraction_method: "selector" });
  });

  it("records failures as rows and announces going down and coming back", async () => {
    await runCheck(env, W, deps(html(page()) as typeof fetch));
    const down = await runCheck(env, W, deps((async () => {
      throw new TypeError("DNS lookup failed");
    }) as typeof fetch));
    expect(down).toMatchObject({ ok: false, error_class: "dns" });
    const http = await runCheck(env, W, deps(html("oops", 503) as typeof fetch));
    expect(http).toMatchObject({ ok: false, error_class: "http" });
    await runCheck(env, W, deps(html(page()) as typeof fetch));
    expect((await rows()).map((r) => r.ok)).toEqual([1, 0, 0, 1]);
    expect((await events()).map((e) => e.kind)).toEqual(["went_down", "back_up"]);
    expect((await events())[0].text).toContain("(DNS)");
  });

  it("detects a parked domain", async () => {
    await runCheck(env, W, deps(html(page()) as typeof fetch));
    const p = await runCheck(env, W, deps(html("<html><body><h1>test-watch.example</h1><p>This domain may be for sale. Buy this domain today!</p></body></html>") as typeof fetch));
    expect(p).toMatchObject({ ok: false, error_class: "parked" });
    expect((await events()).map((e) => e.kind)).toEqual(["parked"]);
  });

  it("never fetches a site whose robots.txt disallows us", async () => {
    await env.KV.put(`robots:${W.id}`, "0");
    const fetcher = vi.fn(html(page()));
    const r = await runCheck(env, W, deps(fetcher as unknown as typeof fetch));
    expect(fetcher).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: false, error_class: "robots" });
    await runCheck(env, W, deps(fetcher as unknown as typeof fetch));
    expect((await events()).map((e) => e.kind)).toEqual(["opted_out"]);
  });

  it("switches to the AI extractor after 3 checks with missing required fields, and back", async () => {
    const aiEnv = { ...env, AI_FALLBACK: "auto" } as Env;
    const ai = vi.fn(async () => ({
      port_status: "no" as const, port_leader: "XCL", port_leader_raw: "XCL", leader_completion_pct: 44, leader_completion_raw: null, contenders: null,
      day_counter: null, claimed_start_date: null, claimed_last_updated_at: null, predicted_dates: null,
      citations_count: null, top_source: null, claimed_visitors: null,
    }));
    const broken = html("<html><body><h1>New look!</h1><div class='verdict'>NO</div><div>XCL at 44%</div></body></html>") as typeof fetch;
    const methods: string[] = [];
    for (let i = 0; i < 4; i++) methods.push((await runCheck(aiEnv, W, deps(broken, { ai }))).extraction_method);
    expect(methods).toEqual(["selector", "selector", "ai", "ai"]);
    expect(ai).toHaveBeenCalledTimes(2);
    expect((await events()).map((e) => e.kind)).toContain("roster_change");
    const fixed = await runCheck(aiEnv, W, deps(html(page()) as typeof fetch, { ai }));
    expect(fixed.extraction_method).toBe("selector");
  });

  it("leaves the AI extractor off by default", async () => {
    const ai = vi.fn();
    const broken = html("<html><body><h1>New look!</h1></body></html>") as typeof fetch;
    for (let i = 0; i < 4; i++) await runCheck(env, W, deps(broken, { ai }));
    expect(ai).not.toHaveBeenCalled();
  });
});
