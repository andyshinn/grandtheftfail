// Club facts: founding date, registrar, TLD, certificate issuer, GitHub stats.

export interface DomainFacts {
  domain_created_at: string | null;
  registrar: string | null;
}

/** Last two labels. Good enough for this roster (.net, .xyz, .blog, .online, github.io). */
export function registrableDomain(url: string): string {
  const host = new URL(url).hostname.replace(/^www\./, "");
  return host.split(".").slice(-2).join(".");
}

export function tldOf(url: string): string {
  const host = new URL(url).hostname;
  return "." + host.split(".").pop();
}

export function isGithubPages(url: string): boolean {
  return new URL(url).hostname.endsWith(".github.io");
}

interface RdapEntity {
  roles?: string[];
  vcardArray?: [string, [string, unknown, string, string][]];
  publicIds?: { type: string; identifier: string }[];
}

export function parseRdap(json: { events?: { eventAction: string; eventDate: string }[]; entities?: RdapEntity[] }): DomainFacts {
  const reg = json.events?.find((e) => e.eventAction === "registration")?.eventDate ?? null;
  const registrarEntity = json.entities?.find((e) => e.roles?.includes("registrar"));
  const fn = registrarEntity?.vcardArray?.[1]?.find((p) => p[0] === "fn")?.[3] ?? null;
  return { domain_created_at: reg ? new Date(reg).toISOString() : null, registrar: fn };
}

export async function rdapLookup(url: string, userAgent: string): Promise<DomainFacts> {
  const domain = registrableDomain(url);
  try {
    const res = await fetch(`https://rdap.org/domain/${domain}`, {
      headers: { accept: "application/rdap+json, application/json", "user-agent": userAgent },
      redirect: "follow",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { domain_created_at: null, registrar: null };
    return parseRdap(await res.json());
  } catch {
    return { domain_created_at: null, registrar: null };
  }
}

/** "C=US, O=Let's Encrypt, CN=R11" -> "Let's Encrypt". */
export function issuerOrg(issuerName: string): string {
  const o = issuerName.match(/(?:^|,\s*)O=("?)([^,"]+)\1/);
  if (o) return o[2].trim();
  const cn = issuerName.match(/CN=([^,]+)/);
  return (cn?.[1] ?? issuerName).trim();
}

/** Newest certificate on crt.sh. Best effort: crt.sh is often slow, so null on any trouble. */
export async function certIssuer(url: string, userAgent: string): Promise<string | null> {
  const host = new URL(url).hostname;
  try {
    const res = await fetch(`https://crt.sh/?q=${encodeURIComponent(host)}&output=json&exclude=expired`, {
      headers: { "user-agent": userAgent },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { issuer_name: string; not_before: string }[];
    if (!rows.length) return null;
    const newest = rows.reduce((a, b) => (b.not_before > a.not_before ? b : a));
    return issuerOrg(newest.issuer_name);
  } catch {
    return null;
  }
}

export interface GithubStats {
  stars: number;
  forks: number;
  pushed_at: string;
  created_at: string;
  commits_30d: number;
}

export async function githubStats(owner: string, repo: string, userAgent: string, now: Date): Promise<GithubStats | null> {
  const headers = { "user-agent": userAgent, accept: "application/vnd.github+json" };
  try {
    const r = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) return null;
    const info = (await r.json()) as { stargazers_count: number; forks_count: number; pushed_at: string; created_at: string };
    const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
    let commits = 0;
    for (let page = 1; page <= 3; page++) {
      const c = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits?since=${since}&per_page=100&page=${page}`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      });
      if (!c.ok) break;
      const list = (await c.json()) as unknown[];
      commits += list.length;
      if (list.length < 100) break;
    }
    return {
      stars: info.stargazers_count,
      forks: info.forks_count,
      pushed_at: info.pushed_at,
      created_at: info.created_at,
      commits_30d: commits,
    };
  } catch {
    return null;
  }
}
