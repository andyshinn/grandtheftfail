import { parse, type HTMLElement } from "node-html-parser";

export type Doc = HTMLElement;

const STRIP = "script, style, noscript, template, svg, iframe";

/** Parse HTML once; callers share the tree. */
export function parseHtml(html: string): Doc {
  return parse(html, {
    lowerCaseTagName: false,
    comment: false,
    blockTextElements: { script: true, noscript: true, style: true, pre: true },
  });
}

/** Text with block boundaries kept as whitespace. */
export function textOf(el: HTMLElement): string {
  return decodeEntities(el.structuredText ?? el.textContent ?? "")
    .replace(/ /g, " ")
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function decodeEntities(s: string): string {
  // structuredText already decodes most entities; catch the stragglers.
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"');
}

/**
 * The visible text used for the content hash:
 * scripts/styles removed, per-site `ignore` selectors removed, whitespace collapsed,
 * relative times ("3h ago") collapsed, and every digit run masked as "#".
 * Masking means live clocks and auto-incrementing counters don't count as changes.
 */
export function normalizedVisibleText(html: string, ignore: string[] = []): string {
  const doc = parseHtml(html);
  return normalizedTextOf(doc, ignore);
}

export function normalizedTextOf(doc: Doc, ignore: string[] = []): string {
  const clone = parseHtml(doc.toString());
  for (const el of clone.querySelectorAll(STRIP)) el.remove();
  for (const sel of ignore) {
    try {
      for (const el of clone.querySelectorAll(sel)) el.remove();
    } catch {
      // Bad selector in config: ignore it rather than failing the check.
    }
  }
  const body = clone.querySelector("body") ?? clone;
  return maskText(textOf(body));
}

export function maskText(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(
      /\b(\d+|an?|one)\s*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?|mo|months?|y|yrs?|years?)\s+ago\b/gi,
      "# ago",
    )
    .replace(/\b(just now|moments ago|yesterday|today)\b/gi, "# ago")
    .replace(/\d+/g, "#")
    .trim();
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Outbound links (absolute http/https, resolved against the page URL). */
export function linksOf(doc: Doc, baseUrl: string): { href: string; rel: string; text: string }[] {
  const out: { href: string; rel: string; text: string }[] = [];
  for (const a of doc.querySelectorAll("a[href]")) {
    const raw = a.getAttribute("href") ?? "";
    try {
      const u = new URL(raw, baseUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") continue;
      out.push({ href: u.toString(), rel: (a.getAttribute("rel") ?? "").toLowerCase(), text: a.text.trim() });
    } catch {
      // unparsable href
    }
  }
  return out;
}

export function safeQueryAll(root: HTMLElement, selector: string): HTMLElement[] {
  try {
    return root.querySelectorAll(selector);
  } catch {
    return [];
  }
}

export function safeQuery(root: HTMLElement, selector: string): HTMLElement | null {
  try {
    return root.querySelector(selector);
  } catch {
    return null;
  }
}
