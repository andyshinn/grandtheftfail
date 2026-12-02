import puppeteer from "@cloudflare/puppeteer";

export interface RenderedRequest {
  url: string;
  type: string; // Document, Script, Stylesheet, Image, XHR, Fetch, Font, ...
  bytes: number; // transferred (encoded) bytes
}

export interface RenderResult {
  html: string;
  final_url: string;
  status: number | null;
  headers: Record<string, string>;
  requests: RenderedRequest[];
  /** Fonts and colors as the browser actually computed them (for the template fingerprint). */
  computed: { fonts: string[]; colors: string[] };
}

/** Anything that can render a page. Production uses Browser Rendering; tests pass a fake. */
export interface Renderer {
  render(url: string, userAgent: string): Promise<RenderResult>;
}

export const RENDER_CAP_MS = 15_000;

const COMPUTED_STYLE_SCRIPT = `(() => {
  const fonts = new Map(), colors = new Map();
  const els = Array.from(document.querySelectorAll("body, body *")).slice(0, 1500);
  for (const el of els) {
    const cs = getComputedStyle(el);
    const f = cs.fontFamily.split(",")[0].replace(/["']/g, "").trim().toLowerCase();
    if (f) fonts.set(f, (fonts.get(f) || 0) + 1);
    for (const c of [cs.color, cs.backgroundColor]) {
      if (c && c !== "rgba(0, 0, 0, 0)") colors.set(c, (colors.get(c) || 0) + 1);
    }
  }
  const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
  return { fonts: top(fonts, 6), colors: top(colors, 8) };
})()`;

/** Browser Rendering via @cloudflare/puppeteer. One short-lived browser per render. */
export function browserRenderer(binding: Fetcher): Renderer {
  return {
    async render(url, userAgent) {
      const browser = await puppeteer.launch(binding as never);
      try {
        const page = await browser.newPage();
        await page.setUserAgent(userAgent);
        const cdp = await page.createCDPSession();
        await cdp.send("Network.enable");
        const meta = new Map<string, { url: string; type: string }>();
        const requests: RenderedRequest[] = [];
        cdp.on("Network.responseReceived", (e: { requestId: string; type: string; response: { url: string } }) => {
          meta.set(e.requestId, { url: e.response.url, type: e.type });
        });
        cdp.on("Network.loadingFinished", (e: { requestId: string; encodedDataLength: number }) => {
          const m = meta.get(e.requestId);
          if (m) requests.push({ url: m.url, type: m.type, bytes: e.encodedDataLength });
        });

        let status: number | null = null;
        let headers: Record<string, string> = {};
        try {
          const res = await page.goto(url, { waitUntil: "networkidle0", timeout: RENDER_CAP_MS });
          status = res?.status() ?? null;
          headers = res?.headers() ?? {};
        } catch {
          // Hit the 15 s cap: keep whatever loaded.
        }
        const html = await page.content();
        // Passed as a string: this runs in the page, not in the Worker.
        const computed = (await page.evaluate(COMPUTED_STYLE_SCRIPT)) as RenderResult["computed"];
        return { html, final_url: page.url(), status, headers, requests, computed };
      } finally {
        await browser.close();
      }
    },
  };
}
