import type { Env } from "../env.ts";
import type { WatcherConfig } from "../types/config.ts";
import type { Standings, Watcher } from "../types/standings.ts";
import { rulebook } from "../../config/scoring.ts";
import { computeLeague, type LeagueSnapshot, type WatcherMetrics } from "./metrics.ts";
import { agoPhrase, copy, displayDomain, insertEvents, monthName, type LeagueEvent } from "./events.ts";
import { addDays, median, round } from "../lib/time.ts";
import { blurb } from "./blurb.ts";

export const STANDINGS_KEY = "standings:v1";

type LeagueWatcher = Omit<Watcher, "blurb" | "rank" | "rank_change"> & { rank: number; rank_change: number };

export function consensus(ws: LeagueWatcher[], now: Date): Standings["league"] {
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
  const up = ws.filter((w) => w.status === "up");
  const naming = up.filter((w) => w.port_leader);
  const starts = ws.map((w) => w.claimed_start_date).filter((d): d is string => !!d).map((d) => Date.parse(d));
  const medStart = median(starts);
  return {
    consensus_pct: pcts.length ? round(pcts.reduce((a, b) => a + b, 0) / pcts.length, 1) : null,
    pct_min: pcts.length ? Math.min(...pcts) : null,
    pct_max: pcts.length ? Math.max(...pcts) : null,
    top_leader: top,
    leader_agreement_count: topN,
    reporting_count: pcts.length,
    consensus_start_date: medStart == null ? null : new Date(medStart).toISOString().slice(0, 10),
    consensus_history: consensusHistory(ws, now),
    leader_gone_count: naming.filter((w) => w.leader_status === "dmca" || w.leader_status === "removed").length,
    naming_count: naming.length,
    declined_count: up.filter((w) => w.completion_scale === "none").length,
  };
}

/** Daily mean of every watcher's reported completion %, 90 days ending today (UTC), oldest first. */
export function consensusHistory(ws: Pick<Watcher, "history">[], now: Date, days = 90): (number | null)[] {
  const sums = new Map<string, { sum: number; n: number }>();
  for (const w of ws)
    for (const h of w.history) {
      if (h.completion_pct == null || h.form === "down") continue; // a site that was down that day did not file
      const a = sums.get(h.date) ?? { sum: 0, n: 0 };
      a.sum += h.completion_pct;
      a.n += 1;
      sums.set(h.date, a);
    }
  const today = now.toISOString().slice(0, 10);
  const out: (number | null)[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const a = sums.get(addDays(today, -i));
    out.push(a ? round(a.sum / a.n, 1) : null);
  }
  return out;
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
const num = (n: number) => n.toLocaleString("en-US");

export function leaders(ws: LeagueWatcher[], families: Standings["census"]["families"], now: Date): Standings["leaders"] {
  const out: Standings["leaders"] = [];
  const best = <T>(rows: T[], val: (r: T) => number | null) =>
    rows.reduce<{ r: T; v: number } | null>((acc, r) => {
      const v = val(r);
      return v != null && v > 0 && (!acc || v > acc.v) ? { r, v } : acc;
    }, null);

  const streak = best(ws, (w) => w.no_streak_days);
  if (streak)
    out.push({
      key: "longest_no_streak", label: "Longest NO Streak", watcher_id: streak.r.id, value: streak.v,
      value_text: num(streak.v), unit: streak.v === 1 ? "day" : "days", note: "Has not once reported YES. Perfect attendance.",
    });

  const heavy = best(ws, (w) => w.page_weight_mb);
  if (heavy) {
    const w = heavy.r;
    const note =
      w.request_count != null && w.js_kb != null
        ? `${plural(w.request_count, "request")} and ${num(w.js_kb)} KB of JavaScript, all to say one word.`
        : "Every byte of it says the same word.";
    out.push({ key: "heaviest_no", label: "Heaviest NO", watcher_id: w.id, value: heavy.v, value_text: heavy.v.toFixed(1), unit: "MB per NO", note });
  }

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
    const since = staleFresh.last_real_change_at ? `Content last changed on ${monthName(staleFresh.last_real_change_at)}.` : "Content has never been seen to change.";
    out.push({
      key: "most_stale_claiming_fresh", label: "Most Stale While Claiming Fresh", watcher_id: staleFresh.id, value: days,
      value_text: num(days), unit: days === 1 ? "day unchanged" : "days unchanged",
      note: `Claims '${agoPhrase(staleFresh.claimed_last_updated_at!, now)}'. ${since}`,
    });
  }

  // Picked with ads weighted double (they cost the reader most); shown as a plain count.
  const money = best(ws, (w) => (w.ads_count ?? 0) * 2 + (w.affiliate_links ?? 0) + (w.donation_links ?? 0));
  if (money) {
    const w = money.r;
    const [a, d, f] = [w.ads_count ?? 0, w.donation_links ?? 0, w.affiliate_links ?? 0];
    out.push({
      key: "most_monetized", label: "Most Monetized", watcher_id: w.id, value: a + d + f, value_text: num(a + d + f),
      unit: a + d + f === 1 ? "revenue touchpoint" : "revenue touchpoints",
      note: `${plural(a, "ad network")}, ${plural(d, "donation link")}, ${plural(f, "affiliate link")}. One NO.`,
    });
  }

  const fam = families[0];
  if (fam) {
    const copies = fam.member_ids.length - 1;
    out.push({
      key: "most_copied_template", label: "Most Copied Template", watcher_id: fam.founder_id, value: copies,
      value_text: num(copies), unit: copies === 1 ? "descendant" : "descendants", note: `${fam.name}. Imitated, never credited.`,
    });
  }

  const wrong = best(ws, (w) => w.missed_predictions);
  if (wrong) {
    const pending = wrong.r.predicted_dates.length - wrong.r.missed_predictions;
    out.push({
      key: "most_wrong", label: "Most Wrong Predictions", watcher_id: wrong.r.id, value: wrong.v, value_text: num(wrong.v),
      unit: wrong.v === 1 ? "missed date" : "missed dates",
      note: pending > 0 ? `${pending === 1 ? "Another is" : `${pending} more are`} pending. The league wishes it well.` : "No further dates on file. Possibly resting.",
    });
  }

  const viewers = best(ws, (w) => w.claimed_visitors);
  if (viewers)
    out.push({
      key: "highest_claimed_viewers", label: "Highest Claimed Viewers", watcher_id: viewers.r.id, value: viewers.v,
      value_text: num(viewers.v), unit: "claimed visitors", note: "Self-reported. The league cannot check and has not tried.",
    });

  // Advertised cadence against the observed one: "every 3 min", really every 2 days = 960x.
  const over = best(ws, (w) => overclaim(w));
  if (over) {
    const w = over.r;
    out.push({
      key: "refresh_overclaim", label: "Most Optimistic Refresh Claim", watcher_id: w.id, value: Math.round(over.v),
      value_text: `${num(Math.round(over.v))}×`, unit: "slower than advertised",
      note: `Claims a refresh every ${cadence(w.claimed_refresh_minutes!)}. Content really changes about every ${cadence(w.real_change_interval_minutes!)}.`,
    });
  }

  return out;
}

/** How many times slower the page really changes than its advertised refresh (only when slower). */
export function overclaim(w: Pick<Watcher, "status" | "claimed_refresh_minutes" | "real_change_interval_minutes">): number | null {
  if (w.status !== "up" || !w.claimed_refresh_minutes || !w.real_change_interval_minutes) return null;
  const r = w.real_change_interval_minutes / w.claimed_refresh_minutes;
  return r >= 2 ? r : null;
}

/** 3 -> "3 min", 180 -> "3 hours", 2880 -> "2 days". */
export function cadence(mins: number): string {
  if (mins < 90) return `${Math.round(mins)} min`;
  if (mins < 48 * 60) return plural(Math.round(mins / 60), "hour");
  return plural(Math.round(mins / 1440), "day");
}

/** Adds each watcher's commentary line. */
export function withBlurbs<T extends LeagueWatcher>(ws: T[], families: Standings["census"]["families"], now: Date): (T & { blurb: string })[] {
  const weights = ws.filter((w) => w.status === "up" && w.page_weight_mb != null).map((w) => w.page_weight_mb!);
  const ctx = {
    now,
    total: ws.length,
    families,
    maxWeight: weights.length ? Math.max(...weights) : null,
    minWeight: weights.length ? Math.min(...weights) : null,
  };
  return ws.map((w) => ({ ...w, blurb: blurb(w, ctx) }));
}

export function toPublic(m: WatcherMetrics & { blurb: string }): Watcher {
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
    league: consensus(snap.watchers, now),
    census: census(snap),
    leaders: leaders(snap.watchers, snap.families, now),
    ticker,
    scoring: rulebook(),
    watchers: withBlurbs(snap.watchers, snap.families, now).map(toPublic),
  };
}

export async function publishStandings(env: Env, roster: WatcherConfig[], now = new Date()): Promise<Standings> {
  const s = await buildStandings(env, roster, now);
  await env.KV.put(STANDINGS_KEY, JSON.stringify(s));
  return s;
}
