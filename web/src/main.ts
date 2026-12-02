// Placeholder SPA: renders every section and popover from one standings.json.
// Plain TS + DOM. The Claude Design output replaces the markup and styles in M7.

import type { FormPip, Standings, Watcher } from "../../src/types/standings.ts";
import { DEFS } from "./defs.ts";

const API_URL = "/api/standings.json";
const MOCK_URL = "/standings.mock.json";
const REFRESH_MS = 15 * 60 * 1000;

let data: Standings | null = null;
let usingMock = false;
let lastLoad = 0;
let sort: { key: SortKey; dir: 1 | -1 } = { key: "rank", dir: 1 };

type SortKey = "rank" | "name" | "points" | "uptime_pct" | "freshness" | "no_streak_days";

// ---------- helpers ----------

/** Everything shown comes from third-party pages at some point: always escape. */
const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const safeHref = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "#";
  } catch {
    return "#";
  }
};

const domain = (u: string) => {
  try {
    const url = new URL(u);
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "");
    return host.endsWith(".github.io") && path ? host + path : host;
  } catch {
    return u;
  }
};

const fmt = {
  num: (n: number | null | undefined, digits = 0) => (n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits })),
  pct: (n: number | null | undefined, digits = 1) => (n == null ? "—" : `${n.toLocaleString("en-US", { maximumFractionDigits: digits })}%`),
  days: (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n).toLocaleString("en-US")} d`),
  date: (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "—"),
  ago: (s: string | null | undefined) => {
    if (!s) return "—";
    const mins = Math.round((Date.now() - Date.parse(s)) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const h = Math.round(mins / 60);
    if (h < 48) return `${h} h ago`;
    return `${Math.round(h / 24)} days ago`;
  },
  signed: (n: number) => (n > 0 ? `+${n}` : String(n)),
};

const def = (key: keyof typeof DEFS, label: string) => `<button type="button" class="def" data-def="${key}">${esc(label)}</button>`;

const STATUS_LABEL: Record<Watcher["status"], string> = { up: "Up", down: "Down", parked: "Parked", opted_out: "Opted out" };
const TYPE_LABEL: Record<Watcher["type"], string> = { dedicated: "Dedicated", github: "GitHub", countdown: "Countdown" };
const FRESH_ORDER = { A: 0, B: 1, C: 2, D: 3, F: 4 } as const;

const byId = (id: string) => data?.watchers.find((w) => w.id === id);

// ---------- loading ----------

async function load(): Promise<void> {
  const forceMock = new URLSearchParams(location.search).has("mock");
  try {
    if (forceMock) throw new Error("mock requested");
    const res = await fetch(API_URL, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = (await res.json()) as Standings;
    usingMock = false;
  } catch {
    const res = await fetch(MOCK_URL);
    data = (await res.json()) as Standings;
    usingMock = true;
  }
  lastLoad = Date.now();
  render();
}

function scheduleRefresh() {
  setInterval(() => {
    if (document.visibilityState === "visible") void load();
  }, REFRESH_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastLoad > REFRESH_MS) void load();
  });
}

// ---------- theme ----------

function initTheme() {
  try {
    const t = localStorage.getItem("gtf-theme");
    if (t === "light" || t === "dark") document.documentElement.dataset.theme = t;
  } catch {
    // storage unavailable
  }
}

function toggleTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try {
    localStorage.setItem("gtf-theme", root.dataset.theme);
  } catch {
    // ignore
  }
}

// ---------- sections ----------

function header(d: Standings) {
  return `<header class="site-head"><div class="wrap">
    <div class="crest" aria-hidden="true">GTF</div>
    <div class="brand"><h1>Grand Theft Fail</h1>
      <p>Last checked: <time datetime="${esc(d.last_check_at)}">${esc(fmt.ago(d.last_check_at))}</time> · checked hourly</p></div>
    <div class="head-tools">
      ${usingMock ? '<span class="badge-mock" title="The live API had no data, so this is the mock payload">Mock data</span>' : ""}
      <button class="btn" data-open="rules" type="button">Rules</button>
      <button class="btn" data-open="census" type="button">Census</button>
      <button class="btn" data-action="theme" type="button" aria-label="Toggle light and dark theme">◐</button>
    </div>
  </div></header>`;
}

function ticker(d: Standings) {
  if (!d.ticker.length) return "";
  const items = d.ticker
    .map((t) => `<span class="ticker-item"><b>${esc(t.kind.replace(/_/g, " "))}</b>${esc(t.text)}</span>`)
    .join("");
  // Twice, so the scroll loops seamlessly.
  return `<div class="ticker" role="marquee" aria-label="Latest league events"><div class="ticker-track">${items}<span aria-hidden="true" style="display:contents">${items}</span></div></div>`;
}

function desk(d: Standings) {
  const L = d.league;
  const reporters = d.watchers.filter((w) => w.status === "up" && w.leader_completion_pct != null);
  const dots = reporters
    .map(
      (w) =>
        `<button type="button" class="dot" data-dot="${esc(w.id)}" style="left:${Math.max(0, Math.min(100, w.leader_completion_pct!))}%;background:${esc(w.team_color)}" aria-label="${esc(domain(w.url))}: ${esc(w.port_leader ?? "no leader")} ${esc(fmt.pct(w.leader_completion_pct))}"></button>`,
    )
    .join("");
  const span =
    L.pct_min != null && L.pct_max != null ? `<div class="range-span" style="left:${L.pct_min}%;width:${L.pct_max - L.pct_min}%"></div>` : "";
  const mean = L.consensus_pct != null ? `<div class="range-mean" style="left:${L.consensus_pct}%" aria-hidden="true"></div>` : "";
  return `<section class="wrap" aria-labelledby="desk-title">
    <p class="kicker">Consensus Desk</p><h2 id="desk-title">How done is it?</h2>
    <div class="desk" style="margin-top:8px">
      <div>
        <p class="kicker">${def("consensus", "Consensus completion")}</p>
        <div class="big">${L.consensus_pct == null ? "—" : esc(fmt.num(L.consensus_pct, 1))}<small>%</small></div>
        <p class="muted">${L.reporting_count} of ${d.watchers.length} watchers report a number.</p>
      </div>
      <div>
        <p>${def("spread", "Spread")}: watchers say <b>${esc(fmt.pct(L.pct_min))}–${esc(fmt.pct(L.pct_max))}</b> complete.</p>
        <div class="range"><div class="range-track"></div>${span}${mean}${dots}</div>
        <div class="range-scale"><span>0%</span><span>50%</span><span>100%</span></div>
        <p>${L.top_leader ? `Most-named leader: <b>${esc(L.top_leader)}</b>, named by ${L.leader_agreement_count} of ${L.reporting_count} watchers.` : "No leader named by anyone. Bold."}</p>
      </div>
    </div>
  </section>`;
}

function pips(form: FormPip[]) {
  return `<span class="pips" aria-label="Form: ${esc(form.join(", "))}">${form.map((f) => `<i class="pip pip-${f}" title="${f}"></i>`).join("")}</span>`;
}

function sortedWatchers(d: Standings) {
  const ws = [...d.watchers];
  const val = (w: Watcher): number | string => {
    switch (sort.key) {
      case "name":
        return domain(w.url);
      case "points":
        return -w.points;
      case "uptime_pct":
        return -(w.uptime_pct ?? -1);
      case "freshness":
        return w.freshness_grade ? FRESH_ORDER[w.freshness_grade] : 9;
      case "no_streak_days":
        return -(w.no_streak_days ?? -1);
      default:
        return w.rank;
    }
  };
  ws.sort((a, b) => {
    const x = val(a);
    const y = val(b);
    return (typeof x === "string" ? x.localeCompare(y as string) : x - (y as number)) * sort.dir || a.rank - b.rank;
  });
  return ws;
}

function standings(d: Standings) {
  const th = (key: SortKey, label: string, cls = "", defKey?: keyof typeof DEFS) => {
    const state = sort.key === key ? (sort.dir === 1 ? "ascending" : "descending") : "none";
    return `<th class="${cls}" aria-sort="${state}" scope="col"><button type="button" data-sort="${key}">${esc(label)}</button>${defKey ? ` ${def(defKey, "?")}` : ""}</th>`;
  };
  const rows = sortedWatchers(d)
    .map((w) => {
      const delta = w.rank_change > 0 ? `<span class="delta-up" aria-label="up ${w.rank_change}">▲${w.rank_change}</span>` : w.rank_change < 0 ? `<span class="delta-down" aria-label="down ${-w.rank_change}">▼${-w.rank_change}</span>` : `<span class="delta-same" aria-label="no change">–</span>`;
      return `<tr class="row" tabindex="0" data-watcher="${esc(w.id)}">
        <td class="num">${w.rank}</td>
        <td class="hide-sm">${delta}</td>
        <td><div class="team"><span class="swatch" style="background:${esc(w.team_color)}"></span>
          <a class="site-link" href="${esc(safeHref(w.url))}" target="_blank" rel="noopener noreferrer">${esc(domain(w.url))}</a>
          <span class="type hide-sm">${esc(TYPE_LABEL[w.type])}</span></div></td>
        <td class="num pts">${esc(fmt.num(w.points, 1))}</td>
        <td><span class="status st-${w.status}" aria-label="${esc(STATUS_LABEL[w.status])}"><i></i><span class="hide-sm">${esc(STATUS_LABEL[w.status])}</span></span></td>
        <td class="num hide-sm">${esc(fmt.pct(w.uptime_pct))}</td>
        <td class="hide-sm"><span class="grade grade-${w.freshness_grade ?? "none"}">${esc(w.freshness_grade ?? "—")}</span>${w.stale_claim ? ' <span title="Claims fresh, isn\'t">⚠︎</span>' : ""}</td>
        <td class="num hide-sm">${esc(fmt.days(w.no_streak_days))}</td>
        <td class="hide-sm">${pips(w.form)}</td>
      </tr>`;
    })
    .join("");
  return `<section class="wrap" aria-labelledby="standings-title">
    <p class="kicker">League Standings</p><h2 id="standings-title">The table</h2>
    <div class="table-wrap"><table>
      <thead><tr>
        ${th("rank", "#", "num")}<th class="hide-sm" scope="col">${def("rank_change", "±")}</th>${th("name", "Site")}${th("points", "Pts", "num", "points")}<th scope="col">Status</th>
        ${th("uptime_pct", "Uptime", "num hide-sm", "uptime")}${th("freshness", "Fresh", "hide-sm", "freshness")}
        ${th("no_streak_days", "NO streak", "num hide-sm", "no_streak")}<th class="hide-sm" scope="col">${def("form", "Form")}</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  </section>`;
}

function leaders(d: Standings) {
  const tiles = d.leaders
    .map((l) => {
      const w = byId(l.watcher_id);
      return `<button type="button" class="tile" data-watcher="${esc(l.watcher_id)}" style="--tile-color:${esc(w?.team_color ?? "")}">
        <div class="label">${esc(l.label)}</div>
        <div class="value">${esc(l.display)}</div>
        <div class="who">${esc(w ? domain(w.url) : l.watcher_id)}</div>
      </button>`;
    })
    .join("");
  return `<section class="wrap" aria-labelledby="leaders-title">
    <p class="kicker">League Leaders</p><h2 id="leaders-title">Stat leaders</h2>
    <div class="tiles">${tiles || '<p class="muted">No leaders yet. Give it a day.</p>'}</div>
  </section>`;
}

function footer() {
  return `<footer class="site-foot" id="about"><div class="wrap">
    <p><b>Methodology.</b> We fetch each watcher once an hour and render it once a day. We keep metrics and hashes only, never copies of anyone's pages. Live clocks and ticking counters don't count as updates. <button type="button" class="linkish" data-open="rules">Rules</button></p>
    <p><b>Site owners.</b> Our crawler identifies as <code>PortWatchWatcher</code>. Disallow it in robots.txt and we stop at the next check, or ask and we'll take you off the roster.</p>
    <p>Not affiliated with Rockstar Games or Take-Two. We don't watch the port. We watch the watchers.</p>
  </div></footer>`;
}

function render() {
  if (!data) return;
  const app = document.getElementById("app")!;
  app.innerHTML = header(data) + ticker(data) + `<main>${desk(data)}${standings(data)}${leaders(data)}</main>` + footer();
}

// ---------- charts (inline SVG) ----------

function uptimeBar(w: Watcher) {
  const days = w.history.slice(-90);
  const n = Math.max(days.length, 1);
  const bw = 600 / 90;
  const bars = days
    .map((h, i) => {
      const u = h.uptime_pct;
      const color = u == null ? "var(--none)" : u >= 99 ? "var(--good)" : u >= 90 ? "var(--warn)" : "var(--bad)";
      return `<rect x="${(90 - n + i) * bw + 0.5}" y="0" width="${bw - 1}" height="28" rx="1" fill="${color}"><title>${esc(h.date)}: ${esc(fmt.pct(u))}</title></rect>`;
    })
    .join("");
  return `<svg class="chart" viewBox="0 0 600 28" role="img" aria-label="Daily uptime, last ${n} days">${bars}</svg>`;
}

function line(values: (number | null)[], max: number, color: string) {
  const pts = values
    .map((v, i) => (v == null ? null : `${(i / Math.max(values.length - 1, 1)) * 600},${100 - (v / max) * 96}`))
    .filter(Boolean);
  return pts.length ? `<polyline fill="none" stroke="${color}" stroke-width="2" points="${pts.join(" ")}" />` : "";
}

function completionChart(w: Watcher, consensusPct: number | null) {
  const vals = w.history.map((h) => h.completion_pct);
  if (vals.every((v) => v == null)) return '<p class="muted">This watcher doesn\'t report a completion %.</p>';
  const cons = consensusPct == null ? "" : `<line x1="0" x2="600" y1="${100 - consensusPct * 0.96}" y2="${100 - consensusPct * 0.96}" stroke="var(--muted)" stroke-dasharray="4 4" />`;
  return `<svg class="chart" viewBox="0 0 600 100" role="img" aria-label="Completion % over time against today's consensus">${cons}${line(vals, 100, esc(w.team_color))}</svg>
    <p class="muted" style="font-size:12px">Dashed: today's consensus (${esc(fmt.pct(consensusPct))}).</p>`;
}

function sparkline(w: Watcher) {
  const vals = w.history.map((h) => h.median_response_ms);
  const max = Math.max(...vals.map((v) => v ?? 0), 1);
  return `<svg class="chart" viewBox="0 0 600 100" role="img" aria-label="Median response time per day">${line(vals, max * 1.1, "var(--accent-2)")}</svg>`;
}

// ---------- popover contents ----------

const fact = (label: string, value: string, defKey?: keyof typeof DEFS) =>
  `<div class="fact"><dt>${defKey ? def(defKey, label) : esc(label)}</dt><dd>${value}</dd></div>`;

function watcherPopover(w: Watcher) {
  const d = data!;
  const famFounder = d.census.families.find((f) => f.name === w.template_family);
  const lineage =
    w.template_family == null ? "Unknown yet" : w.template_family === "solo" ? "Solo (original template)" : `${esc(w.template_family)}${famFounder?.founder_id === w.id ? " · founder" : " · copy"}`;
  const money = [w.ads_count != null ? `${w.ads_count} ad networks` : null, w.donation_links != null ? `${w.donation_links} donation` : null, w.affiliate_links != null ? `${w.affiliate_links} affiliate` : null]
    .filter(Boolean)
    .join(" · ") || "—";
  const bd = Object.entries(w.points_breakdown)
    .map(([k, v]) => `<tr><td>${esc(k.replace(/_/g, " "))}</td><td class="num ${v < 0 ? "neg" : ""}">${esc(fmt.signed(Math.round(v * 10) / 10))}</td></tr>`)
    .join("");
  const predicted = w.predicted_dates.length ? w.predicted_dates.map((p) => esc(fmt.date(p))).join(", ") : "Never guesses";
  const startDelta = w.start_date_delta_days == null ? "" : ` (${esc(fmt.signed(w.start_date_delta_days))} d vs league)`;
  return `<span class="swatch" style="background:${esc(w.team_color)};display:inline-block;width:40px;height:4px"></span>
    <h3><a href="${esc(safeHref(w.url))}" target="_blank" rel="noopener noreferrer">${esc(domain(w.url))}</a></h3>
    <p><span class="type">${esc(TYPE_LABEL[w.type])}</span> <span class="status st-${w.status}"><i></i>${esc(STATUS_LABEL[w.status])}</span>
      · Rank <b>#${w.rank}</b> · <b>${esc(fmt.num(w.points, 1))}</b> pts${w.extraction_method === "ai" ? " · read by our AI analyst" : ""}</p>

    <h4>Club facts</h4>
    <dl class="facts">
      ${fact("Founded", w.domain_age_days == null ? "—" : `${esc(fmt.num(w.domain_age_days))} days ago`)}
      ${fact("Home stadium", esc([w.host, w.tld].filter(Boolean).join(" · ") || "—"))}
      ${fact("Registrar", esc(w.registrar ?? "—"))}
      ${fact("Cert issuer", esc(w.cert_issuer ?? "—"))}
      ${fact("Lineage", lineage, "template")}
      ${w.github ? fact("GitHub", `${esc(fmt.num(w.github.stars))} ★ · ${esc(fmt.num(w.github.forks))} forks · ${esc(fmt.num(w.github.commits_30d))} commits/30 d`) : ""}
    </dl>

    <h4>Stats</h4>
    <dl class="facts">
      ${fact("Uptime (90 d)", esc(fmt.pct(w.uptime_pct)), "uptime")}
      ${fact("Median response", w.median_response_ms == null ? "—" : `${esc(fmt.num(w.median_response_ms))} ms`, "response")}
      ${fact("Really changed", esc(w.last_real_change_at ? fmt.ago(w.last_real_change_at) : w.days_since_real_change != null ? `not in ${Math.round(w.days_since_real_change)} days` : "—"), "freshness")}
      ${fact("Claims updated", `${esc(fmt.ago(w.claimed_last_updated_at))}${w.stale_claim ? " ⚠︎" : ""}`, "stale_claim")}
      ${fact("NO streak", `${esc(fmt.days(w.no_streak_days))} (best ${esc(fmt.days(w.longest_no_streak))})`, "no_streak")}
      ${fact("Day counter", esc(fmt.num(w.day_counter)))}
      ${fact("Claimed start", esc(fmt.date(w.claimed_start_date)) + startDelta)}
      ${fact("Port leader", `${esc(w.port_leader ?? "—")} ${w.leader_completion_pct != null ? esc(fmt.pct(w.leader_completion_pct)) : ""}`)}
      ${fact("Predictions", `${predicted} · ${w.missed_predictions} missed`, "missed")}
      ${fact("Sources cited", `${esc(fmt.num(w.citations_count))}${w.top_source ? ` · top: ${esc(w.top_source)}` : ""}`, "citations")}
      ${fact("Claimed visitors", esc(fmt.num(w.claimed_visitors)), "claimed_visitors")}
      ${fact("Page weight", w.page_weight_mb == null ? "—" : `${esc(fmt.num(w.page_weight_mb, 2))} MB per NO`, "mb_per_no")}
      ${fact("Requests", esc(fmt.num(w.request_count)))}
      ${fact("JavaScript", w.js_kb == null ? "—" : `${esc(fmt.num(w.js_kb))} KB`)}
      ${fact("Frameworks", w.frameworks.length ? esc(w.frameworks.join(", ")) : "Hand-rolled")}
      ${fact("Monetization", esc(money))}
    </dl>

    <h4>90-day uptime</h4>${uptimeBar(w)}
    <h4>Completion % vs consensus</h4>${completionChart(w, d.league.consensus_pct)}
    <h4>Response time</h4>${sparkline(w)}
    <h4>Points breakdown</h4><table class="bd"><tbody>${bd}<tr><td><b>Total</b></td><td class="num"><b>${esc(fmt.num(w.points, 1))}</b></td></tr></tbody></table>`;
}

function rulesPopover() {
  const s = data!.scoring;
  const rows = Object.entries(s.weights)
    .map(([k, v]) => `<tr><td>${esc(k.replace(/_/g, " "))}</td><td class="num">${v}</td></tr>`)
    .join("");
  const pens = Object.values(s.penalties)
    .map((p) => `<li>${esc(p)}</li>`)
    .join("");
  return `<h3>League Rulebook</h3>
    <p class="muted">Draft rules. The commissioner reserves the right to tune them.</p>
    <h4>Points available</h4><table class="bd"><tbody>${rows}</tbody></table>
    <h4>Penalties</h4><ul>${pens}</ul>
    <h4>Officiating</h4><p>Every active watcher is checked hourly and profiled daily. Ties are broken by uptime, then by NO streak. Totals can go negative.</p>`;
}

function censusPopover() {
  const c = data!.census;
  const chips = (r: Record<string, number>) =>
    `<div class="chips">${Object.entries(r)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `<span class="chip">${esc(k)} · ${v}</span>`)
      .join("")}</div>`;
  const fams = c.families.length
    ? c.families
        .map(
          (f) =>
            `<li><b>${esc(f.name)}</b>: ${f.member_ids.map((id) => esc(domain(byId(id)?.url ?? id)) + (id === f.founder_id ? " (founder)" : "")).join(", ")}</li>`,
        )
        .join("")
    : "<li>Everyone is an original. Suspicious.</li>";
  return `<h3>Census</h3>
    <p>${c.total} watchers tracked.</p>
    <div class="census-grid">
      <div><b>${c.alive}</b>alive</div><div><b>${c.stale}</b>stale</div><div><b>${c.down}</b>down</div>
      <div><b>${c.parked}</b>parked</div><div><b>${c.opted_out}</b>opted out</div><div><b>${c.families.length}</b>lineages</div>
    </div>
    <h4>${def("template", "Template lineages")}</h4><ul>${fams}</ul>
    <h4>By TLD</h4>${chips(c.by_tld)}
    <h4>By host</h4>${chips(c.by_host)}
    <h4>By framework</h4>${chips(c.by_framework)}`;
}

function dotPopover(w: Watcher) {
  return `<b>${esc(domain(w.url))}</b><br>Leader: ${esc(w.port_leader ?? "—")} · ${esc(fmt.pct(w.leader_completion_pct))}
    <br><button type="button" class="linkish" data-watcher="${esc(w.id)}">Team sheet →</button>`;
}

// ---------- popover mechanics ----------

let openPop: { el: HTMLElement; scrim: HTMLElement; trigger: HTMLElement | null } | null = null;

function closePopover() {
  if (!openPop) return;
  openPop.el.remove();
  openPop.scrim.remove();
  const t = openPop.trigger;
  openPop = null;
  if (t && document.contains(t)) t.focus();
}

function showPopover(html: string, trigger: HTMLElement | null, opts: { small?: boolean; label: string }) {
  const returnTo = openPop?.trigger ?? trigger;
  closePopover();
  const scrim = document.createElement("div");
  scrim.className = "scrim";
  scrim.addEventListener("click", closePopover);
  const el = document.createElement("div");
  el.className = "pop" + (opts.small ? " small" : "");
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", opts.label);
  el.tabIndex = -1;
  el.innerHTML = `<div class="grabber" aria-hidden="true"></div><button type="button" class="pop-close" aria-label="Close">×</button>${html}`;
  document.body.append(scrim, el);
  el.querySelector(".pop-close")!.addEventListener("click", closePopover);
  openPop = { el, scrim, trigger: returnTo };
  position(el, trigger);
  enableSwipe(el);
  el.focus({ preventScroll: true });
}

function position(el: HTMLElement, trigger: HTMLElement | null) {
  if (matchMedia("(max-width: 640px)").matches || !trigger) {
    if (!trigger) {
      el.style.left = `${Math.max(16, (innerWidth - el.offsetWidth) / 2)}px`;
      el.style.top = `${scrollY + 80}px`;
    }
    return;
  }
  const r = trigger.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const left = Math.min(Math.max(16, r.left + scrollX), scrollX + innerWidth - w - 16);
  const below = r.bottom + 8 + h < innerHeight;
  const top = below ? r.bottom + scrollY + 8 : Math.max(scrollY + 16, r.top + scrollY - h - 8);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

function enableSwipe(el: HTMLElement) {
  let startY: number | null = null;
  el.addEventListener("touchstart", (e) => {
    startY = el.scrollTop <= 0 ? e.touches[0].clientY : null;
  }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (startY == null) return;
    const dy = e.touches[0].clientY - startY;
    if (dy > 0) el.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  el.addEventListener("touchend", (e) => {
    if (startY == null) return;
    const dy = e.changedTouches[0].clientY - startY;
    el.style.transform = "";
    startY = null;
    if (dy > 90) closePopover();
  });
}

// ---------- events ----------

function onClick(e: MouseEvent) {
  const t = e.target as HTMLElement;
  if (t.closest("a")) return; // links out open normally
  const defBtn = t.closest<HTMLElement>("[data-def]");
  if (defBtn) {
    e.stopPropagation();
    const key = defBtn.dataset.def as keyof typeof DEFS;
    return showPopover(`<p style="margin:0">${esc(DEFS[key])}</p>`, defBtn, { small: true, label: "Definition" });
  }
  const sortBtn = t.closest<HTMLElement>("[data-sort]");
  if (sortBtn) {
    const key = sortBtn.dataset.sort as SortKey;
    sort = sort.key === key ? { key, dir: (sort.dir * -1) as 1 | -1 } : { key, dir: 1 };
    render();
    document.querySelector<HTMLElement>(`[data-sort="${key}"]`)?.focus();
    return;
  }
  const dot = t.closest<HTMLElement>("[data-dot]");
  if (dot) {
    const w = byId(dot.dataset.dot!);
    if (w) showPopover(dotPopover(w), dot, { small: true, label: domain(w.url) });
    return;
  }
  const open = t.closest<HTMLElement>("[data-open]");
  if (open) {
    if (open.dataset.open === "rules") showPopover(rulesPopover(), open, { label: "Rules" });
    else showPopover(censusPopover(), open, { label: "Census" });
    return;
  }
  if (t.closest('[data-action="theme"]')) return toggleTheme();
  const wEl = t.closest<HTMLElement>("[data-watcher]");
  if (wEl) {
    const w = byId(wEl.dataset.watcher!);
    if (w) showPopover(watcherPopover(w), wEl.closest(".pop") ? null : wEl, { label: `${domain(w.url)} team sheet` });
  }
}

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") return closePopover();
  const row = (e.target as HTMLElement).closest<HTMLElement>("tr.row");
  if (row && (e.key === "Enter" || e.key === " ")) {
    e.preventDefault();
    const w = byId(row.dataset.watcher!);
    if (w) showPopover(watcherPopover(w), row, { label: `${domain(w.url)} team sheet` });
  }
}

initTheme();
document.addEventListener("click", onClick);
document.addEventListener("keydown", onKey);
load().catch(() => {
  document.getElementById("app")!.innerHTML = '<p class="error">The league office is closed. Try again in a bit.</p>';
});
scheduleRefresh();
