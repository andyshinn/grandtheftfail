import type { CompletionScale, ExtractSpec, FieldSpec } from "../types/config.ts";
import type { LeaderStatus, PortStatus } from "../types/standings.ts";
import { linksOf, safeQuery, safeQueryAll, textOf, type Doc } from "../lib/html.ts";
import { parseDate, parseMinutes, parseRelative } from "../lib/time.ts";
import { normalizeLeader } from "../../config/leaders.ts";
import type { HTMLElement } from "node-html-parser";

export interface Contender {
  name: string;
  pct: number | null;
  /** The text the % came from, in the site's own scale ("4.5/6", "Stage 3 of 7"). */
  pct_raw?: string | null;
  /** What the site shows for this project: still up, DMCA'd, or otherwise gone. */
  status?: LeaderStatus | null;
}

export interface Extracted {
  port_status: PortStatus | null;
  port_leader: string | null;
  port_leader_raw: string | null;
  leader_completion_pct: number | null;
  /** The site's own wording for that figure, before normalizing to 0-100. */
  leader_completion_raw: string | null;
  /** The scale the site uses for that figure; "none" when it declines to publish one. */
  completion_scale: CompletionScale | null;
  /** The leader's status as the site shows it. */
  leader_status: LeaderStatus | null;
  /** How often the site says it refreshes, in minutes. */
  claimed_refresh_minutes: number | null;
  contenders: Contender[] | null;
  day_counter: number | null;
  claimed_start_date: string | null;
  claimed_last_updated_at: string | null;
  predicted_dates: string[] | null;
  citations_count: number | null;
  top_source: string | null;
  claimed_visitors: number | null;
}

export interface ExtractResult {
  fields: Extracted;
  errors: string[];
}

export interface ExtractContext {
  url: string;
  now: Date;
  /** Response headers, used for the Last-Modified fallback. */
  lastModified?: string | null;
}

export const EMPTY_EXTRACTED: Extracted = {
  port_status: null,
  port_leader: null,
  port_leader_raw: null,
  leader_completion_pct: null,
  leader_completion_raw: null,
  completion_scale: null,
  leader_status: null,
  claimed_refresh_minutes: null,
  contenders: null,
  day_counter: null,
  claimed_start_date: null,
  claimed_last_updated_at: null,
  predicted_dates: null,
  citations_count: null,
  top_source: null,
  claimed_visitors: null,
};

type Value = string | number | null;

function rawOf(el: HTMLElement, spec: FieldSpec): string | null {
  if (spec.attr) return el.getAttribute(spec.attr) ?? null;
  return textOf(el);
}

/** Turn one raw string into a value according to the spec. */
export function applySpec(raw: string | null, spec: FieldSpec, now: Date): Value {
  const v = applySpecInner(raw, spec, now);
  return v == null && spec.fallback != null ? spec.fallback : v;
}

function applySpecInner(raw: string | null, spec: FieldSpec, now: Date): Value {
  if (raw == null) return null;
  let s = raw.replace(/ /g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  if (spec.regex) {
    const m = s.match(new RegExp(spec.regex, "i"));
    if (!m) return null;
    if (spec.parse === "ratio") {
      const a = Number(m[1]);
      const b = Number(m[2]);
      return Number.isFinite(a) && Number.isFinite(b) && b > 0 ? Math.round((a / b) * 1000) / 10 : null;
    }
    s = (m[1] ?? m[0]).trim();
  }
  if (spec.map) {
    for (const [pattern, value] of Object.entries(spec.map)) {
      if (new RegExp(pattern, "i").test(s)) return value;
    }
    return null;
  }
  switch (spec.parse) {
    case "number": {
      const n = Number(s.replace(/,/g, "").match(/-?\d+(\.\d+)?/)?.[0]);
      return Number.isFinite(n) ? n : null;
    }
    case "int": {
      const n = parseInt(s.replace(/[,\s]/g, "").match(/-?\d+/)?.[0] ?? "", 10);
      return Number.isFinite(n) ? n : null;
    }
    case "date":
      return parseDate(s, now);
    case "relative":
      return parseRelative(s, now);
    case "relative|date":
      return parseRelative(s, now) ?? parseDate(s, now);
    case "minutes":
      return parseMinutes(s);
    default:
      return s;
  }
}

export function readField(root: HTMLElement, spec: FieldSpec, now: Date): Value {
  const el = spec.selector ? safeQuery(root, spec.selector) : root;
  if (!el) return spec.fallback ?? null;
  return applySpec(rawOf(el, spec), spec, now);
}

/** The raw string a field would be parsed from, whitespace-collapsed and capped. */
export function readRaw(root: HTMLElement, spec: FieldSpec): string | null {
  const el = spec.selector ? safeQuery(root, spec.selector) : root;
  let s = el ? rawOf(el, spec)?.replace(/\s+/g, " ").trim() : null;
  if (s && spec.regex) s = s.match(new RegExp(spec.regex, "i"))?.[0].trim() ?? null;
  return s ? s.slice(0, 80) : null;
}

export function readAll(root: HTMLElement, spec: FieldSpec, now: Date): Value[] {
  const els = spec.selector ? safeQueryAll(root, spec.selector) : [root];
  return els.map((el) => applySpec(rawOf(el, spec), spec, now)).filter((v) => v != null);
}

const asNumber = (v: Value): number | null => (typeof v === "number" ? v : v == null ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const asString = (v: Value): string | null => (v == null ? null : String(v));

/** Applied to leader/contender status text when the spec has no `map` of its own. First match wins. */
export const DEFAULT_STATUS_MAP: Record<string, string> = {
  "dmca|takedown|taken down|cease": "dmca",
  "removed|deleted|unavailable|no longer|not reachable|unreachable|offline|blocked|delisted|disabled|archived|private|gone|404|dead": "removed",
  // "Public repository" is live; "Not public" is a private build, which gets no verdict.
  "active|live|online|available|(?<!not )public|up\\b|alive": "active",
};

const asStatus = (v: Value): LeaderStatus | null => (v === "active" || v === "dmca" || v === "removed" ? v : null);

function readStatus(root: HTMLElement, spec: FieldSpec, now: Date): LeaderStatus | null {
  return asStatus(readField(root, spec.map ? spec : { ...spec, map: DEFAULT_STATUS_MAP }, now));
}

/** Guess the scale from the site's own wording when the config doesn't say. */
export function inferScale(raw: string | null | undefined): CompletionScale {
  const s = (raw ?? "").trim();
  if (!s || s.includes("%")) return "pct";
  if (/\d\s*\/\s*\d|\bsteps?\b/i.test(s)) return "steps";
  if (/\d\s*(of|to|out of)\s*\d|\blevel\b|\bstage\s*\d/i.test(s)) return "levels";
  if (!/\d/.test(s)) return "stages";
  return "pct";
}

/** The most frequent outbound domain or handle among citation links. */
export function topSource(hrefs: string[], ownHost: string): string | null {
  const counts = new Map<string, number>();
  for (const href of hrefs) {
    let u: URL;
    try {
      u = new URL(href);
    } catch {
      continue;
    }
    const host = u.hostname.replace(/^www\./, "");
    if (host === ownHost.replace(/^www\./, "")) continue;
    const seg = u.pathname.split("/").filter(Boolean);
    let key = host;
    if ((host === "x.com" || host === "twitter.com") && seg[0]) key = `x.com/${seg[0]}`;
    else if (host === "reddit.com" && seg[0] === "r" && seg[1]) key = `reddit.com/r/${seg[1]}`;
    else if (host === "github.com" && seg[0]) key = `github.com/${seg[0]}`;
    else if (host === "youtube.com" && seg[0]?.startsWith("@")) key = `youtube.com/${seg[0]}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [k, n] of counts) {
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  return best;
}

function metaUpdated(doc: Doc, now: Date): string | null {
  const metas = [
    "meta[property='article:modified_time']",
    "meta[property='og:updated_time']",
    "meta[name='last-modified']",
    "meta[itemprop='dateModified']",
  ];
  for (const sel of metas) {
    const c = safeQuery(doc, sel)?.getAttribute("content");
    if (c) {
      const d = parseDate(c, now);
      if (d) return d;
    }
  }
  return null;
}

/** Run a site's extract spec against a parsed document. Missing fields are normal: null. */
export function extractFields(doc: Doc, spec: ExtractSpec, ctx: ExtractContext): ExtractResult {
  const errors: string[] = [];
  const f: Extracted = { ...EMPTY_EXTRACTED };
  const { now } = ctx;
  const guard = <T>(name: string, fn: () => T): T | null => {
    try {
      return fn();
    } catch (e) {
      errors.push(`${name}: ${(e as Error).message}`);
      return null;
    }
  };

  if (spec.port_status) {
    const v = asString(guard("port_status", () => readField(doc, spec.port_status!, now)));
    f.port_status = v === "no" || v === "yes" || v === "unknown" ? v : v == null ? null : "unknown";
    if (f.port_status == null) errors.push("port_status: no match");
  }

  if (spec.contenders) {
    const cs = spec.contenders;
    f.contenders = guard("contenders", () =>
      safeQueryAll(doc, cs.row)
        .slice(0, cs.limit ?? 50)
        .map((row) => ({
          name: asString(readField(row, cs.name, now)) ?? "",
          pct: asNumber(readField(row, cs.pct, now)),
          pct_raw: readRaw(row, cs.pct),
          ...(cs.status ? { status: readStatus(row, cs.status, now) } : {}),
        }))
        .filter((c) => c.name),
    );
    if (f.contenders && !f.contenders.length) f.contenders = null;
  }

  if (spec.port_leader) f.port_leader_raw = asString(guard("port_leader", () => readField(doc, spec.port_leader!, now)));
  if (spec.leader_completion_pct) {
    f.leader_completion_pct = asNumber(guard("leader_completion_pct", () => readField(doc, spec.leader_completion_pct!, now)));
    if (f.leader_completion_pct != null) f.leader_completion_raw = guard("leader_completion_raw", () => readRaw(doc, spec.leader_completion_pct!));
    if (f.leader_completion_pct == null) errors.push("leader_completion_pct: no match");
  }

  // Leader derived from contenders: the one with the highest %.
  let leaderRow: Contender | null = null;
  if (f.contenders?.length && spec.contenders?.derive_leader === false) {
    // Board used only to look up the named leader's row (for its status). Never promotes a row to leader.
    const want = normalizeLeader(f.port_leader_raw);
    leaderRow = want == null ? null : f.contenders.find((c) => normalizeLeader(c.name) === want) ?? null;
  } else if (f.contenders?.length) {
    const top = f.contenders.reduce((a, b) => ((b.pct ?? -1) > (a.pct ?? -1) ? b : a));
    if (f.port_leader_raw == null) f.port_leader_raw = top.name;
    const named = f.contenders.find((c) => normalizeLeader(c.name) === normalizeLeader(f.port_leader_raw));
    leaderRow = named ?? (f.port_leader_raw === top.name ? top : null);
    if (f.leader_completion_pct == null) {
      const pick = named?.pct != null ? named : top;
      f.leader_completion_pct = pick.pct;
      f.leader_completion_raw = pick.pct != null ? pick.pct_raw ?? null : null;
    }
  }
  f.port_leader = normalizeLeader(f.port_leader_raw);

  if (spec.leader_status) f.leader_status = guard("leader_status", () => readStatus(doc, spec.leader_status!, now));
  else if (leaderRow?.status !== undefined) f.leader_status = leaderRow.status ?? null;
  if (f.port_leader == null && !spec.leader_status) f.leader_status = null;

  if (spec.completion_scale === "none") {
    // The site declines to publish a figure: whatever a selector scraped is not a completion claim.
    f.completion_scale = "none";
    f.leader_completion_pct = null;
    f.leader_completion_raw = null;
  } else if (f.leader_completion_pct != null) {
    f.completion_scale = spec.completion_scale ?? inferScale(f.leader_completion_raw);
  }

  if (spec.day_counter) f.day_counter = asNumber(guard("day_counter", () => readField(doc, { parse: "int", ...spec.day_counter! }, now)));
  if (spec.claimed_start_date)
    f.claimed_start_date = asString(guard("claimed_start_date", () => readField(doc, { parse: "date", ...spec.claimed_start_date! }, now)));
  if (spec.claimed_last_updated_at)
    f.claimed_last_updated_at = asString(guard("claimed_last_updated_at", () => readField(doc, spec.claimed_last_updated_at!, now)));
  if (f.claimed_last_updated_at == null) {
    f.claimed_last_updated_at = metaUpdated(doc, now) ?? (ctx.lastModified ? parseDate(ctx.lastModified, now) ?? toIso(ctx.lastModified) : null);
  }
  if (spec.predicted_dates) {
    const vals = guard("predicted_dates", () => readAll(doc, { parse: "date", ...spec.predicted_dates! }, now)) ?? [];
    f.predicted_dates = [...new Set(vals.map((v) => String(v).slice(0, 10)))].sort();
  }
  if (spec.citations) {
    const container = safeQuery(doc, spec.citations.container);
    if (container) {
      const links = safeQueryAll(container, spec.citations.count ?? "a[href]");
      f.citations_count = links.length;
      const hrefs = linksOf(container, ctx.url)
        .map((l) => l.href)
        .filter((h) => links.length > 0 && h);
      f.top_source = topSource(hrefs, new URL(ctx.url).hostname);
    } else {
      errors.push("citations: container not found");
    }
  }
  if (spec.claimed_visitors)
    f.claimed_visitors = asNumber(guard("claimed_visitors", () => readField(doc, { parse: "int", ...spec.claimed_visitors! }, now)));
  if (spec.claimed_refresh_minutes) {
    f.claimed_refresh_minutes = asNumber(
      guard("claimed_refresh_minutes", () => readField(doc, { parse: "minutes", ...spec.claimed_refresh_minutes! }, now)),
    );
    if (f.claimed_refresh_minutes == null) errors.push("claimed_refresh_minutes: no match");
  }

  return { fields: f, errors };
}

function toIso(s: string): string | null {
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** The fields whose absence triggers the AI fallback: port_status, plus % when configured. */
export function requiredMissing(spec: ExtractSpec, f: Extracted): boolean {
  if (spec.port_status && f.port_status == null) return true;
  if ((spec.leader_completion_pct || spec.contenders) && spec.completion_scale !== "none" && f.leader_completion_pct == null) return true;
  return false;
}
