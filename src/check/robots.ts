// Minimal robots.txt evaluation (RFC 9309): pick the most specific user-agent group,
// then the longest matching rule; Allow wins ties.

interface Group {
  agents: string[];
  rules: { allow: boolean; path: string }[];
}

export function parseRobots(text: string): Group[] {
  // An HTML page served at /robots.txt (SPA fallback, 404 page) has no rules.
  if (/^\s*<(!doctype|html)/i.test(text)) return [];
  const groups: Group[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const value = line.slice(i + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((key === "allow" || key === "disallow") && current) {
      lastWasAgent = false;
      if (key === "disallow" && value === "") continue; // "Disallow:" allows everything
      current.rules.push({ allow: key === "allow", path: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

function ruleMatches(rulePath: string, path: string): boolean {
  const anchored = rulePath.endsWith("$");
  const body = anchored ? rulePath.slice(0, -1) : rulePath;
  const re = new RegExp("^" + body.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + (anchored ? "$" : ""));
  return re.test(path);
}

/** Is `url` allowed for a crawler whose product token is `agentToken` (e.g. "PortWatchWatcher")? */
export function isAllowed(robotsTxt: string, agentToken: string, url: string): boolean {
  const groups = parseRobots(robotsTxt);
  if (!groups.length) return true;
  const token = agentToken.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  if (!chosen.length) return true;
  const rules = chosen.flatMap((g) => g.rules);
  const u = new URL(url);
  const path = u.pathname + u.search;
  let best: { allow: boolean; len: number } | null = null;
  for (const r of rules) {
    if (!ruleMatches(r.path, path)) continue;
    const len = r.path.length;
    if (!best || len > best.len || (len === best.len && r.allow)) best = { allow: r.allow, len };
  }
  return best ? best.allow : true;
}

/** "PortWatchWatcher/0.1 (+https://...)" -> "PortWatchWatcher". */
export function productToken(userAgent: string): string {
  return userAgent.split("/")[0].trim();
}

export async function fetchRobotsAllowed(url: string, userAgent: string): Promise<boolean> {
  const robotsUrl = new URL("/robots.txt", url).toString();
  try {
    const res = await fetch(robotsUrl, {
      headers: { "user-agent": userAgent },
      signal: AbortSignal.timeout(10_000),
      redirect: "follow",
    });
    // 4xx: no robots.txt, everything allowed. 5xx: treat as allowed too; we only stop on an explicit Disallow.
    if (!res.ok) return true;
    return isAllowed(await res.text(), productToken(userAgent), url);
  } catch {
    return true;
  }
}

const ROBOTS_TTL_S = 26 * 3600;

/** Cached in KV for a day; the daily profile refreshes it. */
export async function robotsAllowedCached(kv: KVNamespace, watcherId: string, url: string, userAgent: string): Promise<boolean> {
  const key = `robots:${watcherId}`;
  const cached = await kv.get(key);
  if (cached === "1") return true;
  if (cached === "0") return false;
  const allowed = await fetchRobotsAllowed(url, userAgent);
  await kv.put(key, allowed ? "1" : "0", { expirationTtl: ROBOTS_TTL_S });
  return allowed;
}

export async function storeRobots(kv: KVNamespace, watcherId: string, allowed: boolean): Promise<void> {
  await kv.put(`robots:${watcherId}`, allowed ? "1" : "0", { expirationTtl: ROBOTS_TTL_S });
}
