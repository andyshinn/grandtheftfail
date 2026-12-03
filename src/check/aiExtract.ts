// Workers AI fallback extractor. Off by default (AI_FALLBACK="off").
// Switched on per site when its selectors stop matching (see runCheck).

import type { Extracted } from "./extract.ts";
import { EMPTY_EXTRACTED } from "./extract.ts";
import { normalizeLeader } from "../../config/leaders.ts";

export const DEFAULT_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const MAX_INPUT_CHARS = 12_000;

const SCHEMA = {
  type: "object",
  properties: {
    port_status: { type: "string", enum: ["no", "yes", "unknown"] },
    port_leader: { type: ["string", "null"] },
    leader_completion_pct: { type: ["number", "null"] },
    leader_status: { type: ["string", "null"], enum: ["active", "dmca", "removed", null] },
    claimed_refresh_minutes: { type: ["integer", "null"] },
    contenders: {
      type: "array",
      items: { type: "object", properties: { name: { type: "string" }, pct: { type: ["number", "null"] } }, required: ["name"] },
    },
    day_counter: { type: ["integer", "null"] },
    claimed_start_date: { type: ["string", "null"] },
    claimed_last_updated_at: { type: ["string", "null"] },
    predicted_dates: { type: "array", items: { type: "string" } },
    claimed_visitors: { type: ["integer", "null"] },
  },
  required: ["port_status", "port_leader", "leader_completion_pct"],
};

const SYSTEM = `You read the visible text of a fan site that tracks whether GTA 6 (GTA VI) runs on PC.
Return JSON only. Fields:
- port_status: "no" if the site says the game does not run on PC yet / no public or official build, "yes" if it says it does, else "unknown".
- port_leader: the project the site ranks first (highest % or furthest stage), or null.
- leader_completion_pct: that project's completion percentage as a number 0-100, or null. Convert "stage 6 of 7" to 85.7.
- leader_status: "dmca" if the page marks that project as DMCA'd or taken down, "removed" if it marks it deleted/unavailable/private, "active" if it shows it as live, else null.
- claimed_refresh_minutes: how often the page says it refreshes or is checked ("every 3 minutes" = 3, "every 3 hours" = 180), or null.
- contenders: up to 20 ranked projects with their percentages.
- day_counter: a "day N" counter the site shows, or null.
- claimed_start_date / claimed_last_updated_at: ISO 8601 dates the page claims, or null.
- predicted_dates: ISO dates the page predicts for a release, or [].
- claimed_visitors: a visitor or viewer count the page claims, or null.
Never invent values. Use null when the text doesn't say.`;

export async function aiExtract(ai: Ai, model: string, visibleText: string): Promise<Extracted> {
  const res = (await ai.run(model as never, {
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: visibleText.slice(0, MAX_INPUT_CHARS) },
    ],
    response_format: { type: "json_schema", json_schema: SCHEMA },
    max_tokens: 1200,
  } as never)) as { response?: unknown };
  const raw = typeof res.response === "string" ? JSON.parse(res.response) : (res.response as Record<string, unknown>);
  return coerceAi(raw ?? {});
}

/** Validate whatever the model returned; anything off-schema becomes null. */
export function coerceAi(r: Record<string, unknown>): Extracted {
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const date = (v: unknown) => {
    const s = str(v);
    return s && !Number.isNaN(Date.parse(s)) ? new Date(Date.parse(s)).toISOString() : null;
  };
  const pct = num(r.leader_completion_pct);
  const status = r.port_status === "no" || r.port_status === "yes" || r.port_status === "unknown" ? r.port_status : null;
  const contenders = Array.isArray(r.contenders)
    ? (r.contenders as { name?: unknown; pct?: unknown }[])
        .map((c) => ({ name: str(c?.name) ?? "", pct: num(c?.pct) }))
        .filter((c) => c.name)
        .slice(0, 20)
    : null;
  const leaderRaw = str(r.port_leader);
  return {
    ...EMPTY_EXTRACTED,
    port_status: status,
    port_leader_raw: leaderRaw,
    port_leader: normalizeLeader(leaderRaw),
    leader_completion_pct: pct != null && pct >= 0 && pct <= 100 ? pct : null,
    leader_completion_raw: null,
    completion_scale: pct != null && pct >= 0 && pct <= 100 ? "pct" : null,
    leader_status: r.leader_status === "active" || r.leader_status === "dmca" || r.leader_status === "removed" ? r.leader_status : null,
    claimed_refresh_minutes: num(r.claimed_refresh_minutes) != null && num(r.claimed_refresh_minutes)! > 0 ? Math.round(num(r.claimed_refresh_minutes)!) : null,
    contenders: contenders?.length ? contenders : null,
    day_counter: num(r.day_counter),
    claimed_start_date: date(r.claimed_start_date),
    claimed_last_updated_at: date(r.claimed_last_updated_at),
    predicted_dates: Array.isArray(r.predicted_dates)
      ? [...new Set((r.predicted_dates as unknown[]).map(date).filter((d): d is string => !!d).map((d) => d.slice(0, 10)))]
      : null,
    claimed_visitors: num(r.claimed_visitors),
  };
}
