// Shapes for the hand-curated roster (config/watchers.ts) and its extractor specs.

export type WatcherType = "dedicated" | "github" | "countdown";

/** How a raw string becomes a value. */
export type ParseMode =
  | "text" // trimmed string (default)
  | "number" // float, commas removed
  | "int" // integer, commas removed
  | "date" // absolute date ("1 Dec 2026", ISO, "Nov 28" with the year inferred)
  | "relative" // "2h ago", "just now", "yesterday"
  | "relative|date" // relative first, then absolute
  | "ratio"; // regex with two groups: g1 / g2 * 100 ("stage 7 of 7" -> 100)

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
}

export interface ContendersSpec {
  /** One element per contender. */
  row: string;
  name: FieldSpec;
  pct: FieldSpec;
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
