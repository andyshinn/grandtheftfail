import { describe, expect, it } from "vitest";
import { extractFields } from "../src/check/extract.ts";
import { parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import nuxx from "./fixtures/nuxx-g-pc-tracker.html?raw";
import imyatesy from "./fixtures/imyatesy-pc-tracker.rendered.html?raw";
import portPulse from "./fixtures/kingzzim7-port-pulse.rendered.html?raw";
import dayitaah from "./fixtures/dayitaah-pc-countdown.html?raw";
import jeongharim from "./fixtures/gta6-pc-jeongharim-dev.rendered.html?raw";
import jashd from "./fixtures/jashd9528-pc-repos.rendered.html?raw";
import tempest from "./fixtures/tempestkurumi-release-checker.rendered.html?raw";

// Fixtures were fetched / rendered with Playwright on 2026-12-03 at about 00:07 UTC.
const NOW = new Date("2026-12-03T00:08:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id)!;
  expect(w, id).toBeDefined();
  return extractFields(parseHtml(html), w.extract, { url: w.url, now: NOW });
}

describe("roster tier-c1 extractors", () => {
  it("nuxx-g-pc-tracker: 'Not yet', 19 projects by phase-%, build time", () => {
    const { fields, errors } = run("nuxx-g-pc-tracker", nuxx);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBe(70);
    expect(fields.contenders?.length).toBe(19);
    expect(fields.contenders?.[0]).toMatchObject({ name: "VIctory", pct: 70 });
    expect(fields.contenders?.find((c) => c.name === "XCL")?.pct).toBe(62);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T17:31:46.000Z");
    expect(fields.citations_count).toBe(6);
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBe("dmca"); // its own #1 carries a DMCA badge
    expect(fields.contenders?.slice(0, 5).map((c) => c.status)).toEqual(["dmca", "dmca", "removed", "active", "removed"]);
    expect(fields.claimed_refresh_minutes).toBe(60); // "Updated every hour with GitHub Actions."
    expect(errors).toEqual([]);
  });

  it("imyatesy-pc-tracker (rendered): points-weighted % lanes, 'data 6 h ago'", () => {
    const { fields, errors } = run("imyatesy-pc-tracker", imyatesy);
    expect(fields.port_status).toBe("no");
    expect(fields.contenders?.length).toBe(11);
    expect(fields.contenders?.[0]).toMatchObject({ name: "VIctory", pct: 46.2 });
    expect(fields.contenders?.find((c) => c.name === "XCL")?.pct).toBe(27);
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBe(46.2);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T18:08:00.000Z");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBe("removed"); // "Repository unreachable (HTTP 451): taken down, made private or renamed."
    expect(fields.claimed_refresh_minutes).toBe(15);
    expect(errors).toEqual([]);
  });

  it("kingzzim7-port-pulse (rendered): activity leader only, no %", () => {
    const { fields, errors } = run("kingzzim7-port-pulse", portPulse);
    expect(fields.port_leader).toBe("Xbox2Windows");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.port_status).toBeNull();
    expect(fields.completion_scale).toBe("none");
    expect(fields.leader_status).toBe("active");
    expect(fields.claimed_refresh_minutes).toBe(10); // "this checks every 10 minutes" (without a token)
    expect(errors).toEqual([]);
  });

  it("dayitaah-pc-countdown: expired 30 Nov countdown, PC date not announced", () => {
    const { fields, errors } = run("dayitaah-pc-countdown", dayitaah);
    expect(fields.port_status).toBe("no");
    expect(fields.predicted_dates).toEqual(["2026-11-30"]);
    expect(fields.completion_scale).toBeNull();
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(errors).toEqual([]);
  });

  it("gta6-pc-jeongharim-dev (rendered): day counter since console launch", () => {
    const { fields, errors } = run("gta6-pc-jeongharim-dev", jeongharim);
    expect(fields.day_counter).toBe(14);
    expect(fields.claimed_start_date).toBe("2026-11-18T15:00:00.000Z"); // 19 Nov 00:00 KST
    expect(fields.completion_scale).toBeNull();
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(errors).toEqual([]);
  });

  it("jashd9528-pc-repos (rendered): Lab scores mirrored from PortWatch", () => {
    const { fields, errors } = run("jashd9528-pc-repos", jashd);
    expect(fields.contenders?.length).toBe(28);
    expect(fields.contenders?.[0]).toMatchObject({ name: "VIctory-xmem", pct: 77.6 });
    expect(fields.port_leader).toBe("VIctory-xmem");
    expect(fields.leader_completion_pct).toBe(77.6);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T23:10:00.000Z");
    expect(fields.citations_count).toBe(6);
    expect(fields.top_source).toBe("portwatch-vi.xyz");
    expect(getWatcher("jashd9528-pc-repos")?.type).toBe("mirror");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull(); // Lab rows carry no takedown status
    expect(fields.claimed_refresh_minutes).toBeNull();
    expect(errors).toEqual([]);
  });

  it("tempestkurumi-release-checker (rendered): rumored June 2027, checked 21 h ago", () => {
    const { fields, errors } = run("tempestkurumi-release-checker", tempest);
    expect(fields.port_status).toBe("no");
    expect(fields.predicted_dates).toEqual(["2027-06-01"]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T03:08:00.000Z");
    expect(fields.citations_count).toBe(1);
    expect(fields.top_source).toBe("pcgamer.com");
    expect(fields.completion_scale).toBeNull();
    expect(fields.leader_status).toBeNull();
    expect(fields.claimed_refresh_minutes).toBe(1440); // meta description: "Checks daily ..."
    expect(errors).toEqual([]);
  });
});
