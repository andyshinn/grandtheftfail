// Draft weights. The total can go negative; that is intentional.

export const SCORING = {
  weights: {
    uptime: 30,
    freshness: 25,
    prediction_accuracy: 15,
    originality: 15,
    activity: 15,
  },
  freshness_points: { A: 25, B: 20, C: 12, D: 5, F: 0 } as Record<string, number>,
  /** Upper bound (days) for each freshness grade; anything older is F. */
  freshness_grades: [
    ["A", 1],
    ["B", 7],
    ["C", 30],
    ["D", 90],
  ] as [string, number][],
  prediction: { per_miss: 5 },
  originality: { solo: 15, founder: 7, copy: 3 },
  activity: { per_change: 3, window_days: 30 },
  penalties: {
    stale_claim: -10,
    weight_free_mb: 2,
    weight_per_mb: -1,
    weight_cap: -10,
    per_ad_network: -2,
    per_affiliate_link: -1,
    monetization_cap: -10,
  },
  /** A watcher "claims fresh" if its claimed last update is within this many hours... */
  stale_claim_fresh_hours: 24,
  /** ...while its content really hasn't changed for more than this many days. */
  stale_claim_min_days: 7,
  abandoned_after_days: 30,
};

/** Rulebook for the Rules popover, published in the standings payload so the page never disagrees with the scorer. */
export function rulebook() {
  const P = SCORING.penalties;
  const grades = [...SCORING.freshness_grades, ["F", null] as [string, number | null]];
  return {
    weights: { ...SCORING.weights },
    freshness: grades.map(([grade, max]) => ({ grade, max_days: max, points: SCORING.freshness_points[grade] })),
    penalties: [
      { key: "stale_claim", label: `Claiming an update in the last ${SCORING.stale_claim_fresh_hours} h while unchanged for over ${SCORING.stale_claim_min_days} days`, amount: `${P.stale_claim}` },
      { key: "page_weight", label: `Each MB over ${P.weight_free_mb} MB per NO`, amount: `${P.weight_per_mb} each, max ${P.weight_cap}` },
      { key: "ad_network", label: "Each ad network on the page", amount: `${P.per_ad_network} each` },
      { key: "affiliate_link", label: "Each affiliate link (donation links are free)", amount: `${P.per_affiliate_link} each` },
      { key: "monetization_cap", label: "Ads and affiliate links combined", amount: `max ${P.monetization_cap}` },
      { key: "missed_prediction", label: "Missed prediction, taken from the accuracy points", amount: `−${SCORING.prediction.per_miss} each` },
    ].map((p) => ({ ...p, amount: p.amount.replace(/-/g, "−") })),
  };
}
