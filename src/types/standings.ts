// The public contract: GET /api/standings.json.
// Built hourly (:37) into KV and shared with web/. This is the only payload the SPA loads.

import type { CompletionScale } from "./config.ts";
export type { CompletionScale };

export type WatcherKind = "dedicated" | "github" | "countdown" | "mirror" | "editorial";
export type WatcherStatus = "up" | "down" | "parked" | "opted_out";
export type ActivityLabel = "active" | "abandoned" | "down" | "parked" | "opted_out";
export type FormPip = "updated" | "stale" | "down";
export type FreshnessGrade = "A" | "B" | "C" | "D" | "F";
export type PortStatus = "no" | "yes" | "unknown";
/** The leader project's status as the watcher itself shows it. */
export type LeaderStatus = "active" | "dmca" | "removed";

export type LeaderKey =
  | "longest_no_streak"
  | "heaviest_no"
  | "most_stale_claiming_fresh"
  | "most_monetized"
  | "most_copied_template"
  | "most_wrong"
  | "highest_claimed_viewers"
  | "refresh_overclaim";

export interface Standings {
  generated_at: string; // ISO
  last_check_at: string; // most recent hourly check
  league: {
    consensus_pct: number | null;
    pct_min: number | null;
    pct_max: number | null;
    top_leader: string | null;
    leader_agreement_count: number;
    reporting_count: number; // watchers with a non-null %
    consensus_start_date: string | null; // median of the watchers' claimed "waiting began" dates
    consensus_history: (number | null)[]; // 90 daily means of completion %, oldest first, ending today
    leader_gone_count: number; // up watchers whose own leader is marked DMCA'd or removed on their own page
    naming_count: number; // up watchers that name a leader at all
    declined_count: number; // up watchers whose completion scale is "none"
  };
  census: {
    total: number;
    alive: number;
    stale: number;
    down: number;
    parked: number;
    opted_out: number;
    by_tld: Record<string, number>;
    by_host: Record<string, number>;
    by_framework: Record<string, number>;
    families: { name: string; founder_id: string; member_ids: string[] }[];
  };
  leaders: {
    key: LeaderKey;
    label: string;
    watcher_id: string;
    value: number;
    value_text: string; // the big figure, e.g. "4.7"
    unit: string; // e.g. "MB per NO"
    note: string; // one deadpan line
  }[];
  ticker: { at: string; watcher_id: string | null; kind: string; text: string }[]; // latest 50
  scoring: {
    weights: Record<string, number>; // uptime, freshness, prediction_accuracy, originality, activity
    freshness: { grade: string; max_days: number | null; points: number }[];
    penalties: { key: string; label: string; amount: string }[];
  };
  watchers: Watcher[]; // sorted by rank
}

export interface WatcherHistoryDay {
  date: string;
  uptime_pct: number | null;
  completion_pct: number | null;
  median_response_ms: number | null;
  form: FormPip;
}

export interface Watcher {
  id: string;
  name: string;
  url: string;
  type: WatcherKind;
  team_color: string;
  blurb: string; // one line of commentary, generated from the numbers
  status: WatcherStatus;
  activity_label: ActivityLabel;
  rank: number;
  rank_change: number;
  points: number;
  points_breakdown: Record<string, number>;
  form: FormPip[]; // last 5 days, oldest first
  uptime_pct: number | null;
  median_response_ms: number | null;
  tls_ok: boolean | null;
  last_real_change_at: string | null;
  claimed_last_updated_at: string | null;
  days_since_real_change: number | null;
  freshness_grade: FreshnessGrade | null;
  stale_claim: boolean;
  no_streak_days: number | null;
  longest_no_streak: number | null;
  day_counter: number | null;
  claimed_start_date: string | null;
  start_date_delta_days: number | null;
  port_status: PortStatus | null;
  port_leader: string | null;
  port_leader_raw: string | null;
  leader_completion_pct: number | null; // normalized 0-100
  leader_completion_raw: string | null; // the site's own wording: "77.4%", "4.5/6", "Stage 3 of 7"
  completion_scale: CompletionScale | null; // "none": declines to publish a figure
  leader_status: LeaderStatus | null; // as the watcher shows it
  claimed_refresh_minutes: number | null; // the cadence the site advertises
  real_change_interval_minutes: number | null; // observed: watch time / real changes (null if never seen to change)
  predicted_dates: string[];
  missed_predictions: number;
  citations_count: number | null;
  top_source: string | null;
  claimed_visitors: number | null;
  page_weight_mb: number | null;
  request_count: number | null;
  js_kb: number | null;
  frameworks: string[];
  ads_count: number | null;
  donation_links: number | null;
  affiliate_links: number | null;
  domain_age_days: number | null;
  registrar: string | null;
  tld: string | null;
  host: string | null;
  cert_issuer: string | null;
  template_family: string | null; // "solo" or the family name
  github: { stars: number; forks: number; pushed_at: string; commits_30d: number } | null;
  extraction_method: "selector" | "ai" | "none";
  history: WatcherHistoryDay[]; // 90 days, oldest first
}
