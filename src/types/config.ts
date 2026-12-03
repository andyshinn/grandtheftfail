// Shapes for the hand-curated roster (config/watchers.ts) and its extractor specs.

/** mirror: a fork or clone of another tracker. editorial: a tracker page on a wiki or content/SEO site. */
export type WatcherType = "dedicated" | "github" | "countdown" | "mirror" | "editorial";

/** How a site expresses completion: plain %, "x/6 port steps", "level 3 of 7", named stages, or not at all. */
export type CompletionScale = "pct" | "steps" | "levels" | "stages" | "none";

/** How a raw string becomes a value. */
export type ParseMode =
  | "text" // trimmed string (default)
  | "number" // float, commas removed
  | "int" // integer, commas removed
  | "date" // absolute date ("1 Dec 2026", ISO, "Nov 28" with the year inferred)
  | "relative" // "2h ago", "just now", "yesterday"
  | "relative|date" // relative first, then absolute
  | "ratio" // regex with two groups: g1 / g2 * 100 ("stage 7 of 7" -> 100)
  | "minutes"; // a cadence in minutes: "every 3 minutes" -> 3, "3-hour scout" -> 180, "hourly" -> 60, "daily" -> 1440

export interface FieldSpec {
  /** CSS selector. Relative to the row when used inside `contenders`. Omit to use the row itself. */
  selector?: string;
  /** Read this attribute instead of the element's text. */
  attr?: string;
  /** Applied to the raw string; the first capture group is the value (two groups for `ratio`). */
  regex?: string;
  parse?: ParseMode;
  /**
   * Case-insensitive regex -> value, tried in order against the raw string. First match wins.
   * When set, a raw string that matches nothing yields `null`.
   */
  map?: Record<string, string>;
  /** Collect every match (used by predicted_dates). */
  all?: boolean;
  /**
   * Used when the selector matches nothing or `map` matches nothing. For example a board that only
   * badges removed rows: `fallback: "active"` for the unbadged ones.
   */
  fallback?: string;
}

export interface ContendersSpec {
  /** One element per contender. */
  row: string;
  name: FieldSpec;
  pct: FieldSpec;
  /** The row's project status as the site shows it: "active" | "dmca" | "removed". See ExtractSpec.leader_status. */
  status?: FieldSpec;
  /**
   * false: the board only supplies the row of a leader named elsewhere (`port_leader`), for its `status`.
   * It never picks a leader or a % itself, so if `port_leader` stops matching the leader is null, not row one.
   */
  derive_leader?: boolean;
  /** Only read the first N rows (big boards). Default 50. */
  limit?: number;
}

export interface CitationsSpec {
  /** The rumor/news area. */
  container: string;
  /** Selector for links inside the container. Default "a[href]". */
  count?: string;
}

export interface ExtractSpec {
  port_status?: FieldSpec;
  contenders?: ContendersSpec;
  port_leader?: FieldSpec;
  leader_completion_pct?: FieldSpec;
  day_counter?: FieldSpec;
  claimed_start_date?: FieldSpec;
  claimed_last_updated_at?: FieldSpec;
  predicted_dates?: FieldSpec;
  citations?: CitationsSpec;
  claimed_visitors?: FieldSpec;
  /**
   * How the site states completion. Omit to infer it from the raw text ("%" -> pct, "4.5/6" -> steps,
   * "3 of 7" -> levels, words only -> stages). "none" means the site declines to publish a figure.
   */
  completion_scale?: CompletionScale;
  /**
   * The leader's status as the site shows it: "active" | "dmca" | "removed". Without `map`, a default
   * map is applied (DMCA/takedown -> dmca; removed/deleted/unavailable/private -> removed; active/live -> active).
   * When the leader comes from `contenders`, that row's `status` is used instead if this is omitted.
   */
  leader_status?: FieldSpec;
  /** The site's own advertised refresh cadence, parsed with `parse: "minutes"` (the default). */
  claimed_refresh_minutes?: FieldSpec;
}

export interface WatcherConfig {
  id: string;
  name: string;
  url: string;
  type: WatcherType;
  /** false drops the watcher from standings and stops every fetch. Owners can ask for this. */
  active: boolean;
  /** Content only appears after JS runs: extract from a Browser Rendering DOM every hour. */
  needs_render: boolean;
  team_color: string;
  github?: { owner: string; repo: string };
  /** Selectors excluded from the content hash (live clocks, view counters...). */
  ignore?: string[];
  extract: ExtractSpec;
  /** Recon notes for humans. Never shown on the site. */
  notes?: string;
}
