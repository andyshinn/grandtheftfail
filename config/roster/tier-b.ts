import type { WatcherConfig } from "../../src/types/config.ts";

// Recon batch tier-b (2026-12-03). See config/watchers.ts for how the roster is assembled.
// Tracker pages on broader GTA 6 wiki / SEO / media sites. Not yet decided whether they join the league
// (possibly as a separate "Content Farm Conference"), so every entry is inactive. Fixtures and tests exist
// so any of them can be switched on later.
export const TIER_B: WatcherConfig[] = [
  {
    id: "gta6index-wiki",
    name: "GTA6 Index",
    url: "https://gta6index.wiki/pc/port-race/",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#ff006e",
    extract: {
      port_status: {
        selector: ".pc-race-hero .pc-badge",
        map: { "not playable|no\\b": "no", "playable now|^playable|released": "yes" },
      },
      contenders: {
        row: "table.pc-race-table tbody tr",
        name: { selector: ".pc-proj-cell strong", regex: "^([^(]+)" },
        pct: { selector: ".pc-meter-wrap[aria-label]", attr: "aria-label", regex: "Stage\\s*(\\d+)\\s*of\\s*(\\d+)", parse: "ratio" },
      },
      claimed_last_updated_at: { selector: ".pc-updated time", attr: "datetime", parse: "date" },
      citations: { container: "ul.source-list", count: "a[href^='http']" },
    },
    notes:
      "Tier B (content site tracker page). /pc/ section of a general GTA 6 database wiki (map, story, trailers). " +
      "Static HTML. Genuine leaderboard table: 6 projects on a 7-stage scale (S1 Groundwork .. S7 Playable, sustained 30+ FPS), " +
      "so % = stage / 7; four projects tie at 5/7 and the site ranks Belobug #1 on FPS, which is also the first row. " +
      "Badge 'Not playable yet · Live Tracker'. Promises a '24-hour update trigger' and a 'daily freshness check' that advances " +
      "every row's Checked date, yet on 2026-12-03 every row and the hero stamp still read 2026-11-28 00:45 UTC. " +
      "Cites PortWatch VI as 'secondary corroboration'. JSON-LD dateModified matches the hero stamp.",
  },
  {
    id: "leonidapc-wiki",
    name: "LeonidaPC.wiki",
    url: "https://leonidapc.wiki/tracker/",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#e9c46a",
    ignore: [".ad-slot"],
    extract: {
      port_status: {
        selector: ".stat-bar",
        regex: "Playable FPS\\s*(.*)$",
        map: { "^not yet|^no\\b": "no", "^yes|^playable": "yes" },
      },
      port_leader: { selector: ".stat-bar .stat-pill span", regex: "^([^(]+)" },
      claimed_last_updated_at: { selector: "footer .stat-note", regex: "Updated (\\d{4}-\\d{2}-\\d{2})", parse: "date" },
      citations: { container: "section[aria-labelledby='trk-log-h2']", count: "a[href^='http']" },
    },
    notes:
      "Tier B (content site tracker page). SEO network site (same template and operator as victorygta6.wiki: board-shell tiles, " +
      "data-rev update banner, ad slots, llms.txt, 9 language mirrors). Static HTML. A milestone list (Works / Not yet) and a " +
      "head-to-head matrix of VIctory vs XCL vs Leonida Continued; no percentages and no ranking, so no contenders. " +
      "port_status comes from the 'Playable FPS: Not yet (1-2 s/f)' stat pill; port_leader is the first stat pill (VIctory), " +
      "which the FAQ also names as furthest along. Claims 'Verified daily against Marvisak/VIctory, xcl-dev/xcl...' but the " +
      "footer says 'Updated 2026-11-27' (6 days stale on 2026-12-03). Citations = GitHub links in the day-by-day breakthrough log.",
  },
  {
    id: "victorygta6-wiki",
    name: "VictoryGTA6.wiki",
    url: "https://victorygta6.wiki/portwatch-vi/",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#2a9d8f",
    ignore: [".ad-slot"],
    extract: {
      port_leader: { selector: "tr.pw-row strong", regex: "^([^(]+)" },
      claimed_last_updated_at: { selector: "footer .stat-note", regex: "Updated (\\d{4}-\\d{2}-\\d{2})", parse: "date" },
      citations: { container: "section[aria-labelledby='pw-kelv-h2']", count: "a[href^='http']" },
    },
    notes:
      "Tier B (content site tracker page). A watcher of a watcher: an SEO page about PortWatch VI (4lwayz/portwatch-vi) on a " +
      "'VIctory' fan wiki, same template and operator as leonidapc.wiki. Static HTML. Restates PortWatch VI's ladder as an " +
      "11-row table of forks with FPS figures but no percentages, and gives no headline yes/no, so there is no port_status. " +
      "port_leader is the first table row (VIctory-7900XTX). Explains PortWatch's 50%/100% scale and '3-hour scout cadence' " +
      "while its own footer says 'Updated 2026-11-27'. Has a client-side '125+ flagged clones' repo screener and ad slots.",
  },
  {
    id: "gtaleonida-net",
    name: "GTA Leonida",
    url: "https://gtaleonida.net/gta-6-pc-port-tracker",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#264653",
    ignore: [".ad-band", ".guide-ad", ".engage-bar", ".comments-block", "#ptw-poll-opts", "#ptw-poll-status"],
    extract: {
      port_status: {
        selector: ".prose p",
        regex: "PC port today\\?\\s*(\\w+)",
        map: { "^no$": "no", "^yes$": "yes" },
      },
      claimed_last_updated_at: { selector: ".page-meta time", attr: "datetime", parse: "date" },
      citations: { container: ".prose", count: "a[href^='http']" },
    },
    notes:
      "Tier B (content site tracker page). Map/lore/quiz site for the State of Leonida that also covers the PC port. " +
      "Static article: 'Is there any playable GTA 6 unofficial PC port today? No.' plus comparison tables (every row " +
      "'Playable? No'). The 'Live Unofficial Port Matrix' (#ptw-list) is filled by a JS file with a hard-coded PROJECTS " +
      "array (per-project sub-bars, every 'Playable Gameplay' bar 0), so it is neither live nor worth rendering; no single " +
      "% per project, so no contenders. 'Last verified December 2, 2026' (time[datetime]) while the Sources heading says " +
      "'Verified November 25, 2026'. Also hosts a 'Community PC Launch Poll', like/view counters and comments, plus ads.",
  },
  {
    id: "gta6realmap-com",
    name: "GTA 6 Real Map",
    url: "https://gta6realmap.com/gta-6-pc-status-and-leonida-recomp",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#f4a261",
    ignore: [".engage-box", ".yt-grid"],
    extract: {
      port_status: {
        selector: ".route-tip",
        map: { "no playable pc build|not released": "no", "pc (port|version) is out|playable pc build is out": "yes" },
      },
      contenders: {
        row: "#nov-25-portwatch-vi-cgbj-tracker table tbody tr",
        name: { selector: "td:first-child strong", regex: "^([^(]+)" },
        pct: { selector: "td:nth-child(2)", regex: "([\\d.]+)\\s*%", parse: "number" },
      },
      claimed_last_updated_at: { selector: ".lede", regex: "Updated ([A-Z][a-z]+ \\d{1,2}, \\d{4})", parse: "date" },
    },
    notes:
      "Tier B (content site tracker page). Interactive-map site; this is a long append-only 'PC status' article that also " +
      "carries PS5 graphics fixes, patch quirks and a Digital Foundry recap. Static HTML. Its only tracker data is a " +
      "4-row table quoting PortWatch VI's Nov 25 numbers (Belobug 77.4%, CGBJ 54.5% unranked), so the leader is " +
      "second-hand and frozen (also baked into the H1). Elsewhere on the same page: CGBJ 'reached 91.5%' (Nov 27) and " +
      "surviving forks 'sit at <2%' (Nov 29). Lede says 'Updated November 29, 2026'. Also claims, unsourced, that Anthropic " +
      "'blocked Claude Code' from assisting GTA 6 ports on Nov 29. No outbound citation links worth counting.",
  },
  {
    id: "tech-ufdmedia-com",
    name: "UFD Tech",
    url: "https://tech.ufdmedia.com/trackers/gta-vi-pc-port/",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#e76f51",
    ignore: [
      ".takeover-banner",
      ".ads-controls",
      ".search-panel",
      ".document-date",
      ".tracker-coverage-strip",
      "#tracker-coverage",
      "#tips",
    ],
    extract: {
      port_status: {
        selector: "section[data-m='tracker_standing'] p",
        regex: "Furthest along:\\s*([^·]+)",
        map: {
          "public release|runs well|playable throughout": "yes",
          "parts playable|controllable": "unknown",
          "research|groundwork|launches|shows something|game world": "no",
        },
      },
      contenders: {
        row: "#tracker-projects article.tracker-project",
        name: { selector: ".tracker-project-top a[href]" },
        pct: { selector: ".tracker-stageline span", regex: "Stage\\s*(\\d+)\\s*of\\s*(\\d+)", parse: "ratio" },
      },
      port_leader: { selector: "section[data-m='tracker_furthest'] li a" },
      claimed_last_updated_at: { selector: ".document-date time", attr: "datetime", parse: "date" },
      citations: { container: "section[data-m='tracker_reports']", count: "a[href^='http']" },
    },
    notes:
      "Tier B (content site tracker page). A tech news outlet's tracker hub (Next.js, server-rendered; 521 KB raw). The most " +
      "rigorous page in this batch: 37 projects on a 10-stage scale (Research .. Public release), evidence levels " +
      "('The project says so' / 'Shown on video' / 'Reproduced by others'), a takedown log, an offline list, a 150-event " +
      "change history and an 'Unconfirmed reports' area that links out (used for citations). Says stages are 'not how " +
      "close it is to finished'; % here = stage / 10. Furthest stage reached is 7 'Parts playable' (five projects), so " +
      "port_status is 'unknown' (partly). port_leader is the first of the site's 'Furthest five' (victory-fork); several " +
      "of the five were named in the Dec 1 takedown wave. Claims 'We check every project on this page every 3 hours'; the " +
      "'Last checked' stamp is ignored for hashing. Overview chips sit in stage columns, so per-chip stage needs the card list.",
  },
  {
    id: "togame-io",
    name: "togame.io",
    url: "https://togame.io/b/gta-6-pc-port-tracker/",
    type: "dedicated",
    active: false,
    needs_render: false,
    team_color: "#a8dadc",
    ignore: ["#related-guides"],
    extract: {
      port_status: {
        selector: ".answer-box",
        regex: "Status:\\s*([^.]+)",
        map: { "no public build|not (yet )?(out|playable)": "no", "public build out|released|playable": "yes", "racing|in progress": "unknown" },
      },
      port_leader: { selector: ".stat-pills .pill-accent", regex: "leader:\\s*(.+?)\\s*~?[\\d.]+\\s*%" },
      leader_completion_pct: { selector: ".stat-pills .pill-accent", regex: "([\\d.]+)\\s*%", parse: "number" },
      claimed_last_updated_at: { selector: ".guide-section .verified", regex: "(\\d{4}-\\d{2}-\\d{2})", parse: "date" },
    },
    notes:
      "Tier B (content site tracker page). A multi-game guide blog post (/b/), one of several near-duplicate GTA 6 PC posts " +
      "on the same site (/b/gta-6-pc-port/, /b/gta-6-port-tracker/, /b/project-leonida/). Static HTML. Pills: 'Race in " +
      "progress', 'Public leader: ScarlettPort ~79%', 'ScarlettPort public build out'; the headline status 'racing, first " +
      "public build out' maps to yes. The ~79% is borrowed ('on community trackers'), not its own measurement. The project " +
      "table has no percentages. 'Checked 2026-11-30'; UFD Tech lists ScarlettPort as taken down on Dec 1, which this page " +
      "does not know yet. No outbound citations.",
  },
];
