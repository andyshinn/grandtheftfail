import { describe, expect, it } from "vitest";
import { extractFields, requiredMissing } from "../src/check/extract.ts";
import { normalizedVisibleText, parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import { TIER_A2 } from "../config/roster/tier-a2.ts";
import pcporttracker from "./fixtures/pcporttracker-com.html?raw";
import pcportrace from "./fixtures/pcportrace-com.html?raw";
import gta6pconline from "./fixtures/gta6pconline-com.html?raw";
import gta6portApp from "./fixtures/gta6port-app.html?raw";
import leonidaBoot from "./fixtures/doesleonidaboot-com.html?raw";
import gta6recomp from "./fixtures/gta6recomp-com.html?raw";
import gtapcport from "./fixtures/gtapcport-org.html?raw";
import gtaviport from "./fixtures/gtaviport-com.html?raw";

// Fixtures were captured on 2026-12-03 around 00:02 UTC (pcporttracker.com/tracker at 00:07).
const NOW = new Date("2026-12-03T00:10:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id)!;
  expect(w, id).toBeDefined();
  return extractFields(parseHtml(html), w.extract, { url: w.url, now: NOW });
}

/** Contenders as name + % only (the extractor also keeps the raw strings). */
function board(fields: { contenders: { name: string; pct: number | null }[] | null }) {
  return fields.contenders?.map(({ name, pct }) => ({ name, pct })) ?? null;
}

describe("tier-a2 watcher extractors", () => {
  it("pcporttracker.com/tracker: scored matrix led by a DMCA'd repo", () => {
    const { fields, errors } = run("pcporttracker-com", pcporttracker);
    expect(fields.port_status).toBeNull(); // the board page has no yes/no verdict
    expect(fields.port_leader).toBe("VIctory-NVIDIA");
    expect(fields.leader_completion_pct).toBe(69.3);
    expect(board(fields)).toEqual([
      { name: "CGBJ", pct: 66.2 },
      { name: "VIctory-NVIDIA", pct: 69.3 },
      { name: "DexNom", pct: 63.8 },
      { name: "Project VIctory", pct: 45.2 },
      { name: "VIctory-7900XTX", pct: null },
      { name: "VIctory-Fork", pct: null },
      { name: "Leonida", pct: 0 },
    ]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.citations_count).toBe(4);
    expect(fields.top_source).toBe("github.com/github");
    // The board's own #1 is badged "DMCA removed".
    expect(fields.leader_status).toBe("dmca");
    expect(fields.contenders?.map((c) => c.status)).toEqual(["active", "dmca", "dmca", "dmca", "removed", "dmca", "removed"]);
    expect(fields.completion_scale).toBe("pct");
    expect(fields.claimed_refresh_minutes).toBeNull(); // "refresh directly from public storage" names no cadence
    expect(errors).toEqual([]);
  });

  it("pcportrace.com: five-rung ladder, every in-game build removed or private", () => {
    const { fields, errors } = run("pcportrace-com", pcportrace);
    expect(fields.port_status).toBe("no"); // "In-game, not playable."
    expect(fields.port_leader).toBe("CGBJ");
    expect(fields.leader_completion_pct).toBe(80); // In-game = rung 4 of 5
    expect(fields.contenders?.map((c) => c.name)).toEqual([
      "CGBJ",
      "ZETTROX (ztrx)",
      "Belobug",
      "TeK",
      "VIctory",
      "XCL",
      "Project Neptune VI",
      "Leonida",
    ]);
    expect(fields.contenders?.map((c) => c.pct)).toEqual([80, 80, 80, 80, 60, 60, 20, 20]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.completion_scale).toBe("stages");
    // Repo removed / Repository unavailable / Repository removed / Private branch ... Archived.
    expect(fields.leader_status).toBe("removed");
    expect(fields.contenders?.map((c) => c.status)).toEqual(["removed", "removed", "removed", "removed", "active", "active", "active", "removed"]);
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(errors).toEqual([]);
  });

  it("gta6pconline.com: 'Not natively', x/6 port steps, countdown to 1 Jan 2027", () => {
    const { fields, errors } = run("gta6pconline-com", gta6pconline);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader_raw).toBe("victory-fork (hyphennn)");
    expect(fields.leader_completion_pct).toBe(75); // 4.5/6
    expect(fields.contenders?.length).toBe(9);
    expect(board(fields)?.[5]).toEqual({ name: "XCL (ivall)", pct: 58.3 }); // 3.5/6
    expect(board(fields)?.[8]).toEqual({ name: "Xbox2Windows", pct: 25 });
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T23:10:00.000Z");
    expect(fields.predicted_dates).toEqual(["2027-01-01"]);
    expect(fields.completion_scale).toBe("steps");
    // From each row's summary: "Parent & 9 flagship networks DMCA'd", "Repo offline (HTTP 404) ... no DMCA", "Original DMCA'd; fork ...".
    expect(fields.leader_status).toBe("dmca");
    expect(fields.contenders?.map((c) => c.status)).toEqual([
      "dmca",
      "dmca",
      "removed",
      "removed",
      "dmca",
      "active",
      "active",
      "active",
      "active",
    ]);
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(errors).toEqual([]);
  });

  it("gta6port.app: 'playable testing' verdict, PortWatch-synced board", () => {
    const { fields, errors } = run("gta6port-app", gta6portApp);
    expect(fields.port_status).toBe("unknown");
    expect(fields.port_leader).toBe("VIctory-xmem");
    expect(fields.leader_completion_pct).toBe(78);
    expect(board(fields)?.slice(0, 3)).toEqual([
      { name: "VIctory-xmem", pct: 78 },
      { name: "ReVIctory", pct: 75.2 },
      { name: "Eikkapine's AMD Victory Build", pct: 65.9 },
    ]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-01T14:50:00.308Z");
    expect(fields.citations_count).toBe(7);
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull(); // board cards carry no repo status
    expect(fields.claimed_refresh_minutes).toBeNull(); // "auto-refresh" with no cadence
    expect(errors).toEqual([]);
  });

  it("doesleonidaboot.com/race: ribbon verdict, foxhound wins an 83% tie", () => {
    const { fields, errors } = run("doesleonidaboot-com", leonidaBoot);
    expect(fields.port_status).toBe("no"); // "NOT PLAYABLE YET"
    expect(fields.port_leader).toBe("foxhound");
    expect(fields.leader_completion_pct).toBe(83);
    expect(board(fields)?.slice(0, 3)).toEqual([
      { name: "foxhound", pct: 83 },
      { name: "SlaktarnVI (Valhalla)", pct: 83 },
      { name: "Broadside-RT", pct: 83 },
    ]);
    expect(fields.claimed_last_updated_at).toBeNull(); // only in a script JSON blob; production falls back to headers
    expect(fields.citations_count).toBeGreaterThan(0);
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(fields.claimed_refresh_minutes).toBe(3); // "Synced every 3 minutes from GitHub"
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull(); // no pulled cards in the fixture, no status selector
    expect(errors).toEqual([]);
  });

  it("gta6recomp.com/repo: 70% headline leader (inactive: download lure on the page)", () => {
    const w = getWatcher("gta6recomp-com")!;
    expect(w.active).toBe(false);
    const { fields, errors } = run("gta6recomp-com", gta6recomp);
    expect(fields.port_leader).toBe("VIctory-NVIDIA");
    expect(fields.leader_completion_pct).toBe(70);
    expect(board(fields)?.[1]).toEqual({ name: "Belobug AMD", pct: 62 });
    expect(fields.contenders?.length).toBe(10);
    expect(fields.claimed_last_updated_at).toBe("2026-11-30T19:08:00.000Z");
    expect(fields.completion_scale).toBe("pct");
    // The page tags its leader "Open Source" and never mentions a DMCA for it.
    expect(fields.leader_status).toBe("active");
    expect(fields.contenders?.map((c) => c.status)).toEqual([
      "active",
      "removed",
      "active",
      "active",
      "removed",
      "removed",
      "active",
      "active",
      "active",
      "active",
    ]);
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(errors).toEqual([]);
  });

  it("gtapcport.org: official 'No.', stage table without percentages", () => {
    const { fields, errors } = run("gtapcport-org", gtapcport);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("Leonida"); // "Leonida Continued", folded into Leonida by config/leaders.ts
    expect(fields.leader_completion_pct).toBe(83.3); // In control = stage 5 of 6
    expect(fields.contenders?.length).toBe(21);
    expect(board(fields)?.[1]).toEqual({ name: "Foxhound", pct: 83.3 });
    expect(board(fields)?.[3]).toEqual({ name: "TuxBox", pct: 66.7 }); // name from span.pname, not a link
    expect(fields.contenders?.filter((c) => c.pct == null).length).toBe(12); // removed or blocked
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.completion_scale).toBe("stages");
    expect(fields.leader_status).toBe("active");
    // Only the Leonida original is marked as DMCA'd; the other removed rows say blocked or 404.
    expect(fields.contenders?.filter((c) => c.status === "dmca").map((c) => c.name)).toEqual(["Leonida (original)"]);
    expect(fields.contenders?.filter((c) => c.status === "removed").length).toBe(11);
    expect(fields.claimed_refresh_minutes).toBe(1440); // "checked against every README daily"
    expect(errors).toEqual([]);
  });

  it("gtaviport.com: 'updated daily' tracker last verified on 29 Nov", () => {
    const { fields, errors } = run("gtaviport-com", gtaviport);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("ScarlettPort");
    expect(fields.leader_completion_pct).toBe(75); // In-game = stage 3 of 4
    expect(board(fields)).toEqual([
      { name: "Project VIctory", pct: 75 },
      { name: "ScarlettPort", pct: 75 },
      { name: "XCL", pct: 50 },
      { name: "Project Leonida", pct: 25 },
      { name: "GTA 6 Recomp", pct: 25 },
      { name: "Cyberleek", pct: null },
    ]);
    expect(fields.claimed_last_updated_at).toBe("2026-11-29T00:00:00.000Z");
    expect(fields.citations_count).toBe(8);
    expect(fields.top_source).toBe("support.rockstargames.com");
    expect(getWatcher("gtaviport-com")!.type).toBe("editorial");
    expect(fields.completion_scale).toBe("stages");
    expect(fields.leader_status).toBe("active");
    expect(fields.contenders?.map((c) => c.status)).toEqual(["active", "active", "active", "dmca", "active", "active"]);
    expect(fields.claimed_refresh_minutes).toBe(1440); // "updated daily", though last verified 29 Nov
    expect(errors).toEqual([]);
  });

  it("every tier-a2 watcher has its required fields on its fixture", () => {
    const fixtures: Record<string, string> = {
      "pcporttracker-com": pcporttracker,
      "pcportrace-com": pcportrace,
      "gta6pconline-com": gta6pconline,
      "gta6port-app": gta6portApp,
      "doesleonidaboot-com": leonidaBoot,
      "gta6recomp-com": gta6recomp,
      "gtapcport-org": gtapcport,
      "gtaviport-com": gtaviport,
    };
    expect(Object.keys(fixtures).sort()).toEqual(TIER_A2.map((w) => w.id).sort());
    for (const w of TIER_A2) {
      const { fields } = run(w.id, fixtures[w.id]);
      expect(requiredMissing(w.extract, fields), w.id).toBe(false);
    }
  });

  it("ignore selectors drop the live widgets from the content hash", () => {
    const portApp = normalizedVisibleText(gta6portApp, getWatcher("gta6port-app")!.ignore);
    expect(portApp).not.toContain("last poll");
    expect(normalizedVisibleText(gta6portApp)).toContain("last poll");
    const pconline = normalizedVisibleText(gta6pconline, getWatcher("gta6pconline-com")!.ignore);
    expect(pconline).not.toMatch(/Reported window opens # days/);
    expect(pconline).toContain("Reported window opens");
    const viport = normalizedVisibleText(gtaviport, getWatcher("gtaviport-com")!.ignore);
    expect(viport).not.toContain("Advent calendar");
    expect(viport).not.toContain("Related Shopping Options");
  });
});
