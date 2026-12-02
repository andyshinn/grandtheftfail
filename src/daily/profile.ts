import { AD_NETWORKS, AFFILIATE_PATTERNS, DONATION_PATTERNS, FRAMEWORK_MARKERS } from "../../config/lists.ts";
import type { RenderedRequest } from "../check/render.ts";
import { linksOf, type Doc } from "../lib/html.ts";

export interface WeightProfile {
  page_weight_bytes: number | null;
  request_count: number | null;
  js_bytes: number | null;
}

/** One page load is one NO, so MB per NO is simply page_weight_bytes / 1e6. */
export function pageWeight(requests: RenderedRequest[] | null): WeightProfile {
  if (!requests) return { page_weight_bytes: null, request_count: null, js_bytes: null };
  let total = 0;
  let js = 0;
  for (const r of requests) {
    total += r.bytes;
    if (r.type === "Script" || /\.m?js(\?|$)/.test(r.url)) js += r.bytes;
  }
  return { page_weight_bytes: total, request_count: requests.length, js_bytes: js };
}

/** Frameworks from markers in the HTML (script URLs, attributes, inline globals) and <meta name="generator">. */
export function detectFrameworks(rawHtml: string, doc: Doc, requestUrls: string[] = []): string[] {
  const found = new Set<string>();
  const haystack = rawHtml + "\n" + requestUrls.join("\n");
  for (const [name, markers] of Object.entries(FRAMEWORK_MARKERS)) {
    if (markers.some((m) => haystack.includes(m))) found.add(name);
  }
  const gen = doc.querySelector("meta[name='generator']")?.getAttribute("content");
  if (gen) found.add(gen.split(/\s+\d/)[0].trim());
  if (found.has("Next.js") || found.has("Nuxt")) found.delete("React");
  return [...found].sort();
}

export interface Monetization {
  ad_networks: string[];
  ads_count: number;
  donation_links: number;
  affiliate_links: number;
}

const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

const matchesHost = (host: string, domains: string[]) => domains.some((d) => host === d || host.endsWith("." + d));

export function monetization(doc: Doc, baseUrl: string, requestUrls: string[] = []): Monetization {
  const links = linksOf(doc, baseUrl);
  const hosts = new Set([...requestUrls.map(hostOf), ...links.map((l) => hostOf(l.href))]);
  const ad_networks = Object.entries(AD_NETWORKS)
    .filter(([, domains]) => [...hosts].some((h) => matchesHost(h, domains)))
    .map(([name]) => name)
    .sort();
  const donation = DONATION_PATTERNS.map((p) => new RegExp(p, "i"));
  const affiliate = AFFILIATE_PATTERNS.map((p) => new RegExp(p, "i"));
  const donations = new Set<string>();
  const affiliates = new Set<string>();
  const adDomains = Object.values(AD_NETWORKS).flat();
  for (const l of links) {
    if (matchesHost(hostOf(l.href), adDomains)) continue; // already counted as an ad network
    if (donation.some((re) => re.test(l.href))) donations.add(l.href);
    else if (l.rel.includes("sponsored") || affiliate.some((re) => re.test(l.href))) affiliates.add(l.href);
  }
  return { ad_networks, ads_count: ad_networks.length, donation_links: donations.size, affiliate_links: affiliates.size };
}
