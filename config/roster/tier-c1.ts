import type { WatcherConfig } from "../../src/types/config.ts";

// Recon batch tier-c1 (2026-12-03). See config/watchers.ts for how the roster is assembled.
export const TIER_C1: WatcherConfig[] = [
  {
    id: "nuxx-g-pc-tracker",
    name: "GTA VI PC Tracker (NUXX-G)",
    // The root URL is a language picker (lang.js redirects to /es/ or /en/). /en/ is the canonical tracker page.
    url: "https://nuxx-g.github.io/gta6-pc-tracker/en/",
    type: "github",
    active: true,
    needs_render: false,
    team_color: "#355070",
    github: { owner: "NUXX-G", repo: "gta6-pc-tracker" },
    ignore: [".counter__value", ".localtime", "time[data-rel]", ".ticker"],
    extract: {
      port_status: {
        selector: "#status .hero__answer",
        map: { "not yet|^no\\b": "no", "partly|sort of|almost": "unknown", "^yes": "yes" },
      },
      contenders: {
        row: "#projects ol.projects > li.pcard",
        name: { selector: ".pcard__name a" },
        pct: { selector: ".pcard__pct .num", parse: "number" },
        // Card badges: "DMCA", "gone", "stalled > 48 h", "active".
        status: {
          selector: ".pcard__tags .badge:not(.badge--est)",
          map: { "dmca|takedown": "dmca", "gone|missing|removed|not reachable|404": "removed", "active|stalled": "active" },
        },
      },
      port_leader: { selector: "#status .hero__leadname a" },
      leader_completion_pct: { selector: "#status .hero__pct .num", parse: "number" },
      claimed_last_updated_at: { selector: "#status .hero__updated time", attr: "datetime", parse: "date" },
      citations: { container: "#news", count: "a.press__title[href^='http']" },
      claimed_refresh_minutes: { selector: "footer #ft-brand + p" },
    },
    notes:
      "Static site generator on GitHub Pages, Spanish (/es/) and English (/en/); the root is a language picker. 'Can you play GTA 6 on PC today? Not yet', " +
      "19 projects ranked by phase 1-7 mapped to a % by 'documented rules' (VIctory 70% = phase 5/7 'Inside the map'). JS only adds relative times and live " +
      "d/h/m/s counters since console launch and the exe leak. Footer claims 'Updated every hour with GitHub Actions' but the page was built 2026-12-02 17:31 UTC " +
      "and was still that build ~6.5 h later. Also cross-references vuyp-race, PortWatch VI and mtwildwood, and has a 'Fake downloads' scam guide. " +
      "Its #1 (VIctory, Marvisak/VIctory) is flagged DMCA and 'repository not reachable' (leader_status dmca, from the card badge; " +
      "2 DMCA, 4 'gone', 8 'stalled > 48 h' and 5 'active' badges among the 19).",
  },
  {
    id: "imyatesy-pc-tracker",
    name: "GTA VI PC Tracker (imyatesy)",
    url: "https://imyatesy-cmd.github.io/gta6-pc-tracker/",
    type: "github",
    active: true,
    needs_render: true,
    team_color: "#eaac8b",
    github: { owner: "imyatesy-cmd", repo: "gta6-pc-tracker" },
    ignore: ["#live", "#toast", "time", "#lb"],
    extract: {
      port_status: {
        selector: "footer",
        map: { "no pc port is playable": "no", "(a|one) pc port is (now )?playable|is playable": "yes" },
      },
      contenders: {
        row: "#lanes .lane",
        name: { selector: "a.nm" },
        pct: { selector: ".track[title]", attr: "title", regex: "([\\d.]+)\\s*%\\s*complete", parse: "number" },
      },
      claimed_last_updated_at: { selector: "#livetxt", parse: "relative" },
      // Lanes carry no status; the per-project cards below them do (p.down when the repo is unreachable). Cards follow the lane order.
      leader_status: {
        selector: "#projects > section.card:first-of-type p.down",
        map: { "dmca|legal": "dmca", "unreachable|not reachable|taken down|private|renamed|removed|404": "removed" },
        fallback: "active",
      },
      claimed_refresh_minutes: { selector: "footer p:first-child", regex: "refresh (every \\d+ \\w+)" },
    },
    notes:
      "Single page that fetches data.json and then calls api.github.com from the browser for live commits (needs render). Stages 1 (loads) to 7 (playable), " +
      "but the % is points-weighted (stage weights 2/8/9/5/20/38/18), so VIctory at stage 5 shows 46.2%. Footer: 'stats, README status and boot notes " +
      "refresh every 15 minutes', but data.json fetched_at was 2026-12-02T17:48Z and the header said 'live · data 6 h ago' at 00:07 UTC. " +
      "Big screenshot/video gallery and test-report feed pulled from the projects' issues. Shares a title with nuxx-g-pc-tracker but is different code. " +
      "Its #1 VIctory card says 'Repository unreachable (HTTP 451): taken down, made private or renamed' (recorded as removed: the site " +
      "does not say DMCA). leader_status reads the first project card, which assumes cards keep the lane order.",
  },
  {
    id: "kingzzim7-port-pulse",
    name: "Port Pulse VI",
    url: "https://kingzzim7-create.github.io/gta6--port-tracker-live-/",
    type: "github",
    active: true,
    needs_render: true,
    team_color: "#e56b6f",
    github: { owner: "kingzzim7-create", repo: "gta6--port-tracker-live-" },
    ignore: ["#lastUp", "#nextUp", "#rate", "#liveDot", "#heats", "#metro", "#cards ul.commits", ".lane-stats", "#toast"],
    extract: {
      port_leader: { selector: "#leader .big" },
      // Activity score, explicitly not progress.
      completion_scale: "none",
      // Lane 1 of the race list; an unreachable repo gets a .gone line ("Repo not reachable. It may have been taken down...").
      leader_status: {
        selector: "#raceList .lane:first-child .gone",
        map: { "dmca": "dmca", "not reachable|unreachable|taken down|renamed|private|removed": "removed" },
        fallback: "active",
      },
      claimed_refresh_minutes: { selector: "p.note", regex: "this checks (every \\d+ \\w+)" },
    },
    notes:
      "Pure client-side GitHub API dashboard: 'Live race between the three GTA VI PC projects: Xbox2Windows, Leonida and xcl'. Ranks by an activity score " +
      "(commits, merged PRs, contributors) and says outright it 'measures momentum, not how close a project is to running the game', so no % is extracted; " +
      "port_leader is its 'Moving fastest right now' pick (Xbox2Windows, 662 vs 393 points). Calls api.github.com unauthenticated (~16 requests per load, " +
      "60/h limit, 'API 56/60' chip) and offers to store a personal GitHub token; a shared render IP may hit the rate limit. Its Leonida entry " +
      "(ItsNotRexed/Leonida) is 404 'Repo not reachable', and ivall/xcl now redirects to xcl-dev/xcl. 'LIVE · updated <time>' is just the render time; " +
      "'Next check' is a 10-minute countdown; the note 'Without a token ... this checks every 10 minutes' is the cadence claim. " +
      "completion_scale none (momentum, not progress).",
  },
  {
    id: "dayitaah-pc-countdown",
    name: "GTA VI — Cuenta regresiva para PC",
    url: "https://dayitaah.github.io/gta-vi-pc-countdown/",
    type: "countdown",
    active: true,
    needs_render: false,
    team_color: "#43aa8b",
    github: { owner: "dayitaah", repo: "gta-vi-pc-countdown" },
    ignore: [".timer", "#progressBar", ".waiter-widget"],
    extract: {
      port_status: {
        selector: "footer",
        map: { "no anunciada|not officially announced|not announced": "no", "anunciada oficialmente|officially announced": "yes" },
      },
      predicted_dates: { selector: ".location-note", all: true },
    },
    notes:
      "Spanish/English fan countdown to 'LANZAMIENTO EN PC' at 30 Nov 2026 00:00 CST (Ciudad Madero, UTC-6), hard-coded in script.js. " +
      "When it hits zero the reveal says 'SORPRESA: LA FECHA DE PC SIGUE SIN ANUNCIARSE. Te comiste el bait' (you took the bait), so the countdown was a joke " +
      "all along; the footer always said 'FECHA DE PC NO ANUNCIADA OFICIALMENTE'. All text is in the static HTML (JS only toggles timer/reveal), so no render. " +
      "A 'me too, I'm waiting' button uses a third-party count API (countapi.mileshilliard.com) and a Ko-fi donate link.",
  },
  {
    id: "gta6-pc-jeongharim-dev",
    name: "GTA 6 PC버전 기다리는 중",
    url: "https://gta6-pc.jeongharim.dev/",
    type: "countdown",
    active: true,
    needs_render: true,
    team_color: "#90be6d",
    github: { owner: "jeonghar1m", repo: "wait-for-gta-vi-pc" },
    ignore: [".elapsed"],
    extract: {
      day_counter: { selector: "#days" },
      claimed_start_date: { selector: "main h1 time", attr: "datetime" },
    },
    notes:
      "Korean count-up: 'waiting for the GTA 6 PC version since 19 Nov 2026 (KST)', days/hours/minutes/seconds. Start date is a static " +
      "<time datetime='2026-11-19T00:00:00+09:00'>, the console launch day. The static HTML shows 0 days, so the day counter needs a render. " +
      "Nothing else on the page: no status, no projects, just a picture of a sad gamer next to a monitor.",
  },
  {
    id: "jashd9528-pc-repos",
    name: "GTA VI on PC · Curated Repos",
    url: "https://jashd9528.github.io/gta6-pc-repos/",
    type: "mirror",
    active: true,
    needs_render: true,
    team_color: "#f9c74f",
    github: { owner: "jashd9528", repo: "gta6-pc-repos" },
    ignore: ["#toast", "#labRefresh"],
    extract: {
      contenders: {
        row: "#labBody tr",
        name: { selector: ".nm" },
        pct: { selector: "td.score", parse: "number" },
      },
      claimed_last_updated_at: { selector: "#labMeta", regex: "(\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2})\\s*UTC", parse: "date" },
      citations: { container: "#foot", count: "a[href^='http']" },
    },
    notes:
      "Chinese-first (zh/en/ja/ko) curated directory of 41 port repos with stars, last push, DMCA ribbons and download buttons for prebuilt release zips " +
      "with SHA-256 hashes. Its 'Lab' tab re-renders PortWatch VI's community.json (fetched live from portwatch-vi.xyz), so contenders are the PortWatch " +
      "community Lab scores (0-100; VIctory-xmem 77.6), not this site's own judgement: effectively a mirror of portwatch-vi-xyz data. " +
      "Two timestamps: the hand-curated repo snapshot '2026-12-02 21:40 (Beijing)' (no UTC offset the extractor can use) and the Lab data time in UTC, " +
      "which is what we extract. Download buttons point at GitHub releases, not at third-party hosts. Type mirror (was github): the " +
      "ranked board is PortWatch VI's data. Lab rows carry no takedown status (DMCA ribbons and the 404 'deadbox' are on the repo " +
      "directory only, which does not list the Lab leader), and the page claims no refresh cadence.",
  },
  {
    id: "tempestkurumi-release-checker",
    name: "GTA 6 PC Release Checker",
    url: "https://tempestkurumi.github.io/gta6-pc-release-checker/",
    type: "github",
    active: true,
    needs_render: true,
    team_color: "#f8961e",
    github: { owner: "Tempestkurumi", repo: "gta6-pc-release-checker" },
    ignore: ["#toast"],
    extract: {
      port_status: {
        selector: "body",
        attr: "data-state",
        map: { "^released$": "yes", "^(rumored|date|confirmed|none)$": "no" },
      },
      predicted_dates: { selector: "#headline", regex: "release:?\\s*([^()]+?)\\s*(?:\\(|$)", all: true },
      claimed_last_updated_at: { selector: "#meta span", parse: "relative" },
      citations: { container: "#sourceList", count: "a[href^='http']" },
      claimed_refresh_minutes: { selector: "meta[name='description']", attr: "content" },
    },
    notes:
      "Tracks the official PC release, not ports. A daily GitHub Actions job scans 15 news feeds and writes result.json on a data branch; the page renders " +
      "it (needs render) and offers web-push notifications for up to 500 devices. Says 'PC release: June 2027 (rumored)' with badge 'Rumor', checked " +
      "2026-12-02 02:51 UTC. The only source cited for the June 2027 rumor is a PC Gamer article about Valve cancelling Steam Next Fest (1,292 articles " +
      "scanned, 481 'about GTA 6'). Month-only dates parse to the 1st of the month. The 'Checks daily' claim is only in the meta description.",
  },
];
