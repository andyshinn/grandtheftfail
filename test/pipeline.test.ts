import { createExecutionContext, createScheduledController, waitOnExecutionContext } from "cloudflare:test";
import { beforeEach, describe, expect, it, vi } from "vitest";
import worker, { enqueueChecks } from "../src/index.ts";
import { runCheck } from "../src/check/runCheck.ts";
import { runProfile } from "../src/daily/runProfile.ts";
import { rollupDay } from "../src/daily/rollup.ts";
import { buildStandings, publishStandings, STANDINGS_KEY } from "../src/build/standings.ts";
import { SEED_WATCHERS, activeWatchers } from "../config/watchers.ts";
import type { Renderer } from "../src/check/render.ts";
import type { Standings } from "../src/types/standings.ts";
import { env, resetDb } from "./helpers.ts";
import gpt from "./fixtures/gta6pcporttracker.html?raw";
import vuyp from "./fixtures/vuyp-race.html?raw";
import pwxRendered from "./fixtures/portwatch-vi-xyz.rendered.html?raw";
import pwxStatic from "./fixtures/portwatch-vi-xyz.static.html?raw";
import pwb from "./fixtures/portwatchvi-blog.html?raw";
import pwo from "./fixtures/portwatch-online.html?raw";

const STATIC: Record<string, string> = {
  gta6pcporttracker: gpt,
  "vuyp-race": vuyp,
  "portwatch-vi-xyz": pwxStatic,
  "portwatchvi-blog": pwb,
  "portwatch-online": pwo,
};
const RENDERED: Record<string, string> = { ...STATIC, "portwatch-vi-xyz": pwxRendered };
const SEEDS = SEED_WATCHERS.filter((w) => w.active);
const byUrl = (url: string) => SEEDS.find((w) => w.url === url)!;

const fetcher = (overrides: Record<string, string> = {}) =>
  (async (input: RequestInfo | URL) => {
    const w = byUrl(String(input));
    return new Response(overrides[w.id] ?? STATIC[w.id], { headers: { "content-type": "text/html", server: "cloudflare", "cf-ray": "x" } });
  }) as typeof fetch;

const renderer: Renderer = {
  async render(url) {
    const w = byUrl(url);
    const heavy = w.id === "portwatch-vi-xyz";
    return {
      html: RENDERED[w.id],
      final_url: url,
      status: 200,
      headers: (w.type === "github" ? { server: "GitHub.com", "x-github-request-id": "1" } : { server: "cloudflare", "cf-ray": "1" }) as Record<string, string>,
      requests: [
        { url, type: "Document", bytes: 40_000 },
        { url: url + "app.js", type: "Script", bytes: heavy ? 2_600_000 : 60_000 },
      ],
      computed: { fonts: [], colors: [] },
    };
  },
};

const lookups = {
  robots: async () => true,
  rdap: async () => ({ domain_created_at: "2026-11-20T00:00:00.000Z", registrar: "Porkbun LLC" }),
  cert: async () => "Let's Encrypt",
  github: async () => ({ stars: 390, forks: 12, pushed_at: "2026-11-28T00:20:00Z", created_at: "2026-11-21T00:00:00Z", commits_30d: 140 }),
};

async function hourlyChecks(at: string, overrides: Record<string, string> = {}) {
  for (const w of SEEDS) {
    await env.KV.put(`robots:${w.id}`, "1");
    await runCheck(env, w, { fetcher: fetcher(overrides), renderer, now: () => new Date(at) });
  }
}

beforeEach(resetDb);

describe("hourly pipeline over the seed sites", () => {
  it("writes a plausible check and extraction row for every seed watcher", async () => {
    await hourlyChecks("2026-12-02T22:07:00Z");
    const checks = (await env.DB.prepare("SELECT watcher_id, ok, http_status, rendered, content_hash FROM checks ORDER BY watcher_id").all()).results;
    expect(checks).toHaveLength(SEEDS.length);
    for (const c of checks) {
      expect(c.ok).toBe(1);
      expect(c.http_status).toBe(200);
      expect(c.content_hash).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(checks.find((c) => c.watcher_id === "portwatch-vi-xyz")!.rendered).toBe(1);
    const ex = (await env.DB.prepare("SELECT watcher_id, port_status, port_leader, leader_completion_pct FROM extractions ORDER BY watcher_id").all()).results;
    expect(ex).toEqual([
      { watcher_id: "gta6pcporttracker", port_status: "no", port_leader: null, leader_completion_pct: null },
      { watcher_id: "portwatch-online", port_status: "no", port_leader: "VIctory-NVIDIA", leader_completion_pct: 90 },
      { watcher_id: "portwatch-vi-xyz", port_status: "unknown", port_leader: "VIctory-xmem", leader_completion_pct: 77 },
      { watcher_id: "portwatchvi-blog", port_status: "no", port_leader: "Kelvaroq", leader_completion_pct: 68.8 },
      { watcher_id: "vuyp-race", port_status: "yes", port_leader: "Vice-Tay", leader_completion_pct: 100 },
    ]);
  });

  it("the cron producer enqueues one staggered check per active watcher", async () => {
    // Stub the queue so the consumer does not really fetch the sites.
    const send = vi.spyOn(env.CHECKS, "sendBatch").mockResolvedValue(undefined as never);
    const ctx = createExecutionContext();
    await worker.scheduled(createScheduledController({ cron: "7 * * * *", scheduledTime: Date.parse("2026-12-02T22:07:00Z") }), env, ctx);
    await waitOnExecutionContext(ctx);
    expect(send).toHaveBeenCalledTimes(1);
    const msgs = send.mock.calls[0][0] as { body: { kind: string; watcher_id: string }; delaySeconds: number }[];
    const active = activeWatchers();
    expect(msgs.map((m) => m.body.watcher_id).sort()).toEqual(active.map((w) => w.id).sort());
    expect(new Set(msgs.map((m) => m.delaySeconds)).size).toBe(active.length);
    expect(await enqueueChecks(env, new Date())).toBe(active.length);
  });
});

describe("standings", () => {
  async function seedHistory() {
    // Ten days of observation with the same content, so "Last synced just now" is a stale claim.
    for (let d = 22; d <= 30; d++) {
      const date = `2026-11-${d}`;
      for (const hh of ["06", "18"]) await hourlyChecks(`${date}T${hh}:07:00Z`);
      for (const w of SEEDS) await runProfile(env, w, date, { renderer, lookups, now: () => new Date(`${date}T04:30:00Z`) });
      await rollupDay(env, SEEDS, date);
    }
    // Then portwatch.online actually changes something.
    await hourlyChecks("2026-12-01T06:07:00Z");
    await rollupDay(env, SEEDS, "2026-12-01");
    await hourlyChecks("2026-12-02T06:07:00Z", { "portwatch-online": pwo.replace("VIctory-NVIDIA 90%", "VIctory-NVIDIA 92%") });
    await hourlyChecks("2026-12-02T22:07:00Z", { "portwatch-online": pwo.replace("VIctory-NVIDIA 90%", "VIctory-NVIDIA 92%") });
  }

  it("builds the public JSON: consensus, ranks, stale claims, census, leaders, ticker", async () => {
    await seedHistory();
    const now = new Date("2026-12-02T22:37:00Z");
    const s = await buildStandings(env, SEEDS, now);

    // Consensus: mean of the four watchers that report a % (100, 77, 68.8, 92); the .net tracker has none.
    expect(s.league.reporting_count).toBe(4);
    expect(s.league.consensus_pct).toBeCloseTo((100 + 77 + 68.8 + 92) / 4, 1);
    expect(s.league.pct_min).toBe(68.8);
    expect(s.league.pct_max).toBe(100);
    expect(s.league.leader_agreement_count).toBe(1);

    expect(s.watchers.map((w) => w.rank)).toEqual([...s.watchers.map((w) => w.rank)].sort((a, b) => a - b));
    const blog = s.watchers.find((w) => w.id === "portwatchvi-blog")!;
    expect(blog.claimed_last_updated_at).toBe("2026-12-02T22:30:43.743Z");
    expect(blog.stale_claim).toBe(true);
    expect(blog.points_breakdown.stale_claim).toBe(-10);
    expect(blog.ads_count).toBe(1);
    expect(blog.affiliate_links).toBe(0); // its "Sponsored offer" link is counted as an ad network instead
    expect(blog.freshness_grade).toBe("C");

    const online = s.watchers.find((w) => w.id === "portwatch-online")!;
    expect(online.stale_claim).toBe(false);
    expect(online.freshness_grade).toBe("A");
    expect(online.last_real_change_at).toBe("2026-12-02T06:07:00.000Z");
    expect(online.leader_completion_pct).toBe(92);

    const vuypW = s.watchers.find((w) => w.id === "vuyp-race")!;
    expect(vuypW.registrar).toBe("GitHub (Microsoft)");
    expect(vuypW.host).toBe("GitHub Pages");
    expect(vuypW.github).toEqual({ stars: 390, forks: 12, pushed_at: "2026-11-28T00:20:00Z", commits_30d: 140 });
    expect(vuypW.port_status).toBe("yes");
    expect(vuypW.no_streak_days).toBe(0);

    const gptW = s.watchers.find((w) => w.id === "gta6pcporttracker")!;
    expect(gptW.no_streak_days).toBe(11);
    expect(gptW.form).toEqual(["stale", "stale", "stale", "stale", "stale"]);
    expect(gptW.history.length).toBe(11);
    expect(gptW.uptime_pct).toBe(100);

    const pwx = s.watchers.find((w) => w.id === "portwatch-vi-xyz")!;
    expect(pwx.page_weight_mb).toBeCloseTo(2.64, 2);
    expect(pwx.points_breakdown.page_weight).toBeCloseTo(-0.6, 1);

    expect(s.census.total).toBe(5);
    expect(s.census.by_tld[".xyz"]).toBe(1);
    expect(s.census.by_host["GitHub Pages"]).toBe(1);
    expect(s.leaders.find((l) => l.key === "heaviest_no")).toMatchObject({ watcher_id: "portwatch-vi-xyz", value_text: "2.6", unit: "MB per NO" });
    expect(s.leaders.find((l) => l.key === "longest_no_streak")!.value).toBe(11);
    expect(s.leaders.find((l) => l.key === "most_stale_claiming_fresh")!.watcher_id).toBe("portwatchvi-blog");

    const kinds = s.ticker.map((t) => t.kind);
    expect(kinds).toContain("stale_claim");
    expect(kinds).toContain("pct_change");
    expect(kinds).toContain("real_change");
    expect(s.ticker.find((t) => t.kind === "pct_change")!.text).toBe("portwatch.online moves the PC port from 90% to 92%.");

    // Fields added for the design: commentary, consensus history, leader units and notes, the rulebook.
    expect(vuypW.blurb).toMatch(/^Currently reports YES/);
    for (const w of s.watchers) expect(w.blurb.length).toBeGreaterThan(20);
    expect(s.league.consensus_history).toHaveLength(90);
    expect(s.league.consensus_history.at(-1)).toBe(s.league.consensus_pct);
    for (const l of s.leaders) expect(l.note.length).toBeGreaterThan(0);
    expect(s.scoring.freshness.map((g) => g.grade)).toEqual(["A", "B", "C", "D", "F"]);
    expect(s.scoring.penalties.find((p) => p.key === "stale_claim")!.amount).toBe("−10");

    expect(JSON.stringify(s).length).toBeLessThan(500_000);
  });

  it("drops a removed watcher at the next build", async () => {
    await hourlyChecks("2026-12-02T22:07:00Z");
    const roster = SEEDS.filter((w) => w.id !== "portwatch-online");
    const s = await buildStandings(env, roster, new Date("2026-12-02T22:37:00Z"));
    expect(s.watchers.map((w) => w.id)).not.toContain("portwatch-online");
    expect(s.census.total).toBe(4);
  });

  it("shows a robots.txt opt-out as opted_out", async () => {
    await hourlyChecks("2026-12-02T21:07:00Z");
    await env.KV.put("robots:portwatch-online", "0");
    await runCheck(env, SEEDS.find((w) => w.id === "portwatch-online")!, { fetcher: fetcher(), renderer, now: () => new Date("2026-12-02T22:07:00Z") });
    const s = await buildStandings(env, SEEDS, new Date("2026-12-02T22:37:00Z"));
    const w = s.watchers.find((x) => x.id === "portwatch-online")!;
    expect(w.status).toBe("opted_out");
    expect(w.activity_label).toBe("opted_out");
    expect(s.census.opted_out).toBe(1);
    expect(s.ticker[0].text).toBe("portwatch.online declines to be watched. Respect.");
  });

  it("serves /api/standings.json from KV with caching", async () => {
    let res = await worker.fetch(new Request("https://grandtheft.fail/api/standings.json"), env);
    expect(res.status).toBe(503);
    await hourlyChecks("2026-12-02T22:07:00Z");
    await publishStandings(env, SEEDS, new Date("2026-12-02T22:37:00Z"));
    res = await worker.fetch(new Request("https://grandtheft.fail/api/standings.json"), env);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
    const body = (await res.json()) as Standings;
    expect(body.watchers).toHaveLength(5);
    expect(await env.KV.get(STANDINGS_KEY)).not.toBeNull();
  });
});
