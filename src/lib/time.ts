export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;

export function isoDate(d: Date | string | number): string {
  return new Date(d).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  return isoDate(Date.parse(date + "T00:00:00Z") + n * DAY_MS);
}

export function daysBetween(a: string | number | Date, b: string | number | Date): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / DAY_MS;
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function round(n: number | null | undefined, digits = 1): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

const UNIT_MS: [RegExp, number][] = [
  [/^(s|secs?|seconds?)$/, 1000],
  [/^(m|mins?|minutes?)$/, 60_000],
  [/^(h|hrs?|hours?)$/, HOUR_MS],
  [/^(d|days?)$/, DAY_MS],
  [/^(w|wks?|weeks?)$/, 7 * DAY_MS],
  [/^(mo|mos|months?)$/, 30 * DAY_MS],
  [/^(y|yrs?|years?)$/, 365 * DAY_MS],
];

/** "Updated 2h ago", "3 minutes ago", "just now", "yesterday" -> ISO, relative to `now`. */
export function parseRelative(text: string, now: Date): string | null {
  const t = text.toLowerCase();
  if (/\b(just now|right now|moments? ago|a few seconds ago)\b/.test(t)) return now.toISOString();
  if (/\btoday\b/.test(t)) return now.toISOString();
  if (/\byesterday\b/.test(t)) return new Date(now.getTime() - DAY_MS).toISOString();
  const m = t.match(/(\d+|an?|one)\s*([a-z]+)\s+ago\b/);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : 1;
  const unit = UNIT_MS.find(([re]) => re.test(m[2]));
  if (!unit) return null;
  return new Date(now.getTime() - n * unit[1]).toISOString();
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Absolute dates: ISO, "01.12.2026, 17:02", "1 Dec 2026", "December 1, 2026", "Dec 2, 2026, 10:30 PM UTC".
 * A date without a year ("Nov 28") gets the year that puts it closest to `now` without
 * being more than ~2 months in the future.
 */
export function parseDate(text: string, now: Date): string | null {
  const t = text.replace(/ /g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  // Day-first numeric dates, as toLocaleString writes them in ru/de/fr ("01.12.2026, 17:02:53"). Read as UTC.
  const dmy = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (dmy) {
    const [, d, mo, y, hh = "0", mm = "0", ss = "0"] = dmy;
    const ms = Date.UTC(+y, +mo - 1, +d, +hh, +mm, +ss);
    return +mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? new Date(ms).toISOString() : null;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) {
    const ms = Date.parse(t.length === 10 ? t + "T00:00:00Z" : t);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  const hasYear = /\b(19|20)\d{2}\b/.test(t);
  const monthIdx = MONTHS.findIndex((m) => new RegExp(`\\b${m}[a-z]*\\.?\\b`, "i").test(t));
  const dayMatch = t.match(/\b(\d{1,2})(st|nd|rd|th)?\b(?!:)/);
  if (monthIdx >= 0 && dayMatch) {
    const day = Number(dayMatch[1]);
    const time = t.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    let hh = 0;
    let mm = 0;
    if (time) {
      hh = Number(time[1]);
      const ampm = time[3]?.toLowerCase();
      if (ampm === "pm" && hh < 12) hh += 12;
      if (ampm === "am" && hh === 12) hh = 0;
      mm = Number(time[2]);
    }
    const make = (y: number) => Date.UTC(y, monthIdx, day, hh, mm);
    if (hasYear) {
      const y = Number(t.match(/\b((19|20)\d{2})\b/)![1]);
      return new Date(make(y)).toISOString();
    }
    const y = now.getUTCFullYear();
    let ms = make(y);
    if (ms - now.getTime() > 60 * DAY_MS) ms = make(y - 1);
    else if (now.getTime() - ms > 305 * DAY_MS) ms = make(y + 1);
    return new Date(ms).toISOString();
  }
  const ms = Date.parse(t);
  if (!Number.isNaN(ms) && hasYear) return new Date(ms).toISOString();
  return null;
}

const UNIT_MINUTES: [RegExp, number][] = [
  [/^s(ec(ond)?s?)?$/, 1 / 60],
  [/^m(in(ute)?s?)?$/, 1],
  [/^h(ours?|rs?)?$/, 60],
  [/^d(ays?)?$/, 1440],
  [/^w(eeks?|ks?)?$/, 10080],
];

/**
 * A claimed refresh cadence in minutes: "every 3 minutes" -> 3, "3-hour scout" -> 180, "every 6h" -> 360,
 * "refreshes hourly" -> 60, "24-hour update" -> 1440, "every 30 seconds" -> 1 (rounded, at least 1).
 */
const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15, twenty: 20, thirty: 30, "forty-five": 45, sixty: 60,
};

export function parseMinutes(text: string): number | null {
  const s = text
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/\b(forty-five|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|sixty)\b/g, (w) => String(NUMBER_WORDS[w]));
  const m = s.match(/(\d+(?:\.\d+)?)\s*-?\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|wks?|w)\b/);
  if (m) {
    const unit = UNIT_MINUTES.find(([re]) => re.test(m[2]));
    if (unit) return Math.max(1, Math.round(Number(m[1]) * unit[1]));
  }
  if (/\bevery (a |one )?minute\b/.test(s)) return 1;
  if (/\b(hourly|every (an |one )?hour)\b/.test(s)) return 60;
  if (/\b(daily|every day|once a day|nightly)\b/.test(s)) return 1440;
  if (/\b(weekly|every week)\b/.test(s)) return 10080;
  return null;
}
