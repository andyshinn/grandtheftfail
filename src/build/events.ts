// Ticker copy. Deadpan, template-driven, affectionate.

export type EventKind =
  | "went_down"
  | "back_up"
  | "parked"
  | "real_change"
  | "pct_change"
  | "pct_regression"
  | "leader_change"
  | "leader_dmca"
  | "prediction_missed"
  | "milestone"
  | "stale_claim"
  | "rank_change"
  | "roster_change"
  | "opted_out";

export interface LeagueEvent {
  watcher_id: string | null;
  at: string;
  kind: EventKind;
  data?: Record<string, unknown>;
  text: string;
}

/** "portwatch.online", "vuyp.github.io/gta6-pc-race". */
export function displayDomain(url: string): string {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  const path = u.pathname.replace(/\/+$/, "");
  return host.endsWith(".github.io") && path ? `${host}${path}` : host;
}

const ERROR_WORDS: Record<string, string> = {
  dns: "DNS",
  tls: "TLS",
  timeout: "timeout",
  http: "HTTP",
  parked: "parked",
  robots: "robots.txt",
};

function pick<T>(items: T[], seed: string): T {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return items[Math.abs(h) % items.length];
}

const fmtPct = (n: number) => `${Math.round(n * 10) / 10}%`;

export const copy = {
  went_down: (site: string, errorClass: string | null, http?: number | null) => {
    const why = errorClass === "http" && http ? `HTTP ${http}` : ERROR_WORDS[errorClass ?? ""] ?? "unknown";
    return pick(
      [
        `${site} leaves the field (${why}). Medical staff are on the way.`,
        `${site} goes down (${why}). The physio is jogging over.`,
        `${site} is off the pitch (${why}). No word from the bench.`,
      ],
      site + why,
    );
  },
  back_up: (site: string) =>
    pick([`${site} returns to the field. The crowd is cautiously polite.`, `${site} is back up and jogging gingerly.`], site),
  parked: (site: string) => `${site} has been sold to a domain broker mid-season.`,
  real_change: (site: string, seed = "") =>
    pick(
      [
        `${site} actually updated. Analysts are stunned.`,
        `${site} changes something on the page. Replays confirm it.`,
        `${site} posts a real update. The press box checks it twice.`,
      ],
      site + seed,
    ),
  pct_change: (site: string, from: number, to: number) => `${site} moves the PC port from ${fmtPct(from)} to ${fmtPct(to)}.`,
  pct_regression: (site: string, from: number, to: number) => `${site} goes backwards: ${fmtPct(from)} → ${fmtPct(to)}.`,
  leader_change: (site: string, leader: string, previous: string | null) =>
    previous ? `${site} names a new leader: ${leader}, replacing ${previous}.` : `${site} names a new leader: ${leader}.`,
  leader_dmca: (site: string, leader: string, status: "dmca" | "removed") =>
    status === "dmca"
      ? `${site} reports its own leader, ${leader}, has been DMCA'd. ${leader} remains top of ${site}'s table.`
      : `${site} lists its leader, ${leader}, as removed. The ranking stands. Nobody has told the ranking.`,
  // There is no endgame, so every date that passes is a miss: the record is always 0 for N.
  prediction_missed: (site: string, date: string, misses: number) =>
    `Another prediction expires (${date}). ${site} is now 0 for ${misses}.`,
  milestone: (site: string, days: number) => `${site} reaches ${days} days of NO.`,
  stale_claim: (site: string, claimedAgo: string, since: string) => `${site} claims '${claimedAgo}'. Page unchanged since ${since}.`,
  rank_change: (site: string, from: number, to: number) =>
    to < from ? `${site} climbs to #${to} (from #${from}).` : `${site} slips to #${to} (from #${from}).`,
  roster_change: (site: string) => `${site} has changed formation. Our scouts are switching to the AI analyst.`,
  roster_restored: (site: string) => `${site} returns to its usual formation.`,
  opted_out: (site: string) => `${site} declines to be watched. Respect.`,
};

/** "2 min ago", "5 h ago", "3 days ago" for stale-claim copy. */
export function agoPhrase(fromIso: string, now: Date): string {
  const mins = Math.max(0, Math.round((now.getTime() - Date.parse(fromIso)) / 60_000));
  if (mins < 60) return `checked ${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `updated ${h} h ago`;
  return `updated ${Math.round(h / 24)} days ago`;
}

export function monthName(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
}

export function isMilestone(days: number): boolean {
  return days > 0 && (days % 100 === 0 || days === 365 || days === 730);
}

export async function insertEvents(db: D1Database, events: LeagueEvent[]): Promise<void> {
  if (!events.length) return;
  const stmt = db.prepare("INSERT INTO events (watcher_id, at, kind, data_json, text) VALUES (?, ?, ?, ?, ?)");
  await db.batch(events.map((e) => stmt.bind(e.watcher_id, e.at, e.kind, e.data ? JSON.stringify(e.data) : null, e.text)));
}
