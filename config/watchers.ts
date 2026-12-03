import type { WatcherConfig } from "../src/types/config.ts";
import { TIER_A1 } from "./roster/tier-a1.ts";
import { TIER_A2 } from "./roster/tier-a2.ts";
import { TIER_A3 } from "./roster/tier-a3.ts";
import { TIER_B } from "./roster/tier-b.ts";
import { TIER_C1 } from "./roster/tier-c1.ts";
import { TIER_C2 } from "./roster/tier-c2.ts";

/**
 * The roster. Hand-curated: no submissions, no auto-discovery.
 * Set `active: false` to remove a watcher (owners can ask); it drops out of the
 * standings at the next build and is never fetched again.
 *
 * Extractor configs were written from the live sites on 2026-12-02 (Milestone 2).
 * Trimmed copies of what each page looked like then live in test/fixtures/.
 */
/** The five sites from the original spec, recon'd for Milestone 2. */
export const SEED_WATCHERS: WatcherConfig[] = [
  {
    id: "gta6pcporttracker",
    name: "GTA 6 PC Port Tracker",
    // The spec seeded /portwatch, which is an article about PortWatch VI with no port status.
    // The home page is the actual tracker ("Can I play on PC? No public release").
    url: "https://gta6pcporttracker.net/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#2f80ed",
    extract: {
      port_status: {
        selector: ".availability-state",
        map: { "no public release|not yet|no\\b": "no", "available|released|yes": "yes" },
      },
      claimed_last_updated_at: { selector: ".mast .review time", attr: "datetime", parse: "date" },
      citations: { container: ".ledger", count: "a[href^='http']" },
    },
    notes: "Static HTML on Cloudflare. Status table of projects (no percentages), plus a site-wide 'Can I play on PC?' verdict.",
  },
  {
    id: "vuyp-race",
    name: "GTA VI PC Race",
    url: "https://vuyp.github.io/gta6-pc-race/",
    type: "github",
    active: true,
    needs_render: false,
    team_color: "#ff4f9a",
    github: { owner: "vuyp", repo: "gta6-pc-race" },
    extract: {
      port_status: {
        selector: ".hero__fact",
        regex: "playable:\\s*(yes|no)",
        map: { "^yes$": "yes", "^no$": "no" },
      },
      contenders: {
        row: "ol.board > li.board__row",
        // h3, not a.name: private builds have no repo link, and a.name silently dropped those rows.
        name: { selector: ".board__who > h3" },
        pct: { selector: ".meter[aria-label]", attr: "aria-label", regex: "Stage\\s*(\\d+)\\s*of\\s*(\\d+)", parse: "ratio" },
        limit: 60,
      },
      claimed_last_updated_at: { selector: "#checked", attr: "datetime", parse: "date" },
      citations: { container: "#standings", count: "a[href^='http']" },
    },
    notes:
      "Static GitHub Pages. Announced 'No longer updated' on 28 Nov 2026. Stages 1-7 rather than percentages, so % = stage / 7.",
  },
  {
    id: "portwatch-vi-xyz",
    name: "PortWatch VI",
    url: "https://portwatch-vi.xyz/",
    type: "dedicated",
    active: true,
    needs_render: true,
    team_color: "#f2994a",
    ignore: ["#nav-updated", ".pin-time", "#countdown", "#mega-markers"],
    extract: {
      port_status: {
        selector: "#answer",
        map: { "not yet|^no": "no", "mostly|partly|sort of": "unknown", "^yes": "yes" },
      },
      contenders: {
        row: "#mega-markers a.marker[data-tip-title]",
        name: { attr: "data-tip-title", regex: "^(.*?)\\s*·" },
        pct: { attr: "data-tip-title", regex: "([\\d.]+)\\s*%", parse: "number" },
      },
      port_leader: { selector: "#ov-leader a" },
      leader_completion_pct: { selector: "#ov-score", parse: "number" },
      claimed_last_updated_at: { selector: "#nav-updated", parse: "relative|date" },
      citations: { container: "#news", count: "a[href]" },
    },
    notes:
      "The original board (4lwayz/portwatch-vi). Scores are computed client-side from data/*.json, so the static HTML says 'Loading…' and 0%. Needs Browser Rendering hourly.",
  },
  {
    id: "portwatchvi-blog",
    name: "PortWatch VI (.blog)",
    url: "https://portwatchvi.blog/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#9b51e0",
    extract: {
      port_status: {
        selector: "main",
        map: { "no native windows release|no official pc": "no", "native windows release is out|pc version is out": "yes" },
      },
      contenders: {
        row: "table.board-table[aria-label='Public project rankings'] tbody tr",
        name: { selector: "summary" },
        pct: { selector: "td strong", regex: "([\\d.]+)\\s*%", parse: "number" },
      },
      claimed_last_updated_at: { selector: "#standings .board-heading time", attr: "datetime", parse: "date" },
      citations: { container: "#standings", count: "a[href^='http']" },
    },
    notes: "Next.js (App Router), server-rendered. A 'Last synced' stamp that refreshes on every build. Has a sponsored-offer link.",
  },
  {
    id: "portwatch-online",
    name: "PortWatch VI (.online)",
    url: "https://portwatch.online/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#27ae60",
    extract: {
      port_status: {
        selector: ".hero-note",
        map: { "no stable public build|no public build|not yet": "no", "public build (is )?(out|available)": "yes" },
      },
      port_leader: { selector: "#race-lead strong", regex: "^(.*?)\\s+[\\d.]+\\s*%" },
      leader_completion_pct: { selector: "#race-lead strong", regex: "([\\d.]+)\\s*%", parse: "number" },
      claimed_last_updated_at: { selector: "#race-source", regex: "([A-Z][a-z]{2} \\d{1,2}) snapshot", parse: "date" },
      citations: { container: "#projects", count: "a[href^='http']" },
    },
    notes: "Static HTML. Shows a 'Partial Nov 28 snapshot · sync unavailable' banner.",
  },
];

/** Everyone. Later batches live in config/roster/, one file per recon batch. */
export const WATCHERS: WatcherConfig[] = [...SEED_WATCHERS, ...TIER_A1, ...TIER_A2, ...TIER_A3, ...TIER_B, ...TIER_C1, ...TIER_C2];

export function activeWatchers(): WatcherConfig[] {
  return WATCHERS.filter((w) => w.active);
}

export function getWatcher(id: string): WatcherConfig | undefined {
  return WATCHERS.find((w) => w.id === id);
}
