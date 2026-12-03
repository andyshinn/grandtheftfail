import { describe, expect, it } from "vitest";
import { extractFields, requiredMissing } from "../src/check/extract.ts";
import { normalizedVisibleText, parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import { TIER_A3 } from "../config/roster/tier-a3.ts";
import pcwatch from "./fixtures/gta6pcwatch-com.html?raw";
import portSignal from "./fixtures/gta6pcport-blog.html?raw";
import portPulse from "./fixtures/gta6pc-radar-vercel-app.html?raw";
import victorySite from "./fixtures/victorygtavi-com.html?raw";
import belobugSite from "./fixtures/belobug-com.html?raw";
import qaq from "./fixtures/qaq271911-port-watch.html?raw";
import raceRu from "./fixtures/kolrnch-gta6-pc-race-ru.html?raw";

// Fixtures were captured on 2026-12-03 around 00:02 UTC.
const NOW = new Date("2026-12-03T00:10:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id)!;
  expect(w, id).toBeDefined();
  return extractFields(parseHtml(html), w.extract, { url: w.url, now: NOW });
}

describe("tier-a3 watcher extractors", () => {
  it("gta6pcwatch.com: official-only verdict, newest dated check, timeline sources", () => {
    const { fields, errors } = run("gta6pcwatch-com", pcwatch);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBeNull();
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.citations_count).toBe(29);
    expect(fields.top_source).toBe("rockstargames.com");
    expect(errors).toEqual([]);
  });

  it("gta6pcport.blog (Port Signal VI): 5-step milestone bar linked to Belobug", () => {
    const { fields, errors } = run("gta6pcport-blog", portSignal);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBe(60); // "In game", step 3 of 5
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.citations_count).toBe(6);
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(errors).toEqual([]);
  });

  it("gta6pc-radar.vercel.app (PortPulse VI): Track A headline %, 6-stage matrix, live-answer date", () => {
    const { fields, errors } = run("gta6pc-radar-vercel-app", portPulse);
    expect(fields.port_status).toBe("no");
    expect(fields.leader_completion_pct).toBe(44);
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.contenders?.map((c) => c.name)).toEqual(["VIctory", "XCL", "Leonida", "Belobug"]);
    expect(fields.contenders?.map((c) => c.pct)).toEqual([66.7, 50, 66.7, 33.3]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-03T00:00:00.000Z");
    expect(fields.citations_count).toBe(5); // news list capped at 5 in the fixture (23 live)
    expect(errors).toEqual([]);
    const text = normalizedVisibleText(portPulse, getWatcher("gta6pc-radar-vercel-app")!.ignore);
    expect(text).not.toContain("Trusted Source Heartbeat");
    expect(text).toContain("Track A");
  });

  it("victorygtavi.com/progress: 'No — Experimental', leader from the lead paragraph, no %", () => {
    const { fields, errors } = run("victorygtavi-com", victorySite);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(errors).toEqual([]);
    const text = normalizedVisibleText(victorySite, getWatcher("victorygtavi-com")!.ignore);
    expect(text).not.toContain("Community Build Notes");
  });

  it("belobug.com/gta-6-pc-port: FAQ verdict and leader, last-checked column", () => {
    const { fields, errors } = run("belobug-com", belobugSite);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-11-28T00:00:00.000Z");
    expect(fields.citations_count).toBe(4);
    expect(fields.top_source).toBeNull(); // evidence links are all internal
    expect(errors).toEqual([]);
    const text = normalizedVisibleText(belobugSite, getWatcher("belobug-com")!.ignore);
    expect(text).not.toContain("AI Video Generator");
  });

  it("qaq271911.github.io/port-watch: 'Yes — barely', site-wide 70%, data stamp, leak day counter", () => {
    const { fields, errors } = run("qaq271911-port-watch", qaq);
    expect(fields.port_status).toBe("unknown");
    expect(fields.leader_completion_pct).toBe(70);
    expect(fields.port_leader).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T17:21:11.000Z");
    expect(fields.day_counter).toBe(14);
    expect(fields.claimed_start_date).toBe("2026-11-18T16:00:00.000Z");
    expect(fields.citations_count).toBe(13);
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(errors).toEqual([]);
  });

  it("kolrnch.github.io/gta6-pc-race-ru: RU mirror of vuyp-race, stage-based %, private rows kept", () => {
    const { fields, errors } = run("kolrnch-gta6-pc-race-ru", raceRu);
    expect(fields.port_status).toBe("yes");
    expect(fields.port_leader).toBe("Vice-Tay");
    expect(fields.leader_completion_pct).toBe(100);
    expect(fields.contenders?.length).toBe(8); // board capped at 8 in the fixture (55 live)
    expect(fields.contenders?.[1]).toEqual(expect.objectContaining({ name: "VIctory-RDNA" }));
    expect(fields.contenders?.[1].pct).toBeCloseTo(85.7, 1);
    // Row 7 has no repo link (no a.name); the h3 selector still picks it up.
    expect(fields.contenders?.[6].name).toBe("VIctory-7900XTX");
    expect(fields.claimed_last_updated_at).toBe("2026-11-28T00:17:00.000Z");
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(errors).toEqual([]);
  });

  it("every tier-a3 watcher is active and has its required fields on its fixture", () => {
    const pairs: [string, string][] = [
      ["gta6pcwatch-com", pcwatch],
      ["gta6pcport-blog", portSignal],
      ["gta6pc-radar-vercel-app", portPulse],
      ["victorygtavi-com", victorySite],
      ["belobug-com", belobugSite],
      ["qaq271911-port-watch", qaq],
      ["kolrnch-gta6-pc-race-ru", raceRu],
    ];
    expect(TIER_A3.map((w) => w.id).sort()).toEqual(pairs.map(([id]) => id).sort());
    for (const [id, html] of pairs) {
      const w = getWatcher(id)!;
      expect(w.active, id).toBe(true);
      const { fields } = run(id, html);
      expect(requiredMissing(w.extract, fields), id).toBe(false);
    }
  });
});
