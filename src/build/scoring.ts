import { SCORING } from "../../config/scoring.ts";
import type { FreshnessGrade } from "../types/standings.ts";
import type { FamilyRole } from "../daily/fingerprint.ts";

export function freshnessGrade(days: number | null): FreshnessGrade | null {
  if (days == null) return null;
  for (const [grade, max] of SCORING.freshness_grades) if (days <= max) return grade as FreshnessGrade;
  return "F";
}

export interface ScoreInput {
  uptime_pct: number | null;
  freshness_grade: FreshnessGrade | null;
  missed_predictions: number;
  family_role: FamilyRole | null; // null = no fingerprint yet: not applicable, scored as solo
  real_changes_30d: number;
  stale_claim: boolean;
  page_weight_mb: number | null;
  ads_count: number | null;
  affiliate_links: number | null;
}

export interface Score {
  points: number;
  breakdown: Record<string, number>;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Composite points. Null inputs are "not applicable": no award lost, no penalty taken, unless noted. */
export function score(i: ScoreInput): Score {
  const P = SCORING.penalties;
  const b: Record<string, number> = {
    uptime: r1(((i.uptime_pct ?? 0) / 100) * SCORING.weights.uptime),
    freshness: i.freshness_grade ? SCORING.freshness_points[i.freshness_grade] : 0,
    prediction_accuracy: Math.max(0, SCORING.weights.prediction_accuracy - SCORING.prediction.per_miss * i.missed_predictions),
    originality: SCORING.originality[i.family_role ?? "solo"],
    activity: Math.min(SCORING.weights.activity, SCORING.activity.per_change * i.real_changes_30d),
    stale_claim: i.stale_claim ? P.stale_claim : 0,
    // −1 per MB over 2 MB (pro rata), capped.
    page_weight:
      i.page_weight_mb == null ? 0 : r1(Math.max(P.weight_cap, P.weight_per_mb * Math.max(0, i.page_weight_mb - P.weight_free_mb))),
    monetization: Math.max(P.monetization_cap, (i.ads_count ?? 0) * P.per_ad_network + (i.affiliate_links ?? 0) * P.per_affiliate_link),
  };
  for (const k of Object.keys(b)) if (Object.is(b[k], -0)) b[k] = 0;
  const points = r1(Object.values(b).reduce((a, x) => a + x, 0));
  return { points, breakdown: b };
}

export interface Rankable {
  id: string;
  points: number;
  uptime_pct: number | null;
  no_streak_days: number | null;
}

/** Points desc, then uptime, then NO streak. Equal on all three share a rank. */
export function rank<T extends Rankable>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort(
    (a, b) =>
      b.points - a.points ||
      (b.uptime_pct ?? -1) - (a.uptime_pct ?? -1) ||
      (b.no_streak_days ?? -1) - (a.no_streak_days ?? -1) ||
      a.id.localeCompare(b.id),
  );
  let prev: T | null = null;
  let prevRank = 0;
  return sorted.map((row, i) => {
    const tied = prev && prev.points === row.points && prev.uptime_pct === row.uptime_pct && prev.no_streak_days === row.no_streak_days;
    const r = tied ? prevRank : i + 1;
    prev = row;
    prevRank = r;
    return { ...row, rank: r };
  });
}
