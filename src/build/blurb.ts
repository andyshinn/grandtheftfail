// One line of club commentary per watcher, picked from its most notable number.
// Deadpan, affectionate, never mean to the people running the sites.

import type { Standings, Watcher } from "../types/standings.ts";
import { displayDomain } from "./events.ts";

export type BlurbInput = Omit<Watcher, "blurb">;

export interface BlurbContext {
  now: Date;
  total: number;
  families: Standings["census"]["families"];
  /** Heaviest and lightest page weight in the league, for superlatives. */
  maxWeight: number | null;
  minWeight: number | null;
}

const n = (x: number) => Math.round(x).toLocaleString("en-US");
const days = (x: number) => (Math.round(x) === 1 ? "1 day" : `${n(x)} days`);
const NUM_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (x: number) => NUM_WORDS[x] ?? n(x);

function mins(x: number): string {
  if (x < 90) return `${Math.round(x)} min`;
  if (x < 48 * 60) return `${Math.round(x / 60)} hours`;
  return days(x / 1440);
}

function since(iso: string | null, now: Date): string {
  if (!iso) return "a while";
  const h = (now.getTime() - Date.parse(iso)) / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} hours`;
  return days(h / 24);
}

export function blurb(w: BlurbInput, ctx: BlurbContext): string {
  const site = displayDomain(w.url);
  const fam = ctx.families.find((f) => f.member_ids.includes(w.id));
  const weight = w.page_weight_mb;
  const real = w.days_since_real_change;

  if (w.status === "opted_out")
    return "Asked not to be watched, via robots.txt, and is not. The league respects a closed door and keeps the seat warm.";
  if (w.status === "parked")
    return "Parked. The domain now answers a different question, namely whether you would like to buy it. Uptime remains excellent.";
  if (w.status === "down") return downLine(w);
  if (w.stale_claim && real != null)
    return `Claims an update ${since(w.claimed_last_updated_at, ctx.now)} ago. The page has not really changed in ${days(real)}. The clock on it is, to be fair, still running.`;
  if (w.port_status === "yes")
    return `Currently reports YES${w.port_leader ? `, on behalf of ${w.port_leader}` : ""}. The rest of the league says NO, and the league has asked for the paperwork.`;
  if ((w.leader_status === "dmca" || w.leader_status === "removed") && w.port_leader)
    return w.leader_status === "dmca"
      ? `Still names ${w.port_leader} as the leader, a project its own page marks as DMCA'd. Loyalty is not scored, but it is noted.`
      : `Still names ${w.port_leader} as the leader, a project its own page lists as removed. The table has not been told.`;
  if (w.rank === 1 && (w.no_streak_days ?? 0) > 0)
    return `Top of the table. Has said NO for ${days(w.no_streak_days!)} running and shows no sign of fatigue.`;
  if (w.claimed_refresh_minutes && w.real_change_interval_minutes && w.real_change_interval_minutes / w.claimed_refresh_minutes >= 20)
    return `Advertises a refresh every ${mins(w.claimed_refresh_minutes)}. The content actually changes about every ${mins(w.real_change_interval_minutes)}. The refresh is, technically, happening.`;
  if (w.missed_predictions >= 2) {
    const pending = w.predicted_dates.length - w.missed_predictions;
    return `${word(w.missed_predictions)} predictions, ${word(w.missed_predictions).toLowerCase()} misses${pending > 0 ? `, ${pending === 1 ? "another" : word(pending).toLowerCase() + " more"} pending` : ""}. The league admires the stamina.`;
  }
  if (weight != null && weight === ctx.maxWeight && weight >= 2)
    return `Delivers the heaviest NO in the league at ${weight.toFixed(1)} MB. Every byte of it says the same word.`;
  if (w.claimed_visitors != null && w.claimed_visitors >= 1000)
    return `Reports ${n(w.claimed_visitors)} visitors. Attendance figures are self-reported and the league has chosen to be happy for them.`;
  if (w.activity_label === "abandoned" && real != null && !w.stale_claim)
    return `Has not changed in ${days(real)} and has never claimed otherwise. A club at peace.`;
  if (fam && fam.founder_id !== w.id)
    return `Wears the kit of ${fam.name.replace(/^The /, "the ")}, stitch for stitch. Originality points were deducted at the door.`;
  if (fam && fam.founder_id === w.id)
    return `Founded a lineage of ${fam.member_ids.length - 1} imitator${fam.member_ids.length === 2 ? "" : "s"}. Imitated, never credited.`;
  if (weight != null && weight === ctx.minWeight)
    return `Lightest NO in the league at ${weight < 0.1 ? weight.toFixed(2) : weight.toFixed(1)} MB. Says what it has to say and leaves.`;
  if (w.freshness_grade === "A")
    return `${site} actually updates, and its timestamp matches reality. Officials checked twice.`;
  return "Quietly consistent. Says NO on schedule and keeps its own counsel.";
}

function downLine(w: BlurbInput): string {
  const downDays = [...w.history].reverse().findIndex((h) => h.form !== "down");
  const streak = downDays < 0 ? w.history.length : downDays;
  const tls = w.tls_ok === false ? " Certificate also failing." : "";
  if (streak >= 2) return `Down for ${days(streak)} and counting.${tls} The day counter is presumed to be still counting, somewhere.`;
  return `Left the field at the last check.${tls} The physio is jogging over. No word from the bench.`;
}
