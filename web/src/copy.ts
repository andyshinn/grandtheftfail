// All visible copy that does not come from the payload: labels, tooltips, ticker tags.
// Voice: deadpan sports broadcast. An affectionate roast, never mean to site owners.

import type { Watcher } from "../../src/types/standings.ts";

export const STATUS_LABEL: Record<Watcher["status"], string> = { up: "Up", down: "Down", parked: "Parked", opted_out: "Opted out" };
export const TYPE_LABEL: Record<Watcher["type"], string> = {
  dedicated: "Dedicated",
  github: "GitHub",
  countdown: "Countdown",
  mirror: "Mirror",
  editorial: "Editorial",
};

/** Standings column headers: label and definition. */
export const COLUMNS = {
  rank: ["#", "Rank: position in the league table. There is no trophy."],
  chg: ["+/−", "Change: places gained or lost since yesterday’s final standings."],
  name: ["Watcher", "Watcher: a site that exists to tell you the port is not out."],
  type: ["Type", "Type: Dedicated (own domain), GitHub (a Pages project), Countdown (a clock and little else), Mirror (a copy of another tracker) or Editorial (a tracker page on a content site)."],
  status: ["Status", "Status: up, down, parked (the domain now sells itself) or opted out (asked us not to look)."],
  points: ["Pts", "Points: composite score out of 100. Formula is in the Rules. Formula is a draft."],
  uptime: ["Uptime", "Uptime: share of hourly checks, last 90 days, where the site answered."],
  fresh: ["Fresh", "Freshness: grade for how recently the content really changed. Their timestamp does not count."],
  streak: ["NO streak", "NO streak: consecutive days the site has correctly reported that the port is not out."],
  form: ["Form", "Form: last five days, oldest first. U updated, S stale, D down."],
} as const;

export type SortKey = keyof typeof COLUMNS;

export const DESK_TIPS = {
  consensus: "Consensus completion: the mean of every watcher’s claimed completion % for its own port leader. Different leaders, same average.",
  leader: "Most-named leader: the port project the most watchers currently call the front-runner.",
  spread: "The spread: lowest and highest completion % currently claimed by any watcher.",
  gone: "Leader gone: the watcher's own page marks its leader as DMCA'd or removed, and still ranks it first.",
  declined: "Declined to comment: names projects, publishes no completion figure. Left out of the average.",
};

export const FACT_TIPS = {
  founded: "Founded: when the domain was registered, which is when the waiting became official.",
  stadium: "Home stadium: host, TLD, registrar and certificate issuer. Where the NO is played.",
  lineage: "Lineage: template family, by shared HTML/CSS fingerprint. The oldest domain is treated as the original.",
  uptimeBar: "Uptime bar: one sliver per day. Teal answered every check, yellow missed some, red missed all, grey not yet watched.",
  completion: "Completion over time: what this watcher said its leader had finished, against the league mean.",
  response: "Response time: daily median over 90 days. Lower is a faster NO.",
};

export const STAT_TIPS = {
  uptime: "Uptime: share of hourly checks, last 90 days, where the site answered.",
  resp: "Median response: how long the site takes to finish saying NO.",
  real: "Real last change: when the content last differed between checks. Their timestamp is listed beside it for comparison.",
  streak: "NO streak: consecutive days the site has correctly reported that the port is not out.",
  counter: "Day counter: the number on their clock, and the date they count from. Clubs disagree on when waiting began.",
  leader: "Port leader: the project this watcher says is furthest along, and how complete it says that project is.",
  refresh: "Refresh claim: how often the site says it refreshes, against how often its content has really changed in the last 30 days.",
  preds: "Predictions: port dates the watcher has published. A date that passes is recorded as missed.",
  cites: "Citations: rumors and sources linked on the page. Counted, not read.",
  top: "Top source: the source cited most often.",
  visitors: "Claimed visitors: the number on the site’s own counter. Taken at its word.",
  weight: "MB per NO: total bytes downloaded to tell you the port is not out.",
  reqs: "Requests: network requests made before the NO is displayed.",
  js: "JS: kilobytes of JavaScript shipped in support of a one-word answer.",
  fw: "Frameworks: libraries detected on the page.",
  money: "Monetization: ad networks, donation links and affiliate links, in that order.",
};

export const LEADER_TIPS: Record<string, string> = {
  longest_no_streak: "Longest NO streak: most consecutive days correctly reporting that the port is not out.",
  heaviest_no: "MB per NO: total bytes downloaded to tell you the port is not out.",
  most_stale_claiming_fresh: "Stale while claiming fresh: days since the content really changed, at a site whose timestamp says today.",
  most_monetized: "Monetization: ad networks plus donation links plus affiliate links on the page that says NO.",
  most_copied_template: "Lineage: watchers grouped by shared HTML/CSS fingerprint. The oldest domain is treated as the original.",
  most_wrong: "Missed prediction: a port date published by the watcher that then went by.",
  highest_claimed_viewers: "Claimed visitors: the number on the site’s own counter. Taken at its word.",
  refresh_overclaim: "Refresh overclaim: how many times slower the content really changes than the refresh the site advertises.",
};

export const WEIGHT_LABEL: Record<string, string> = {
  uptime: "Uptime",
  freshness: "Real freshness",
  prediction_accuracy: "Prediction accuracy",
  originality: "Originality (unique template)",
  activity: "Activity (real updates)",
};

/** Ticker tags. The bar is dark in both themes, so these colours are fixed. */
const TAGS = {
  down: ["DOWN", "#FF7A93"],
  back: ["BACK UP", "#4FD6E0"],
  changed: ["CHANGED", "#4FD6E0"],
  missed: ["MISSED", "#FFA24D"],
  milestone: ["MILESTONE", "#FF6FB5"],
  moved: ["% MOVED", "#C3ACFF"],
  table: ["TABLE", "#C3ACFF"],
  stale: ["STALE", "#F5C445"],
  parked: ["PARKED", "#B5AEC8"],
  optout: ["OPTED OUT", "#B5AEC8"],
  dmca: ["DMCA", "#FF7A93"],
} as const;

const KIND_TAG: Record<string, keyof typeof TAGS> = {
  went_down: "down",
  back_up: "back",
  parked: "parked",
  real_change: "changed",
  leader_change: "changed",
  leader_dmca: "dmca",
  roster_change: "changed",
  pct_change: "moved",
  pct_regression: "moved",
  prediction_missed: "missed",
  milestone: "milestone",
  stale_claim: "stale",
  rank_change: "table",
  opted_out: "optout",
};

export const tickerTag = (kind: string) => TAGS[KIND_TAG[kind] ?? "changed"];
