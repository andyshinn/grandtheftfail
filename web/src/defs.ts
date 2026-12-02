// One-line deadpan definitions for the stat-label popovers.

export const DEFS: Record<string, string> = {
  points: "Composite league points. Can go negative. Several teams have tried.",
  uptime: "Share of our hourly checks in the last 90 days that got a real page back.",
  freshness: "How long since the page really changed. A ≤ 1 day, B ≤ 7, C ≤ 30, D ≤ 90, F beyond. Clocks don't count.",
  no_streak: "Consecutive days this site has said the port isn't out. Its own counter, if it keeps one.",
  form: "Last five days. Green: actually updated. Amber: up, unchanged. Red: mostly down.",
  consensus: "The average completion % across watchers that report one. Not a forecast. Barely a number.",
  spread: "The lowest and highest completion % any watcher currently reports for its leader.",
  mb_per_no: "MB per NO: total bytes downloaded to tell you the port isn't out.",
  stale_claim: "Claims an update in the last 24 hours. Page hasn't really changed in over a week.",
  response: "Median time to the last byte of the page, over successful checks.",
  template: "Lineage: watchers that share HTML/CSS DNA. The earliest-registered member founded the family.",
  missed: "Predicted dates that have passed. There is no endgame, so every passed date is a miss.",
  citations: "Outbound links in the rumor or news area. Quantity, not quality.",
  claimed_visitors: "A visitor or viewer count the site shows about itself. Unaudited.",
  rank_change: "Places moved since yesterday's final standings.",
};
