import { describe, expect, it } from "vitest";
import { blurb, type BlurbInput } from "../src/build/blurb.ts";
import { cadence, consensus, consensusHistory, leaders, overclaim } from "../src/build/standings.ts";
import type { WatcherHistoryDay } from "../src/types/standings.ts";

const NOW = new Date("2026-12-02T12:00:00Z");
const day = (date: string, completion_pct: number | null, form: WatcherHistoryDay["form"] = "stale"): WatcherHistoryDay => ({
  date, uptime_pct: 100, completion_pct, median_response_ms: 100, form,
});

describe("consensusHistory", () => {
  it("averages each day over the watchers that filed, skipping days a watcher was down", () => {
    const h = consensusHistory(
      [
        { history: [day("2026-11-30", 40), day("2026-12-01", 50), day("2026-12-02", 60)] },
        { history: [day("2026-12-01", 70, "down"), day("2026-12-02", 80)] },
        { history: [day("2026-12-02", null)] },
      ],
      NOW,
    );
    expect(h).toHaveLength(90);
    expect(h.slice(-3)).toEqual([40, 50, 70]);
    expect(h[0]).toBeNull();
  });
});

const base: BlurbInput = {
  id: "x", name: "X", url: "https://example.net/", type: "dedicated", team_color: "#000000", status: "up", activity_label: "active",
  rank: 5, rank_change: 0, points: 50, points_breakdown: {}, form: [], uptime_pct: 99, median_response_ms: 100, tls_ok: true,
  last_real_change_at: null, claimed_last_updated_at: null, days_since_real_change: 2, freshness_grade: "B", stale_claim: false,
  no_streak_days: 10, longest_no_streak: 10, day_counter: null, claimed_start_date: null, start_date_delta_days: null,
  port_status: "no", port_leader: null, port_leader_raw: null, leader_completion_pct: null, leader_completion_raw: null,
  completion_scale: null, leader_status: null, claimed_refresh_minutes: null, real_change_interval_minutes: null, predicted_dates: [], missed_predictions: 0,
  citations_count: null, top_source: null, claimed_visitors: null, page_weight_mb: 1, request_count: null, js_kb: null, frameworks: [],
  ads_count: null, donation_links: null, affiliate_links: null, domain_age_days: null, registrar: null, tld: null, host: null,
  cert_issuer: null, template_family: "solo", github: null, extraction_method: "selector", history: [],
};
const ctx = { now: NOW, total: 5, families: [], maxWeight: 4, minWeight: 0.1 };

describe("blurb", () => {
  it("leads with the most notable fact", () => {
    expect(blurb({ ...base, status: "parked" }, ctx)).toMatch(/^Parked/);
    expect(blurb({ ...base, status: "opted_out" }, ctx)).toMatch(/robots\.txt/);
    expect(
      blurb({ ...base, status: "down", tls_ok: false, history: [day("2026-11-30", null), day("2026-12-01", null, "down"), day("2026-12-02", null, "down")] }, ctx),
    ).toBe("Down for 2 days and counting. Certificate also failing. The day counter is presumed to be still counting, somewhere.");
    expect(
      blurb({ ...base, stale_claim: true, days_since_real_change: 40, claimed_last_updated_at: "2026-12-02T11:53:00Z" }, ctx),
    ).toMatch(/^Claims an update 7 min ago\. The page has not really changed in 40 days\./);
    expect(blurb({ ...base, rank: 1 }, ctx)).toMatch(/^Top of the table\. Has said NO for 10 days/);
    expect(blurb({ ...base, predicted_dates: ["2026-01-01", "2026-06-01", "2027-01-01"], missed_predictions: 2 }, ctx)).toBe(
      "Two predictions, two misses, another pending. The league admires the stamina.",
    );
    expect(blurb({ ...base, page_weight_mb: 4 }, ctx)).toMatch(/heaviest NO in the league at 4\.0 MB/);
    expect(blurb(base, ctx)).toBe("Quietly consistent. Says NO on schedule and keeps its own counsel.");
  });

  it("notes a leader the watcher itself marks as DMCA'd, and an advertised refresh that never happens", () => {
    expect(blurb({ ...base, port_leader: "VIctory", leader_status: "dmca" }, ctx)).toMatch(/^Still names VIctory as the leader, a project its own page marks as DMCA'd/);
    expect(blurb({ ...base, port_leader: "VIctory", leader_status: "removed" }, ctx)).toMatch(/lists as removed/);
    expect(blurb({ ...base, port_leader: "VIctory", leader_status: "active" }, ctx)).toBe(blurb(base, ctx));
    expect(blurb({ ...base, claimed_refresh_minutes: 3, real_change_interval_minutes: 2880 }, ctx)).toBe(
      "Advertises a refresh every 3 min. The content actually changes about every 2 days. The refresh is, technically, happening.",
    );
  });
});

type LW = Parameters<typeof consensus>[0][number];
const lw = (over: Partial<LW>): LW => ({ ...base, rank: 1, rank_change: 0, ...over }) as LW;

describe("consensus counts", () => {
  it("counts leaders marked gone and watchers that decline to give a figure, among sites that are up", () => {
    const L = consensus(
      [
        lw({ id: "a", port_leader: "VIctory", leader_status: "dmca", leader_completion_pct: 70, completion_scale: "pct" }),
        lw({ id: "b", port_leader: "CGBJ", leader_status: "removed", leader_completion_pct: 50, completion_scale: "steps" }),
        lw({ id: "c", port_leader: "CGBJ", leader_status: "active", leader_completion_pct: 30, completion_scale: "pct" }),
        lw({ id: "d", port_leader: "XCL", completion_scale: "none" }),
        lw({ id: "e", status: "down", port_leader: "VIctory", leader_status: "dmca", completion_scale: "none" }),
      ],
      NOW,
    );
    expect(L.naming_count).toBe(4);
    expect(L.leader_gone_count).toBe(2);
    expect(L.declined_count).toBe(1);
    expect(L.reporting_count).toBe(3);
    expect(L.consensus_pct).toBe(50);
  });
});

describe("refresh overclaim", () => {
  it("ranks the advertised cadence against the observed one", () => {
    expect(overclaim({ status: "up", claimed_refresh_minutes: 3, real_change_interval_minutes: 2880 })).toBe(960);
    expect(overclaim({ status: "up", claimed_refresh_minutes: 60, real_change_interval_minutes: 90 })).toBeNull(); // close enough
    expect(overclaim({ status: "up", claimed_refresh_minutes: 3, real_change_interval_minutes: null })).toBeNull();
    expect(overclaim({ status: "down", claimed_refresh_minutes: 3, real_change_interval_minutes: 2880 })).toBeNull();
    expect([cadence(3), cadence(180), cadence(2880)]).toEqual(["3 min", "3 hours", "2 days"]);

    const tiles = leaders(
      [
        lw({ id: "a", claimed_refresh_minutes: 3, real_change_interval_minutes: 2880 }),
        lw({ id: "b", claimed_refresh_minutes: 180, real_change_interval_minutes: 1440 }),
      ],
      [],
      NOW,
    );
    const t = tiles.find((x) => x.key === "refresh_overclaim")!;
    expect(t).toMatchObject({ watcher_id: "a", value: 960, value_text: "960×", unit: "slower than advertised" });
    expect(t.note).toBe("Claims a refresh every 3 min. Content really changes about every 2 days.");
  });
});
