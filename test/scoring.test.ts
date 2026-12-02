import { describe, expect, it } from "vitest";
import { freshnessGrade, rank, score, type ScoreInput } from "../src/build/scoring.ts";

const base: ScoreInput = {
  uptime_pct: 100,
  freshness_grade: "A",
  missed_predictions: 0,
  family_role: "solo",
  real_changes_30d: 5,
  stale_claim: false,
  page_weight_mb: 1,
  ads_count: 0,
  affiliate_links: 0,
};

describe("scoring", () => {
  it("a perfect watcher scores 100", () => {
    expect(score(base)).toEqual({
      points: 100,
      breakdown: { uptime: 30, freshness: 25, prediction_accuracy: 15, originality: 15, activity: 15, stale_claim: 0, page_weight: 0, monetization: 0 },
    });
  });

  it("uptime is pro rata", () => {
    expect(score({ ...base, uptime_pct: 50 }).breakdown.uptime).toBe(15);
    expect(score({ ...base, uptime_pct: null }).breakdown.uptime).toBe(0);
  });

  it("freshness grades: A ≤ 1 day, B ≤ 7, C ≤ 30, D ≤ 90, F beyond", () => {
    expect([0.5, 1, 3, 7, 20, 30, 60, 90, 91].map(freshnessGrade)).toEqual(["A", "A", "B", "B", "C", "C", "D", "D", "F"]);
    expect(freshnessGrade(null)).toBeNull();
    expect(["A", "B", "C", "D", "F"].map((g) => score({ ...base, freshness_grade: g as "A" }).breakdown.freshness)).toEqual([25, 20, 12, 5, 0]);
    expect(score({ ...base, freshness_grade: null }).breakdown.freshness).toBe(0);
  });

  it("prediction accuracy: −5 per miss, floor 0; never guessing keeps all 15", () => {
    expect([0, 1, 2, 3, 4].map((m) => score({ ...base, missed_predictions: m }).breakdown.prediction_accuracy)).toEqual([15, 10, 5, 0, 0]);
  });

  it("originality: solo 15, founder 7, copy 3; unknown counts as solo", () => {
    expect(score({ ...base, family_role: "founder" }).breakdown.originality).toBe(7);
    expect(score({ ...base, family_role: "copy" }).breakdown.originality).toBe(3);
    expect(score({ ...base, family_role: null }).breakdown.originality).toBe(15);
  });

  it("activity: 3 per real change in 30 days, max 15", () => {
    expect([0, 1, 4, 5, 50].map((n) => score({ ...base, real_changes_30d: n }).breakdown.activity)).toEqual([0, 3, 12, 15, 15]);
  });

  it("stale claim costs 10", () => {
    expect(score({ ...base, stale_claim: true }).breakdown.stale_claim).toBe(-10);
  });

  it("page weight: −1 per MB over 2, capped at −10, null is no penalty", () => {
    expect([2, 2.5, 4.7, 12, 40].map((mb) => score({ ...base, page_weight_mb: mb }).breakdown.page_weight)).toEqual([0, -0.5, -2.7, -10, -10]);
    expect(score({ ...base, page_weight_mb: null }).breakdown.page_weight).toBe(0);
  });

  it("monetization: −2 per ad network, −1 per affiliate link, capped at −10", () => {
    expect(score({ ...base, ads_count: 2, affiliate_links: 1 }).breakdown.monetization).toBe(-5);
    expect(score({ ...base, ads_count: 4, affiliate_links: 9 }).breakdown.monetization).toBe(-10);
  });

  it("the total can go negative", () => {
    const s = score({
      uptime_pct: 0,
      freshness_grade: "F",
      missed_predictions: 9,
      family_role: "copy",
      real_changes_30d: 0,
      stale_claim: true,
      page_weight_mb: 30,
      ads_count: 6,
      affiliate_links: 3,
    });
    expect(s.points).toBe(-27);
  });

  it("ranks by points, then uptime, then NO streak", () => {
    const r = rank([
      { id: "a", points: 50, uptime_pct: 90, no_streak_days: 10 },
      { id: "b", points: 70, uptime_pct: 80, no_streak_days: 1 },
      { id: "c", points: 50, uptime_pct: 99, no_streak_days: 1 },
      { id: "d", points: 50, uptime_pct: 90, no_streak_days: 40 },
      { id: "e", points: 50, uptime_pct: 90, no_streak_days: 40 },
    ]);
    expect(r.map((x) => [x.id, x.rank])).toEqual([
      ["b", 1],
      ["c", 2],
      ["d", 3],
      ["e", 3],
      ["a", 5],
    ]);
  });
});
