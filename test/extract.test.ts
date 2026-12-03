import { describe, expect, it } from "vitest";
import { extractFields, requiredMissing } from "../src/check/extract.ts";
import { maskText, normalizedVisibleText, parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import gpt from "./fixtures/gta6pcporttracker.html?raw";
import vuyp from "./fixtures/vuyp-race.html?raw";
import pwxRendered from "./fixtures/portwatch-vi-xyz.rendered.html?raw";
import pwxStatic from "./fixtures/portwatch-vi-xyz.static.html?raw";
import pwb from "./fixtures/portwatchvi-blog.html?raw";
import pwo from "./fixtures/portwatch-online.html?raw";

// Fixtures were captured on 2026-12-02 around 22:30 UTC.
const NOW = new Date("2026-12-02T22:40:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id)!;
  return extractFields(parseHtml(html), w.extract, { url: w.url, now: NOW });
}

describe("seed watcher extractors", () => {
  it("gta6pcporttracker: verdict, review date, citations", () => {
    const { fields, errors } = run("gta6pcporttracker", gpt);
    expect(fields.port_status).toBe("no");
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.citations_count).toBeGreaterThan(10);
    expect(fields.top_source).toBe("web.archive.org");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.completion_scale).toBe("none"); // a status table, no figures by design
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBe(1440); // "a daily editorial schedule"
    expect(errors).toEqual([]);
  });

  it("vuyp-race: playable claim, stage-based %, leader from the board", () => {
    const { fields } = run("vuyp-race", vuyp);
    expect(fields.port_status).toBe("yes");
    expect(fields.port_leader).toBe("Vice-Tay");
    expect(fields.leader_completion_pct).toBe(100);
    expect(fields.contenders?.length).toBe(6);
    expect(fields.contenders?.[1].pct).toBeCloseTo(85.7, 1);
    expect(fields.leader_completion_raw).toBe("Stage 7 of 7"); // the site's own scale, kept next to the %
    expect(fields.claimed_last_updated_at).toBe("2026-11-28T00:17:00.000Z");
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(fields.completion_scale).toBe("levels");
    expect(fields.leader_status).toBeNull(); // the board shows no repo status
    expect(fields.claimed_refresh_minutes).toBe(30); // "read their public repositories every 30 minutes until its last check"
  });

  it("portwatch-vi.xyz (rendered): overall score, leader, relative 'Updated 2h ago'", () => {
    const { fields } = run("portwatch-vi-xyz", pwxRendered);
    expect(fields.port_status).toBe("unknown"); // "Mostly."
    expect(fields.leader_completion_pct).toBe(77);
    expect(fields.port_leader).toBe("VIctory-xmem");
    expect(fields.contenders!.length).toBeGreaterThan(3);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T20:40:00.000Z");
    expect(fields.citations_count).toBeGreaterThan(0);
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull(); // takedowns are news items, not board badges
    expect(fields.claimed_refresh_minutes).toBe(180); // "refreshed every 3 hours by the scout"
  });

  it("portwatch-vi.xyz (static HTML): required fields missing, which is why it needs rendering", () => {
    const w = getWatcher("portwatch-vi-xyz")!;
    const { fields } = run("portwatch-vi-xyz", pwxStatic);
    expect(fields.leader_completion_pct === null || fields.leader_completion_pct === 0).toBe(true);
    expect(w.needs_render).toBe(true);
    expect(requiredMissing(w.extract, { ...fields, leader_completion_pct: null })).toBe(true);
  });

  it("portwatchvi.blog: rankings table and last-synced stamp", () => {
    const { fields } = run("portwatchvi-blog", pwb);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("Kelvaroq");
    expect(fields.leader_completion_pct).toBe(68.8);
    expect(fields.contenders?.map(({ name, pct }) => ({ name, pct }))).toEqual([
      { name: "Kelvaroq", pct: 68.8 },
      { name: "Uilian", pct: 59.6 },
      { name: "XCL", pct: 35 },
    ]);
    expect(fields.leader_completion_raw).toBe("68.8%");
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T22:30:43.743Z");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(getWatcher("portwatchvi-blog")!.type).toBe("mirror");
  });

  it("portwatch.online: leader line and snapshot date", () => {
    const { fields, errors } = run("portwatch-online", pwo);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("VIctory-NVIDIA");
    expect(fields.leader_completion_pct).toBe(90);
    expect(fields.claimed_last_updated_at).toBe("2026-11-28T00:00:00.000Z");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBe(180); // "checks for updated data every three hours"
    expect(getWatcher("portwatch-online")!.type).toBe("mirror");
    expect(errors).toEqual([]);
  });

  it("every active seed watcher has its required fields on its fixture", () => {
    const pairs: [string, string][] = [
      ["gta6pcporttracker", gpt],
      ["vuyp-race", vuyp],
      ["portwatch-vi-xyz", pwxRendered],
      ["portwatchvi-blog", pwb],
      ["portwatch-online", pwo],
    ];
    for (const [id, html] of pairs) {
      const { fields } = run(id, html);
      expect(requiredMissing(getWatcher(id)!.extract, fields), id).toBe(false);
    }
  });
});

describe("content normalization", () => {
  it("masks digits and relative times so ticking clocks are not changes", () => {
    expect(maskText("Updated 2h ago · 1,204 viewers")).toBe(maskText("Updated 3d ago · 1,377 viewers"));
    expect(maskText("Day 412 of NO")).toBe("Day # of NO");
    expect(maskText("checked just now")).toBe(maskText("checked 5 minutes ago"));
  });

  it("drops scripts, styles and ignore selectors", () => {
    const html = `<html><body><p>Port status: NO</p><span class="clock">12:01:59</span><div class="views">Views ticking</div><script>var x=1</script><style>p{}</style></body></html>`;
    const t = normalizedVisibleText(html, [".views"]);
    expect(t).toBe("Port status: NO #:#:#");
  });
});
