// Markup for every section and popover, rendered from one Standings payload.
// Pure functions of data: no DOM access, no state beyond what is passed in.

import type { FormPip, Standings, Watcher } from "../../src/types/standings.ts";
import { COLUMNS, DESK_TIPS, FACT_TIPS, LEADER_TIPS, STAT_TIPS, STATUS_LABEL, TYPE_LABEL, WEIGHT_LABEL, tickerTag, type SortKey } from "./copy.ts";
import { DAY_MS, agoMins, agoShort, domain, esc, fmtDate, isoDate, line, num, pct, safeColor, safeHref } from "./format.ts";

export interface ViewState {
  sortKey: SortKey;
  sortDir: 1 | -1;
  usingMock: boolean;
  theme: "light" | "dark";
}

const ICON = {
  moon: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`,
  sun: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="ico"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  ext: `<svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" class="ico ext"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`,
  close: `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" class="ico"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
};

const CREST = `<svg width="38" height="44" viewBox="0 0 38 44" role="img" aria-label="Grand Theft Fail crest" class="crest">
<path d="M2 2h34v23c0 9-7 14-17 17C9 39 2 34 2 25z" fill="var(--crest)"/>
<rect x="9" y="10" width="20" height="4" rx="1" fill="#FF4FA3"/><rect x="9" y="17" width="20" height="4" rx="1" fill="#FF8A2B"/>
<rect x="11" y="24" width="16" height="4" rx="1" fill="#F5B81C"/><rect x="15" y="31" width="8" height="3" rx="1" fill="#F5B81C"/></svg>`;

/** 3 -> "3 min", 180 -> "3 h", 2880 -> "2 days". */
function cadence(mins: number): string {
  if (mins < 90) return `${Math.round(mins)} min`;
  if (mins < 48 * 60) return `${Math.round(mins / 60)} h`;
  const d = Math.round(mins / 1440);
  return `${d} day${d === 1 ? "" : "s"}`;
}

const tipBtn = (label: string, tip: string, cls = "") => `<button type="button" class="tip-btn ${cls}" data-tip="${esc(tip)}">${esc(label)}</button>`;
const statusDot = (s: Watcher["status"]) => `<span class="sdot sdot-${s}" aria-hidden="true"></span>`;
const typeBadge = (t: Watcher["type"]) => `<span class="badge">${esc(TYPE_LABEL[t] ?? t)}</span>`;
const swatch = (c: string, cls = "") => `<span class="swatch ${cls}" style="background:${safeColor(c)}" aria-hidden="true"></span>`;
const closeBtn = `<button type="button" class="btn icon-btn" data-close aria-label="Close">${ICON.close}</button>`;

function gradeCls(g: Watcher["freshness_grade"]) {
  if (g === "A" || g === "B") return "g-up";
  if (g === "C") return "g-stale";
  if (g === "D") return "g-warn";
  if (g === "F") return "g-down";
  return "g-none";
}

const PIP: Record<FormPip, [string, string]> = { updated: ["U", "Updated"], stale: ["S", "Stale"], down: ["D", "Down"] };

// ---------- header and ticker ----------

export function header(d: Standings, v: ViewState): string {
  const mins = (Date.now() - Date.parse(d.last_check_at)) / 60_000;
  const late = mins > 120;
  return `<header class="top">
  <div class="brand">${CREST}<div class="brand-text"><span class="wordmark">Grand Theft Fail</span><span class="tagline">Tracking the trackers</span></div></div>
  <div class="checked"><span class="cdot${late ? " late" : ""}" aria-hidden="true"></span><span>Last checked: <b data-checked>${esc(agoMins(mins))}</b> · checked hourly</span></div>
  <div class="actions">
    <button type="button" class="btn" data-open="rules">Rules</button>
    <button type="button" class="btn" data-open="census">Census</button>
    <button type="button" class="btn icon-btn" data-theme-toggle aria-label="${v.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}">${v.theme === "dark" ? ICON.sun : ICON.moon}</button>
  </div>
</header>
<div class="sunset-rule" aria-hidden="true"></div>`;
}

export function ticker(d: Standings): string {
  const items = d.ticker.slice(0, 20).map((e) => {
    const [tag, color] = tickerTag(e.kind);
    return `<span class="tk-item"><span class="tk-tag" style="color:${color}">${esc(tag)}</span><span class="tk-text">${esc(e.text)}</span><span class="tk-at">${esc(agoShort(e.at))} ago</span></span>`;
  });
  if (!items.length) items.push(`<span class="tk-item"><span class="tk-text">No incidents. The league is quiet. Suspiciously quiet.</span></span>`);
  const run = items.join("");
  // The second copy makes the loop seamless; screen readers get the first only.
  return `<div class="ticker" role="region" aria-label="Wire: latest league events">
  <span class="tk-label">WIRE</span>
  <div class="tk-window"><div class="tk-track" style="--tk-dur:${Math.max(30, items.length * 7)}s"><div class="tk-run">${run}</div><div class="tk-run" aria-hidden="true">${run}</div></div></div>
</div>`;
}

// ---------- consensus desk ----------

export function desk(d: Standings): string {
  const L = d.league;
  const total = d.watchers.length;
  if (L.consensus_pct == null || L.pct_min == null || L.pct_max == null) {
    return section("Consensus Desk", "Many sites track the port. This is what they say, averaged without comment.",
      `<div class="desk"><div class="desk-panel"><p class="muted">No watcher has filed a completion figure yet. The desk is waiting, like everyone else.</p></div></div>`);
  }
  const [int, dec] = L.consensus_pct.toFixed(1).split(".");
  const agree = Array.from({ length: L.reporting_count }, (_, i) => `<span class="agree${i < L.leader_agreement_count ? " on" : ""}"></span>`).join("");

  const reporting = d.watchers
    .filter((w) => w.status === "up" && w.leader_completion_pct != null)
    .sort((a, b) => a.leader_completion_pct! - b.leader_completion_pct!);
  const lanes = [-99, -99, -99];
  const dots = reporting
    .map((w) => {
      const p = Math.max(0, Math.min(100, w.leader_completion_pct!));
      let lane = lanes.findIndex((last) => p - last >= 6);
      if (lane < 0) lane = lanes.indexOf(Math.min(...lanes));
      lanes[lane] = p;
      const label = `${domain(w.url)}: ${w.port_leader ?? "no leader named"} at ${pct(w.leader_completion_pct)}`;
      return `<button type="button" class="pdot" data-dot="${esc(w.id)}" data-lane="${lane}" style="left:calc(${p}% - 9px);top:${54 - lane * 22}px;background:${safeColor(w.team_color)}" aria-label="${esc(label)}" aria-describedby="dot-card"></button>`;
    })
    .join("");

  const left = `<div class="desk-panel desk-main">
    <span>${tipBtn("Consensus completion", DESK_TIPS.consensus, "label")}</span>
    <div class="bignum">${esc(int)}<span class="bignum-dec">.${esc(dec)}%</span></div>
    <span class="muted small">Mean of ${L.reporting_count} reporting watcher${L.reporting_count === 1 ? "" : "s"}. ${total - L.reporting_count} did not file.</span>
    <div class="desk-leader">
      <span>${tipBtn("Most-named leader", DESK_TIPS.leader, "label")}</span>
      <span class="h-num">${esc(L.top_leader ?? "Nobody, yet")}</span>
      <div class="agree-row"><span class="agree-pips" aria-hidden="true">${agree}</span><span><b>${L.leader_agreement_count} of ${L.reporting_count}</b> watchers agree</span></div>
      ${goneLine(L)}
    </div>
  </div>`;

  const right = `<div class="desk-panel desk-spread">
    <div class="stack-6"><span>${tipBtn("The spread", DESK_TIPS.spread, "label")}</span>
      <span class="h-num">Watchers say <span class="accent">${pct(L.pct_min)}–${pct(L.pct_max)}</span> complete</span></div>
    <div class="plot">
      <div class="stack-6">
        <div class="mean-label-row"><span class="mean-label" style="left:${L.consensus_pct}%">MEAN ${L.consensus_pct.toFixed(1)}%</span></div>
        <div class="range" role="img" aria-label="Completion claims range from ${pct(L.pct_min)} to ${pct(L.pct_max)}, mean ${L.consensus_pct.toFixed(1)}%">
          <span class="range-fill" style="left:${L.pct_min}%;width:${L.pct_max - L.pct_min}%"></span>
          <span class="range-mean" style="left:${L.consensus_pct}%"></span>
        </div>
      </div>
      <div class="stack-4">
        <div class="strip" data-strip>${dots}<div class="dot-card" id="dot-card" role="tooltip" hidden></div></div>
        <div class="axis" aria-hidden="true"><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div>
      </div>
    </div>
    ${declinedRow(d)}
    <span class="muted small">One dot per reporting watcher, in club colors. Hover or tap a dot for its claim.</span>
  </div>`;

  return section("Consensus Desk", "Many sites track the port. This is what they say, averaged without comment.", `<div class="desk">${left}${right}</div>`);
}

/** "3 of 21 still name a DMCA'd or removed project as their leader." */
function goneLine(L: Standings["league"]): string {
  if (!L.leader_gone_count) return "";
  return `<div class="gone-row">${tipBtn("Leader gone", DESK_TIPS.gone, "label")}<span><b>${L.leader_gone_count} of ${L.naming_count}</b> still name a project their own page marks DMCA'd or removed.</span></div>`;
}

/** Watchers that name projects but refuse to publish a figure: off the plot, but on the record. */
function declinedRow(d: Standings): string {
  const ws = d.watchers.filter((w) => w.status === "up" && w.completion_scale === "none");
  if (!ws.length) return "";
  const chips = ws
    .map((w) => `<button type="button" class="nc-chip" data-watcher="${esc(w.id)}" aria-label="${esc(`${domain(w.url)} declined to comment. Open club card.`)}">${swatch(w.team_color, "sw-sm")}${esc(domain(w.url))}</button>`)
    .join("");
  return `<div class="no-comment">${tipBtn("Declined to comment", DESK_TIPS.declined, "label")}<div class="nc-chips">${chips}</div></div>`;
}

const STATUS_NOTE: Record<string, string> = { dmca: "DMCA'd, per their own page", removed: "removed, per their own page" };

export function dotCard(w: Watcher): string {
  const gone = w.leader_status && STATUS_NOTE[w.leader_status];
  return `<div class="dc-name">${swatch(w.team_color, "sw-sm")}${esc(domain(w.url))}</div>
<div class="dc-leader">Leader: <b>${esc(w.port_leader ?? "not named")}</b>${gone ? ` <span class="dc-gone">${esc(gone)}</span>` : ""}</div>
<div class="dc-pct">${pct(w.leader_completion_pct)} complete</div>${leaderRawLine(w)}`;
}

function leaderRawLine(w: Watcher): string {
  const raw = w.leader_completion_raw?.trim();
  if (!raw || w.completion_scale === "pct" || w.completion_scale == null) return "";
  return `<div class="dc-leader">Site says “${esc(raw)}”</div>`;
}

// ---------- standings ----------

const STATUS_ORDER: Record<Watcher["status"], number> = { up: 0, parked: 1, down: 2, opted_out: 3 };
const SORT_VAL: Record<SortKey, (w: Watcher) => number | string> = {
  rank: (w) => w.rank,
  chg: (w) => w.rank_change,
  name: (w) => domain(w.url),
  type: (w) => TYPE_LABEL[w.type] ?? w.type,
  status: (w) => STATUS_ORDER[w.status] ?? 9,
  points: (w) => w.points,
  uptime: (w) => w.uptime_pct ?? -Infinity,
  fresh: (w) => (w.last_real_change_at ? Date.parse(w.last_real_change_at) : -Infinity),
  streak: (w) => w.no_streak_days ?? -1,
  form: (w) => w.form.filter((f) => f === "updated").length - w.form.filter((f) => f === "down").length,
};
export const ASC_DEFAULT = new Set<SortKey>(["rank", "name", "type", "status"]);

export function sortWatchers(ws: Watcher[], key: SortKey, dir: 1 | -1): Watcher[] {
  const val = SORT_VAL[key];
  return ws.slice().sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const c = x < y ? -1 : x > y ? 1 : 0;
    return c * dir || a.rank - b.rank;
  });
}

function row(w: Watcher): string {
  const chg = w.rank_change;
  const chgTxt = chg > 0 ? `▲${chg}` : chg < 0 ? `▼${-chg}` : "–";
  const chgCls = chg > 0 ? "up" : chg < 0 ? "down" : "same";
  const chgSr = chg > 0 ? `up ${chg}` : chg < 0 ? `down ${-chg}` : "no change";
  const name = domain(w.url);
  const pips = w.form
    .map((f) => `<span class="pip pip-${f}" title="${PIP[f][1]}">${PIP[f][0]}</span>`)
    .join("");
  return `<div class="row" role="row" data-w="${esc(w.id)}">
  <span role="cell" class="c-rank"><button type="button" class="row-hit" data-watcher="${esc(w.id)}" aria-label="Open club card for ${esc(name)}"></button>${w.rank}</span>
  <span role="cell" class="c-chg chg-${chgCls}"><span aria-hidden="true">${chgTxt}</span><span class="sr">${chgSr}</span></span>
  <span role="cell" class="c-name">${swatch(w.team_color)}<a class="site-link" href="${esc(safeHref(w.url))}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>${ICON.ext}</span>
  <span role="cell" class="c-type">${typeBadge(w.type)}</span>
  <span role="cell" class="c-status">${statusDot(w.status)}<span class="status-text">${STATUS_LABEL[w.status]}</span></span>
  <span role="cell" class="c-pts">${num(w.points, 1)}</span>
  <span role="cell" class="c-up">${w.uptime_pct == null ? "—" : num(w.uptime_pct, 1) + "%"}</span>
  <span role="cell" class="c-fresh"><span class="grade ${gradeCls(w.freshness_grade)}">${w.freshness_grade ?? "–"}</span></span>
  <span role="cell" class="c-streak">${num(w.no_streak_days)}</span>
  <span role="cell" class="c-form"><span class="pips" aria-label="Form: ${w.form.map((f) => PIP[f][1]).join(", ") || "none"}">${pips}</span></span>
</div>`;
}

export function standings(d: Standings, v: ViewState): string {
  const ths = (Object.keys(COLUMNS) as SortKey[])
    .map((k) => {
      const [label, tip] = COLUMNS[k];
      const active = v.sortKey === k;
      const aria = active ? (v.sortDir > 0 ? "ascending" : "descending") : "none";
      return `<span role="columnheader" class="th c-${cls(k)}" aria-sort="${aria}"><button type="button" class="th-btn" data-sort="${k}" data-tip="${esc(tip)}">${esc(label)}<span class="arrow" aria-hidden="true">${active ? (v.sortDir > 0 ? "▲" : "▼") : ""}</span></button></span>`;
    })
    .join("");
  const rows = sortWatchers(d.watchers, v.sortKey, v.sortDir).map(row).join("");
  return section(
    "League Standings",
    "Every site tracking the same thing, ranked. 100 points available. Click a club for its card.",
    `<div class="table" role="table" aria-label="League standings"><div class="row head" role="row">${ths}</div>${rows}</div>`,
    "standings",
  );
}

const cls = (k: SortKey) => ({ rank: "rank", chg: "chg", name: "name", type: "type", status: "status", points: "pts", uptime: "up", fresh: "fresh", streak: "streak", form: "form" })[k];

// ---------- leaders ----------

export function leaders(d: Standings): string {
  const byId = new Map(d.watchers.map((w) => [w.id, w]));
  const tiles = d.leaders
    .map((t) => {
      const w = byId.get(t.watcher_id);
      if (!w) return "";
      const name = domain(w.url);
      return `<button type="button" class="tile" data-watcher="${esc(w.id)}" aria-label="${esc(`${t.label}: ${name}, ${t.value_text} ${t.unit}. Open club card.`)}">
  <span class="label dotted" data-tip="${esc(LEADER_TIPS[t.key] ?? t.label)}">${esc(t.label)}</span>
  <span class="tile-val"><span class="tile-num">${esc(t.value_text)}</span><span class="tile-unit">${esc(t.unit)}</span></span>
  <span class="tile-club">${swatch(w.team_color, "sw-tile")}<span class="ellip">${esc(name)}</span></span>
  <span class="tile-note">${esc(t.note)}</span>
</button>`;
    })
    .join("");
  return section("League Leaders", "Individual honors. Not all of them sought.", `<div class="tiles">${tiles}</div>`);
}

// ---------- footer ----------

export function footer(): string {
  return `<footer class="foot"><div class="foot-in">
  <span class="foot-lead">grandtheft.fail tracks the trackers, not the port. For the port, ask any of the sites above. They will say NO.</span>
  <span class="foot-half">Methodology: metrics only (status, timing, sizes, counts). No copies of any page are stored. Sites that disallow us in robots.txt are not fetched.</span>
  <button type="button" class="tip-btn foot-rules" data-open="rules">Rules</button>
  <a class="foot-src" href="https://github.com/andyshinn/grandtheftfail" target="_blank" rel="noopener">Source on GitHub</a>
  <span class="foot-full">Figures come from automated hourly checks. Claims made by the sites are reported as claimed. Not affiliated with any game publisher or with the sites listed.</span>
</div></footer>`;
}

function section(title: string, sub: string, body: string, id = ""): string {
  return `<section class="sec"${id ? ` data-sec="${id}"` : ""}><div class="sec-head"><h2>${esc(title)}</h2><span class="sec-sub">${esc(sub)}</span></div>${body}</section>`;
}

// ---------- watcher popover ----------

/** The 90 days ending today, oldest first, aligned to the payload's consensus history. */
function last90(d: Standings): string[] {
  const end = Date.parse(d.generated_at.slice(0, 10) + "T00:00:00Z");
  return Array.from({ length: 90 }, (_, i) => isoDate(end - (89 - i) * DAY_MS));
}

const POINT_LABEL: Record<string, string> = {
  uptime: "Uptime",
  freshness: "Real freshness",
  prediction_accuracy: "Prediction accuracy",
  originality: "Originality",
  activity: "Activity (real updates)",
  stale_claim: "Claimed fresh while stale",
  page_weight: "Page weight over 2 MB per NO",
  monetization: "Ads and affiliate links",
};

function breakdownLabel(k: string, w: Watcher): string {
  const base = POINT_LABEL[k] ?? k.replace(/_/g, " ");
  if (k === "freshness") return `${base} (grade ${w.freshness_grade ?? "–"})`;
  if (k === "prediction_accuracy") return w.predicted_dates.length ? `${base} (${w.missed_predictions} missed)` : `${base} (abstained)`;
  if (k === "originality" && w.template_family && w.template_family !== "solo") return `${base} (${w.template_family})`;
  return base;
}

/** "77.4% complete", or "68.8% (site says 5.5/8 milestones)" when the site uses its own scale. */
function leaderSub(w: Watcher): string {
  const gone = w.leader_status && STATUS_NOTE[w.leader_status] ? ` · ${STATUS_NOTE[w.leader_status]}` : "";
  return leaderPct(w) + gone;
}

function leaderPct(w: Watcher): string {
  if (w.completion_scale === "none") return "declines to give a figure";
  if (w.leader_completion_pct == null) return "no figure";
  const p = pct(w.leader_completion_pct);
  const raw = w.leader_completion_raw?.trim();
  const sameAsPct = raw != null && raw.replace(/\s|complete/gi, "") === p.replace(/,/g, "");
  return raw && !sameAsPct ? `${p} (site says “${raw}”)` : `${p} complete`;
}

export function watcherPopover(d: Standings, w: Watcher): string {
  const gen = Date.parse(d.generated_at);
  const name = domain(w.url);
  const n = (x: number | null) => num(x);
  const realMin = w.last_real_change_at ? (gen - Date.parse(w.last_real_change_at)) / 60_000 : null;
  const claimMin = w.claimed_last_updated_at ? (gen - Date.parse(w.claimed_last_updated_at)) / 60_000 : null;
  const off = w.start_date_delta_days == null ? null : -w.start_date_delta_days;
  const offTxt = off == null ? "" : off === 0 ? " · on consensus" : off > 0 ? ` · ${off} d ahead of consensus` : ` · ${-off} d behind consensus`;
  const today = isoDate(gen);
  const upcoming = w.predicted_dates.filter((p) => p >= today).sort();
  const latest = upcoming[0] ?? w.predicted_dates.slice().sort().at(-1) ?? null;
  const money = [w.ads_count, w.donation_links, w.affiliate_links];

  const stats: [string, string, string, string][] = [
    ["Uptime", w.uptime_pct == null ? "—" : num(w.uptime_pct, 1) + "%", "last 90 days", STAT_TIPS.uptime],
    ["Median response", w.median_response_ms == null ? "—" : n(w.median_response_ms) + " ms", w.median_response_ms == null ? "no answer" : "to last byte", STAT_TIPS.resp],
    ["Real last change", realMin == null ? "Unknown" : agoMins(realMin), "claims: " + agoMins(claimMin), STAT_TIPS.real],
    [
      "NO streak",
      w.no_streak_days == null ? "—" : `${n(w.no_streak_days)} day${w.no_streak_days === 1 ? "" : "s"}`,
      w.port_status === "yes" ? "currently says YES" : `longest ${n(w.longest_no_streak)}`,
      STAT_TIPS.streak,
    ],
    [
      "Day counter",
      w.day_counter == null ? "No counter" : `Day ${n(w.day_counter)}`,
      w.claimed_start_date ? `from ${fmtDate(w.claimed_start_date)}${offTxt}` : "no start date claimed",
      STAT_TIPS.counter,
    ],
    ["Port leader", w.port_leader ?? "Not reporting", leaderSub(w), STAT_TIPS.leader],
    [
      "Refresh claim",
      w.claimed_refresh_minutes == null ? "None advertised" : `Every ${cadence(w.claimed_refresh_minutes)}`,
      w.real_change_interval_minutes == null ? "not seen to change in 30 days" : `really changes every ${cadence(w.real_change_interval_minutes)}`,
      STAT_TIPS.refresh,
    ],
    ["Predicted date", latest ? fmtDate(latest) : "None filed", `${w.predicted_dates.length} filed · ${w.missed_predictions} missed`, STAT_TIPS.preds],
    ["Citations", n(w.citations_count), "rumors and sources", STAT_TIPS.cites],
    ["Top source", w.top_source ?? "None", "most cited", STAT_TIPS.top],
    ["Claimed visitors", w.claimed_visitors == null ? "No counter" : n(w.claimed_visitors), "self-reported", STAT_TIPS.visitors],
    ["Page weight", w.page_weight_mb == null ? "—" : `${w.page_weight_mb < 0.1 ? w.page_weight_mb.toFixed(2) : w.page_weight_mb.toFixed(1)} MB`, "per NO", STAT_TIPS.weight],
    ["Requests", n(w.request_count), "per page load", STAT_TIPS.reqs],
    ["JS", w.js_kb == null ? "—" : `${n(w.js_kb)} KB`, "shipped", STAT_TIPS.js],
    ["Frameworks", w.frameworks.length ? w.frameworks.join(", ") : "None detected", "detected", STAT_TIPS.fw],
    ["Monetization", money.every((x) => x == null) ? "—" : money.map((x) => n(x)).join(" / "), "ads / donate / affiliate", STAT_TIPS.money],
  ];

  const founded = w.domain_age_days == null ? null : new Date(gen - w.domain_age_days * DAY_MS);
  const stadiumSub = [
    w.tld,
    w.registrar ? `registrar ${w.registrar}` : null,
    w.cert_issuer ? `cert by ${w.cert_issuer}` : null,
    w.tls_ok === false ? "TLS failing" : null,
    w.github ? `${num(w.github.stars)} stars · ${num(w.github.forks)} forks · ${num(w.github.commits_30d)} commits in 30 days` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const fam = d.census.families.find((f) => f.member_ids.includes(w.id));
  const lineage =
    w.template_family == null ? "Not yet fingerprinted" : w.template_family === "solo" ? "Original build, no known copies" : `${w.template_family}${fam?.founder_id === w.id ? " (founder)" : ""}`;

  // Match footage, aligned on the same 90 days.
  const dates = last90(d);
  const hist = new Map(w.history.map((h) => [h.date, h]));
  const days = dates.map((date, i) => {
    const u = hist.get(date)?.uptime_pct ?? null;
    const c = u == null ? "none" : u >= 99.9 ? "up" : u > 0 ? "some" : "down";
    return `<span class="sl sl-${c}" title="${89 - i === 0 ? "Today" : `${89 - i} days ago`}: ${u == null ? "no data" : num(u, 1) + "%"}"></span>`;
  });
  const comp = dates.map((date) => hist.get(date)?.completion_pct ?? null);
  const cons = d.league.consensus_history.length === 90 ? d.league.consensus_history : dates.map(() => null);
  const resp = dates.map((date) => hist.get(date)?.median_response_ms ?? null);
  const rs = resp.filter((x): x is number => x != null);
  const rLo = rs.length ? Math.min(...rs) : 0;
  const rHi = rs.length ? Math.max(...rs) : 1;
  const compNow = w.completion_scale === "none" ? "declined to comment" : w.leader_completion_pct == null ? "not reporting" : pct(w.leader_completion_pct);
  const consNow = d.league.consensus_pct == null ? "none" : `${d.league.consensus_pct.toFixed(1)}%`;
  const color = safeColor(w.team_color);

  const breakdown = Object.entries(w.points_breakdown)
    .filter(([k, p]) => p !== 0 || Object.hasOwn(d.scoring.weights, k))
    .map(
      ([k, p]) =>
        `<div class="bd-row"><span>${esc(breakdownLabel(k, w))}</span><span class="${p < 0 ? "neg" : ""}">${p >= 0 ? "+" : "−"}${Math.abs(p).toFixed(1)}</span></div>`,
    )
    .join("");

  return `<div class="pop-body">
  <div class="wp-head">
    <div class="wp-id">
      <div class="wp-title">${swatch(w.team_color, "sw-big")}<a class="site-link wp-name" href="${esc(safeHref(w.url))}" target="_blank" rel="noopener noreferrer">${esc(name).replace(/([./])/g, "$1<wbr>")}</a>${ICON.ext}</div>
      <div class="wp-meta">${typeBadge(w.type)}<span class="c-status">${statusDot(w.status)}${STATUS_LABEL[w.status]}</span><span class="muted small">${esc(w.name)}</span></div>
    </div>
    <div class="wp-score">
      <div class="stack-4"><span class="label">Rank</span><span class="wp-big">${w.rank}<span class="wp-of"> of ${d.watchers.length}</span></span></div>
      <div class="stack-4"><span class="label">Points</span><span class="wp-big accent">${num(w.points, 1)}</span></div>
      ${closeBtn}
    </div>
  </div>
  <p class="blurb">${esc(w.blurb)}</p>
  <div class="wp-cols">
    <div class="wp-left">
      <h3>Club facts</h3>
      <div class="facts">
        <span>${tipBtn("Founded", FACT_TIPS.founded, "label")}</span>
        <span><b>${founded ? founded.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : "Unknown"}</b><span class="sub">${w.domain_age_days == null ? "no registration data" : `${num(w.domain_age_days)} days of domain age`}</span></span>
        <span>${tipBtn("Home stadium", FACT_TIPS.stadium, "label")}</span>
        <span><b>${esc(w.host ?? "Unknown host")}</b><span class="sub">${esc(stadiumSub || "no records")}</span></span>
        <span>${tipBtn("Lineage", FACT_TIPS.lineage, "label")}</span>
        <span><b>${esc(lineage)}</b></span>
      </div>
      <h3 class="mt">Season stats</h3>
      <div class="stats">${stats
        .map(([label, value, sub, tip]) => `<div class="stat">${tipBtn(label, tip, "label")}<span class="stat-v">${esc(value)}</span><span class="sub">${esc(sub)}</span></div>`)
        .join("")}</div>
    </div>
    <div class="wp-right">
      <h3>Match footage</h3>
      <div class="stack-6">
        <div class="chart-head">${tipBtn("Uptime, 90 days", FACT_TIPS.uptimeBar, "label")}<span class="chart-now">${w.uptime_pct == null ? "—" : num(w.uptime_pct, 1) + "%"}</span></div>
        <div class="slivers" role="img" aria-label="Uptime by day, last 90 days, for ${esc(name)}">${days.join("")}</div>
        <div class="axis" aria-hidden="true"><span>90 days ago</span><span>today</span></div>
      </div>
      <div class="stack-6 mt-6">
        <div class="chart-head">${tipBtn("Completion % vs consensus", FACT_TIPS.completion, "label")}<span class="chart-now">${esc(compNow)}</span></div>
        <svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="${esc(`Completion percent over 90 days for ${name} against the league consensus`)}" class="chart chart-comp">
          <polyline points="${line(cons, 0, 100)}" class="ln-cons"/><polyline points="${line(comp, 0, 100)}" class="ln-club" style="stroke:${color}"/>
        </svg>
        <div class="legend"><span><span class="lg-club" style="background:${color}"></span>this club ${esc(compNow)}</span><span><span class="lg-cons"></span>consensus ${esc(consNow)}</span></div>
      </div>
      <div class="stack-6 mt-6">
        <div class="chart-head">${tipBtn("Response time", FACT_TIPS.response, "label")}<span class="chart-now">${rs.length ? `${num(rLo)}–${num(rHi)} ms` : "no responses"}</span></div>
        <svg viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="${esc(`Response time over 90 days for ${name}`)}" class="chart chart-resp">
          <polyline points="${line(resp, rLo * 0.8, rHi * 1.05)}" class="ln-resp"/>
        </svg>
      </div>
      <h3 class="mt">Points breakdown</h3>
      <div class="bd">${breakdown}<div class="bd-total"><span class="label">Total</span><span class="bd-sum">${num(w.points, 1)}</span></div></div>
    </div>
  </div>
</div>`;
}

// ---------- rules and census ----------

export function rulesPopover(d: Standings): string {
  const W = d.scoring.weights;
  const max = Math.max(...Object.values(W));
  const total = Object.values(W).reduce((a, b) => a + b, 0);
  const weights = Object.entries(W)
    .map(
      ([k, p]) =>
        `<div class="rule-row"><span>${esc(WEIGHT_LABEL[k] ?? k)}</span><span class="rule-bar" aria-hidden="true"><span style="width:${(p / max) * 100}%"></span></span><span class="rule-pts">${p}</span></div>`,
    )
    .join("");
  const grades = d.scoring.freshness
    .map((g) => `${g.grade} ${g.max_days == null ? "beyond" : `within ${g.max_days === 1 ? "a day" : `${g.max_days} days`}`} (${g.points})`)
    .join(", ");
  const pens = d.scoring.penalties.map((p) => `<div class="pen-row"><span>${esc(p.label)}</span><span class="neg">${esc(p.amount)}</span></div>`).join("");
  return `<div class="pop-body">
  <div class="pop-head"><div class="stack-6"><h2>Official Rulebook</h2><span class="muted small draft-line"><span class="draft">DRAFT</span>Weights are provisional and may be amended without ceremony.</span></div>${closeBtn}</div>
  <h3>Article 1. Composite points</h3>
  <div class="stack-9">${weights}<div class="avail"><span>Available</span><span>${total}</span></div></div>
  <p class="fine">Real freshness is graded by how long since the page really changed: ${esc(grades)}. A clock ticking on the page is not a change.</p>
  <h3>Article 2. Penalties</h3>
  <div class="stack-9">${pens}</div>
  <h3>Article 3. Officiating</h3>
  <p class="fine">Every watcher is checked hourly. The referee is a scheduled job and does not take questions. A club that never predicts keeps all its accuracy points, on the grounds that it has not been wrong. Sites that disallow us in robots.txt are not fetched and are listed as opted out. Results stand until the formula changes. Grand Theft Fail is not eligible for its own league.</p>
</div>`;
}

export function censusPopover(d: Standings): string {
  const C = d.census;
  const t = C.total || 1;
  const byId = new Map(d.watchers.map((w) => [w.id, w]));
  const nameOf = (id: string) => (byId.get(id) ? domain(byId.get(id)!.url) : id);
  const inFamily = new Set(C.families.flatMap((f) => f.member_ids));
  const solos = d.watchers.filter((w) => !inFamily.has(w.id) && w.template_family === "solo");
  const lineages = [
    ...C.families.map((f) => ({ family: f.name, members: f.member_ids.map(nameOf) })),
    ...(solos.length ? [{ family: "Original builds", members: solos.map((w) => domain(w.url)) }] : []),
  ];
  const bars = (rec: Record<string, number>) => {
    const list = Object.entries(rec).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
    const max = Math.max(1, ...list.map((x) => x[1]));
    return list
      .map(([label, count]) => `<div class="bk"><div class="bk-row"><span class="ellip">${esc(label)}</span><b>${count}</b></div><span class="bk-bar" aria-hidden="true"><span style="width:${(count / max) * 100}%"></span></span></div>`)
      .join("");
  };
  const states: [string, number, string][] = [
    ["Alive", C.alive, "up"],
    ["Stale", C.stale, "stale"],
    ["Down", C.down, "down"],
    ["Parked", C.parked, "parked"],
    ["Opted out", C.opted_out, "optout"],
  ];
  const shown = states.filter(([label, count]) => count > 0 || label !== "Opted out");
  return `<div class="pop-body">
  <div class="pop-head"><div class="stack-6"><h2>League Census</h2><span class="muted small">Every site found tracking the same port. This one makes one more and is not counted.</span></div>${closeBtn}</div>
  <div class="census-total"><span class="census-num">${C.total}</span><span>watchers tracked</span></div>
  <div class="census-bar" role="img" aria-label="${esc(shown.map(([l, c]) => `${c} ${l.toLowerCase()}`).join(", "))}">${shown
    .filter(([, c]) => c > 0)
    .map(([, c, k]) => `<span class="cb-${k}" style="width:${(c / t) * 100}%"></span>`)
    .join("")}</div>
  <div class="census-counts">${shown
    .map(([l, c, k]) => `<div class="stack-2"><span class="label cc-label"><span class="cc-key cb-${k}" aria-hidden="true"></span>${esc(l)}</span><span class="cc-num">${c}</span></div>`)
    .join("")}</div>
  <h3>Lineages</h3>
  <div>${lineages
    .map((l) => `<div class="lin"><span class="lin-n">${l.members.length}</span><span class="minw0"><b class="lin-f">${esc(l.family)}</b><span class="sub">${esc(l.members.join(", "))}</span></span></div>`)
    .join("") || `<p class="fine">No shared templates detected yet.</p>`}</div>
  <h3>Breakdowns</h3>
  <div class="bks">
    <div class="bk-col"><span class="label">By TLD</span>${bars(C.by_tld)}</div>
    <div class="bk-col"><span class="label">By host</span>${bars(C.by_host)}</div>
    <div class="bk-col"><span class="label">By framework</span>${bars(C.by_framework)}</div>
  </div>
</div>`;
}
