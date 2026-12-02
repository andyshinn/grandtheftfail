import type { Env } from "../env.ts";
import type { WatcherConfig } from "../types/config.ts";
import { computeLeague } from "../build/metrics.ts";
import { copy, displayDomain, insertEvents, isMilestone, type LeagueEvent } from "../build/events.ts";
import { DAY_MS, addDays } from "../lib/time.ts";

export const RETENTION_DAYS = 90;

/** Close out one UTC day: per-watcher rollup row with points and rank, plus the daily ticker events. */
export async function rollupDay(env: Env, roster: WatcherConfig[], date: string): Promise<void> {
  const endOfDay = new Date(Date.parse(date + "T23:59:59.999Z"));
  const snap = await computeLeague(env.DB, roster, endOfDay);
  const at = endOfDay.toISOString();

  const prevRows = (
    await env.DB.prepare("SELECT watcher_id, rank, no_streak_days FROM daily_rollup WHERE date = ?")
      .bind(addDays(date, -1))
      .all<{ watcher_id: string; rank: number | null; no_streak_days: number | null }>()
  ).results;
  const prevBy = new Map(prevRows.map((r) => [r.watcher_id, r]));
  const evented = new Set(
    (
      await env.DB.prepare("SELECT watcher_id, data_json FROM events WHERE kind = 'prediction_missed'").all<{ watcher_id: string; data_json: string }>()
    ).results.map((r) => `${r.watcher_id}|${JSON.parse(r.data_json ?? "{}").date}`),
  );

  const stmt = env.DB.prepare(
    `INSERT OR REPLACE INTO daily_rollup (watcher_id, date, checks, ok_checks, uptime_pct, median_response_ms, real_changes, form,
      leader_completion_pct, no_streak_days, points, rank, points_breakdown_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const writes: D1PreparedStatement[] = [];
  const events: LeagueEvent[] = [];

  for (const w of snap.watchers) {
    const day = w.history.at(-1);
    if (!day || day.date !== date) continue; // no checks that day: nothing to close out
    const todays = (
      await env.DB.prepare(
        "SELECT COUNT(*) n, SUM(ok) ok, SUM(real_change) rc FROM checks WHERE watcher_id = ? AND checked_at >= ? AND checked_at <= ?",
      )
        .bind(w.id, date + "T00:00:00.000Z", at)
        .first<{ n: number; ok: number; rc: number }>()
    )!;
    writes.push(
      stmt.bind(
        w.id,
        date,
        todays.n,
        todays.ok ?? 0,
        day.uptime_pct,
        day.median_response_ms,
        todays.rc ?? 0,
        day.form,
        day.completion_pct,
        w.no_streak_days,
        w.points,
        w.rank,
        JSON.stringify(w.points_breakdown),
      ),
    );

    const site = displayDomain(w.url);
    const prev = prevBy.get(w.id);
    if (prev?.rank != null && Math.abs(prev.rank - w.rank) >= 2) {
      events.push({ watcher_id: w.id, at, kind: "rank_change", data: { from: prev.rank, to: w.rank }, text: copy.rank_change(site, prev.rank, w.rank) });
    }
    if (w.no_streak_days != null && isMilestone(w.no_streak_days) && prev?.no_streak_days !== w.no_streak_days) {
      events.push({ watcher_id: w.id, at, kind: "milestone", data: { days: w.no_streak_days }, text: copy.milestone(site, w.no_streak_days) });
    }
    const passed = w.predicted_dates.filter((d) => d <= date);
    for (const d of passed) {
      if (evented.has(`${w.id}|${d}`)) continue;
      events.push({ watcher_id: w.id, at, kind: "prediction_missed", data: { date: d }, text: copy.prediction_missed(site, d, passed.length) });
    }
  }
  if (writes.length) await env.DB.batch(writes);
  await insertEvents(env.DB, events);

  // Record lineages on each watcher's latest profile row.
  const famWrites = snap.watchers
    .filter((w) => w.template_family != null)
    .map((w) =>
      env.DB.prepare(
        "UPDATE daily_profile SET template_family = ? WHERE watcher_id = ? AND date = (SELECT MAX(date) FROM daily_profile WHERE watcher_id = ?)",
      ).bind(w.template_family, w.id, w.id),
    );
  if (famWrites.length) await env.DB.batch(famWrites);
}

/** Raw hourly checks (and their extractions) are kept for 90 days. Daily tables and events are forever. */
export async function applyRetention(db: D1Database, now: Date): Promise<void> {
  const cutoff = new Date(now.getTime() - RETENTION_DAYS * DAY_MS).toISOString();
  await db.batch([
    db.prepare("DELETE FROM extractions WHERE check_id IN (SELECT id FROM checks WHERE checked_at < ?)").bind(cutoff),
    db.prepare("DELETE FROM checks WHERE checked_at < ?").bind(cutoff),
  ]);
}
