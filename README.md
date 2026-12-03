# Grand Theft Fail

A satirical league table of the GTA 6 "PC port watch" sites, at [grandtheft.fail](https://grandtheft.fail).
We don't watch the port. We watch the watchers: uptime, real freshness, NO streaks, MB per NO,
missed predictions and copied templates, all scored like a deadpan sports league.

Everything runs on Cloudflare: one Worker (`fetch`, `scheduled`, `queue`), D1, KV, Queues,
Browser Rendering, and Workers AI as an opt-in fallback extractor.

## How it works

| Cron | What |
| --- | --- |
| `7 * * * *` | Enqueue one check per active watcher (staggered over ~25 min). The consumer fetches the page (and renders it if `needs_render`), hashes the normalized visible text, runs the extractor and writes `checks` + `extractions`. |
| `37 * * * *` | Build `standings.json` from D1 into KV (`standings:v1`). |
| `23 4 * * *` | Roll up yesterday (form, streaks, points, rank, daily events), apply 90-day retention, enqueue the daily profiles (page weight, frameworks, monetization, fingerprint, RDAP, crt.sh, GitHub, robots.txt). |

`GET /api/standings.json` serves the KV payload (5 min cache). Everything else is the SPA from Workers Static Assets.

- **Roster:** `config/watchers.ts` is the source of truth: the five seed sites plus the batches in `config/roster/tier-*.ts` (recon notes for each site live in its `notes`). Set `active: false` to remove a site; it drops out at the next build and is never fetched again. Tier B (content-site tracker pages) and two sites that point visitors at leaked builds are present but inactive, pending review.
- **Scoring:** `config/scoring.ts`. **Leader aliases:** `config/leaders.ts`. **Parking/ad/affiliate lists:** `config/lists.ts`.
- **Public contract:** `src/types/standings.ts`, shared with `web/`.
- **Page:** `web/` is plain TypeScript + DOM built with Vite, from the Claude Design handoff. `web/src/view.ts` is markup, `web/src/copy.ts` every label and tooltip, `web/src/main.ts` loading, sorting, popovers (anchored on desktop, bottom sheets under 760px) and theme. Set `VITE_STANDINGS_URL` at build time to load the payload from elsewhere; `?mock` forces the placeholder file.
- **Storage:** metrics and hashes only. No page HTML or screenshots are kept.
- **Politeness:** one plain fetch per watcher per hour, identified as `PortWatchWatcher/0.1 (+https://grandtheft.fail/#about)`. A `Disallow` in robots.txt stops all fetches (the team shows as `opted_out`).

## Develop

```bash
npm install
npm test             # vitest in the Workers runtime, against trimmed fixtures of every watcher
npm run typecheck
npm run build        # builds the SPA into web/dist
npm run dev:web      # SPA only, falls back to web/public/standings.mock.json
npm run dev          # wrangler dev --local (AI binding disabled locally)
npm run mock         # regenerate web/public/standings.mock.json
```

With `npm run dev` running, trigger the crons with
`curl "http://localhost:8787/cdn-cgi/handler/scheduled?cron=7+*+*+*+*"` (then `37+*+*+*+*`).
Append `?mock` to the page URL to force the mock payload.

### Adding a watcher

1. Save the page and trim it: `node scripts/trim-fixture.mjs page.html test/fixtures/<id>.html`.
2. Add an entry to `config/watchers.ts` (or a `config/roster/` batch) with an `extract` block (selectors, `attr`, `regex`, `map`, `parse`, `fallback`).
   Besides status, leader and %, a site can declare `completion_scale` (`"none"` if it names projects but publishes no figure; otherwise inferred
   from the wording), `leader_status` or `contenders.status` (whether the site itself marks its leader DMCA'd or removed), and
   `claimed_refresh_minutes` (the cadence it advertises, parsed with `parse: "minutes"`). Use `type: "mirror"` for copies of another tracker
   and `"editorial"` for tracker pages on content sites.
3. Add assertions to `test/extract.test.ts`.

## Deploy

Requires Workers Paid (Browser Rendering, Queues). The D1 database, KV namespace and queue already exist; their IDs are in `wrangler.jsonc`.

**Automatic:** every push to `main` that passes CI applies D1 migrations and deploys (`.github/workflows/ci.yml`, job `deploy`). It needs a `CLOUDFLARE_API_TOKEN` repository secret with Workers Scripts, D1, Workers KV Storage and Queues edit permissions on the account, plus Workers Routes edit on the `grandtheft.fail` zone (for the custom domain). Without the secret the job is skipped.

**By hand:**

```bash
npx wrangler d1 migrations apply grandtheftfail --remote
npm run deploy
```

`AI_FALLBACK` is `"off"` by default; set it to `"auto"` to let a site switch to Workers AI after its selectors return nothing three checks in a row.
