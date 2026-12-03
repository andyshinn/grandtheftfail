import { describe, expect, it } from "vitest";
import { blurb, type BlurbInput } from "../src/build/blurb.ts";
import { consensusHistory } from "../src/build/standings.ts";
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
  port_status: "no", port_leader: null, port_leader_raw: null, leader_completion_pct: null, leader_completion_raw: null, predicted_dates: [], missed_predictions: 0,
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
});
