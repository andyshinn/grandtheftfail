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

/** Rulebook copy for the Rules popover. */
export const PENALTY_COPY: Record<string, string> = {
  stale_claim: "−10 for claiming an update in the last 24 h while the page hasn't really changed in over 7 days.",
  page_weight: "−1 per MB over 2 MB per NO, capped at −10.",
  monetization: "−2 per ad network, −1 per affiliate link, capped at −10. Donation links are free.",
  missed_predictions: "−5 per missed predicted date, taken from the 15 prediction points. You can't be wrong if you never guess.",
};
