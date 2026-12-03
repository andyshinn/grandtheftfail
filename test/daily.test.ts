import { beforeEach, describe, expect, it } from "vitest";
import { isAllowed, productToken } from "../src/check/robots.ts";
import { clusterFamilies, fingerprint, hamming, type Fingerprint } from "../src/daily/fingerprint.ts";
import { detectFrameworks, monetization, pageWeight } from "../src/daily/profile.ts";
import { issuerOrg, parseRdap, registrableDomain } from "../src/daily/domain.ts";
import { applyRetention, rollupDay } from "../src/daily/rollup.ts";
import { parseDate, parseRelative } from "../src/lib/time.ts";
import { parseHtml } from "../src/lib/html.ts";
import { inferHost } from "../src/check/fetchCheck.ts";
import { SEED_WATCHERS as WATCHERS } from "../config/watchers.ts";
import { env, resetDb } from "./helpers.ts";
import robotsGpt from "./fixtures/robots-gta6pcporttracker.txt?raw";
import pwb from "./fixtures/portwatchvi-blog.html?raw";
import pwxRendered from "./fixtures/portwatch-vi-xyz.rendered.html?raw";
import pwo from "./fixtures/portwatch-online.html?raw";
import vuyp from "./fixtures/vuyp-race.html?raw";

const UA = "PortWatchWatcher/0.1 (+https://grandtheft.fail/#about)";

describe("robots.txt", () => {
  it("allows the seed site's real robots.txt", () => {
    expect(isAllowed(robotsGpt, productToken(UA), "https://gta6pcporttracker.net/")).toBe(true);
    expect(isAllowed(robotsGpt, productToken(UA), "https://gta6pcporttracker.net/_preview/x")).toBe(false);
  });
  it("honours a group for our token over *", () => {
    const txt = "User-agent: *\nAllow: /\n\nUser-agent: PortWatchWatcher\nDisallow: /";
    expect(isAllowed(txt, "PortWatchWatcher", "https://x.example/")).toBe(false);
    expect(isAllowed(txt, "SomeoneElse", "https://x.example/")).toBe(true);
  });
  it("treats an HTML page at /robots.txt as no rules", () => {
    expect(isAllowed("<!doctype html><html>Not found</html>", "PortWatchWatcher", "https://x.example/")).toBe(true);
  });
  it("longest match wins, Allow wins ties", () => {
    const txt = "User-agent: *\nDisallow: /\nAllow: /$";
    expect(isAllowed(txt, "PortWatchWatcher", "https://x.example/")).toBe(true);
    expect(isAllowed(txt, "PortWatchWatcher", "https://x.example/page")).toBe(false);
  });
});

describe("profile", () => {
  it("page weight sums transferred bytes; JS counts scripts only", () => {
    expect(
      pageWeight([
        { url: "https://a/", type: "Document", bytes: 1000 },
        { url: "https://a/x.js", type: "Script", bytes: 500 },
        { url: "https://a/y.png", type: "Image", bytes: 250 },
      ]),
    ).toEqual({ page_weight_bytes: 1750, request_count: 3, js_bytes: 500 });
    expect(pageWeight(null).page_weight_bytes).toBeNull();
  });

  it("detects Next.js on the .blog site", () => {
    expect(detectFrameworks(pwb, parseHtml(pwb), ["https://portwatchvi.blog/_next/static/chunks/main.js"])).toContain("Next.js");
  });

  it("finds the sponsor on portwatch-vi.xyz and the ad link on the .blog", () => {
    const pwx = monetization(parseHtml(pwxRendered), "https://portwatch-vi.xyz/");
    expect(pwx.affiliate_links).toBeGreaterThanOrEqual(1);
    const blog = monetization(parseHtml(pwb), "https://portwatchvi.blog/");
    expect(blog.ad_networks).toEqual(["araplhn.org (direct-link ads)"]);
  });

  it("infers hosts from headers", () => {
    expect(inferHost({ server: "GitHub.com", "x-github-request-id": "a" })).toBe("GitHub Pages");
    expect(inferHost({ server: "cloudflare", "cf-ray": "1" })).toBe("Cloudflare");
    expect(inferHost({ "x-vercel-id": "iad1::x" })).toBe("Vercel");
    expect(inferHost({})).toBe("Unknown");
  });

  it("parses RDAP and crt.sh issuers", () => {
    expect(
      parseRdap({
        events: [{ eventAction: "registration", eventDate: "2026-11-20T10:00:00Z" }],
        entities: [{ roles: ["registrar"], vcardArray: ["vcard", [["version", {}, "text", "4.0"], ["fn", {}, "text", "Porkbun LLC"]]] }],
      }),
    ).toEqual({ domain_created_at: "2026-11-20T10:00:00.000Z", registrar: "Porkbun LLC" });
    expect(issuerOrg("C=US, O=Let's Encrypt, CN=R11")).toBe("Let's Encrypt");
    expect(issuerOrg('C=US, O="Google Trust Services", CN=WE1')).toBe("Google Trust Services");
    expect(registrableDomain("https://www.portwatch-vi.xyz/x")).toBe("portwatch-vi.xyz");
  });
});

describe("fingerprints and families", () => {
  it("a lightly edited copy of a page lands in the same family; different sites stay solo", () => {
    const original = fingerprint(parseHtml(pwo));
    const copyFp = fingerprint(parseHtml(pwo.replace(/PortWatch VI/g, "PortWatch 6").replace("VIctory-NVIDIA 90%", "XCL 12%")));
    const other = fingerprint(parseHtml(vuyp));
    const blog = fingerprint(parseHtml(pwb));
    expect(hamming(original.simhash, copyFp.simhash)).toBeLessThanOrEqual(6);
    const res = clusterFamilies([
      { id: "copycat", name: "Copycat", fingerprint: copyFp, created_at: "2026-11-25T00:00:00Z" },
      { id: "portwatch-online", name: "PortWatch VI (.online)", fingerprint: original, created_at: "2026-11-20T00:00:00Z" },
      { id: "vuyp-race", name: "GTA VI PC Race", fingerprint: other, created_at: "2026-11-21T00:00:00Z" },
      { id: "portwatchvi-blog", name: "PortWatch VI (.blog)", fingerprint: blog, created_at: "2026-11-22T00:00:00Z" },
      { id: "no-data", name: "No data", fingerprint: null, created_at: null },
    ]);
    expect(res.families).toEqual([
      { name: "The PortWatch VI (.online) family", founder_id: "portwatch-online", member_ids: ["portwatch-online", "copycat"] },
    ]);
    expect(res.role).toMatchObject({ "portwatch-online": "founder", copycat: "copy", "vuyp-race": "solo", "portwatchvi-blog": "solo" });
  });

  it("fingerprints are stable JSON", () => {
    const fp: Fingerprint = fingerprint(parseHtml(pwb));
    expect(fp.simhash).toMatch(/^[0-9a-f]{16}$/);
    expect(JSON.parse(JSON.stringify(fp))).toEqual(fp);
  });
});

describe("dates", () => {
  const now = new Date("2026-12-02T22:40:00Z");
  it("parses the formats the seed sites use", () => {
    expect(parseDate("1 Dec 2026", now)).toBe("2026-12-01T00:00:00.000Z");
    expect(parseDate("Nov 28", now)).toBe("2026-11-28T00:00:00.000Z");
    expect(parseDate("01.12.2026, 17:02:53", now)).toBe("2026-12-01T17:02:53.000Z"); // day first, as ru/de locales write it
    expect(parseDate("13.13.2026", now)).toBeNull();
    expect(parseDate("Dec 2, 2026, 10:30 PM UTC", now)).toBe("2026-12-02T22:30:00.000Z");
    expect(parseDate("2026-11-28T00:17:00Z", now)).toBe("2026-11-28T00:17:00.000Z");
    expect(parseDate("Jan 5", new Date("2027-01-10T00:00:00Z"))).toBe("2027-01-05T00:00:00.000Z");
    expect(parseDate("Dec 30", new Date("2027-01-02T00:00:00Z"))).toBe("2026-12-30T00:00:00.000Z");
    expect(parseDate("soon™", now)).toBeNull();
  });
  it("parses relative times", () => {
    expect(parseRelative("Updated 2h ago", now)).toBe("2026-12-02T20:40:00.000Z");
    expect(parseRelative("checked 2 min ago", now)).toBe("2026-12-02T22:38:00.000Z");
    expect(parseRelative("just now", now)).toBe(now.toISOString());
    expect(parseRelative("whenever", now)).toBeNull();
  });
});

describe("daily rollup", () => {
  beforeEach(resetDb);
  const roster = WATCHERS.filter((w) => w.id === "portwatch-online" || w.id === "gta6pcporttracker");

  async function check(id: string, at: string, ok: number, extra: { real_change?: number; status?: string; pct?: number; predicted?: string[] } = {}) {
    const r = await env.DB.prepare(
      "INSERT INTO checks (watcher_id, checked_at, ok, http_status, response_ms, real_change, content_hash) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
      .bind(id, at, ok, ok ? 200 : 503, 120, extra.real_change ?? 0, "h")
      .run();
    if (ok)
      await env.DB.prepare(
        "INSERT INTO extractions (check_id, watcher_id, checked_at, port_status, leader_completion_pct, predicted_dates_json, extraction_method) VALUES (?, ?, ?, ?, ?, ?, 'selector')",
      )
        .bind(r.meta.last_row_id, id, at, extra.status ?? "no", extra.pct ?? null, extra.predicted ? JSON.stringify(extra.predicted) : null)
        .run();
  }

  it("writes form pips, streaks, ranks, and the daily events", async () => {
    // Day 1: both up. The .online site predicts a release on day 2.
    await check("portwatch-online", "2026-12-01T05:07:00Z", 1, { pct: 90, predicted: ["2026-12-02"] });
    await check("gta6pcporttracker", "2026-12-01T05:07:00Z", 1);
    await rollupDay(env, roster, "2026-12-01");
    // Day 2: the .online site goes down for most of the day; its prediction passes.
    await check("portwatch-online", "2026-12-02T05:07:00Z", 0);
    await check("portwatch-online", "2026-12-02T06:07:00Z", 0);
    await check("portwatch-online", "2026-12-02T07:07:00Z", 1, { pct: 90, predicted: ["2026-12-02"] });
    await check("gta6pcporttracker", "2026-12-02T05:07:00Z", 1, { real_change: 1 });
    await rollupDay(env, roster, "2026-12-02");

    const rows = (await env.DB.prepare("SELECT watcher_id, date, checks, ok_checks, form, no_streak_days, rank FROM daily_rollup ORDER BY date, watcher_id").all()).results;
    expect(rows).toEqual([
      { watcher_id: "gta6pcporttracker", date: "2026-12-01", checks: 1, ok_checks: 1, form: "stale", no_streak_days: 1, rank: 1 }, // tied on everything: shared rank
      { watcher_id: "portwatch-online", date: "2026-12-01", checks: 1, ok_checks: 1, form: "stale", no_streak_days: 1, rank: 1 },
      { watcher_id: "gta6pcporttracker", date: "2026-12-02", checks: 1, ok_checks: 1, form: "updated", no_streak_days: 2, rank: 1 },
      { watcher_id: "portwatch-online", date: "2026-12-02", checks: 3, ok_checks: 1, form: "down", no_streak_days: 2, rank: 2 },
    ]);
    const ev = (await env.DB.prepare("SELECT watcher_id, kind, text FROM events ORDER BY id").all()).results;
    expect(ev).toContainEqual({
      watcher_id: "portwatch-online",
      kind: "prediction_missed",
      text: "Another prediction expires (2026-12-02). portwatch.online is now 0 for 1.",
    });
    // Rerunning a day is idempotent and doesn't repeat the miss.
    await rollupDay(env, roster, "2026-12-02");
    const misses = await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE kind = 'prediction_missed'").first<{ n: number }>();
    expect(misses!.n).toBe(1);
  });

  it("deletes raw checks older than 90 days and keeps the daily tables", async () => {
    await check("gta6pcporttracker", "2026-08-01T05:07:00Z", 1);
    await check("gta6pcporttracker", "2026-12-01T05:07:00Z", 1);
    await env.DB.prepare("INSERT INTO daily_rollup (watcher_id, date, checks, ok_checks, real_changes, form) VALUES ('gta6pcporttracker', '2026-08-01', 1, 1, 0, 'stale')").run();
    await applyRetention(env.DB, new Date("2026-12-02T04:23:00Z"));
    const c = await env.DB.prepare("SELECT COUNT(*) n FROM checks").first<{ n: number }>();
    const e = await env.DB.prepare("SELECT COUNT(*) n FROM extractions").first<{ n: number }>();
    const r = await env.DB.prepare("SELECT COUNT(*) n FROM daily_rollup").first<{ n: number }>();
    expect([c!.n, e!.n, r!.n]).toEqual([1, 1, 1]);
  });
});
