export type ErrorClass = "dns" | "tls" | "timeout" | "http" | "parked" | "robots";

export interface FetchResult {
  ok: boolean; // 2xx final response (parked is decided later)
  http_status: number | null;
  final_url: string;
  response_ms: number;
  error_class: ErrorClass | null;
  tls_ok: boolean | null;
  body: string | null;
  headers: Record<string, string>;
}

export const FETCH_TIMEOUT_MS = 15_000;

/** Cloudflare's 52x/530 codes describe origin failures our fetch went through. */
export function classifyStatus(status: number, body: string): ErrorClass | null {
  if (status >= 200 && status < 300) return null;
  if (status === 530 && /\b1016\b|origin dns/i.test(body)) return "dns";
  if (status === 525 || status === 526) return "tls";
  if (status === 522 || status === 524) return "timeout";
  return "http";
}

export function classifyError(e: unknown): ErrorClass {
  const err = e as { name?: string; message?: string };
  const msg = `${err?.name ?? ""} ${err?.message ?? String(e)}`.toLowerCase();
  if (/timeout|timed out|aborted/.test(msg)) return "timeout";
  if (/dns|getaddrinfo|enotfound|name not resolved|could not resolve|no such host/.test(msg)) return "dns";
  if (/tls|ssl|certificate|cert_|handshake/.test(msg)) return "tls";
  return "http";
}

export async function fetchCheck(url: string, userAgent: string, fetcher: typeof fetch = fetch): Promise<FetchResult> {
  const start = Date.now();
  try {
    const res = await fetcher(url, {
      redirect: "follow",
      headers: { "user-agent": userAgent, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const body = await res.text();
    const response_ms = Date.now() - start;
    const error_class = classifyStatus(res.status, body);
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => (headers[k] = v));
    return {
      ok: error_class === null,
      http_status: res.status,
      final_url: res.url || url,
      response_ms,
      error_class,
      tls_ok: error_class === "tls" ? false : url.startsWith("https:") ? true : null,
      body,
      headers,
    };
  } catch (e) {
    const error_class = classifyError(e);
    return {
      ok: false,
      http_status: null,
      final_url: url,
      response_ms: Date.now() - start,
      error_class,
      tls_ok: error_class === "tls" ? false : null,
      body: null,
      headers: {},
    };
  }
}

/** Best guess at who serves the site, from response headers. */
export function inferHost(headers: Record<string, string>): string {
  const h = (k: string) => headers[k.toLowerCase()];
  const server = (h("server") ?? "").toLowerCase();
  if (h("x-github-request-id") || server.includes("github")) return "GitHub Pages";
  if (h("x-vercel-id") || server.includes("vercel")) return "Vercel";
  if (h("x-nf-request-id") || server.includes("netlify")) return "Netlify";
  if (h("x-amz-cf-id")) return "AWS CloudFront";
  if (server.includes("amazons3")) return "AWS S3";
  if (h("fly-request-id")) return "Fly.io";
  if (h("x-render-origin-server") || server.includes("render")) return "Render";
  if (h("x-firebase-hosting") || server.includes("firebase") || h("x-goog-generation")) return "Google";
  if (h("x-served-by")?.includes("cache-") || h("x-fastly-request-id")) return "Fastly";
  if (h("cf-ray") || server.includes("cloudflare")) return "Cloudflare";
  if (server.includes("litespeed")) return "LiteSpeed (shared hosting)";
  if (server.includes("nginx")) return "nginx (somewhere)";
  if (server.includes("apache")) return "Apache (somewhere)";
  return "Unknown";
}
