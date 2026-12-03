// Writes web/public/standings.mock.json: the 5 seed watchers (values from recon on 2026-12-02)
// plus 7 invented ones. Claude Design and the placeholder SPA build against this file.
// Run with: npm run mock   (Node 22.18+ strips the types)

import { writeFileSync } from "node:fs";
import type { FormPip, Standings, Watcher, WatcherHistoryDay } from "../src/types/standings.ts";
import { freshnessGrade, rank, score } from "../src/build/scoring.ts";
import { consensus, leaders, withBlurbs } from "../src/build/standings.ts";
import { inferScale } from "../src/check/extract.ts";
import { rulebook } from "../config/scoring.ts";

const NOW = new Date("2026-12-02T22:37:00Z");
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const daysAgo = (d: number) => iso(NOW.getTime() - d * DAY);
const dateAgo = (d: number) => daysAgo(d).slice(0, 10);

let seed = 20261202;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const between = (a: number, b: number) => a + (b - a) * rand();

interface Spec {
  w: Partial<Watcher> & Pick<Watcher, "id" | "name" | "url" | "type" | "team_color">;
  days: number; // days of history
  uptime: number; // typical daily uptime %
  updateEvery: number; // days between real changes (0 = never)
  pct?: [number, number]; // completion % at start and now
  ms: number; // typical response time
  downFrom?: number; // went down N days ago
  role?: "solo" | "founder" | "copy";
  changes30: number;
}

const specs: Spec[] = [
  {
    w: {
      id: "gta6pcporttracker", name: "GTA 6 PC Port Tracker", url: "https://gta6pcporttracker.net/", type: "dedicated", team_color: "#2f80ed",
      port_status: "no", port_leader: "CGBJ", port_leader_raw: "CGBJ (cool_fox)", completion_scale: "none", leader_status: "active",
      claimed_last_updated_at: "2026-12-02T00:00:00.000Z", citations_count: 38, top_source: "web.archive.org",
      page_weight_mb: 0.09, request_count: 2, js_kb: 44, frameworks: [], ads_count: 0, donation_links: 0, affiliate_links: 0,
      registrar: "Porkbun LLC", tld: ".net", host: "Cloudflare", cert_issuer: "Google Trust Services", domain_age_days: 19,
    },
    days: 13, uptime: 99.8, updateEvery: 1, ms: 180, changes30: 11,
  },
  {
    w: {
      id: "vuyp-race", name: "GTA VI PC Race", url: "https://vuyp.github.io/gta6-pc-race/", type: "github", team_color: "#ff4f9a",
      port_status: "yes", port_leader: "Vice-Tay", port_leader_raw: "Vice-Tay", claimed_last_updated_at: "2026-11-28T00:17:00.000Z",
      citations_count: 77, top_source: "github.com/TaynanGT", page_weight_mb: 0.19, request_count: 4, js_kb: 0, frameworks: [],
      ads_count: 0, donation_links: 0, affiliate_links: 0, registrar: "GitHub (Microsoft)", tld: ".io", host: "GitHub Pages",
      cert_issuer: "Let's Encrypt", domain_age_days: 12, github: { stars: 390, forks: 21, pushed_at: "2026-11-28T00:20:11Z", commits_30d: 412 },
    },
    days: 12, uptime: 100, updateEvery: 0, pct: [57.1, 100], ms: 45, changes30: 9,
  },
  {
    w: {
      id: "portwatch-vi-xyz", name: "PortWatch VI", url: "https://portwatch-vi.xyz/", type: "dedicated", team_color: "#f2994a",
      port_status: "unknown", port_leader: "VIctory-xmem", port_leader_raw: "VIctory-xmem", claimed_last_updated_at: "2026-12-02T20:09:05.000Z",
      leader_status: "active", claimed_refresh_minutes: 180,
      citations_count: 24, top_source: "news.google.com", page_weight_mb: 2.72, request_count: 42, js_kb: 179,
      frameworks: [], ads_count: 0, donation_links: 0, affiliate_links: 2, registrar: "Spaceship, Inc.", tld: ".xyz", host: "Cloudflare",
      cert_issuer: "Google Trust Services", domain_age_days: 14, claimed_visitors: 2072,
    },
    days: 13, uptime: 98.9, updateEvery: 1, pct: [31, 77], ms: 240, role: "founder", changes30: 13,
  },
  {
    w: {
      id: "portwatchvi-blog", name: "PortWatch VI (.blog)", url: "https://portwatchvi.blog/", type: "dedicated", team_color: "#9b51e0",
      port_status: "no", port_leader: "Kelvaroq", port_leader_raw: "Kelvaroq", claimed_last_updated_at: "2026-12-02T22:30:43.743Z",
      claimed_refresh_minutes: 3,
      citations_count: 9, top_source: "github.com/stellarr-studio", page_weight_mb: 0.89, request_count: 26, js_kb: 502,
      frameworks: ["Next.js"], ads_count: 1, donation_links: 0, affiliate_links: 0, registrar: "NameSilo, LLC", tld: ".blog", host: "Cloudflare",
      cert_issuer: "Google Trust Services", domain_age_days: 9,
    },
    days: 9, uptime: 97.5, updateEvery: 0, pct: [68.8, 68.8], ms: 610, role: "copy", changes30: 1,
  },
  {
    w: {
      id: "portwatch-online", name: "PortWatch VI (.online)", url: "https://portwatch.online/", type: "dedicated", team_color: "#27ae60",
      port_status: "no", port_leader: "VIctory-NVIDIA", port_leader_raw: "VIctory-NVIDIA", claimed_last_updated_at: "2026-11-28T00:00:00.000Z",
      leader_status: "dmca",
      citations_count: 30, top_source: "github.com/Marvisak", page_weight_mb: 0.22, request_count: 2, js_kb: 0, frameworks: ["WordPress"],
      ads_count: 0, donation_links: 1, affiliate_links: 0, registrar: "Hostinger Operations, UAB", tld: ".online", host: "Cloudflare",
      cert_issuer: "Let's Encrypt", domain_age_days: 11,
    },
    days: 11, uptime: 99.1, updateEvery: 0, pct: [33.8, 90], ms: 330, role: "copy", changes30: 4,
  },
  // Invented teams below. Fictional domains for layout and copy only.
  {
    w: {
      id: "isgta6onpcyet", name: "Is GTA 6 On PC Yet?", url: "https://isgta6onpcyet.lol/", type: "countdown", team_color: "#eb5757",
      port_status: "no", claimed_last_updated_at: "2026-12-02T22:35:00.000Z", day_counter: 1093, claimed_start_date: "2023-12-05",
      citations_count: 0, page_weight_mb: 4.7, request_count: 88, js_kb: 1430, frameworks: ["React", "Tailwind"], ads_count: 3,
      donation_links: 1, affiliate_links: 2, registrar: "Namecheap, Inc.", tld: ".lol", host: "Vercel", cert_issuer: "Let's Encrypt",
      domain_age_days: 1094, claimed_visitors: 48213,
    },
    days: 90, uptime: 99.9, updateEvery: 0, ms: 95, changes30: 0,
  },
  {
    w: {
      id: "gta6pc-countdown", name: "GTA 6 PC Countdown", url: "https://gta6pc-countdown.net/", type: "countdown", team_color: "#f2c94c",
      port_status: "no", claimed_last_updated_at: "2026-12-01T09:00:00.000Z", claimed_start_date: "2024-05-02",
      predicted_dates: ["2025-10-26", "2026-05-26", "2026-11-19", "2026-11-30", "2027-03-31"], citations_count: 6,
      top_source: "reddit.com/r/GamingLeaksAndRumours", page_weight_mb: 1.6, request_count: 31, js_kb: 260, frameworks: ["jQuery"],
      ads_count: 2, donation_links: 0, affiliate_links: 4, registrar: "GoDaddy.com, LLC", tld: ".net", host: "LiteSpeed (shared hosting)",
      cert_issuer: "Sectigo Limited", domain_age_days: 944,
    },
    days: 90, uptime: 93.2, updateEvery: 9, ms: 1240, changes30: 3,
  },
  {
    w: {
      id: "portwatch-vi-pages", name: "PortWatch VI Mirror", url: "https://portwatch-vi-mirror.pages.dev/", type: "mirror", team_color: "#56ccf2",
      port_status: "no", port_leader: "VIctory-xmem", port_leader_raw: "VIctory xmem", claimed_last_updated_at: "2026-12-02T22:00:00.000Z",
      leader_status: "dmca", claimed_refresh_minutes: 15,
      citations_count: 24, top_source: "news.google.com", page_weight_mb: 2.68, request_count: 40, js_kb: 177, frameworks: [],
      ads_count: 0, donation_links: 0, affiliate_links: 0, registrar: null, tld: ".dev", host: "Cloudflare", cert_issuer: "Google Trust Services",
      domain_age_days: 6,
    },
    days: 6, uptime: 100, updateEvery: 0, pct: [74, 74], ms: 60, role: "copy", changes30: 1,
  },
  {
    w: {
      id: "portwatch6-gh", name: "portwatch6", url: "https://portwatch6.github.io/watch/", type: "github", team_color: "#bdbdbd",
      port_status: "no", port_leader: "Leonida", port_leader_raw: "LEONIDA", claimed_last_updated_at: "2026-11-21T12:00:00.000Z",
      leader_status: "removed",
      citations_count: 3, top_source: "x.com/LeonidaPort", page_weight_mb: 0.04, request_count: 3, js_kb: 6, frameworks: ["Jekyll"],
      ads_count: 0, donation_links: 0, affiliate_links: 0, registrar: "GitHub (Microsoft)", tld: ".io", host: "GitHub Pages",
      cert_issuer: "Let's Encrypt", domain_age_days: 13, github: { stars: 7, forks: 1, pushed_at: "2026-11-21T12:04:00Z", commits_30d: 5 },
    },
    days: 13, uptime: 100, updateEvery: 0, pct: [12, 12], ms: 40, changes30: 1,
  },
  {
    w: {
      id: "leonida-port-watch", name: "Leonida Port Watch", url: "https://leonida-port.watch/", type: "dedicated", team_color: "#6fcf97",
      port_status: "no", port_leader: "XCL", port_leader_raw: "XCL", claimed_last_updated_at: "2026-11-27T18:00:00.000Z",
      citations_count: 12, top_source: "github.com/xcl-dev", page_weight_mb: 1.1, request_count: 19, js_kb: 140, frameworks: ["Astro"],
      ads_count: 0, donation_links: 2, affiliate_links: 0, registrar: "Gandi SAS", tld: ".watch", host: "Netlify", cert_issuer: "Let's Encrypt",
      domain_age_days: 10,
    },
    days: 10, uptime: 99, updateEvery: 2, pct: [20, 35], ms: 410, downFrom: 2, changes30: 4,
  },
  {
    w: {
      id: "pcportwhen", name: "PC Port When", url: "https://pcportwhen.xyz/", type: "dedicated", team_color: "#828282",
      port_status: null, claimed_last_updated_at: null, citations_count: null, page_weight_mb: 0.3, request_count: 12, js_kb: 80,
      frameworks: [], ads_count: 1, donation_links: 0, affiliate_links: 0, registrar: "Dynadot Inc", tld: ".xyz", host: "Unknown",
      cert_issuer: "Let's Encrypt", domain_age_days: 31,
    },
    days: 30, uptime: 100, updateEvery: 0, ms: 300, downFrom: 4, changes30: 0,
  },
  {
    w: {
      id: "noportyet", name: "No Port Yet", url: "https://noportyet.com/", type: "dedicated", team_color: "#2d9cdb",
      port_status: null, registrar: "Cloudflare, Inc.", tld: ".com", host: "Cloudflare", cert_issuer: "Google Trust Services", domain_age_days: 40,
    },
    days: 20, uptime: 100, updateEvery: 4, ms: 150, downFrom: 6, changes30: 2,
  },
];

const status: Record<string, Watcher["status"]> = { "leonida-port-watch": "down", pcportwhen: "parked", noportyet: "opted_out" };

function history(s: Spec): WatcherHistoryDay[] {
  const out: WatcherHistoryDay[] = [];
  for (let d = s.days - 1; d >= 0; d--) {
    const down = s.downFrom != null && d < s.downFrom;
    const uptime = down ? Math.round(between(0, 30)) : Math.min(100, Math.round(between(s.uptime - 3, s.uptime + 2) * 10) / 10);
    const updated = s.updateEvery > 0 && d % s.updateEvery === 0;
    const t = s.days > 1 ? (s.days - 1 - d) / (s.days - 1) : 1;
    const pct = s.pct ? Math.round((s.pct[0] + (s.pct[1] - s.pct[0]) * t + (t < 1 ? between(-2, 2) : 0)) * 10) / 10 : null;
    const form: FormPip = uptime < 50 ? "down" : updated ? "updated" : "stale";
    out.push({ date: dateAgo(d), uptime_pct: uptime, completion_pct: pct, median_response_ms: Math.round(between(s.ms * 0.8, s.ms * 1.3)), form });
  }
  return out;
}

const families = [
  { name: "The PortWatch VI family", founder_id: "portwatch-vi-xyz", member_ids: ["portwatch-vi-xyz", "portwatchvi-blog", "portwatch-online", "portwatch-vi-pages"] },
];
const familyOf = (id: string) => (families[0].member_ids.includes(id) ? families[0].name : "solo");

/** Sites that publish completion on their own scale, as the scraper would record it. */
const RAW_SCALE: Record<string, string> = { "portwatchvi-blog": "5.5/8 milestones", "portwatch-vi-pages": "3.7/5 port steps" };

const drafts = specs.map((s) => {
  const h = history(s);
  const st = status[s.w.id] ?? "up";
  const lastChangeDaysAgo = s.updateEvery > 0 ? Math.min(...h.map((x, i) => (x.form === "updated" ? h.length - 1 - i : 999))) : s.days;
  const days = st === "up" ? lastChangeDaysAgo + 0.4 : lastChangeDaysAgo;
  const grade = freshnessGrade(days);
  const claimed = s.w.claimed_last_updated_at ?? null;
  const staleClaim = !!claimed && NOW.getTime() - Date.parse(claimed) < DAY && days > 7;
  const uptime = Math.round((h.reduce((a, x) => a + (x.uptime_pct ?? 0), 0) / h.length) * 10) / 10;
  const missed = (s.w.predicted_dates ?? []).filter((d) => d < NOW.toISOString().slice(0, 10)).length;
  const sc = score({
    uptime_pct: uptime,
    freshness_grade: grade,
    missed_predictions: missed,
    family_role: s.role ?? "solo",
    real_changes_30d: s.changes30,
    stale_claim: staleClaim,
    page_weight_mb: s.w.page_weight_mb ?? null,
    ads_count: s.w.ads_count ?? null,
    affiliate_links: s.w.affiliate_links ?? null,
  });
  const noStreak = s.w.day_counter ?? (s.w.port_status === "no" ? s.days : s.w.port_status ? 0 : null);
  const activity: Watcher["activity_label"] = st !== "up" ? st : days <= 30 ? "active" : "abandoned";
  const w: Omit<Watcher, "rank" | "rank_change" | "blurb"> = {
    status: st,
    activity_label: activity,
    points: sc.points,
    points_breakdown: sc.breakdown,
    form: h.slice(-5).map((x) => x.form),
    uptime_pct: uptime,
    median_response_ms: s.ms,
    tls_ok: st === "parked" ? false : true,
    last_real_change_at: s.updateEvery > 0 ? daysAgo(lastChangeDaysAgo + 0.4) : null,
    claimed_last_updated_at: claimed,
    days_since_real_change: Math.round(days * 10) / 10,
    freshness_grade: grade,
    stale_claim: staleClaim,
    no_streak_days: noStreak,
    longest_no_streak: noStreak,
    day_counter: null,
    claimed_start_date: null,
    start_date_delta_days: null,
    port_status: null,
    port_leader: null,
    port_leader_raw: null,
    leader_completion_pct: s.pct ? h[h.length - 1].completion_pct : null,
    leader_completion_raw: s.pct ? RAW_SCALE[s.w.id] ?? `${h[h.length - 1].completion_pct}%` : null,
    completion_scale: s.pct ? inferScale(RAW_SCALE[s.w.id] ?? "%") : null,
    leader_status: null,
    claimed_refresh_minutes: null,
    // Watched minutes in the 30-day window per real change, as computeLeague does.
    real_change_interval_minutes: s.changes30 > 0 ? Math.round((Math.min(s.days, 30) * 1440) / s.changes30) : null,
    predicted_dates: [],
    missed_predictions: missed,
    citations_count: null,
    top_source: null,
    claimed_visitors: null,
    page_weight_mb: null,
    request_count: null,
    js_kb: null,
    frameworks: [],
    ads_count: null,
    donation_links: null,
    affiliate_links: null,
    domain_age_days: null,
    registrar: null,
    tld: null,
    host: null,
    cert_issuer: null,
    template_family: familyOf(s.w.id),
    github: null,
    extraction_method: s.w.port_status == null ? "none" : s.w.id === "portwatchvi-blog" ? "ai" : "selector",
    history: h,
    ...s.w,
  };
  if (s.w.id === "vuyp-race") {
    w.leader_completion_pct = 100;
    w.leader_completion_raw = "Stage 7 of 7";
    w.completion_scale = "levels";
  }
  return w;
});

const starts = drafts.map((d) => d.claimed_start_date).filter((d): d is string => !!d).map((d) => Date.parse(d)).sort((a, b) => a - b);
const medStart = starts.length ? starts[Math.floor(starts.length / 2)] : null;
for (const d of drafts) {
  if (d.claimed_start_date && medStart != null) d.start_date_delta_days = Math.round((Date.parse(d.claimed_start_date) - medStart) / DAY);
}

const ranked = rank(drafts).map((w, i) => ({ ...w, rank_change: [0, 1, -1, 2, 0, -2, 0, 1, -1, 0, 0, 3][i] ?? 0 }));
const watchers: Watcher[] = withBlurbs(ranked, families, NOW);

const ticker: Standings["ticker"] = [
  { at: "2026-12-02T22:30:00Z", watcher_id: "portwatchvi-blog", kind: "stale_claim", text: "portwatchvi.blog claims 'checked 7 min ago'. Page unchanged since November 23." },
  { at: "2026-12-02T22:20:00Z", watcher_id: "portwatch-vi-pages", kind: "leader_dmca", text: "portwatch-vi-mirror.pages.dev reports its own leader, VIctory-xmem, has been DMCA'd. VIctory-xmem remains top of portwatch-vi-mirror.pages.dev's table." },
  { at: "2026-12-02T22:12:00Z", watcher_id: "portwatch-vi-xyz", kind: "pct_change", text: "portwatch-vi.xyz moves the PC port from 74% to 77%." },
  { at: "2026-12-02T21:09:00Z", watcher_id: "leonida-port-watch", kind: "went_down", text: "leonida-port.watch leaves the field (DNS). Medical staff are on the way." },
  { at: "2026-12-02T20:07:00Z", watcher_id: "gta6pcporttracker", kind: "real_change", text: "gta6pcporttracker.net actually updated. Analysts are stunned." },
  { at: "2026-12-02T04:23:00Z", watcher_id: "isgta6onpcyet", kind: "milestone", text: "isgta6onpcyet.lol reaches 1,093 days of NO." },
  { at: "2026-12-01T04:23:00Z", watcher_id: "gta6pc-countdown", kind: "prediction_missed", text: "Another prediction expires (2026-11-30). gta6pc-countdown.net is now 0 for 4." },
  { at: "2026-12-01T04:23:00Z", watcher_id: "portwatch-online", kind: "rank_change", text: "portwatch.online climbs to #3 (from #5)." },
  { at: "2026-11-30T15:07:00Z", watcher_id: "portwatchvi-blog", kind: "roster_change", text: "portwatchvi.blog has changed formation. Our scouts are switching to the AI analyst." },
  { at: "2026-11-30T11:07:00Z", watcher_id: "portwatch-vi-xyz", kind: "leader_change", text: "portwatch-vi.xyz names a new leader: VIctory-xmem, replacing VIctory-NVIDIA." },
  { at: "2026-11-29T08:07:00Z", watcher_id: "pcportwhen", kind: "parked", text: "pcportwhen.xyz has been sold to a domain broker mid-season." },
  { at: "2026-11-28T00:37:00Z", watcher_id: "vuyp-race", kind: "pct_regression", text: "vuyp.github.io/gta6-pc-race goes backwards: 100% → 85.7%." },
  { at: "2026-11-27T10:07:00Z", watcher_id: "noportyet", kind: "opted_out", text: "noportyet.com declines to be watched. Respect." },
];

const count = (f: (w: Watcher) => string[]) => {
  const out: Record<string, number> = {};
  for (const w of watchers) for (const k of f(w)) out[k] = (out[k] ?? 0) + 1;
  return out;
};
const by = (id: string) => watchers.find((w) => w.id === id)!;

const standings: Standings = {
  generated_at: NOW.toISOString(),
  last_check_at: "2026-12-02T22:31:00.000Z",
  league: consensus(watchers, NOW),
  census: {
    total: watchers.length,
    alive: watchers.filter((w) => w.activity_label === "active").length,
    stale: watchers.filter((w) => w.activity_label === "abandoned").length,
    down: watchers.filter((w) => w.status === "down").length,
    parked: watchers.filter((w) => w.status === "parked").length,
    opted_out: watchers.filter((w) => w.status === "opted_out").length,
    by_tld: count((w) => [w.tld ?? "Unknown"]),
    by_host: count((w) => [w.host ?? "Unknown"]),
    by_framework: count((w) => (w.frameworks.length ? w.frameworks : ["Hand-rolled HTML"])),
    families,
  },
  leaders: leaders(watchers, families, NOW),
  ticker,
  scoring: rulebook(),
  watchers,
};

const out = decodeURIComponent(new URL("../web/public/standings.mock.json", import.meta.url).pathname);
writeFileSync(out, JSON.stringify(standings, null, 1) + "\n");
console.log(`wrote ${out}: ${watchers.length} watchers, ${JSON.stringify(standings).length} bytes`);
