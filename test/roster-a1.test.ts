import { describe, expect, it } from "vitest";
import { extractFields, requiredMissing } from "../src/check/extract.ts";
import { normalizedVisibleText, parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import { TIER_A1 } from "../config/roster/tier-a1.ts";
import pwviOnline from "./fixtures/portwatchvi-online.rendered.html?raw";
import pwWiki from "./fixtures/portwatch-wiki.html?raw";
import pwLive from "./fixtures/portwatch-live.html?raw";
import pwviCom from "./fixtures/portwatchvi-com.html?raw";
import portWatchRendered from "./fixtures/gta6pcportwatch-com.rendered.html?raw";
import portWatchStatic from "./fixtures/gta6pcportwatch-com.static.html?raw";
import gptCom from "./fixtures/gta6pcporttracker-com.html?raw";
import gptrCom from "./fixtures/gta6porttracker-com.html?raw";
import pcTracker from "./fixtures/gta6pctracker-com.html?raw";

// Fixtures were fetched / rendered on 2026-12-03 around 00:05 UTC.
const NOW = new Date("2026-12-03T00:10:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id)!;
  return extractFields(parseHtml(html), w.extract, { url: w.url, now: NOW });
}

describe("tier-a1 roster", () => {
  it("is in the roster, active, typed, with the batch colours in order", () => {
    expect(TIER_A1.map((w) => w.id)).toEqual([
      "portwatchvi-online",
      "portwatch-wiki",
      "portwatch-live",
      "portwatchvi-com",
      "gta6pcportwatch-com",
      "gta6pcporttracker-com",
      "gta6porttracker-com",
      "gta6pctracker-com",
    ]);
    expect(TIER_A1.map((w) => w.team_color)).toEqual(["#e74c3c", "#1abc9c", "#f1c40f", "#8e44ad", "#16a085", "#d35400", "#2c3e50", "#c0392b"]);
    for (const w of TIER_A1) {
      expect(getWatcher(w.id)).toBe(w);
      expect(w.active).toBe(true);
    }
    expect(TIER_A1.map((w) => w.type)).toEqual(["mirror", "editorial", "dedicated", "editorial", "dedicated", "dedicated", "dedicated", "dedicated"]);
  });

  it("portwatchvi.online (rendered): hedged verdict, 5-stage board, live feed stamp", () => {
    const { fields, errors } = run("portwatchvi-online", pwviOnline);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("unknown"); // "Not reliably on PC yet."
    expect(fields.port_leader).toBe("VIctory-NVIDIA");
    expect(fields.leader_completion_pct).toBe(80);
    expect(fields.contenders?.length).toBe(12);
    expect(fields.contenders?.[1]).toMatchObject({ name: "ScarlettPort", pct: 80 }); // "Stage 4 of 5"
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T22:59:27.759Z");
    expect(fields.citations_count).toBe(15);
    expect(fields.top_source).toMatch(/^github\.com\//);
    expect(fields.completion_scale).toBe("levels"); // "Stage 4/5 · Movement"
    expect(fields.leader_status).toBe("active"); // "Public project · Source: Online"
    expect(fields.contenders?.slice(0, 7).map((c) => c.status)).toEqual(["active", null, "active", "active", "active", "active", null]); // ScarlettPort shows a release, CGBJ is a private test
    expect(fields.claimed_refresh_minutes).toBe(15); // "Live Tracker · Checks every 15 minutes"
  });

  it("portwatch.wiki: FAQ verdict, fps board leader, footer date", () => {
    const { fields, errors } = run("portwatch-wiki", pwWiki);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("VIctory-7900XTX");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-11-27T00:00:00.000Z");
    expect(fields.citations_count).toBe(6);
    expect(fields.completion_scale).toBe("none"); // ranked by fps
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBe(180); // "Scout refresh: Every 3 hours (UTC)"
  });

  it("portwatch.live: rung ladder mapped to the page's own %", () => {
    const { fields, errors } = run("portwatch-live", pwLive);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBe(83);
    expect(fields.contenders?.length).toBe(10);
    expect(fields.contenders?.find((c) => c.name === "XCL")?.pct).toBe(67);
    expect(fields.contenders?.find((c) => c.name === "Leonida")?.pct).toBe(0);
    expect(fields.claimed_last_updated_at).toBe("2026-11-25T14:52:00.000Z");
    expect(fields.citations_count).toBeNull();
    expect(fields.completion_scale).toBe("pct"); // the page prints its own "83%"
    expect(fields.leader_status).toBeNull(); // Belobug is "Not public": no repo to be up or gone
    expect(fields.contenders?.find((c) => c.name === "XCL")?.status).toBe("active");
    expect(fields.contenders?.find((c) => c.name === "Leonida")?.status).toBe("removed"); // "Delisted"
    expect(fields.claimed_refresh_minutes).toBe(1440); // "Next board update: Daily, around 01:00 UTC"
  });

  it("portwatchvi.com: historical snapshot scores and evidence-check date", () => {
    const { fields, errors } = run("portwatchvi-com", pwviCom);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.contenders).toEqual([
      expect.objectContaining({ name: "CGBJ", pct: 72 }),
      expect.objectContaining({ name: "VIctory", pct: 67 }),
      expect.objectContaining({ name: "XCL", pct: 62.5 }),
    ]);
    expect(fields.port_leader).toBe("CGBJ");
    expect(fields.leader_completion_pct).toBe(72);
    expect(fields.claimed_last_updated_at).toBe("2026-11-27T00:00:00.000Z");
    expect(fields.citations_count).toBe(4);
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull();
  });

  it("gta6pcportwatch.com (rendered): auto 'playable – reported' headline, pick at 7/7", () => {
    const { fields, errors } = run("gta6pcportwatch-com", portWatchRendered);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("yes");
    expect(fields.port_leader).toBe("VIctory-Hydra");
    expect(fields.leader_completion_pct).toBe(100);
    expect(fields.contenders?.length).toBe(8);
    expect(fields.contenders?.find((c) => c.name === "VIctory-Hydra")?.pct).toBeCloseTo(85.7, 1);
    expect(fields.contenders?.find((c) => c.name === "XCL")?.pct).toBeCloseTo(71.4, 1);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T13:56:00.000Z");
    expect(fields.citations_count).toBe(12);
    expect(fields.completion_scale).toBe("levels"); // "Stage 7 of 7"
    expect(fields.leader_status).toBe("active"); // listed as still online
    expect(fields.contenders?.map((c) => c.status)).toEqual(["dmca", "active", "active", "active", "active", "active", "active", "active"]); // VIctory "blocked on GitHub"
    expect(fields.claimed_refresh_minutes).toBe(1); // "40 sources checked every minute"
  });

  it("gta6pcportwatch.com (static HTML): an empty shell, which is why it needs rendering", () => {
    const w = getWatcher("gta6pcportwatch-com")!;
    const { fields } = run("gta6pcportwatch-com", portWatchStatic);
    expect(w.needs_render).toBe(true);
    expect(fields.port_status).toBeNull();
    expect(fields.contenders).toBeNull();
    expect(requiredMissing(w.extract, fields)).toBe(true);
  });

  it("gta6pcporttracker.com: FAQ verdict, first board row, last verified date", () => {
    const { fields, errors } = run("gta6pcporttracker-com", gptCom);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("Belobug"); // "Belobug build"
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-11-29T00:00:00.000Z");
    expect(fields.citations_count).toBe(32);
    expect(fields.top_source).toBe("github.com/4lwayz");
    expect(fields.completion_scale).toBe("none"); // lamps, no figures
    expect(fields.leader_status).toBe("removed"); // its own #1: "Private build / AMD repository removed 27 Nov"
    expect(fields.claimed_refresh_minutes).toBeNull(); // "Next check: When a project posts"
  });

  it("gta6porttracker.com: n/6 stage bars and review date", () => {
    const { fields, errors } = run("gta6porttracker-com", gptrCom);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("ScarlettPort");
    expect(fields.leader_completion_pct).toBeCloseTo(66.7, 1);
    expect(fields.contenders?.map((c) => c.name)).toEqual(["ScarlettPort", "CGBJ", "VIctory", "XCL", "Project Leonida", "Belobug"]);
    expect(fields.contenders?.map((c) => c.pct)).toEqual([66.7, 50, 50, 50, 0, 0]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T00:00:00.000Z");
    expect(fields.completion_scale).toBe("levels"); // "Six stages", shown as n/6
    expect(fields.leader_status).toBe("dmca"); // its own #1: "DMCA · last public state 4/6", "Taken down 1 Dec"
    expect(fields.contenders?.map((c) => c.status)).toEqual(["dmca", "removed", "dmca", "active", "removed", "removed"]);
    expect(fields.claimed_refresh_minutes).toBe(1440); // "the tracker is reviewed daily"
  });

  it("gta6pctracker.com: status card and a stamp frozen on 24 Nov", () => {
    const { fields, errors } = run("gta6pctracker-com", pcTracker);
    expect(errors).toEqual([]);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBeNull();
    expect(fields.claimed_last_updated_at).toBe("2026-11-24T06:20:00.000Z");
    expect(fields.citations_count).toBe(22);
    expect(fields.top_source).toBe("rockstargames.com");
    expect(fields.completion_scale).toBeNull(); // no board
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull();
  });

  it("every tier-a1 watcher has its required fields on its fixture", () => {
    const pairs: [string, string][] = [
      ["portwatchvi-online", pwviOnline],
      ["portwatch-wiki", pwWiki],
      ["portwatch-live", pwLive],
      ["portwatchvi-com", pwviCom],
      ["gta6pcportwatch-com", portWatchRendered],
      ["gta6pcporttracker-com", gptCom],
      ["gta6porttracker-com", gptrCom],
      ["gta6pctracker-com", pcTracker],
    ];
    for (const [id, html] of pairs) {
      const { fields } = run(id, html);
      expect(requiredMissing(getWatcher(id)!.extract, fields), id).toBe(false);
    }
  });

  it("ignore selectors take the live clocks out of the content hash", () => {
    const live = getWatcher("gta6pcportwatch-com")!;
    const ticked = portWatchRendered.replace(/next check in \d+ s/, "next check in 41 s").replace(/last check \d+ s ago/, "last check 3 min ago");
    expect(normalizedVisibleText(ticked, live.ignore)).toBe(normalizedVisibleText(portWatchRendered, live.ignore));
    const pwl = getWatcher("portwatch-live")!;
    const clock = pwLive.replace("--:-- UTC", "00:08 UTC");
    expect(normalizedVisibleText(clock, pwl.ignore)).toBe(normalizedVisibleText(pwLive, pwl.ignore));
  });
});
