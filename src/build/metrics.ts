// Everything derived about each watcher "as of" a moment, straight from D1.
// The hourly standings build and the daily rollup both use this, so they always agree.

import type { WatcherConfig } from "../types/config.ts";
import type { ActivityLabel, CompletionScale, FormPip, FreshnessGrade, LeaderStatus, PortStatus, Watcher, WatcherHistoryDay, WatcherStatus } from "../types/standings.ts";
import { SCORING } from "../../config/scoring.ts";
import { DAY_MS, addDays, isoDate, median, round } from "../lib/time.ts";
import { clusterFamilies, type Family, type FamilyRole, type Fingerprint } from "../daily/fingerprint.ts";
import { freshnessGrade, rank, score } from "./scoring.ts";

interface CheckRow {
  watcher_id: string;
  checked_at: string;
  ok: number;
  http_status: number | null;
  response_ms: number | null;
  error_class: string | null;
  tls_ok: number | null;
  parked: number;
  real_change: number;
}

interface ExtractionRow {
  watcher_id: string;
  checked_at: string;
  port_status: string | null;
  port_leader: string | null;
  port_leader_raw: string | null;
  leader_completion_pct: number | null;
  leader_completion_raw: string | null;
  completion_scale: string | null;
  leader_status: string | null;
  claimed_refresh_minutes: number | null;
  day_counter: number | null;
  claimed_start_date: string | null;
  claimed_last_updated_at: string | null;
  predicted_dates_json: string | null;
  citations_count: number | null;
  top_source: string | null;
  claimed_visitors: number | null;
  extraction_method: string;
}

interface ProfileRow {
  watcher_id: string;
  date: string;
  page_weight_bytes: number | null;
  request_count: number | null;
  js_bytes: number | null;
  frameworks_json: string | null;
  ads_count: number | null;
  donation_links: number | null;
  affiliate_links: number | null;
  fingerprint_json: string | null;
  domain_created_at: string | null;
  registrar: string | null;
  tld: string | null;
  host: string | null;
  cert_issuer: string | null;
  github_json: string | null;
  robots_allowed: number | null;
}

interface RollupRow {
  watcher_id: string;
  date: string;
  checks: number;
  ok_checks: number;
  uptime_pct: number | null;
  median_response_ms: number | null;
  real_changes: number;
  form: FormPip;
  leader_completion_pct: number | null;
  no_streak_days: number | null;
  points: number | null;
  rank: number | null;
}

export interface DayStats {
  checks: number;
  ok_checks: number;
  uptime_pct: number | null;
  median_response_ms: number | null;
  real_changes: number;
  form: FormPip;
}

/** One day's form pip: down if more than half the checks failed, updated if it really changed, else stale. */
export function dayStats(rows: Pick<CheckRow, "ok" | "response_ms" | "real_change">[]): DayStats {
  const n = rows.length;
  const ok = rows.filter((r) => r.ok).length;
  const changes = rows.filter((r) => r.real_change).length;
  const med = median(rows.filter((r) => r.ok && r.response_ms != null).map((r) => r.response_ms!));
  return {
    checks: n,
    ok_checks: ok,
    uptime_pct: n ? round((ok / n) * 100, 1) : null,
    median_response_ms: med == null ? null : Math.round(med),
    real_changes: changes,
    form: n === 0 || ok * 2 < n ? "down" : changes > 0 ? "updated" : "stale",
  };
}

/** Consecutive days with port_status "no", given yesterday's streak and today's last status. */
export function nextNoStreak(prev: number | null, todayStatus: string | null): number {
  if (todayStatus === "no") return (prev ?? 0) + 1;
  if (todayStatus == null) return prev ?? 0; // no reading (down, unparsed): the streak neither grows nor breaks
  return 0;
}

export interface WatcherMetrics extends Omit<Watcher, "rank" | "rank_change" | "blurb"> {
  rank: number;
  rank_change: number;
  real_changes_30d: number;
  first_seen_at: string | null;
  last_check_at: string | null;
  family_role: FamilyRole | null;
  fingerprint: Fingerprint | null;
  ad_networks: string[];
  today_status: string | null;
}

export interface LeagueSnapshot {
  as_of: string;
  watchers: WatcherMetrics[];
  families: Family[];
  last_check_at: string | null;
}

const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
};

/** Load and derive every watcher's metrics as of `asOf`. */
export async function computeLeague(db: D1Database, roster: WatcherConfig[], asOf: Date): Promise<LeagueSnapshot> {
  const asOfIso = asOf.toISOString();
  const today = isoDate(asOf);
  const dayStart = today + "T00:00:00.000Z";
  const from90 = new Date(asOf.getTime() - 90 * DAY_MS).toISOString();
  const from30 = new Date(asOf.getTime() - SCORING.activity.window_days * DAY_MS).toISOString();
  const ids = roster.map((w) => w.id);
  if (!ids.length) return { as_of: asOfIso, watchers: [], families: [], last_check_at: null };
  const inList = `(${ids.map(() => "?").join(",")})`;

  const q = <T>(sql: string, ...binds: unknown[]) =>
    db
      .prepare(sql)
      .bind(...binds)
      .all<T>()
      .then((r) => r.results);

  const [latestChecks, latestExtractions, agg90, okTimes, lastChange, changes30, predicted, missedEvents, profiles, rollups, todayChecks, firstSeen] =
    await Promise.all([
      q<CheckRow>(
        `SELECT c.* FROM checks c JOIN (SELECT watcher_id, MAX(checked_at) m FROM checks WHERE checked_at <= ? AND watcher_id IN ${inList} GROUP BY watcher_id) l
         ON c.watcher_id = l.watcher_id AND c.checked_at = l.m`,
        asOfIso,
        ...ids,
      ),
      q<ExtractionRow>(
        `SELECT e.* FROM extractions e JOIN (SELECT watcher_id, MAX(checked_at) m FROM extractions WHERE checked_at <= ? AND watcher_id IN ${inList} GROUP BY watcher_id) l
         ON e.watcher_id = l.watcher_id AND e.checked_at = l.m`,
        asOfIso,
        ...ids,
      ),
      q<{ watcher_id: string; n: number; ok: number }>(
        `SELECT watcher_id, COUNT(*) n, SUM(ok) ok FROM checks WHERE checked_at > ? AND checked_at <= ? AND watcher_id IN ${inList} GROUP BY watcher_id`,
        from90,
        asOfIso,
        ...ids,
      ),
      q<{ watcher_id: string; response_ms: number }>(
        `SELECT watcher_id, response_ms FROM checks WHERE ok = 1 AND response_ms IS NOT NULL AND checked_at > ? AND checked_at <= ? AND watcher_id IN ${inList}`,
        from90,
        asOfIso,
        ...ids,
      ),
      q<{ watcher_id: string; at: string }>(
        `SELECT watcher_id, MAX(checked_at) at FROM checks WHERE real_change = 1 AND checked_at <= ? AND watcher_id IN ${inList} GROUP BY watcher_id
         UNION ALL
         SELECT watcher_id, MAX(date) || 'T23:59:59.000Z' at FROM daily_rollup WHERE real_changes > 0 AND date < ? AND watcher_id IN ${inList} GROUP BY watcher_id`,
        asOfIso,
        ...ids,
        today,
        ...ids,
      ),
      q<{ watcher_id: string; n: number }>(
        `SELECT watcher_id, COUNT(*) n FROM checks WHERE real_change = 1 AND checked_at > ? AND checked_at <= ? AND watcher_id IN ${inList} GROUP BY watcher_id`,
        from30,
        asOfIso,
        ...ids,
      ),
      q<{ watcher_id: string; predicted_dates_json: string }>(
        `SELECT DISTINCT watcher_id, predicted_dates_json FROM extractions WHERE predicted_dates_json IS NOT NULL AND checked_at <= ? AND watcher_id IN ${inList}`,
        asOfIso,
        ...ids,
      ),
      q<{ watcher_id: string; data_json: string }>(
        `SELECT watcher_id, data_json FROM events WHERE kind = 'prediction_missed' AND at <= ? AND watcher_id IN ${inList}`,
        asOfIso,
        ...ids,
      ),
      q<ProfileRow>(
        `SELECT p.* FROM daily_profile p JOIN (SELECT watcher_id, MAX(date) m FROM daily_profile WHERE date <= ? AND watcher_id IN ${inList} GROUP BY watcher_id) l
         ON p.watcher_id = l.watcher_id AND p.date = l.m`,
        today,
        ...ids,
      ),
      q<RollupRow>(
        `SELECT * FROM daily_rollup WHERE date >= ? AND date < ? AND watcher_id IN ${inList} ORDER BY date`,
        addDays(today, -90),
        today,
        ...ids,
      ),
      q<CheckRow & { port_status: string | null; leader_completion_pct: number | null }>(
        `SELECT c.watcher_id, c.ok, c.response_ms, c.real_change, c.checked_at, e.port_status, e.leader_completion_pct
         FROM checks c LEFT JOIN extractions e ON e.check_id = c.id
         WHERE c.checked_at >= ? AND c.checked_at <= ? AND c.watcher_id IN ${inList} ORDER BY c.checked_at`,
        dayStart,
        asOfIso,
        ...ids,
      ),
      q<{ watcher_id: string; at: string }>(
        // First time we actually saw the page (a site that was never reachable has no freshness).
        `SELECT watcher_id, MIN(checked_at) at FROM checks WHERE ok = 1 AND checked_at <= ? AND watcher_id IN ${inList} GROUP BY watcher_id
         UNION ALL
         SELECT watcher_id, MIN(date) || 'T00:00:00.000Z' at FROM daily_rollup WHERE ok_checks > 0 AND date <= ? AND watcher_id IN ${inList} GROUP BY watcher_id`,
        asOfIso,
        ...ids,
        today,
        ...ids,
      ),
    ]);

  const by = <T extends { watcher_id: string }>(rows: T[]) => new Map(rows.map((r) => [r.watcher_id, r]));
  const group = <T extends { watcher_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(r.watcher_id, [...(m.get(r.watcher_id) ?? []), r]);
    return m;
  };
  const maxBy = (rows: { watcher_id: string; at: string | null }[], pickMin = false) => {
    const m = new Map<string, string>();
    for (const r of rows) {
      if (!r.at) continue;
      const cur = m.get(r.watcher_id);
      if (!cur || (pickMin ? r.at < cur : r.at > cur)) m.set(r.watcher_id, r.at);
    }
    return m;
  };

  const checkBy = by(latestChecks);
  const exBy = by(latestExtractions);
  const aggBy = by(agg90);
  const timesBy = group(okTimes);
  const lastChangeBy = maxBy(lastChange);
  const firstSeenBy = maxBy(firstSeen, true);
  const changes30By = by(changes30);
  const profileBy = by(profiles);
  const rollupsBy = group(rollups);
  const todayBy = group(todayChecks);
  const predictedBy = new Map<string, Set<string>>();
  for (const p of predicted) {
    const s = predictedBy.get(p.watcher_id) ?? new Set<string>();
    for (const d of parseJson<string[]>(p.predicted_dates_json, [])) s.add(d.slice(0, 10));
    predictedBy.set(p.watcher_id, s);
  }
  for (const e of missedEvents) {
    const d = parseJson<{ date?: string }>(e.data_json, {}).date;
    if (d) predictedBy.set(e.watcher_id, (predictedBy.get(e.watcher_id) ?? new Set()).add(d));
  }

  // Families from the latest fingerprints.
  const fingerprints = new Map(roster.map((w) => [w.id, parseJson<Fingerprint | null>(profileBy.get(w.id)?.fingerprint_json, null)]));
  const ghBy = new Map(roster.map((w) => [w.id, parseJson<{ stars: number; forks: number; pushed_at: string; created_at?: string; commits_30d: number } | null>(profileBy.get(w.id)?.github_json, null)]));
  const clusters = clusterFamilies(
    roster.map((w) => ({
      id: w.id,
      name: w.name,
      fingerprint: fingerprints.get(w.id) ?? null,
      created_at: profileBy.get(w.id)?.domain_created_at ?? null,
    })),
  );

  const claimedStarts = roster
    .map((w) => exBy.get(w.id)?.claimed_start_date)
    .filter((d): d is string => !!d)
    .map((d) => Date.parse(d));
  const medianStart = median(claimedStarts);

  const draft = roster.map((w) => {
    const c = checkBy.get(w.id);
    const e = exBy.get(w.id);
    const p = profileBy.get(w.id);
    const agg = aggBy.get(w.id);
    const robotsBlocked = c?.error_class === "robots" || p?.robots_allowed === 0;

    const status: WatcherStatus = robotsBlocked ? "opted_out" : c?.parked ? "parked" : c && !c.ok ? "down" : "up";
    const lastChangeAt = lastChangeBy.get(w.id) ?? null;
    const firstSeenAt = firstSeenBy.get(w.id) ?? null;
    // Never changed while we've watched: unchanged since at least the first check.
    const changeRef = lastChangeAt ?? firstSeenAt;
    const daysSince = changeRef ? round((asOf.getTime() - Date.parse(changeRef)) / DAY_MS, 1) : null;
    const grade: FreshnessGrade | null = freshnessGrade(daysSince);
    const activity: ActivityLabel =
      status !== "up" ? status : daysSince != null && daysSince <= SCORING.abandoned_after_days ? "active" : "abandoned";

    const claimedAt = e?.claimed_last_updated_at ?? null;
    const claimsFresh = claimedAt != null && asOf.getTime() - Date.parse(claimedAt) <= SCORING.stale_claim_fresh_hours * 3_600_000;
    const staleClaim = claimsFresh && daysSince != null && daysSince > SCORING.stale_claim_min_days;

    // Today, live.
    const todays = todayBy.get(w.id) ?? [];
    const todayStat = todays.length ? dayStats(todays) : null;
    const todayStatus = [...todays].reverse().find((r) => r.port_status != null)?.port_status ?? null;
    const todayPct = [...todays].reverse().find((r) => r.leader_completion_pct != null)?.leader_completion_pct ?? null;

    const ru = rollupsBy.get(w.id) ?? [];
    const lastRollup = ru.length ? ru[ru.length - 1] : null;
    // A missed rollup (cron hiccup) doesn't break a streak: carry the last known value.
    const prevStreak = lastRollup?.no_streak_days ?? null;
    const observedStreak = todays.length ? nextNoStreak(prevStreak, todayStatus) : (lastRollup?.no_streak_days ?? null);
    const noStreak = e?.day_counter ?? observedStreak;
    const longest = Math.max(noStreak ?? 0, ...ru.map((r) => r.no_streak_days ?? 0)) || (noStreak ?? null);

    const history: WatcherHistoryDay[] = ru.map((r) => ({
      date: r.date,
      uptime_pct: r.uptime_pct,
      completion_pct: r.leader_completion_pct,
      median_response_ms: r.median_response_ms,
      form: r.form,
    }));
    if (todayStat)
      history.push({ date: today, uptime_pct: todayStat.uptime_pct, completion_pct: todayPct, median_response_ms: todayStat.median_response_ms, form: todayStat.form });

    const predictedDates = [...(predictedBy.get(w.id) ?? [])].sort();
    const missed = predictedDates.filter((d) => d < today).length;
    const uptime = agg && agg.n ? round((agg.ok / agg.n) * 100, 1) : null;
    const med = median((timesBy.get(w.id) ?? []).map((r) => r.response_ms));
    const weightMb = p?.page_weight_bytes != null ? round(p.page_weight_bytes / 1e6, 2) : null;
    const gh = ghBy.get(w.id);
    const role = fingerprints.get(w.id) ? clusters.role[w.id] : null;
    const changes30 = changes30By.get(w.id)?.n ?? 0;
    // Observed cadence: minutes watched in the activity window per real change. Null until it changes at all.
    const windowStart = Math.max(asOf.getTime() - SCORING.activity.window_days * DAY_MS, firstSeenAt ? Date.parse(firstSeenAt) : asOf.getTime());
    const watchedMin = (asOf.getTime() - windowStart) / 60_000;
    const changeInterval = changes30 > 0 && watchedMin > 0 ? Math.round(watchedMin / changes30) : null;

    const s = score({
      uptime_pct: uptime,
      freshness_grade: grade,
      missed_predictions: missed,
      family_role: role,
      real_changes_30d: changes30,
      stale_claim: staleClaim,
      page_weight_mb: weightMb,
      ads_count: p?.ads_count ?? null,
      affiliate_links: p?.affiliate_links ?? null,
    });

    const m: Omit<WatcherMetrics, "rank" | "rank_change"> = {
      id: w.id,
      name: w.name,
      url: w.url,
      type: w.type,
      team_color: w.team_color,
      status,
      activity_label: activity,
      points: s.points,
      points_breakdown: s.breakdown,
      form: history.slice(-5).map((h) => h.form),
      uptime_pct: uptime,
      median_response_ms: med == null ? null : Math.round(med),
      tls_ok: c?.tls_ok == null ? null : c.tls_ok === 1,
      last_real_change_at: lastChangeAt,
      claimed_last_updated_at: claimedAt,
      days_since_real_change: daysSince,
      freshness_grade: grade,
      stale_claim: staleClaim,
      no_streak_days: noStreak,
      longest_no_streak: longest,
      day_counter: e?.day_counter ?? null,
      claimed_start_date: e?.claimed_start_date ?? null,
      start_date_delta_days:
        e?.claimed_start_date && medianStart != null ? Math.round((Date.parse(e.claimed_start_date) - medianStart) / DAY_MS) : null,
      port_status: (e?.port_status as PortStatus | null) ?? null,
      port_leader: e?.port_leader ?? null,
      port_leader_raw: e?.port_leader_raw ?? null,
      leader_completion_pct: e?.leader_completion_pct ?? null,
      leader_completion_raw: e?.leader_completion_raw ?? null,
      completion_scale: (e?.completion_scale as CompletionScale | null) ?? null,
      leader_status: (e?.leader_status as LeaderStatus | null) ?? null,
      claimed_refresh_minutes: e?.claimed_refresh_minutes ?? null,
      real_change_interval_minutes: changeInterval,
      predicted_dates: predictedDates,
      missed_predictions: missed,
      citations_count: e?.citations_count ?? null,
      top_source: e?.top_source ?? null,
      claimed_visitors: e?.claimed_visitors ?? null,
      page_weight_mb: weightMb,
      request_count: p?.request_count ?? null,
      js_kb: p?.js_bytes != null ? Math.round(p.js_bytes / 1000) : null,
      frameworks: parseJson<string[]>(p?.frameworks_json, []),
      ads_count: p?.ads_count ?? null,
      donation_links: p?.donation_links ?? null,
      affiliate_links: p?.affiliate_links ?? null,
      domain_age_days: p?.domain_created_at ? Math.floor((asOf.getTime() - Date.parse(p.domain_created_at)) / DAY_MS) : null,
      registrar: p?.registrar ?? null,
      tld: p?.tld ?? "." + new URL(w.url).hostname.split(".").pop(),
      host: p?.host ?? null,
      cert_issuer: p?.cert_issuer ?? null,
      template_family: fingerprints.get(w.id) ? clusters.family_of[w.id] : null,
      github: gh ? { stars: gh.stars, forks: gh.forks, pushed_at: gh.pushed_at, commits_30d: gh.commits_30d } : null,
      extraction_method: (e?.extraction_method as "selector" | "ai" | "none" | undefined) ?? "none",
      history,
      real_changes_30d: changes30,
      first_seen_at: firstSeenAt,
      last_check_at: c?.checked_at ?? null,
      family_role: role,
      fingerprint: fingerprints.get(w.id) ?? null,
      ad_networks: [],
      today_status: todayStatus,
    };
    const prevRank = lastRollup?.rank ?? null;
    return { m, prevRank };
  });

  const ranked = rank(draft.map((d) => ({ ...d.m, prevRank: d.prevRank })));
  const watchers: WatcherMetrics[] = ranked.map(({ prevRank, ...m }) => ({
    ...m,
    rank_change: prevRank == null ? 0 : prevRank - m.rank,
  }));

  const lastCheck = latestChecks.reduce<string | null>((a, c) => (!a || c.checked_at > a ? c.checked_at : a), null);
  return { as_of: asOfIso, watchers, families: clusters.families, last_check_at: lastCheck };
}
