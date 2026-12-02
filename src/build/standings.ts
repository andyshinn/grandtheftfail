import type { Env } from "../env.ts";
import type { WatcherConfig } from "../types/config.ts";
import type { Standings, Watcher } from "../types/standings.ts";
import { PENALTY_COPY, SCORING } from "../../config/scoring.ts";
import { computeLeague, type LeagueSnapshot, type WatcherMetrics } from "./metrics.ts";
import { agoPhrase, copy, displayDomain, insertEvents, monthName, type LeagueEvent } from "./events.ts";
import { round } from "../lib/time.ts";

export const STANDINGS_KEY = "standings:v1";

export function consensus(ws: WatcherMetrics[]): Standings["league"] {
  const reporting = ws.filter((w) => w.status === "up" && w.leader_completion_pct != null);
  const pcts = reporting.map((w) => w.leader_completion_pct!);
  const leaders = new Map<string, number>();
  for (const w of ws) if (w.status === "up" && w.port_leader) leaders.set(w.port_leader, (leaders.get(w.port_leader) ?? 0) + 1);
  let top: string | null = null;
  let topN = 0;
  for (const [name, n] of [...leaders.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (n > topN) {
      top = name;
      topN = n;
    }
  }
  return {
    consensus_pct: pcts.length ? round(pcts.reduce((a, b) => a + b, 0) / pcts.length, 1) : null,
    pct_min: pcts.length ? Math.min(...pcts) : null,
    pct_max: pcts.length ? Math.max(...pcts) : null,
    top_leader: top,
    leader_agreement_count: topN,
    reporting_count: pcts.length,
  };
}

export function census(snap: LeagueSnapshot): Standings["census"] {
  const ws = snap.watchers;
  const count = (f: (w: WatcherMetrics) => string | string[] | null) => {
    const out: Record<string, number> = {};
    for (const w of ws) {
      const v = f(w);
      for (const k of Array.isArray(v) ? v : [v ?? "Unknown"]) out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  };
  return {
    total: ws.length,
    alive: ws.filter((w) => w.activity_label === "active").length,
    stale: ws.filter((w) => w.activity_label === "abandoned").length,
    down: ws.filter((w) => w.status === "down").length,
    parked: ws.filter((w) => w.status === "parked").length,
    opted_out: ws.filter((w) => w.status === "opted_out").length,
    by_tld: count((w) => w.tld),
    by_host: count((w) => w.host),
    by_framework: count((w) => (w.frameworks.length ? w.frameworks : ["Hand-rolled HTML"])),
    families: snap.families,
  };
}

const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function leaders(snap: LeagueSnapshot): Standings["leaders"] {
  const ws = snap.watchers;
  const out: Standings["leaders"] = [];
  const best = <T>(rows: T[], val: (r: T) => number | null) =>
    rows.reduce<{ r: T; v: number } | null>((acc, r) => {
      const v = val(r);
      return v != null && v > 0 && (!acc || v > acc.v) ? { r, v } : acc;
    }, null);

  const streak = best(ws, (w) => w.no_streak_days);
  if (streak) out.push({ key: "longest_no_streak", label: "Longest NO Streak", watcher_id: streak.r.id, value: streak.v, display: plural(streak.v, "day") + " of NO" });

  const heavy = best(ws, (w) => w.page_weight_mb);
  if (heavy) out.push({ key: "heaviest_no", label: "Heaviest NO", watcher_id: heavy.r.id, value: heavy.v, display: `${heavy.v.toFixed(1)} MB per NO` });

  // Longest unchanged while claiming fresh; ties go to the most recent (boldest) claim.
  const staleFresh = ws
    .filter((w) => w.stale_claim)
    .sort(
      (a, b) =>
        Math.round(b.days_since_real_change ?? 0) - Math.round(a.days_since_real_change ?? 0) ||
        (b.claimed_last_updated_at ?? "").localeCompare(a.claimed_last_updated_at ?? ""),
    )[0];
  if (staleFresh) {
    const days = Math.round(staleFresh.days_since_real_change ?? 0);
    out.push({ key: "most_stale_claiming_fresh", label: "Most Stale While Claiming Fresh", watcher_id: staleFresh.id, value: days, display: `Claims fresh, unchanged for ${plural(days, "day")}` });
  }

  const money = best(ws, (w) => (w.ads_count ?? 0) * 2 + (w.affiliate_links ?? 0) + (w.donation_links ?? 0));
  if (money) {
    const w = money.r;
    const parts = [
      w.ads_count ? plural(w.ads_count, "ad network") : null,
      w.affiliate_links ? plural(w.affiliate_links, "affiliate link") : null,
      w.donation_links ? plural(w.donation_links, "tip jar") : null,
    ].filter(Boolean);
    out.push({ key: "most_monetized", label: "Most Monetized", watcher_id: w.id, value: money.v, display: parts.join(", ") });
  }

  const fam = snap.families[0];
  if (fam) out.push({ key: "most_copied_template", label: "Most Copied Template", watcher_id: fam.founder_id, value: fam.member_ids.length - 1, display: `${plural(fam.member_ids.length - 1, "copy", "copies")} in the league` });

  const wrong = best(ws, (w) => w.missed_predictions);
  if (wrong) out.push({ key: "most_wrong", label: "Most Wrong Predictions", watcher_id: wrong.r.id, value: wrong.v, display: `0 for ${wrong.v}` });

  const viewers = best(ws, (w) => w.claimed_visitors);
  if (viewers) out.push({ key: "highest_claimed_viewers", label: "Highest Claimed Viewers", watcher_id: viewers.r.id, value: viewers.v, display: `${viewers.v.toLocaleString("en-US")} (claimed)` });

  return out;
}

export function toPublic(m: WatcherMetrics): Watcher {
  const {
    real_changes_30d: _a,
    first_seen_at: _b,
    last_check_at: _c,
    family_role: _d,
    fingerprint: _e,
    ad_networks: _f,
    today_status: _g,
    ...pub
  } = m;
  return pub;
}

export async function buildStandings(env: Env, roster: WatcherConfig[], now: Date): Promise<Standings> {
  const snap = await computeLeague(env.DB, roster, now);

  // stale_claim events fire when the flag flips on, compared with the last published payload.
  const previous = await env.KV.get<Standings>(STANDINGS_KEY, "json");
  const prevStale = new Map(previous?.watchers.map((w) => [w.id, w.stale_claim]) ?? []);
  const events: LeagueEvent[] = [];
  for (const w of snap.watchers) {
    if (w.stale_claim && prevStale.get(w.id) !== true) {
      const since = w.last_real_change_at ?? w.first_seen_at;
      events.push({
        watcher_id: w.id,
        at: now.toISOString(),
        kind: "stale_claim",
        data: { days: w.days_since_real_change },
        text: copy.stale_claim(displayDomain(w.url), agoPhrase(w.claimed_last_updated_at!, now), since ? monthName(since) : "forever"),
      });
    }
  }
  await insertEvents(env.DB, events);

  const activeIds = roster.map((w) => w.id);
  const ticker = (
    await env.DB.prepare(
      `SELECT at, watcher_id, kind, text FROM events WHERE at <= ? AND (watcher_id IS NULL OR watcher_id IN (${activeIds.map(() => "?").join(",") || "''"})) ORDER BY at DESC, id DESC LIMIT 50`,
    )
      .bind(now.toISOString(), ...activeIds)
      .all<{ at: string; watcher_id: string | null; kind: string; text: string }>()
  ).results;

  return {
    generated_at: now.toISOString(),
    last_check_at: snap.last_check_at ?? now.toISOString(),
    league: consensus(snap.watchers),
    census: census(snap),
    leaders: leaders(snap),
    ticker,
    scoring: { weights: { ...SCORING.weights }, penalties: { ...PENALTY_COPY } },
    watchers: snap.watchers.map(toPublic),
  };
}

export async function publishStandings(env: Env, roster: WatcherConfig[], now = new Date()): Promise<Standings> {
  const s = await buildStandings(env, roster, now);
  await env.KV.put(STANDINGS_KEY, JSON.stringify(s));
  return s;
}
