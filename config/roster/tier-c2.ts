import type { ExtractSpec, FieldSpec, WatcherConfig } from "../../src/types/config.ts";

// Recon batch tier-c2 (2026-12-03). See config/watchers.ts for how the roster is assembled.

/**
 * Forks of the original PortWatch VI (4lwayz/portwatch-vi, seed `portwatch-vi-xyz`).
 * Same markup and ids as the original, so this is the seed's extract spec unchanged.
 * Every fork renders client-side from its own data/*.json, so all of them need rendering.
 */
const PORTWATCH_FORK_BASE: ExtractSpec = {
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
  citations: { container: "#news", count: "a[href]" },
};

/**
 * The leader's status as the fork shows it. A private leader carries "private build on X" in #ov-leader (no public
 * code, and the news says GitHub removed Belobug's repo): removed. A public leader is the race's #1 card, whose tags
 * say "Repo gone (404)" / "DMCA notice <date>" when it is gone; no such tag means it is up. Comma selectors resolve in
 * document order, so the #ov-leader badge wins when present.
 */
const PORTWATCH_FORK_LEADER_STATUS: FieldSpec = {
  selector: "#ov-leader .ov-private, #race-list > li.effort:first-child .tags",
  map: { "dmca|takedown|taken down": "dmca", "repo gone|\\b404\\b|removed|deleted": "removed", "private build": "removed" },
  fallback: "active",
};

/** Footer: "Data: tracker.json, refreshed every 3 hours by the scout." */
const PORTWATCH_FORK_REFRESH: FieldSpec = { selector: ".footer-meta [data-i18n='footer.dataTail']" };

const PORTWATCH_FORK_EXTRACT: ExtractSpec = {
  ...PORTWATCH_FORK_BASE,
  claimed_last_updated_at: { selector: "#nav-updated", parse: "relative|date" },
  leader_status: PORTWATCH_FORK_LEADER_STATUS,
  claimed_refresh_minutes: PORTWATCH_FORK_REFRESH,
};

/** The seed's ignore list, plus the live-viewer line ("#watching") that some forks still show. */
const PORTWATCH_FORK_IGNORE = ["#nav-updated", ".pin-time", "#countdown", "#mega-markers", "#watching"];

const PORTWATCH_FORK_NOTE =
  "Type mirror: a fork of the original PortWatch VI (4lwayz/portwatch-vi); same template, so the seed's extractor applies. " +
  "Scores are computed client-side from the fork's own data/tracker.json, so it needs Browser Rendering. " +
  "Freshness lives in data/tracker.json `updated`, shown as 'Updated Nh ago' in #nav-updated (exact time in its title attribute, browser locale). " +
  "The forks run an older app.js than the original: no 'PortWatch Lab' overlay, so the headline leader is the raw-score top effort " +
  "(Belobug 91.3% on 2026-12-03) while the original said VIctory-xmem 77.6% (Lab-tested). " +
  "Footer claims 'refreshed every 3 hours by the scout' (180 min).";

/** What the English forks showed on 2026-12-03 (the recsi22 fixture). */
const PORTWATCH_FORK_STATUS_NOTE =
  " The leader is flagged 'private build on VIctory' in #ov-leader (leader_status removed; its news also reports GitHub removed Belobug's repo); " +
  "race #1, VIctory-NVIDIA, carries 'Repo gone (404)' and 'DMCA notice 2026-12-01' tags.";

export const TIER_C2: WatcherConfig[] = [
  {
    id: "eldavier888-port-check",
    name: "GTA VI Port Check",
    url: "https://eldavier888.github.io/gta6-port-check/",
    type: "github",
    active: true,
    needs_render: true,
    team_color: "#7209b7",
    github: { owner: "eldavier888", repo: "gta6-port-check" },
    ignore: ["#liveAge"],
    extract: {
      // No yes/no headline. The page's own measure of "does it run on PC" is the features-working counter
      // for David's PC ("0 of 23"): nothing confirmed working means no; all working means yes.
      port_status: {
        selector: "#featCount",
        map: { "^0 of": "no", "^(\\d+) of \\1$": "yes", "^\\d+ of \\d+$": "unknown" },
      },
      port_leader: { selector: "#card-repoSource h3", regex: "^(VIctory[\\w-]*)" },
      // No leader_completion_pct: "Features working: N of M" is one person's PC, not how complete the port is,
      // and a 0 would sit in the consensus as if it were a completion estimate. It still drives port_status.
      claimed_last_updated_at: { selector: "#liveAge", regex: "updated\\s+(.*)$", parse: "relative" },
      // "Live log … Refreshes every 30 seconds." The page's own polling claim; minutes round it up to 1.
      claimed_refresh_minutes: { selector: "h2 + p.meta", regex: "refreshes\\s+(every\\s+[^.]+)" },
      // No leader_status: the followed project's card says "SOURCE CLEAN" (an audit verdict), never up/down.
      // No completion_scale: there is no completion figure to scale (see above), and "none" would claim a refusal.
      citations: { container: ".src ul", count: "a[href^='http']" },
    },
    notes:
      "A one-person build log, not a league table: 'David wants VIctory-NVIDIA running on his own PC without touching the Skidrow release'. " +
      "An AI agent (Cursor / Opus 5.5) audits the fork, builds victory.exe on GitHub Actions and posts to a live log; verdict cards " +
      "(launcher DON'T RUN, source CLEAN, our build BUILT). All of it comes from status.json, log.json and features.json, so the static " +
      "HTML says 'Loading…' until rendered. The % is 'Features working: N of M' on David's PC (0 of 23), not port completeness. " +
      "Banner says 'Live' and the log says 'Refreshes every 30 seconds' (it does re-poll), but status.json was last updated " +
      "2026-11-30T20:45:58-05:00 ('Live · updated 46 h ago' on 2026-12-03); the work is stuck 'Waiting for David's first play session'. " +
      "The live age never switches to days ('120 h ago'). Stays type github: its own build log, not a copy of another tracker.",
  },
  {
    id: "rczk101-portpusle",
    name: "PortPulse VI",
    url: "https://rczk101.github.io/portpusle/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#3f37c9",
    github: { owner: "rczk101", repo: "portpusle" },
    // Three.js tower labels show or hide with the camera; the "Évolution" curves are illustrative; the lab keeps localStorage state.
    ignore: ["#towers", "#history", "#lab"],
    extract: {
      port_status: {
        selector: "main h1 > span",
        map: { "pas encore|^non": "no", "presque|en partie|plus ou moins": "unknown", "^oui": "yes" },
      },
      // The headline progress bar has one marker per project, title "Name 78.7%". The public ranking (#race)
      // leaves out private builds, so its #1 (DexNom) differs from the headline leader (Doomsday, a private build).
      contenders: {
        row: "main section div[title$='%']",
        name: { attr: "title", regex: "^(.*?)\\s+[\\d.]+\\s*%$" },
        pct: { attr: "title", regex: "([\\d.]+)\\s*%$", parse: "number" },
      },
      claimed_last_updated_at: { selector: "footer", regex: "(\\d{4}-\\d{2}-\\d{2})", parse: "date" },
      // No leader_status: the headline leader (Doomsday) carries no badge; only the localStorage Lab (ignored) shows "Statut".
      // No claimed_refresh_minutes: "SUIVI EN DIRECT" (live tracking) with no cadence.
      citations: { container: "#race", count: "a[href^='http']" },
    },
    notes:
      "Vite + React + Tailwind (raw HTML is an empty #root), in French; repo description 'portwatch but better'. A re-skin of " +
      "PortWatch VI's numbers with three.js towers: the scores are hardcoded in the JS bundle as a 'relevé manuel du 2026-11-25, non vérifié, " +
      "d'après portwatch-vi.xyz' (manual, unverified snapshot copied from the original), under a 'SUIVI EN DIRECT · 2026-11-25' (live tracking) badge. " +
      "The 'Évolution' chart is labelled illustrative, and every card's trend is '+0.3 pt / sem. (démo)'. Only data/*.json (scout: repos, candidates) " +
      "is fetched live, and its Lab marks the #1 and #2 public repos (DexNom/VIctory, Belobug/VIctory-Belobug-AMD) 'Statut : removed'. " +
      "Only Tailwind utility classes besides section ids, so selectors lean on structure (h1 > span, div[title], footer). " +
      "Type mirror: same data as portwatch-vi.xyz, re-skinned. The headline leader has no status badge, and no refresh cadence is advertised.",
  },
  {
    id: "recsi22-portwatch-vi",
    name: "PortWatch VI (recsi22 fork)",
    url: "https://recsi22.github.io/portwatch-vi/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#4895ef",
    github: { owner: "recsi22", repo: "portwatch-vi" },
    ignore: PORTWATCH_FORK_IGNORE,
    extract: PORTWATCH_FORK_EXTRACT,
    notes:
      PORTWATCH_FORK_NOTE +
      PORTWATCH_FORK_STATUS_NOTE +
      " Fresh: tracker.json updated 2026-12-02T23:00:13Z, a minute after the original (22:59:27Z), so its scout/sync action is running.",
  },
  {
    id: "gokuplayshard-portwatch-vi",
    name: "PortWatch VI (gokuplayshard-cloud fork)",
    url: "https://gokuplayshard-cloud.github.io/portwatch-vi/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#4cc9f0",
    github: { owner: "gokuplayshard-cloud", repo: "portwatch-vi" },
    ignore: PORTWATCH_FORK_IGNORE,
    extract: PORTWATCH_FORK_EXTRACT,
    notes:
      PORTWATCH_FORK_NOTE +
      PORTWATCH_FORK_STATUS_NOTE +
      " Fresh: tracker.json updated 2026-12-02T22:57:28Z, level with the original. Still calls the original's Supabase view counter (track_view).",
  },
  {
    id: "konem-portwatch-ru",
    name: "PortWatch VI (Russian translation)",
    url: "https://konem-popolam-sketch.github.io/portwatch-ru/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#b5179e",
    github: { owner: "konem-popolam-sketch", repo: "portwatch-ru" },
    // Russian relative times ("N дн назад") escape the hash's English "ago" mask, so drop them by selector:
    // last-push stats, tool/watchlist meta, headline bylines and the scout footer.
    ignore: [...PORTWATCH_FORK_IGNORE, ".stat-i", ".t-meta", ".w-muted", ".headlines li > span", "#scout-status"],
    extract: {
      ...PORTWATCH_FORK_BASE,
      port_status: {
        selector: "#answer",
        map: { "пока нет|^нет": "no", "почти|отчасти": "unknown", "^да": "yes" },
      },
      // The visible text is Russian-relative ("Обновлено 1 дн назад"); the title holds the absolute data time, day first.
      claimed_last_updated_at: { selector: "#nav-updated", attr: "title", parse: "date" },
      // Same elements, Russian wording: "приватная сборка на базе VIctory" for a private leader.
      leader_status: {
        ...PORTWATCH_FORK_LEADER_STATUS,
        map: { ...PORTWATCH_FORK_LEADER_STATUS.map, "приватн": "removed", "удал": "removed" },
      },
      // "обновляются скаутом каждые 3 часа": parse "minutes" only reads English units, so the claim is mapped.
      // A changed cadence maps to nothing and surfaces as a "claimed_refresh_minutes: no match" error.
      claimed_refresh_minutes: { ...PORTWATCH_FORK_REFRESH, map: { "каждые\\s+3\\s+час": "180" } },
    },
    notes:
      PORTWATCH_FORK_NOTE.replace("so the seed's extractor applies", "so the seed's extractor applies with Russian answer strings") +
      " Russian UI regardless of browser language (falls back to ru, offers pt-BR/es). Answer strings: 'Пока нет.' / 'Отчасти.' / 'Почти.' / 'Да.'. " +
      "Footer promises 'перевод обновляется автоматически' (the translation updates automatically), yet tracker.json was frozen at " +
      "2026-12-01T17:02:53Z ('Обновлено 1 дн назад') while the original moved on; the HTML was redeployed 2026-12-02 14:34Z without new data. " +
      "Its 'Updated' text is Russian-relative ('N дн назад'); the claimed time is read from that element's title ('01.12.2026, 17:02:53', day first, UTC in a UTC browser). " +
      "Leader Belobug flagged 'приватная сборка' (private build: removed); its stale data has no 'Repo gone'/DMCA tags on race #1 VIctory-NVIDIA. " +
      "Footer: 'обновляются скаутом каждые 3 часа' (every 3 hours, 180 min).",
  },
  {
    id: "perfecto23-portwatch-vi",
    name: "PortWatch VI (perfecto23 fork)",
    url: "https://perfecto23.github.io/portwatch-vi/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#560bad",
    github: { owner: "perfecto23", repo: "portwatch-vi" },
    ignore: PORTWATCH_FORK_IGNORE,
    extract: PORTWATCH_FORK_EXTRACT,
    notes:
      PORTWATCH_FORK_NOTE +
      PORTWATCH_FORK_STATUS_NOTE +
      " Stale: tracker.json frozen at 2026-12-02T02:50:33Z ('Updated 21h ago' at 2026-12-03 00:07Z) while the original updated at 22:59Z; " +
      "the 'Updated every 3 hours' claim has missed ~7 runs. Board still lists AvatarManz, which the fresher forks have dropped.",
  },
  {
    id: "hubby121-portwatch-vi",
    name: "PortWatch VI (hubby121 fork)",
    url: "https://hubby121.github.io/portwatch-vi/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#480ca8",
    github: { owner: "hubby121", repo: "portwatch-vi" },
    ignore: PORTWATCH_FORK_IGNORE,
    extract: PORTWATCH_FORK_EXTRACT,
    notes:
      "Type mirror: fork of PortWatch VI from an older version of the template: the 'ladder to a stable 30 FPS' scale (groundwork = first 25%), " +
      "'Fake downloads' nav, 'New candidates' scout inbox, live-viewer line (#watching), Discord-invites-paused badge, no private-builds list. " +
      "Same ids as the seed, so the seed extractor works, but it scores differently: 'Not yet.' with VIctory at 67% (Main menu) while " +
      "the other forks say 'Mostly.' with Belobug at 91.3%. tracker.json updated 2026-12-02T15:05:29Z ('Updated 9h ago' at 00:07Z), " +
      "about 8 hours behind the original. Client-rendered: needs Browser Rendering. " +
      "Its own #1 and leader, VIctory, is tagged 'Repo gone (404)' and 'DMCA notice 2026-12-01' on the board (leader_status dmca). " +
      "Footer claims 'refreshed every 3 hours by the scout' (180 min); the scout inbox repeats 'Every 3 hours'.",
  },
  {
    id: "nipanop-portwatch-vi",
    name: "PortWatch VI (nipanop fork)",
    url: "https://nipanop.github.io/portwatch-VI/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#3a0ca3",
    github: { owner: "nipanop", repo: "portwatch-VI" },
    ignore: PORTWATCH_FORK_IGNORE,
    extract: PORTWATCH_FORK_EXTRACT,
    notes:
      PORTWATCH_FORK_NOTE +
      PORTWATCH_FORK_STATUS_NOTE +
      " Lagging: tracker.json updated 2026-12-02T15:08:19Z ('Updated 9h ago' at 00:07Z), about 8 hours behind the original.",
  },
];
