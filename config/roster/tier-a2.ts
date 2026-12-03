import type { WatcherConfig } from "../../src/types/config.ts";

// Recon batch tier-a2 (2026-12-03). See config/watchers.ts for how the roster is assembled.
export const TIER_A2: WatcherConfig[] = [
  {
    id: "pcporttracker-com",
    name: "PCPortTracker",
    // The home page is a per-GPU FPS finder and /does-gta-6-run-on-pc is an explainer without scores.
    // The scored board ("Score" column, %) lives on /tracker, which both pages link to as "Compare all ports".
    url: "https://pcporttracker.com/tracker",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#ff6b6b",
    extract: {
      contenders: {
        row: "table[data-pt-tracker-table] tbody tr",
        name: { selector: "td strong", regex: "^(.*?)(?:\\s*\\(.*\\))?$" },
        pct: { selector: "td:nth-child(4)", regex: "([\\d.]+)\\s*%", parse: "number" },
      },
      claimed_last_updated_at: { selector: "time[data-pt-checked]", attr: "datetime", parse: "date" },
      citations: { container: "[data-pt-takedown-log]", count: "a[href^='http']" },
    },
    notes:
      "Static HTML on Cloudflare (edge-cached ~12h). Cross-project matrix of 7 ports with a 'Score' % ('community progress across boot, " +
      "rendering and stability'), FPS by GPU and repo health; most rows are 'DMCA removed' (1 Dec takedowns) yet keep their scores, so " +
      "the leader is the DMCA'd VIctory-NVIDIA at 69.3%. Header says 'TELEMETRY: Historical Archive' while the footer claims 'Live versions " +
      "and FPS cells refresh directly from public storage'. No headline yes/no on this page (the /does-gta-6-run-on-pc explainer says no " +
      "official PC version). Names have the alias in brackets ('CGBJ (cool_fox)'), stripped by regex.",
  },
  {
    id: "pcportrace-com",
    name: "PC Port Race",
    url: "https://pcportrace.com/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#4ecdc4",
    extract: {
      port_status: {
        selector: ".status-answer",
        map: { "not playable|^no\\b|not yet": "no", "^playable|^yes": "yes" },
      },
      contenders: {
        row: ".home-race-table tbody tr",
        name: { selector: "a.cell-name" },
        // Five-rung ladder, no percentages ("Progress" column is a dash): stage / 5.
        pct: {
          selector: "td[data-label='Stage']",
          map: { "^playable": "100", "^in-game": "80", "^menu": "60", "^boot": "40", "^groundwork": "20" },
        },
      },
      claimed_last_updated_at: { selector: "[data-last-checked]", attr: "data-last-checked", parse: "date" },
    },
    notes:
      "Static HTML. 'Live Tracker of Every Attempt': 8 efforts on a five-rung ladder (Groundwork, Boot, Menu, In-game, Playable); the " +
      "Progress column is always a dash, so % = stage / 5. Four builds are 'In-game', and every one of them is labelled Repo removed / " +
      "Repository unavailable / Private branch. Leader is the first In-game row (CGBJ). 'Checked' date in a hidden data-last-checked " +
      "attribute; FAQ says the checked date 'refreshes automatically each day from repository data'. /race has the same board.",
  },
  {
    id: "gta6pconline-com",
    name: "GTA6PC (Leonida Ops)",
    // /port-race (744 KB) ranks the same 9 efforts in more detail; the home dashboard carries the verdict, the
    // gauge, the board and the countdown, and the site's own nav points "Port race" at /#ports.
    url: "https://gta6pconline.com/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#ffe66d",
    ignore: ["[data-count-days]", "time[data-ago]", ".adslot"],
    extract: {
      port_status: {
        selector: ".ops-answer",
        regex: "\\?\\s*([^.]+)",
        map: { "^(no|not)\\b": "no", "^yes": "yes", "partly|sort of|kind of|mostly": "unknown" },
      },
      contenders: {
        row: "#ports .race-row",
        name: { selector: "ol.segs[aria-label]", attr: "aria-label", regex: "^(.*?):\\s*port milestone" },
        pct: { selector: ".race-pct small", regex: "([\\d.]+)\\s*/\\s*(\\d+)", parse: "ratio" },
      },
      claimed_last_updated_at: { selector: ".ops-top time[datetime]", attr: "datetime", parse: "date" },
      predicted_dates: { selector: "[data-count-days^='until']", attr: "data-count-days", regex: "until\\|(.+)$", all: true },
    },
    notes:
      "Static HTML with ads (third-party ad script). Dashboard: 'Can you play GTA 6 on PC right now? Not natively.' plus a gauge " +
      "'Port milestone score 75%' with the disclaimer '75% does NOT mean 75% playable'. Board ranks 9 of 55 efforts in x/6 'port steps' " +
      "(Boot, Menu, Load, World, Move, Play; half steps for 'partly'), so % = steps / 6. Countdown 'Reported window opens' to 1 Jan 2027 " +
      "(GamesBeat Q1 2027 report, unconfirmed) is the predicted date. A 'Latest GTA 6 PC updates' feed posts an entry every hour at :10. " +
      "'Play now' links to a Remote Play page. /port-race is the long version of the same board.",
  },
  {
    id: "gta6port-app",
    name: "GTA 6 Port Tracker (GTA VI PORT)",
    url: "https://gta6port.app/",
    type: "dedicated",
    active: false, // pending review: promotes a "Cyberleek magnet link" (leaked build) from its nav and home page
    needs_render: false,
    team_color: "#6a4c93",
    ignore: ["[aria-label*='last poll']", "[class*='lastPoll']", "[class*='magnetLike']"],
    extract: {
      port_status: {
        selector: "#current-status",
        map: {
          "playable testing|early playable": "unknown",
          "no official pc release|not announced": "no",
          "available on pc|pc release date announced": "yes",
        },
      },
      contenders: {
        row: "#pc-port-progress article",
        name: { selector: "h3 a" },
        pct: { selector: "[aria-label^='Overall progress']", attr: "aria-label", regex: "([\\d.]+)\\s*%", parse: "number" },
      },
      claimed_last_updated_at: { selector: "#pc-port-progress time[datetime]", attr: "datetime", parse: "date" },
      citations: { container: "#timeline", count: "a[href^='http']" },
    },
    notes:
      "Next.js pages router, server-rendered; CSS-module class names are hashed, so selectors use ids, aria-labels and [class*=] only for " +
      "ignores. Verdict panel: 'No official PC release date announced' but 'Unofficial community builds are now in early playable testing' " +
      "with a 'Community PC Port: Playable Testing 78%' card, so port_status is 'unknown' (partly). Board = PortWatch VI community lab " +
      "data ('Synced' time); leader VIctory-xmem 78% even though its own row says 'Needs more testers'. Trust bar says 'auto-refresh · " +
      "last poll at 9:43 AM ET', a time baked into the HTML at build. The nav has a 'Cyberleek magnet link' item and the home page a " +
      "'Cyberleek real magnet link?' card with a 'Like this lead' button and a UTM-tagged referral to a Wayfinder search for the leak.",
  },
  {
    id: "doesleonidaboot-com",
    name: "Does Leonida Boot?",
    // The home page is an overview of one repo's boot chain; /race is the leaderboard with the %.
    url: "https://doesleonidaboot.com/race",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#1982c4",
    extract: {
      port_status: {
        selector: "#ribbonText",
        map: { "not playable|no playable": "no", "is playable|playable now|playable on pc": "yes" },
      },
      contenders: {
        row: "#raceList article.race-card",
        name: { selector: "a.race-name-link" },
        pct: { selector: ".race-card-pct", regex: "([\\d.]+)\\s*%", parse: "number" },
        limit: 60,
      },
      citations: { container: "#raceList", count: "a[href^='https://github.com']" },
    },
    notes:
      "Server-rendered page plus app.js; 46 race cards (26 live, 20 pulled) with a % per project and a six-step ladder. Claims 'SYNCED " +
      "EVERY 3 MIN' from GitHub, and that one holds up: the embedded bootstrap JSON had generatedAt 2026-12-03T00:00:51Z when fetched at " +
      "00:02 (syncIntervalSeconds 180). That timestamp only exists inside a <script> JSON blob, so claimed_last_updated_at falls back to " +
      "headers. Ribbon: 'BOOTS IN-GAME (25-44 FPS) · NOT PLAYABLE YET · LEADER: FOXHOUND (83%)'; foxhound ties SlaktarnVI at 83% and " +
      "wins on order. Cards link to project GitHub releases (foxhound ships a ready-made Foxhound.exe launcher).",
  },
  {
    id: "gta6recomp-com",
    name: "GTA6 Recomp",
    url: "https://gta6recomp.com/repo",
    type: "dedicated",
    // Recon verdict: out. The tracker itself is real, but the page carries a "Test on Your Own PC with the Xbox Build"
    // card whose button ("Get Xbox Build 1.0.2.1") points to an .exe page on a piracy download site, plus a partner
    // link to that site in the footer. That is the download-lure pattern the roster excludes. Config kept for review.
    active: false,
    needs_render: false,
    team_color: "#8ac926",
    extract: {
      contenders: {
        row: ".repo-card",
        name: { selector: "h3" },
        pct: { selector: ".pct-num", parse: "number" },
      },
      port_leader: { selector: ".tracker-leader a" },
      leader_completion_pct: { selector: ".tracker-score-box", parse: "number" },
      claimed_last_updated_at: { selector: ".tracker-kicker time[datetime]", attr: "datetime", parse: "date" },
    },
    notes:
      "Static HTML. 'GTA 6 PC Port Leaderboard (70%)': VIctory-NVIDIA leads at 70% (on a 10-step roadmap where 15% = In-game and 90% = " +
      "30+ FPS) even though that repo was DMCA'd on 1 Dec; the card still links to it. 58 'efforts tracked', 20 repo cards. Pin labels " +
      "disagree with their own tooltips (Palmetto '11%' vs title '8%', Hyphen '38%' vs '35.5%'), and rank badges disagree with their " +
      "aria-labels (Vice-Tay shows #3, labelled #4; CGBJ shows #4, labelled #1 and 'Overall Leader'). 'Updated Nov 30, 2026'. No yes/no " +
      "verdict. EXCLUDED (active: false): 'Get Xbox Build 1.0.2.1' button to a leaked-build .exe download page, a catbox.moe ZIP link " +
      "and a partner link to the same download site.",
  },
  {
    id: "gtapcport-org",
    name: "GTA 6 PC Port Progress",
    // /projects groups the same projects by family; the home page has the verdict, the ranked progress table and the checked date.
    url: "https://gtapcport.org/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#ff924c",
    ignore: [".ad-box", "[data-pt='board']", "[data-pt='updated']", ".pt-sum"],
    extract: {
      port_status: {
        selector: "#pc-status + p",
        map: { "^no\\b": "no", "^yes\\b": "yes", "^(partly|sort of|mostly)": "unknown" },
      },
      contenders: {
        row: "#status-table tbody tr",
        name: { selector: "td:first-child > a, td:first-child > .pname" },
        // Six named stages and an explicit refusal to publish percentages: stage / 6. "Removed" rows have no stage.
        pct: {
          selector: ".chip",
          map: {
            "^playable": "100",
            "^in control": "83.3",
            "^world renders": "66.7",
            "^menus": "50",
            "^boots": "33.3",
            "^groundwork": "16.7",
          },
        },
      },
      claimed_last_updated_at: { selector: "#status-table .section-lede strong", parse: "date" },
    },
    notes:
      "Static HTML with lots of ad slots; a 'live board' is filled in the browser from the GitHub API (empty in the HTML, ignored), and " +
      "a static 'progress table' carries the README-checked stages. Stages: Groundwork, Boots, Menus, World renders, In control, Playable; " +
      "the site says 'Percent scores invite guesswork', so % = stage / 6 and 12 removed/blocked rows have none. Leader is the first " +
      "'In control' row (Leonida Continued, i.e. ProjectLeonida/Mandy), tied with Foxhound. 'Play online' nav item goes to a PS5 " +
      "cloud-play page. /projects is the same data grouped by family.",
  },
  {
    id: "gtaviport-com",
    name: "GTA VI Port",
    url: "https://gtaviport.com/gta-6-update-tracker",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#c5ca30",
    ignore: [".advent-promo", ".article-affiliate"],
    extract: {
      port_status: {
        selector: ".verdict-text",
        map: { "^no\\b": "no", "^yes\\b": "yes", "^(partly|sort of|mostly)": "unknown" },
      },
      contenders: {
        row: "#article-prose tr:has(.status-tag)",
        name: { selector: "td a" },
        // Four-stage rubric (Groundwork, Boot, In-game, Playable): stage / 4. "Source files" (the leak) has no stage.
        pct: { selector: ".status-tag", map: { "^playable": "100", "^in-game": "75", "^boot": "50", "^groundwork": "25" } },
      },
      port_leader: { selector: ".updated-line", regex: "Furthest stage:[^(]*\\(\\s*([^~;)]+?)\\s*[~;)]" },
      claimed_last_updated_at: { selector: ".verdict-text", regex: "Last verified:?\\s*(\\d{4}-\\d{2}-\\d{2})", parse: "date" },
      citations: { container: "#article-prose", count: "a[href^='https']:not([data-affiliate-product])" },
    },
    notes:
      "Static HTML. 'PC port progress & patch tracker · updated daily' with a 'LIVE' panel, but 'Last verified November 29, 2026' on " +
      "3 Dec (the daily log stops at 29 Nov). Verdict: 'No - GTA 6 does not run playably on PC yet'. Four-stage rubric, no %, so % = " +
      "stage / 4; leader taken from the headline ('Furthest stage: In-game (ScarlettPort ~19-22 FPS ...)') because the table lists " +
      "Project VIctory first at the same stage. Half the page is console patch notes. Amazon affiliate box and a sponsored advent-calendar " +
      "banner (both ignored). /gta-6-pc-port-race is a separate hub page with a DMCA/GitHub matrix.",
  },
];
