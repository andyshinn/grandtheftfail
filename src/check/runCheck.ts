import type { Env } from "../env.ts";
import { userAgent } from "../env.ts";
import type { WatcherConfig } from "../types/config.ts";
import { fetchCheck, type FetchResult } from "./fetchCheck.ts";
import { isParked } from "./parked.ts";
import { robotsAllowedCached } from "./robots.ts";
import { browserRenderer, type Renderer } from "./render.ts";
import { EMPTY_EXTRACTED, extractFields, requiredMissing, type Extracted } from "./extract.ts";
import { aiExtract, DEFAULT_AI_MODEL } from "./aiExtract.ts";
import { normalizedTextOf, parseHtml, sha256Hex } from "../lib/html.ts";
import { copy, displayDomain, insertEvents, type LeagueEvent } from "../build/events.ts";

export interface CheckDeps {
  fetcher?: typeof fetch;
  renderer?: Renderer | null;
  now?: () => Date;
  ai?: (text: string) => Promise<Extracted>;
}

interface PrevCheck {
  id: number;
  ok: number;
  parked: number;
  error_class: string | null;
  content_hash: string | null;
  rendered: number;
}

interface PrevExtraction {
  port_status: string | null;
  port_leader: string | null;
  leader_completion_pct: number | null;
  leader_status: string | null;
  predicted_dates_json: string | null;
}

interface ExtractState {
  null_streak: number;
  mode: "selector" | "ai";
}

const AI_SWITCH_AFTER = 3;

export interface CheckOutcome {
  check_id: number;
  ok: boolean;
  real_change: boolean;
  error_class: string | null;
  extraction_method: "selector" | "ai" | "none";
  events: LeagueEvent[];
}

/** One hourly check for one watcher: fetch, (render), hash, extract, compare, write. */
export async function runCheck(env: Env, w: WatcherConfig, deps: CheckDeps = {}): Promise<CheckOutcome> {
  const now = deps.now?.() ?? new Date();
  const at = now.toISOString();
  const ua = userAgent(env);
  const site = displayDomain(w.url);
  const events: LeagueEvent[] = [];

  const prev = await env.DB.prepare(
    "SELECT id, ok, parked, error_class, content_hash, rendered FROM checks WHERE watcher_id = ? ORDER BY checked_at DESC, id DESC LIMIT 1",
  )
    .bind(w.id)
    .first<PrevCheck>();

  // Politeness first: a Disallow in robots.txt means we never fetch the page.
  const allowed = await robotsAllowedCached(env.KV, w.id, w.url, ua);
  if (!allowed) {
    const id = await insertCheck(env.DB, w.id, at, {
      ok: false,
      http_status: null,
      final_url: w.url,
      response_ms: null,
      error_class: "robots",
      tls_ok: null,
    });
    if (prev?.error_class !== "robots") events.push({ watcher_id: w.id, at, kind: "opted_out", text: copy.opted_out(site) });
    await insertEvents(env.DB, events);
    return { check_id: id, ok: false, real_change: false, error_class: "robots", extraction_method: "none", events };
  }

  const res: FetchResult = await fetchCheck(w.url, ua, deps.fetcher ?? fetch);
  let html = res.body;
  let rendered = false;
  const renderer = deps.renderer === undefined ? (env.BROWSER ? browserRenderer(env.BROWSER) : null) : deps.renderer;
  if (res.ok && w.needs_render && renderer) {
    try {
      html = (await renderer.render(w.url, ua)).html;
      rendered = true;
    } catch (e) {
      console.warn(`render failed for ${w.id}: ${(e as Error).message}`);
    }
  }

  const doc = html ? parseHtml(html) : null;
  const visible = doc ? normalizedTextOf(doc, w.ignore) : "";
  const parked = res.http_status != null && doc ? isParked(w.url, res.final_url, visible) : false;
  const ok = res.ok && !parked;
  const errorClass = parked ? "parked" : res.error_class;
  const contentHash = ok ? await sha256Hex(visible) : null;

  // Extraction.
  let fields: Extracted | null = null;
  let method: "selector" | "ai" | "none" = "none";
  let errors: string[] = [];
  if (ok && doc) {
    const r = extractFields(doc, w.extract, { url: res.final_url || w.url, now, lastModified: res.headers["last-modified"] });
    fields = r.fields;
    errors = r.errors;
    method = "selector";
    const state = await readExtractState(env.KV, w.id);
    const missing = requiredMissing(w.extract, fields);
    state.null_streak = missing ? state.null_streak + 1 : 0;
    const aiOn = (env.AI_FALLBACK ?? "off") === "auto" && (env.AI || deps.ai);
    if (!missing && state.mode === "ai") {
      state.mode = "selector";
      events.push({ watcher_id: w.id, at, kind: "roster_change", data: { mode: "selector" }, text: copy.roster_restored(site) });
    } else if (missing && aiOn && (state.mode === "ai" || state.null_streak >= AI_SWITCH_AFTER)) {
      if (state.mode !== "ai") {
        state.mode = "ai";
        console.warn(`AI fallback switched on for ${w.id}: selectors need updating (${errors.join("; ")})`);
        events.push({ watcher_id: w.id, at, kind: "roster_change", data: { mode: "ai" }, text: copy.roster_change(site) });
      }
      try {
        const run = deps.ai ?? ((t: string) => aiExtract(env.AI!, env.AI_MODEL || DEFAULT_AI_MODEL, t));
        const ai = await run(normalizedForAi(doc));
        fields = { ...EMPTY_EXTRACTED, ...ai, citations_count: fields.citations_count, top_source: fields.top_source };
        method = "ai";
      } catch (e) {
        errors.push(`ai: ${(e as Error).message}`);
      }
    }
    await env.KV.put(`extract_state:${w.id}`, JSON.stringify(state));
  }

  // What changed since the last check?
  let realChange = false;
  let prevExtraction: PrevExtraction | null = null;
  if (ok) {
    const prevOk = await env.DB.prepare(
      "SELECT c.content_hash, c.rendered, e.port_status, e.port_leader, e.leader_completion_pct, e.leader_status, e.predicted_dates_json FROM checks c LEFT JOIN extractions e ON e.check_id = c.id WHERE c.watcher_id = ? AND c.ok = 1 ORDER BY c.checked_at DESC, c.id DESC LIMIT 1",
    )
      .bind(w.id)
      .first<PrevExtraction & { content_hash: string | null; rendered: number }>();
    if (prevOk) {
      prevExtraction = prevOk;
      const hashChanged = prevOk.rendered === (rendered ? 1 : 0) && prevOk.content_hash !== contentHash;
      realChange = hashChanged || valuesChanged(prevOk, fields);
    }
  }

  const checkId = await insertCheck(env.DB, w.id, at, {
    ok,
    http_status: res.http_status,
    final_url: res.final_url,
    response_ms: res.response_ms,
    error_class: errorClass,
    tls_ok: res.tls_ok,
    parked,
    content_hash: contentHash,
    real_change: realChange,
    rendered,
  });

  if (fields) {
    await env.DB.prepare(
      `INSERT INTO extractions (check_id, watcher_id, checked_at, port_status, port_leader, port_leader_raw, leader_completion_pct,
        leader_completion_raw, completion_scale, leader_status, claimed_refresh_minutes, contenders_json, day_counter, claimed_start_date,
        claimed_last_updated_at, predicted_dates_json, citations_count, top_source, claimed_visitors, extraction_method, extraction_errors_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        checkId,
        w.id,
        at,
        fields.port_status,
        fields.port_leader,
        fields.port_leader_raw,
        fields.leader_completion_pct,
        fields.leader_completion_raw,
        fields.completion_scale,
        fields.leader_status,
        fields.claimed_refresh_minutes,
        fields.contenders ? JSON.stringify(fields.contenders) : null,
        fields.day_counter,
        fields.claimed_start_date,
        fields.claimed_last_updated_at,
        fields.predicted_dates ? JSON.stringify(fields.predicted_dates) : null,
        fields.citations_count,
        fields.top_source,
        fields.claimed_visitors,
        method,
        errors.length ? JSON.stringify(errors) : null,
      )
      .run();
  }

  // Ticker.
  if (prev) {
    const wasUp = prev.ok === 1;
    if (wasUp && !ok && !parked) events.push({ watcher_id: w.id, at, kind: "went_down", data: { error_class: errorClass }, text: copy.went_down(site, errorClass, res.http_status) });
    if (!wasUp && ok) events.push({ watcher_id: w.id, at, kind: "back_up", text: copy.back_up(site) });
  }
  if (parked && !prev?.parked) events.push({ watcher_id: w.id, at, kind: "parked", text: copy.parked(site) });
  if (realChange) events.push({ watcher_id: w.id, at, kind: "real_change", text: copy.real_change(site, at) });
  if (fields && prevExtraction) {
    const a = prevExtraction.leader_completion_pct;
    const b = fields.leader_completion_pct;
    if (a != null && b != null && Math.abs(a - b) >= 0.1) {
      events.push(
        b > a
          ? { watcher_id: w.id, at, kind: "pct_change", data: { from: a, to: b }, text: copy.pct_change(site, a, b) }
          : { watcher_id: w.id, at, kind: "pct_regression", data: { from: a, to: b }, text: copy.pct_regression(site, a, b) },
      );
    }
    if (prevExtraction.port_leader && fields.port_leader && prevExtraction.port_leader !== fields.port_leader) {
      events.push({
        watcher_id: w.id,
        at,
        kind: "leader_change",
        data: { from: prevExtraction.port_leader, to: fields.port_leader },
        text: copy.leader_change(site, fields.port_leader, prevExtraction.port_leader),
      });
    }
    // Same leader, newly marked gone on the watcher's own page (not on first sight: that's not news).
    const gone = (s: string | null) => s === "dmca" || s === "removed";
    if (
      fields.port_leader &&
      prevExtraction.port_leader === fields.port_leader &&
      gone(fields.leader_status) &&
      prevExtraction.leader_status === "active"
    ) {
      events.push({
        watcher_id: w.id,
        at,
        kind: "leader_dmca",
        data: { leader: fields.port_leader, status: fields.leader_status },
        text: copy.leader_dmca(site, fields.port_leader, fields.leader_status as "dmca" | "removed"),
      });
    }
  }
  await insertEvents(env.DB, events);

  return { check_id: checkId, ok, real_change: realChange, error_class: errorClass, extraction_method: method, events };
}

function normalizedForAi(doc: ReturnType<typeof parseHtml>): string {
  // The model needs the digits, so use the unmasked visible text.
  const clone = parseHtml(doc.toString());
  for (const el of clone.querySelectorAll("script, style, noscript, template, svg")) el.remove();
  return (clone.querySelector("body") ?? clone).structuredText.replace(/\s+/g, " ").trim();
}

/** An extracted value other than day_counter changed: leader, %, predicted dates, port status. */
export function valuesChanged(prev: PrevExtraction, cur: Extracted | null): boolean {
  if (!cur) return false;
  if (prev.port_status == null && prev.port_leader == null && prev.leader_completion_pct == null && prev.predicted_dates_json == null)
    return false; // nothing to compare against
  if ((prev.port_status ?? null) !== (cur.port_status ?? null)) return true;
  if ((prev.port_leader ?? null) !== (cur.port_leader ?? null)) return true;
  // Rows from before leader_status existed are null: only a known status changing counts.
  if (prev.leader_status != null && prev.leader_status !== (cur.leader_status ?? null)) return true;
  const a = prev.leader_completion_pct;
  const b = cur.leader_completion_pct;
  if ((a == null) !== (b == null) || (a != null && b != null && Math.abs(a - b) >= 0.1)) return true;
  const pd = cur.predicted_dates ? JSON.stringify(cur.predicted_dates) : null;
  if ((prev.predicted_dates_json ?? null) !== pd) return true;
  return false;
}

async function readExtractState(kv: KVNamespace, id: string): Promise<ExtractState> {
  try {
    const raw = await kv.get(`extract_state:${id}`);
    if (raw) return JSON.parse(raw) as ExtractState;
  } catch {
    // fall through
  }
  return { null_streak: 0, mode: "selector" };
}

interface CheckRow {
  ok: boolean;
  http_status: number | null;
  final_url: string;
  response_ms: number | null;
  error_class: string | null;
  tls_ok: boolean | null;
  parked?: boolean;
  content_hash?: string | null;
  real_change?: boolean;
  rendered?: boolean;
}

async function insertCheck(db: D1Database, watcherId: string, at: string, r: CheckRow): Promise<number> {
  const res = await db
    .prepare(
      `INSERT INTO checks (watcher_id, checked_at, ok, http_status, response_ms, error_class, tls_ok, parked, final_url, content_hash, real_change, rendered)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      watcherId,
      at,
      r.ok ? 1 : 0,
      r.http_status,
      r.response_ms,
      r.error_class,
      r.tls_ok == null ? null : r.tls_ok ? 1 : 0,
      r.parked ? 1 : 0,
      r.final_url,
      r.content_hash ?? null,
      r.real_change ? 1 : 0,
      r.rendered ? 1 : 0,
    )
    .run();
  return Number(res.meta.last_row_id);
}
