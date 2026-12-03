import type { WatcherConfig } from "../../src/types/config.ts";

// Recon batch tier-a1 (2026-12-03). See config/watchers.ts for how the roster is assembled.
//
// Template note: portwatchvi-online, portwatch-live, portwatchvi-com, gta6pcporttracker-com and
// gta6porttracker-com are all served by the same site builder (hashed /_s/<hash>.css + /_s/rt.js,
// pvuv.ai analytics, "Skip to content" + .wrap skeleton). portwatch-live and gta6pcporttracker-com
// are the closest pair (same fonts, same "Straight answers" FAQ block). None of them shares markup
// with the seed portwatch.online (WordPress) or portwatchvi.blog (Next.js).
export const TIER_A1: WatcherConfig[] = [
  {
    id: "portwatchvi-online",
    name: "PortWatch VI (portwatchvi.online)",
    url: "https://portwatchvi.online/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#e74c3c",
    ignore: [
      "[data-nav-freshness]",
      "[data-community-sync]",
      "[data-source-summary]",
      "time[data-push]",
      ".language-prompt",
      "form[data-gf-newsletter]",
    ],
    extract: {
      port_status: {
        selector: ".hero-verdict",
        map: {
          "not reliably|partly|mostly": "unknown",
          "^not yet|^no\\b": "no",
          "^yes|runs on pc": "yes",
        },
      },
      contenders: {
        row: "#ranked-projects > li.project-row",
        name: { selector: ".project-identity h3" },
        pct: { selector: ".stage-caption", regex: "(\\d+)\\s*(?:/|of)\\s*(\\d+)", parse: "ratio" },
        // "Public project · Source: Online". Private tests have no repo-health line and stay null (the default map would
        // read "Private test" as removed). "offline" is not in the default map, hence the explicit one.
        status: {
          selector: ".project-state .repo-health",
          map: { "dmca|takedown|taken down": "dmca", "offline|removed|unavailable|404|deleted": "removed", "online": "active" },
        },
      },
      claimed_last_updated_at: { selector: "[data-nav-freshness] time", attr: "datetime", parse: "date" },
      citations: { container: "#ranked-projects", count: "a[href^='http']" },
      // "Stage 4/5 · Movement": a 5-rung ladder, not fractional steps.
      completion_scale: "levels",
      claimed_refresh_minutes: { selector: "p.sync-label[data-community-sync]" }, // "Live Tracker · Checks every 15 minutes"
    },
    notes:
      "PortWatch VI look-alike (title 'GTA 6 PC Port Tracker: Is GTA 6 on PC Yet? — PortWatch VI'), 6 languages, AdSense. " +
      "Static HTML is a baked 'Saved snapshot' (nav stamp 2026-11-27 16:18 UTC); JS then pulls /tracker.json (a copy of " +
      "4lwayz/portwatch-vi data/tracker.json) plus a repo-stars worker, re-orders the board and flips the label to " +
      "'Live Tracker · Checks every 15 minutes' with 'Updated 1h ago'. Needs rendering so the board and stamp are the live ones. " +
      "Scale: 5 stages (Boot, Menu, World Load, Movement, Playable), % = stage/5; nearly everyone sits at 4/5 (80%), so the " +
      "leader is whoever the feed lists first. Verdict 'Not reliably on PC yet.' is read as unknown (partly). 46 tracked projects. " +
      "Reclassified mirror (copy of PortWatch VI's feed under its name). Rows show 'Source: Online' per public repo, including " +
      "for its leader VIctory-NVIDIA, and a 'DMCA'd / Offline 7' counter.",
  },
  {
    id: "portwatch-wiki",
    name: "PortWatch.wiki",
    url: "https://portwatch.wiki/",
    type: "editorial",
    active: true,
    needs_render: false,
    team_color: "#1abc9c",
    ignore: [".ad-slot"],
    extract: {
      port_status: {
        selector: ".faq-list",
        regex: "run on PC yet according to PortWatch VI\\?\\s*(.{0,60})",
        map: { "^not\\b|^no\\b": "no", "^yes": "yes", "^partly|^mostly|^sort of": "unknown" },
      },
      port_leader: { selector: "#pw-board tbody tr.pb-row td strong" },
      claimed_last_updated_at: { selector: ".footer-board .stat-note", regex: "Updated (\\d{4}-\\d{2}-\\d{2})", parse: "date" },
      citations: { container: "div.tile:has(#news-h2)", count: "a[href^='http']" },
      // Ranked by fps; the home page publishes no completion figure.
      completion_scale: "none",
      claimed_refresh_minutes: { selector: ".stat-pill:contains('Scout refresh') strong" }, // "Every 3 hours (UTC)"
    },
    notes:
      "SEO 'independent documentation' site about PortWatch VI (4lwayz/portwatch-vi). Claims 'live 3-hour telemetry' and a " +
      "'Scout refresh: Every 3 hours (UTC)' pill, but everything is static and stamped 2026-11-27 (footer 'Updated 2026-11-27', " +
      "board heading '(2026-11-27)'). Board of 12 efforts ranked by measured fps, no percentages (the 50%/100% scale is only " +
      "described on a subpage), so only the first row is taken as leader (VIctory-7900XTX, 19-22 fps). Says '11 primary " +
      "efforts' next to a filter that shows '12 / 12'. Two ad slots plus a third-party script loader. Reclassified editorial " +
      "(SEO documentation site about another tracker). The 3-hour cadence is PortWatch VI's scout, worn as its own 'Scout " +
      "refresh' pill. No row status for the leader (only prose like 'codec-d 404', 'upstream DMCA Nov 24' on other rows).",
  },
  {
    id: "portwatch-live",
    name: "PortWatch live",
    url: "https://portwatch.live/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#f1c40f",
    ignore: ["[data-utc]"],
    extract: {
      port_status: {
        selector: ".verdict-main",
        map: { "^not yet|^no\\b|nothing runs": "no", "^partly|^mostly|^sort of": "unknown", "^yes": "yes" },
      },
      contenders: {
        row: "table.board tbody tr[data-stage]",
        name: { attr: "data-name", regex: "^([^(]+?)\\s*(?:\\(|$)" },
        pct: {
          attr: "data-stage",
          map: { "^0$": "0", "^1$": "16", "^2$": "33", "^3$": "50", "^4$": "67", "^5$": "83", "^6$": "100" },
        },
        // Code column: Open / Not public / Delisted. "Not public" (never had public code) is neither up nor gone: null.
        // The default map would read it as active ("public").
        status: { selector: "td[data-label='Code']", map: { "^delisted": "removed", "^open": "active" } },
      },
      leader_completion_pct: { selector: ".visual-number", parse: "number" },
      claimed_last_updated_at: { selector: ".hero-updated time[data-ts]", attr: "data-ts", parse: "date" },
      claimed_refresh_minutes: { selector: ".hero-refresh strong" }, // "Daily, around 01:00 UTC"
    },
    notes:
      "'Live board' with a pulsing LIVE TRACKER badge, 'Next board update: Daily, around 01:00 UTC' and a live UTC clock " +
      "([data-utc], ignored), but 'Checked' and 'Updated' have both said 25 Nov 2026 14:52 UTC since at least 3 Dec (JS " +
      "rewrites them to '7 days ago'). Own 7-rung ladder (0 No build .. 6 Full run); the page prints rung 5 as 83%, so " +
      "rungs map to the page's own 0/16/33/50/67/83/100 markers. Ties at rung 5: Belobug is listed first. Ten builds, no " +
      "outbound citation links at all. Its leader Belobug is tagged 'Not public' (no repo, footage only), so no status; " +
      "Leonida is 'Delisted'.",
  },
  {
    id: "portwatchvi-com",
    name: "PortWatch VI (portwatchvi.com)",
    url: "https://portwatchvi.com/",
    type: "editorial",
    active: true,
    needs_render: false,
    team_color: "#8e44ad",
    ignore: ["#timeline-new", "[data-home-unread]", "#analytics-choice", "[data-follow]"],
    extract: {
      port_status: {
        selector: "#faq-1",
        map: {
          "found no native windows release|no native windows release": "no",
          "native windows release is out|stable play is (now )?possible": "yes",
        },
      },
      contenders: {
        row: "#projects .feature-grid article.feature",
        name: { selector: "h3 a" },
        pct: { selector: ".feature-score", parse: "number" },
      },
      claimed_last_updated_at: { selector: ".hero .meta", regex: "checked\\W+(.+?)\\s*UTC", parse: "date" },
      citations: { container: "#current-evidence", count: "a[href^='http']" },
    },
    notes:
      "'Editorial companion' to the original portwatch-vi.xyz (FAQ: 'an independent editorial project and credits that " +
      "tracker'). Static. Header 'Evidence checked · November 27, 2026 UTC'. The only percentages are an 'Earlier project " +
      "snapshot' copied from the original tracker's Nov 24 scoring (CGBJ 72%, VIctory 67%, XCL 62.5%), explicitly labelled " +
      "historical and not comparable with the original's current scale, so the leader % here is frozen. Newer evidence is " +
      "fps-only (AnyXboxX ~24 FPS median). Its 'no native Windows release' wording matches the seed portwatchvi.blog. " +
      "Debunks the 'playable by December 10' rumour. Adsterra ads after consent; follow/unread state in localStorage. " +
      "Reclassified editorial (self-described editorial companion). No advertised cadence. The snapshot cards carry no repo " +
      "status (CGBJ is 'Private in-game demo', a milestone label); 'Repository unavailable/offline' appears only on watchlist rows.",
  },
  {
    id: "gta6pcportwatch-com",
    name: "GTA 6 PC Port Watch",
    url: "https://gta6pcportwatch.com/",
    type: "dedicated",
    active: true,
    needs_render: true,
    team_color: "#16a085",
    ignore: [
      "#liveTxt",
      "#liveDot",
      "#gtaCheck",
      "#offline",
      "#langHint",
      "#progBar",
      "#actChart",
      "#actTip",
      "#gtaProjects .act",
      "#gtaNews .gmeta",
      "#tools .ta",
      "#stSrc",
      "#stSrcS",
      "#ghMode",
      ".adsbygoogle",
    ],
    extract: {
      port_status: {
        selector: "#gtaTitle",
        map: {
          "not (yet )?playable|isn.t playable|^no\\b": "no",
          "boots|partly|partially": "unknown",
          "is playable": "yes",
        },
      },
      contenders: {
        row: "#cvProj .cvp",
        name: { selector: "b" },
        pct: { selector: ".st", regex: "(\\d+)\\s*/\\s*(\\d+)", parse: "ratio" },
        // "blocked on GitHub" badges; the banner ties them to the 1 Dec DMCA notices and says blocked projects are marked.
        status: {
          selector: ".gone",
          map: { "blocked|dmca|takedown|taken down": "dmca", "removed|deleted|unavailable|offline|404": "removed" },
          fallback: "active",
        },
      },
      port_leader: { selector: "#cvGrid .cv-pin a" },
      leader_completion_pct: { selector: "#cvGrid .cv-stage", regex: "Stage\\s*(\\d+)\\s*of\\s*(\\d+)", parse: "ratio" },
      claimed_last_updated_at: { selector: "#cvNote", regex: "As of (.+?UTC)", parse: "date" },
      citations: { container: "#quellen", count: "a[href^='http']" },
      completion_scale: "levels",
      claimed_refresh_minutes: { selector: "#gtaCheck", regex: "checked (every (?:\\d+ )?\\w+)" }, // "40 sources checked every minute"
    },
    notes:
      "Vite SPA fed by /api/state; the static HTML is an empty shell ('Is GTA 6 playable on PC?', all counters 0), so it " +
      "needs rendering. Claims '40 sources checked every minute' with a 'next check in N s' ticker. The headline is chosen " +
      "by keyword classification of Bing News results: on 3 Dec it read 'GTA 6 is playable on PC – reported', sourced to a " +
      "7-day-old headline. Hand-curated console section uses a 7-stage scale (7 = at least 20 fps for 30 min without a crash); " +
      "the 'Pick: best playable version' for the Series S profile (VIctory-Hydra) is shown at 7/7 while its own project chip " +
      "says 6/7. Curated block stamped 'As of Dec 2, 2026, 13:56 UTC'. Credits vuyp's GTA VI PC Race. English page carries a " +
      "German 'Emulator-Updates' banner. AdSense. Marks DMCA'd projects 'blocked on GitHub' (VIctory among the chips; " +
      "Vice-Tay, VIctory-NVIDIA etc. in the pick notes); the pick VIctory-Hydra is listed as still online.",
  },
  {
    id: "gta6pcporttracker-com",
    name: "GTA 6 PC Port Tracker (.com)",
    url: "https://gta6pcporttracker.com/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#d35400",
    extract: {
      port_status: {
        selector: "#faq",
        regex: "Can I play GTA 6 on PC right now\\?\\s*(\\w+)",
        map: { "^no$": "no", "^yes$": "yes", "^partly$|^sort$|^mostly$": "unknown" },
      },
      port_leader: { selector: "table.board tbody tr:first-child th a", regex: "^(.*?)(?:\\s+build)?$" },
      // The leader row's Code cell: "Private build / AMD repository removed 27 Nov". The default map would read
      // "Open source (repository no longer available)" as active and "Private; owner reported a takedown" as removed-first.
      leader_status: {
        selector: "table.board tbody tr:first-child th + td",
        map: {
          "takedown|dmca": "dmca",
          "removed|no longer available|offline|unavailable|404": "removed",
          "open source|public repository": "active",
        },
      },
      completion_scale: "none",
      claimed_last_updated_at: { selector: ".upd-meta time", attr: "datetime", parse: "date" },
      citations: { container: "#board", count: "a[href^='http']" },
    },
    notes:
      "Not the seed gta6pcporttracker.net; same name, different site (same builder as portwatch-live). Static. Board of " +
      "10 projects with a coloured lamp per row (st-0..st-4 classes, no legend, no %), ordered furthest-first, so only the " +
      "first row is taken as leader (Belobug build); the FAQ names Belobug and ZETTROX as furthest. 'Live status board' " +
      "with a pulsing dot, but 'Last verified 29 Nov 2026' and 'Next check: When a project posts'. Many citations point at " +
      "portwatch-vi.xyz and 4lwayz/portwatch-vi. AdSense. Its own #1, Belobug, is marked 'AMD repository removed 27 Nov' " +
      "in the Code column; header counts '1 killed by a DMCA notice'. No numeric cadence ('When a project posts').",
  },
  {
    id: "gta6porttracker-com",
    name: "GTA6 Port Tracker",
    url: "https://gta6porttracker.com/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#2c3e50",
    extract: {
      port_status: {
        selector: ".faq",
        regex: "Can I play GTA 6 on PC yet\\?\\s*(\\w+)",
        map: { "^no$": "no", "^yes$": "yes", "^partly$|^mostly$": "unknown" },
      },
      contenders: {
        row: ".board .row",
        name: { selector: ".row-name a" },
        pct: { selector: ".seg[aria-label]", attr: "aria-label", regex: "(\\d+)\\s*/\\s*(\\d+)", parse: "ratio" },
        // Whole row: subtitle ("DMCA · last public state 4/6", "repo now 404", "GitHub account gone") plus the tag
        // ("Taken down 1 Dec", "Offline", "Removed"; "Game world" for live rows).
        status: {
          map: { "dmca|taken down": "dmca", "404|offline|removed|pulled from github|gone": "removed" },
          fallback: "active",
        },
      },
      // "Six stages, filled left to right", shown as n/6: a ladder, not fractional steps.
      completion_scale: "levels",
      claimed_last_updated_at: { selector: ".hero-meta", regex: "Last review:\\s*(\\d{1,2} [A-Za-z]+ \\d{4})", parse: "date" },
      claimed_refresh_minutes: { selector: "p:contains('reviewed daily')", regex: "reviewed (daily)" },
    },
    notes:
      "Static, same builder as portwatch-live. Six projects on its own 6-stage scale (Boot, Main menu, Game world, " +
      "Textures & lighting, Playable fps, Stable build), shown as n/6 bars; % = stage/6. Has a whole section titled 'Why " +
      "this tracker refuses to publish a completion percentage' (so the % is ours, not theirs). Keeps ScarlettPort at its " +
      "'last public state' 4/6 after the 1 Dec DMCA but drops Belobug to 0/6 'because nothing is obtainable' (a FAQ entry " +
      "exists just to explain that). 'Live status · reviewed 2 December 2026', claims daily review. No outbound links. " +
      "Its own #1 (ScarlettPort) is the DMCA'd one ('Taken down 1 Dec'); CGBJ shows a live 'Game world' tag next to 'repo now 404'.",
  },
  {
    id: "gta6pctracker-com",
    name: "GTA6 PC Tracker",
    url: "https://gta6pctracker.com/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#c0392b",
    extract: {
      port_status: {
        selector: "#status",
        regex: "Community Windows build\\s+(\\S+(?: \\S+)?)",
        map: { "^not playable|^no\\b": "no", "^partly|^boots": "unknown", "^playable": "yes" },
      },
      claimed_last_updated_at: { selector: ".hero-stamp time", attr: "datetime", parse: "date" },
      citations: { container: "#sources", count: "a[href^='http']" },
    },
    notes:
      "Static Vite page: a four-card status grid, a 16-event timeline and a sources list. No board, no percentages, no " +
      "leader. 'Last updated 24 Nov 2026, 01:20 ET' and frozen there: it still says the original Leonida repo is the main " +
      "community effort and misses everything after 24 Nov (VIctory, XCL, ScarlettPort, the 1 Dec DMCA wave). Calls out a " +
      "'75% readiness' figure in Chinese write-ups as a toolchain metric. Q1 2027 PC date listed as unconfirmed (not a date, " +
      "so no prediction extracted).",
  },
];
