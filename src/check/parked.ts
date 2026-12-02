import { PARKING_HOSTS, PARKING_TEXT } from "../../config/lists.ts";

const TEXT_RES = PARKING_TEXT.map((p) => new RegExp(p, "i"));

/** Parked if we were redirected to a parking host, or a short page reads like a parking page. */
export function isParked(originalUrl: string, finalUrl: string, visibleText: string): boolean {
  try {
    const orig = new URL(originalUrl).hostname.replace(/^www\./, "");
    const fin = new URL(finalUrl).hostname.replace(/^www\./, "");
    if (fin !== orig && PARKING_HOSTS.some((h) => fin === h || fin.endsWith("." + h))) return true;
  } catch {
    // ignore bad URLs
  }
  // Real watcher pages are long and chatty; parking pages are short and say "for sale".
  if (visibleText.length > 6000) return false;
  return TEXT_RES.some((re) => re.test(visibleText));
}
