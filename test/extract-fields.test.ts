import { describe, expect, it } from "vitest";
import { DEFAULT_STATUS_MAP, applySpec, extractFields, inferScale, requiredMissing } from "../src/check/extract.ts";
import { coerceAi } from "../src/check/aiExtract.ts";
import { parseMinutes } from "../src/lib/time.ts";
import { parseHtml } from "../src/lib/html.ts";

const NOW = new Date("2026-12-03T00:00:00Z");
const ctx = { url: "https://example.net/", now: NOW };

describe("parseMinutes", () => {
  it.each([
    ["Auto-refreshes every 3 minutes", 3],
    ["EVERY 3 MIN", 3],
    ["3-Hour Scout", 180],
    ["checked every 6h", 360],
    ["Updates every 2 hours", 120],
    ["24-hour update", 1440],
    ["refreshes hourly", 60],
    ["updated daily", 1440],
    ["every 30 seconds", 1],
    ["every minute", 1],
    ["checks every three hours", 180],
    ["every fifteen minutes", 15],
    ["sometime soon", null],
  ])("%s -> %s", (text, mins) => expect(parseMinutes(text)).toBe(mins));
});

describe("inferScale", () => {
  it.each([
    ["77.4%", "pct"],
    ["4.5/6", "steps"],
    ["4 / 6 port steps", "steps"],
    ["Stage 3 of 7", "levels"],
    ["Level 5", "levels"],
    ["In-game", "stages"],
    [null, "pct"],
  ])("%s -> %s", (raw, scale) => expect(inferScale(raw)).toBe(scale));
});

describe("status, scale and refresh extraction", () => {
  const html = `<main>
    <p class="cadence">Data refreshes every 15 minutes.</p>
    <table><tbody>
      <tr><td class="n">VIctory</td><td class="p">4.5/6</td><td class="s"><span class="badge">DMCA'd</span></td></tr>
      <tr><td class="n">CGBJ</td><td class="p">4/6</td><td class="s"></td></tr>
      <tr><td class="n">Belobug</td><td class="p">2/6</td><td class="s"><span class="badge">Repo unavailable</span></td></tr>
    </tbody></table></main>`;
  const contenders = {
    row: "tbody tr",
    name: { selector: ".n" },
    pct: { selector: ".p", regex: "([\\d.]+)\\s*/\\s*(\\d+)", parse: "ratio" as const },
    status: { selector: ".s .badge", fallback: "active" },
  };

  it("takes the leader's status from its row, with the default status map and a fallback for unbadged rows", () => {
    const { fields, errors } = extractFields(parseHtml(html), { contenders, claimed_refresh_minutes: { selector: ".cadence" } }, ctx);
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBe(75);
    expect(fields.completion_scale).toBe("steps");
    expect(fields.leader_status).toBe("dmca");
    expect(fields.contenders?.map((c) => c.status)).toEqual(["dmca", "active", "removed"]);
    expect(fields.claimed_refresh_minutes).toBe(15);
    expect(errors).toEqual([]);
  });

  it("an explicit leader_status and completion_scale win", () => {
    const { fields } = extractFields(
      parseHtml(html),
      { contenders, completion_scale: "levels", leader_status: { selector: ".cadence", map: { refresh: "active" } } },
      ctx,
    );
    expect(fields.completion_scale).toBe("levels");
    expect(fields.leader_status).toBe("active");
  });

  it("completion_scale none drops any figure, records the refusal and does not trip the AI fallback", () => {
    const spec = { contenders, completion_scale: "none" as const };
    const { fields } = extractFields(parseHtml(html), spec, ctx);
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBeNull();
    expect(fields.leader_completion_raw).toBeNull();
    expect(fields.completion_scale).toBe("none");
    expect(requiredMissing(spec, fields)).toBe(false);
  });

  it("derive_leader: false only looks up the named leader's row", () => {
    const status = { selector: ".s .badge", fallback: "active" };
    const named = extractFields(
      parseHtml(html + `<p class="lead">CGBJ</p>`),
      { port_leader: { selector: ".lead" }, contenders: { ...contenders, status, derive_leader: false } },
      ctx,
    ).fields;
    expect(named).toMatchObject({ port_leader: "CGBJ", leader_status: "active", leader_completion_pct: null });
    const unnamed = extractFields(parseHtml(html), { port_leader: { selector: ".lead" }, contenders: { ...contenders, status, derive_leader: false } }, ctx).fields;
    expect(unnamed).toMatchObject({ port_leader: null, leader_status: null, leader_completion_pct: null });
  });

  it("default status wording", () => {
    const read = (t: string) => applySpec(t, { map: DEFAULT_STATUS_MAP }, NOW);
    expect(read("Offline (DMCA)")).toBe("dmca");
    expect(read("No longer available")).toBe("removed");
    expect(read("Blocked on GitHub")).toBe("removed");
    expect(read("Not public")).toBeNull(); // a private build: no verdict either way
    expect(read("Source: Online")).toBe("active");
  });

  it("no leader, no leader status", () => {
    const { fields } = extractFields(parseHtml("<p>nothing</p>"), { contenders }, ctx);
    expect(fields.leader_status).toBeNull();
    expect(fields.completion_scale).toBeNull();
  });

  it("fallback covers a selector or map miss", () => {
    expect(applySpec("weird", { map: { "^ok$": "active" }, fallback: "active" }, NOW)).toBe("active");
    expect(applySpec(null, { fallback: "x" }, NOW)).toBe("x");
  });

  it("the AI fallback validates status and cadence", () => {
    const f = coerceAi({ port_status: "no", port_leader: "VIctory", leader_completion_pct: 70, leader_status: "dmca", claimed_refresh_minutes: 3 });
    expect(f).toMatchObject({ leader_status: "dmca", claimed_refresh_minutes: 3, completion_scale: "pct" });
    const g = coerceAi({ port_status: "no", leader_status: "gone", claimed_refresh_minutes: -1 });
    expect(g).toMatchObject({ leader_status: null, claimed_refresh_minutes: null, completion_scale: null });
  });
});
