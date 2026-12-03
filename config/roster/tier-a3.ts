import type { WatcherConfig } from "../../src/types/config.ts";

// Recon batch tier-a3 (2026-12-03). See config/watchers.ts for how the roster is assembled.
export const TIER_A3: WatcherConfig[] = [
  {
    id: "gta6pcwatch-com",
    name: "GTA 6 PC Watch",
    url: "https://gta6pcwatch.com/",
    type: "editorial",
    active: true,
    needs_render: false,
    team_color: "#00bbf9",
    extract: {
      port_status: {
        selector: "p.answer",
        map: {
          "no pc (edition|version|release)|not (yet )?(on|for) pc": "no",
          "pc (edition|version) (is )?(out|available|released)|now (out|available) on pc": "yes",
        },
      },
      // The dated log is newest first; its top entry is the latest "PC status rechecked" site check.
      claimed_last_updated_at: { selector: "ol.log > li:first-child time", attr: "datetime", parse: "date" },
      citations: { container: "ol.log", count: "a[href^='http']" },
    },
    notes:
      "Static HTML (repo laicailcll/gta6pcwatch.com). An official-release tracker only: 'GTA 6 PC Release Date' with a status table " +
      "(platforms, date, preorders, PC status, prices) and a dated log of Rockstar/Take-Two announcements plus daily 'PC status rechecked' " +
      "site checks. Never mentions a community port project, so no leader or %. Also has <meta name=page-lastmod>. The rest of the site " +
      "is SEO pages (requirements, characters, cheat codes, Steam), so reclassified editorial. No board, no status, no cadence claim.",
  },
  {
    id: "gta6pcport-blog",
    name: "Port Signal VI",
    url: "https://gta6pcport.blog/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#00f5d4",
    github: { owner: "Test3690", repo: "gta6-pc-status-tracker" },
    extract: {
      port_status: {
        selector: ".hero-status p",
        map: {
          "no official pc release|no pc release|not (yet )?(on|for) pc": "no",
          "pc (edition|version|release) (is )?(out|available)|now (out|available) on pc": "yes",
        },
      },
      // The milestone bar links to the leading project's evidence page: /projects/<slug>/.
      port_leader: { selector: ".milestone-bar .heading a[href*='/projects/']", attr: "href", regex: "/projects/([^/]+)" },
      // Five-step ladder; the reached step carries aria-current="step".
      leader_completion_pct: {
        selector: ".milestone-bar ol.stages li[aria-current='step']",
        map: { "^launch": "20", "^menu": "40", "^in game": "60", "^mission": "80", "^verified build": "100" },
      },
      claimed_last_updated_at: { selector: "#projects .section-top time", attr: "datetime", parse: "date" },
      citations: { container: "#projects", count: "a[href^='http']" },
      // The 9-project board has no per-row figure; it is read only so the leader's row gives its GitHub status
      // ("Direct repository check returned 404", "GitHub takedown documented", "Public repository"; default map).
      contenders: {
        row: "#projects article.project-row",
        name: { selector: "h3" },
        pct: { selector: "[data-pct]" }, // matches nothing: the rows carry no figure
        derive_leader: false, // only for the named leader's status
        status: { selector: ".tag" },
      },
      completion_scale: "stages",
    },
    notes:
      "Astro, static (repo Test3690/gta6-pc-status-tracker). 'Can you play GTA 6 on PC yet?' panel plus a 9-project board " +
      "(GitHub status / reported milestone / public release) with no percentages. The only number is a 5-step 'Community port " +
      "milestones' bar (Launch, Menu, In game, Mission, Verified build), currently at 'In game' and linked to Belobug, so % = step / 5. " +
      "The leader comes from that link's slug. Says GitHub checks 'run on demand'; every row says 'Checked December 2, 2026'. " +
      "Same pvuv.ai analytics as victorygtavi.com and belobug.com. The milestone bar's own leader (Belobug) is the first board row, " +
      "whose GitHub status says 'Direct repository check returned 404' (filter group 'Unavailable').",
  },
  {
    id: "gta6pc-radar-vercel-app",
    name: "PortPulse VI",
    url: "https://gta6pc-radar.vercel.app/",
    type: "dedicated",
    active: true,
    needs_render: false,
    team_color: "#fee440",
    // Live press-feed latencies and the "feeds live · 1m ago" badge change on every regeneration.
    ignore: ["section:has(h2:contains('Trusted Source Heartbeat'))"],
    extract: {
      port_status: {
        selector: "p:has(> strong:contains('Live Answer'))",
        regex: "on PC yet\\?\\s*(.+)",
        map: { "^yes": "yes", "^(no\\b|not\\b)": "no", "partly|barely|mostly|sort of": "unknown" },
      },
      // 6-stage matrix of projects ("World Render 4 /6"); the Rockstar baseline row is left out.
      contenders: {
        row: "table:has(th:contains('6-Stage')) tbody tr:not(:has(td:contains('Rockstar')))",
        name: { selector: "td:first-child > div:first-child", regex: "^(.+?)(?:\\s*\\(|\\s+Translation Layer|$)" },
        pct: { selector: "td:nth-child(2)", regex: "(\\d+)\\s*/\\s*(\\d+)", parse: "ratio" },
        // "DMCA / Status" column: "Active Fork", "DMCA'd by Take-Two", "Archived" (default map).
        status: { selector: "td:nth-child(4)" },
      },
      // The site's headline number: "Track A · Unofficial PC Port / Recompilation 44%".
      leader_completion_pct: { selector: "div:has(> span:contains('Track A')) > span + span", parse: "number" },
      claimed_last_updated_at: {
        selector: "p:has(> strong:contains('Live Answer')) > strong:first-child",
        regex: "\\(([^)]+)\\)",
        parse: "date",
      },
      citations: { container: "section:has(h2:contains('Latest GTA 6 PC Port'))", count: "a[href^='http']" },
    },
    notes:
      "Next.js on Vercel, prerendered with ISR (x-nextjs-prerender, stale-time 300s): everything needed is in the static HTML, so no " +
      "rendering. Tailwind classes only, hence the :has()/:contains() selectors keyed on visible headings. Headline 'Track A' bar " +
      "(44%, 'Stage 5 / 8') is used as the %; the project matrix uses a separate 6-stage ladder (VIctory 4/6, XCL 3/6, Leonida 4/6 " +
      "despite 'DMCA'd', Belobug 2/6), and a third 8-stage ladder further down. 'Live Answer (<today>)' is stamped with the render " +
      "date, so it always claims today; the matrix's 'Verified' column says 2026-11-29 for every row. '8 / 8 feeds live · 1m ago' is " +
      "frozen into the cached page. Sells a $1 'Auto Push Pass' via Gumroad for alerts and ad-free browsing; has a sponsored slot. " +
      "News list is pulled from press RSS feeds (mostly non-PC GTA 6 news). Matrix 'DMCA / Status' column read per row (VIctory: " +
      "'Active Fork'). No refresh cadence is advertised.",
  },
  {
    id: "victorygtavi-com",
    name: "VIctory GTA VI",
    url: "https://victorygtavi.com/progress",
    type: "editorial",
    active: true,
    needs_render: false,
    team_color: "#9b5de5",
    ignore: [".engagement-section", "[aria-label='Sponsored']"],
    extract: {
      port_status: {
        selector: ".facts-grid .fact-box:has(dt:contains('Playable on PC')) dd",
        map: { "^no\\b": "no", "^yes\\b": "yes", "partly|sort of": "unknown" },
      },
      port_leader: { selector: ".lead-verdict", regex: "led by (?:[\\w.-]+/)?([\\w.-]+)" },
      // The project table (no percentages) is read so the named leader's row gives its "Current Status". The official
      // Rockstar row has no <code> name and the "Malware" row is the fake-download warning; both are skipped.
      contenders: {
        row: "table tbody tr:has(td:first-child code):not(:has(td:nth-child(2):contains('Malware')))",
        name: { selector: "td:first-child code", regex: "([^/]+)$" },
        pct: { selector: "[data-pct]" }, // matches nothing: the rows carry no figure
        derive_leader: false, // only for the named leader's status
        status: { selector: "td:nth-child(2)", fallback: "active" },
      },
      completion_scale: "none",
      claimed_last_updated_at: { selector: ".status-kicker", regex: "Updated (\\d{4}-\\d{2}-\\d{2})", parse: "date" },
    },
    notes:
      "Static HTML; a fan/SEO site named after the VIctory project (not affiliated). /progress is the ecosystem page: 'Playable on PC " +
      "Today? No — Experimental 1–7 FPS Only', a fact grid and a project table with no percentages (it has a whole section on why " +
      "'70% complete' trackers mislead, naming PortWatch VI). The lead paragraph says the ecosystem is 'led by Marvisak/VIctory', " +
      "while the table on the same page says that repo was 'Disabled via Dec 1 DMCA'. Top strip claims 'Mesh Shaders: 8,765 / 8,765'. " +
      "No outbound source links in the content. Same comment/like widget (data-gf-*) and pvuv.ai analytics as belobug.com. " +
      "Reclassified editorial (SEO/guide site: Discord scam checker, settings guides, DMCA report pages). completion_scale 'none': " +
      "the table deliberately has no %. Its named leader's own row reads 'Disabled via Dec 1 DMCA'.",
  },
  {
    id: "belobug-com",
    name: "Belobug.GTA",
    url: "https://belobug.com/gta-6-pc-port",
    type: "editorial",
    active: true,
    needs_render: false,
    team_color: "#ef476f",
    ignore: [".comment-section", "#gta-ai-float-bar", "#gta-float-badge", ".newsletter-form"],
    extract: {
      port_status: {
        selector: ".faq-item:has(h3:contains('boots or runs')) p",
        map: {
          "no project offers a (fluid|playable)|not playable": "no",
          "fully playable|playable (at|on) (30|60)": "yes",
        },
      },
      port_leader: { selector: ".faq-item:has(h3:contains('most stable')) p", regex: "^([\\w.-]+) currently holds" },
      // The status matrix (no percentages) is read so the FAQ-named leader's row gives its "Repository Status" badge:
      // "Offline (DMCA)", "Public Community Fork", "Closed / Unreleased", "Private Research Sandbox".
      contenders: {
        row: ".table-wrapper tbody tr",
        name: { selector: "td:first-child strong", regex: "^(.*?)(?:\\s*\\(.*\\))?$" },
        pct: { selector: "[data-pct]" }, // matches nothing: the rows carry no figure
        derive_leader: false, // only for the named leader's status
        status: {
          selector: "td:nth-child(2) .badge",
          map: { "dmca|takedown": "dmca", "offline|removed|private|closed|unreleased": "removed", "public|active": "active" },
        },
      },
      completion_scale: "none",
      // "Last Checked" column; the first row is the most recent.
      claimed_last_updated_at: { selector: ".table-wrapper tbody tr:first-child td:last-child", parse: "date" },
      citations: { container: ".table-wrapper", count: "a[href]" },
    },
    notes:
      "Static HTML on a domain named after the Belobug fork (unaffiliated). 'All Ports' status matrix of 5 projects (repository " +
      "status, boot & render milestone, FPS range, last checked 2026-11-25..28) with no percentages; the % is left out. Leader is " +
      "taken from its own FAQ, which (unsurprisingly) names Belobug. Source Evidence links are internal (/sources, /updates). " +
      "Contradicts victorygtavi.com on dates and causes (says VIctory and Belobug were DMCA'd on 27 Nov; victorygtavi says Belobug " +
      "was a GitHub ToS removal and VIctory went on 1 Dec) and lists 'Leonida / XCL' as one project. Floating 'GTA 6 AI Video " +
      "Generator' sponsored bar, AdSense, Clarity, and a 'Track All Ports' email signup. Same data-gf-* comment widget as victorygtavi.com. " +
      "Reclassified editorial (SEO content site). completion_scale 'none': the matrix has no %. The leader its FAQ names, Belobug, is " +
      "badged 'Offline (DMCA)' in its own matrix.",
  },
  {
    id: "qaq271911-port-watch",
    name: "GTA6 Port Watch",
    url: "https://qaq271911.github.io/port-watch/",
    type: "github",
    active: true,
    needs_render: false,
    team_color: "#06d6a0",
    github: { owner: "QAQ271911", repo: "port-watch" },
    // The "Cyberleek released the game" clock ticks and #ago is filled by JS.
    ignore: ["#ago", "#clock .ck-num"],
    extract: {
      port_status: {
        selector: ".verdict .en",
        map: { "barely|partly|mostly|sort of": "unknown", "^(no|not yet)\\b": "no", "^yes": "yes" },
      },
      // "70% site-wide ≈20fps": a hand-weighted site-wide estimate, not a per-project score; no leader is named.
      leader_completion_pct: { selector: ".score-inline > b", parse: "number" },
      claimed_last_updated_at: { selector: ".live time", attr: "datetime", parse: "date" },
      day_counter: { selector: "#clock .ck-num", regex: "(\\d+)\\s*d" },
      claimed_start_date: { selector: "#clock time.ck-when", attr: "datetime" },
      citations: { container: ".panel:has(#moves)", count: "a[href^='http']" },
      // Only stated in the meta description: "... Refreshed every 2 hours."
      claimed_refresh_minutes: { selector: "meta[name='description']", attr: "content", regex: "Refreshed (every [^.]+)" },
    },
    notes:
      "Static GitHub Pages, bilingual (Chinese/English spans side by side). 'Can GTA6 run on PC yet? Yes — barely', a 70% " +
      "'site-wide ≈20fps' estimate, live/stale/Gone-DMCA'd counters, a 'Recent changes' feed of GitHub releases/commits, and an " +
      "index of 105 repos sorted by stars ('not a ranking'), so no per-project %. Meta description promises 'Refreshed every 2 " +
      "hours' (the triage saw a 6h claim); the data stamp read 2026-12-02T17:21:11Z when fetched at 00:02 UTC on 3 Dec, about " +
      "6.7 hours old. Day counter counts up from the 19 Nov leak ('Cyberleek released the game'). Has a 'Vice City FM' music button.",
  },
  {
    id: "kolrnch-gta6-pc-race-ru",
    name: "GTA VI PC Race (RU)",
    url: "https://kolrnch.github.io/gta6-pc-race-ru/",
    type: "mirror",
    active: true,
    needs_render: false,
    team_color: "#118ab2",
    github: { owner: "KOLRNCH", repo: "gta6-pc-race-ru" },
    extract: {
      port_status: {
        selector: ".hero__fact",
        regex: "играбельно:\\s*(да|нет)",
        map: { "^да$": "yes", "^нет$": "no" },
      },
      contenders: {
        row: "ol.board > li.board__row",
        // h3, not the seed's a.name: rows for private builds have no repo link, so a.name drops 13 of 55 rows.
        name: { selector: ".board__who > h3" },
        pct: { selector: ".meter[aria-label]", attr: "aria-label", regex: "Этап\\s*(\\d+)\\s*из\\s*(\\d+)", parse: "ratio" },
        limit: 60,
      },
      // "Этап 7 из 7" is a level ladder; inferScale only knows the English "of".
      completion_scale: "levels",
      // "...синхронизируется с оригиналом каждые 30 минут" (parseMinutes doesn't read Russian units, hence the regex).
      claimed_refresh_minutes: { selector: ".hero__how", regex: "каждые\\s+(\\d+)\\s*минут", parse: "number" },
      claimed_last_updated_at: { selector: "#checked", attr: "datetime", parse: "date" },
      citations: { container: "#standings", count: "a[href^='http']" },
    },
    notes:
      "Russian machine-translated mirror of the seed vuyp-race (vuyp/gta6-pc-race), same markup, so the seed's extractor with the " +
      "Russian strings ('Играбельно: да', 'Этап N из 7'). Calls itself a 'живой трекер' (live tracker) that 'syncs with the original " +
      "every 30 minutes', but the original stopped on 28 Nov and the mirror did not carry over the 'No longer updated' banner: " +
      "#checked still says 2026-11-28T00:17Z. Board has 55 rows (51 open projects + 4 private builds); Vice-Tay leads at stage 7/7. " +
      "Reclassified mirror (was github). Rows carry no status badge.",
  },
];
