import type { Env } from "../env.ts";
import { userAgent } from "../env.ts";
import type { WatcherConfig } from "../types/config.ts";
import { browserRenderer, type RenderResult, type Renderer } from "../check/render.ts";
import { fetchCheck, inferHost } from "../check/fetchCheck.ts";
import { fetchRobotsAllowed, storeRobots } from "../check/robots.ts";
import { parseHtml } from "../lib/html.ts";
import { detectFrameworks, monetization, pageWeight } from "./profile.ts";
import { fingerprint } from "./fingerprint.ts";
import { certIssuer, githubStats, isGithubPages, rdapLookup, tldOf, type GithubStats } from "./domain.ts";

export interface ProfileDeps {
  renderer?: Renderer | null;
  now?: () => Date;
  lookups?: {
    rdap?: typeof rdapLookup;
    cert?: typeof certIssuer;
    github?: typeof githubStats;
    robots?: typeof fetchRobotsAllowed;
  };
}

/** The daily profile for one watcher: weight, frameworks, money, fingerprint, club facts, robots. */
export async function runProfile(env: Env, w: WatcherConfig, date: string, deps: ProfileDeps = {}): Promise<void> {
  const now = deps.now?.() ?? new Date();
  const ua = userAgent(env);
  const lk = deps.lookups ?? {};

  const robotsAllowed = await (lk.robots ?? fetchRobotsAllowed)(w.url, ua);
  await storeRobots(env.KV, w.id, robotsAllowed);

  let html: string | null = null;
  let headers: Record<string, string> = {};
  let rendered: RenderResult | null = null;
  if (robotsAllowed) {
    const renderer = deps.renderer === undefined ? (env.BROWSER ? browserRenderer(env.BROWSER) : null) : deps.renderer;
    if (renderer) {
      try {
        rendered = await renderer.render(w.url, ua);
        html = rendered.html;
        headers = rendered.headers;
      } catch (e) {
        console.warn(`profile render failed for ${w.id}: ${(e as Error).message}`);
      }
    }
    if (!html) {
      const res = await fetchCheck(w.url, ua);
      html = res.ok ? res.body : null;
      headers = res.headers;
    }
  }

  const doc = html ? parseHtml(html) : null;
  const requestUrls = rendered?.requests.map((r) => r.url) ?? [];
  const weight = pageWeight(rendered?.requests ?? null);
  const frameworks = doc && html ? detectFrameworks(html, doc, requestUrls) : null;
  const money = doc ? monetization(doc, w.url, requestUrls) : null;
  const fp = doc ? fingerprint(doc, rendered?.computed) : null;

  let gh: GithubStats | null = null;
  if (w.github) gh = await (lk.github ?? githubStats)(w.github.owner, w.github.repo, ua, now);
  const domain = isGithubPages(w.url)
    ? { domain_created_at: gh?.created_at ?? null, registrar: "GitHub (Microsoft)" }
    : await (lk.rdap ?? rdapLookup)(w.url, ua);
  const cert = await (lk.cert ?? certIssuer)(w.url, ua);

  await env.DB.prepare(
    `INSERT OR REPLACE INTO daily_profile (watcher_id, date, page_weight_bytes, request_count, js_bytes, frameworks_json,
      ad_networks_json, ads_count, donation_links, affiliate_links, fingerprint_json, template_family, domain_created_at,
      registrar, tld, host, cert_issuer, github_json, robots_allowed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      w.id,
      date,
      weight.page_weight_bytes,
      weight.request_count,
      weight.js_bytes,
      frameworks ? JSON.stringify(frameworks) : null,
      money ? JSON.stringify(money.ad_networks) : null,
      money?.ads_count ?? null,
      money?.donation_links ?? null,
      money?.affiliate_links ?? null,
      fp ? JSON.stringify(fp) : null,
      domain.domain_created_at,
      domain.registrar,
      tldOf(w.url),
      Object.keys(headers).length ? inferHost(headers) : null,
      cert,
      gh ? JSON.stringify(gh) : null,
      robotsAllowed ? 1 : 0,
    )
    .run();
}
