import { describe, expect, it } from "vitest";
import { extractFields } from "../src/check/extract.ts";
import { parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import { TIER_B } from "../config/roster/tier-b.ts";
import gta6index from "./fixtures/gta6index-wiki.html?raw";
import leonidapc from "./fixtures/leonidapc-wiki.html?raw";
import victorygta6 from "./fixtures/victorygta6-wiki.html?raw";
import gtaleonida from "./fixtures/gtaleonida-net.html?raw";
import realmap from "./fixtures/gta6realmap-com.html?raw";
import ufd from "./fixtures/tech-ufdmedia-com.html?raw";
import togame from "./fixtures/togame-io.html?raw";

// Tier B: tracker pages on broader GTA 6 wiki / SEO / media sites. Fixtures fetched 2026-12-03 ~00:02 UTC.
const NOW = new Date("2026-12-03T00:10:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id)!;
  return extractFields(parseHtml(html), w.extract, { url: w.url, now: NOW });
}

describe("tier-b roster", () => {
  it("is parked: every entry inactive, static, with a Tier B note", () => {
    expect(TIER_B.length).toBe(7);
    for (const w of TIER_B) {
      expect(w.active, w.id).toBe(false);
      expect(w.needs_render, w.id).toBe(false);
      expect(w.type, w.id).toBe("editorial");
      expect(w.notes, w.id).toMatch(/^Tier B \(content site tracker page\)/);
      expect(getWatcher(w.id), w.id).toBe(w);
    }
  });
});

describe("tier-b extractors", () => {
  it("gta6index.wiki: 7-stage race table, Belobug first, stale 'verified' stamp", () => {
    const { fields, errors } = run("gta6index-wiki", gta6index);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.contenders?.map((c) => c.name)).toEqual(["Belobug", "Vice-Tay", "hyphennn", "XCL", "VIctory", "Project Leonida"]);
    expect(fields.contenders?.[4].pct).toBeCloseTo(57.1, 1);
    expect(fields.contenders?.[5].pct).toBeCloseTo(28.6, 1);
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBeCloseTo(71.4, 1);
    expect(fields.claimed_last_updated_at).toBe("2026-11-28T00:45:00.000Z");
    expect(fields.citations_count).toBe(9);
    expect(fields.completion_scale).toBe("levels");
    expect(fields.contenders?.map((c) => c.status)).toEqual(["active", "active", "active", "active", "active", "removed"]);
    expect(fields.leader_status).toBe("active"); // "Active" tag, although the original Belobug repo is offline (mirror kept)
    expect(fields.claimed_refresh_minutes).toBe(1440); // "Daily freshness check"
  });

  it("leonidapc.wiki: 'Playable FPS: Not yet', VIctory pill, footer date", () => {
    const { fields, errors } = run("leonidapc-wiki", leonidapc);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.contenders).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-11-27T00:00:00.000Z");
    expect(fields.citations_count).toBe(2);
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(fields.completion_scale).toBe("none");
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBe(1440); // "Verified daily against ..."
  });

  it("victorygta6.wiki (PortWatch VI explainer): first ladder row, no status", () => {
    const { fields, errors } = run("victorygta6-wiki", victorygta6);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBeNull();
    expect(fields.port_leader).toBe("VIctory-7900XTX");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-11-27T00:00:00.000Z");
    expect(fields.citations_count).toBe(6);
    expect(fields.completion_scale).toBe("none");
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull(); // "Every 3 hours" is PortWatch's scout, not this page
  });

  it("gtaleonida.net: 'playable port today? No.', last verified Dec 2", () => {
    const { fields, errors } = run("gtaleonida-net", gtaleonida);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.citations_count).toBe(11);
    expect(fields.top_source).toBe("videocardz.com");
    expect(fields.completion_scale).toBeNull();
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull();
  });

  it("gta6realmap.com: second-hand PortWatch VI percentages", () => {
    const { fields, errors } = run("gta6realmap-com", realmap);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.contenders).toEqual([
      expect.objectContaining({ name: "Belobug", pct: 77.4 }),
      expect.objectContaining({ name: "XCL / VIctory", pct: null }),
      expect.objectContaining({ name: "CGBJ Fork", pct: 54.5 }),
      expect.objectContaining({ name: "Project Leonida", pct: null }),
    ]);
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBe(77.4);
    expect(fields.claimed_last_updated_at).toBe("2026-11-29T00:00:00.000Z");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.contenders?.map((c) => c.status)).toEqual(["active", "active", "removed", "dmca"]);
    expect(fields.leader_status).toBe("active");
    expect(fields.claimed_refresh_minutes).toBeNull();
  });

  it("tech.ufdmedia.com: 10-stage cards, 'Parts playable' -> unknown, furthest-five leader", () => {
    const { fields, errors } = run("tech-ufdmedia-com", ufd);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("unknown");
    expect(fields.contenders?.length).toBe(12); // fixture keeps the first 12 of 37 cards
    expect(fields.contenders?.slice(0, 7).every((c) => c.pct === 70)).toBe(true);
    expect(fields.contenders?.[7]).toEqual(expect.objectContaining({ name: "BRVIctory-ka1qux", pct: 60 }));
    expect(fields.port_leader).toBe("hyphennn"); // "victory-fork" (fxceless/victory-fork), aliased in config/leaders.ts
    expect(fields.leader_completion_pct).toBe(70);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T18:20:24.824Z");
    expect(fields.citations_count).toBe(4);
    expect(fields.top_source).toBe("reddit.com/r/pcmasterrace");
    expect(fields.completion_scale).toBe("levels");
    expect(fields.contenders?.slice(0, 7).map((c) => c.status)).toEqual(["dmca", "active", "dmca", "dmca", "active", "dmca", "removed"]);
    expect(fields.leader_status).toBe("dmca"); // its own furthest-along pick is "Disabled after a legal notice"
    expect(fields.claimed_refresh_minutes).toBe(180); // "We check every project on this page every 3 hours"
  });

  it("togame.io: public-build pill, borrowed ~79%", () => {
    const { fields, errors } = run("togame-io", togame);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("yes");
    expect(fields.port_leader).toBe("ScarlettPort");
    expect(fields.leader_completion_pct).toBe(79);
    expect(fields.claimed_last_updated_at).toBe("2026-11-30T00:00:00.000Z");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBe("active"); // "ScarlettPort public build out"
    expect(fields.claimed_refresh_minutes).toBeNull();
  });
});
