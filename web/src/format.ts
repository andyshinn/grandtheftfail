// Formatting helpers. Every string shown came from a third-party page at some point: always escape.

export const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const safeHref = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "#";
  } catch {
    return "#";
  }
};

/** Only colours we can put in a style attribute safely. */
export const safeColor = (c: string | null | undefined) => (c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : "var(--muted)");

/** "portwatch.online", "vuyp.github.io/gta6-pc-race". Matches the backend's displayDomain. */
export const domain = (u: string) => {
  try {
    const url = new URL(u);
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "");
    return host.endsWith(".github.io") && path ? host + path : host;
  } catch {
    return u;
  }
};

export const num = (n: number | null | undefined, digits = 0) =>
  n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });

/** "12%", "70.3%": at most one decimal, none when whole. */
export const pct = (n: number | null | undefined) => (n == null ? "—" : `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`);

export const DAY_MS = 86_400_000;

/** "14 min ago", "3 h ago", "12 days ago". */
export function agoMins(mins: number | null): string {
  if (mins == null) return "no timestamp";
  if (mins < 60) return `${Math.max(1, Math.round(mins))} min ago`;
  if (mins < 2880) return `${Math.round(mins / 60)} h ago`;
  return `${Math.round(mins / 1440)} days ago`;
}

export const ago = (iso: string | null | undefined, now = Date.now()) => (iso ? agoMins((now - Date.parse(iso)) / 60_000) : "no timestamp");

/** Compact relative time for the ticker: "9m", "3h", "2d". */
export function agoShort(iso: string, now = Date.now()): string {
  const mins = Math.max(0, (now - Date.parse(iso)) / 60_000);
  if (mins < 60) return `${Math.max(1, Math.round(mins))}m`;
  if (mins < 2880) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
}

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** SVG polyline points on a 300×80 box, skipping nulls. */
export function line(values: (number | null)[], lo: number, hi: number): string {
  const n = values.length;
  const pts: string[] = [];
  values.forEach((v, i) => {
    if (v == null) return;
    const x = n > 1 ? (i * 300) / (n - 1) : 150;
    const y = 74 - ((v - lo) / (hi - lo || 1)) * 68;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  return pts.join(" ");
}
