import { describe, expect, it } from "vitest";
import { extractFields, requiredMissing } from "../src/check/extract.ts";
import { normalizedVisibleText, parseHtml } from "../src/lib/html.ts";
import { getWatcher } from "../config/watchers.ts";
import { TIER_C2 } from "../config/roster/tier-c2.ts";
import type { ExtractSpec } from "../src/types/config.ts";
import portCheck from "./fixtures/eldavier888-port-check.rendered.html?raw";
import portpulse from "./fixtures/rczk101-portpusle.rendered.html?raw";
import pwFork from "./fixtures/recsi22-portwatch-vi.rendered.html?raw";
import pwRu from "./fixtures/konem-portwatch-ru.rendered.html?raw";
import pwOld from "./fixtures/hubby121-portwatch-vi.rendered.html?raw";

// Fixtures were rendered with Playwright (our User-Agent) on 2026-12-03 around 00:07 UTC.
const NOW = new Date("2026-12-03T00:10:00Z");

function run(id: string, html: string) {
  const w = getWatcher(id);
  expect(w, id).toBeDefined();
  return extractFields(parseHtml(html), w!.extract, { url: w!.url, now: NOW });
}

const ENGLISH_FORKS = ["recsi22-portwatch-vi", "gokuplayshard-portwatch-vi", "perfecto23-portwatch-vi", "nipanop-portwatch-vi"];

describe("tier-c2 roster", () => {
  it("is in the roster, active, rendered, with GitHub repos and the batch colours in order", () => {
    expect(TIER_C2.map((w) => w.team_color)).toEqual(["#7209b7", "#3f37c9", "#4895ef", "#4cc9f0", "#b5179e", "#560bad", "#480ca8", "#3a0ca3"]);
    for (const w of TIER_C2) {
      expect(getWatcher(w.id)).toBe(w);
      expect(w.active, w.id).toBe(true);
      expect(w.needs_render, w.id).toBe(true);
      // The forks, the translation and the re-skin copy PortWatch VI; the build log is its own thing.
      expect(w.type, w.id).toBe(w.id === "eldavier888-port-check" ? "github" : "mirror");
      expect(w.github, w.id).toBeDefined();
      expect(w.url.toLowerCase(), w.id).toContain(`${w.github!.owner}.github.io/${w.github!.repo}`.toLowerCase());
    }
  });

  it("the PortWatch VI forks reuse the seed's extractor (Russian strings and updated field aside)", () => {
    // Compare the seed's original fields only: status, cadence and scale are set per site (and the seed's are not ours).
    const core = ({ leader_status, claimed_refresh_minutes, completion_scale, ...rest }: ExtractSpec) => rest;
    const seed = core(getWatcher("portwatch-vi-xyz")!.extract);
    const fork = getWatcher("recsi22-portwatch-vi")!.extract;
    for (const id of [...ENGLISH_FORKS, "hubby121-portwatch-vi"]) {
      expect(core(getWatcher(id)!.extract), id).toEqual(seed);
      expect(getWatcher(id)!.extract, id).toEqual(fork);
    }
    const ru = getWatcher("konem-portwatch-ru")!.extract;
    expect(Object.keys(ru).sort()).toEqual(Object.keys(fork).sort());
    expect(ru.claimed_last_updated_at).toEqual({ selector: "#nav-updated", attr: "title", parse: "date" }); // same element, absolute title
    expect(ru.leader_status!.selector).toBe(fork.leader_status!.selector);
    expect(ru.claimed_refresh_minutes!.selector).toBe(fork.claimed_refresh_minutes!.selector);
    const same = (e: ExtractSpec) => ({ ...core(e), port_status: undefined, claimed_last_updated_at: undefined });
    expect(same(ru)).toEqual(same(seed));
  });
});

describe("tier-c2 extractors", () => {
  it("eldavier888 GTA VI Port Check: features counter, followed project, stale 'Live' stamp", () => {
    const { fields, errors } = run("eldavier888-port-check", portCheck);
    expect(fields.port_status).toBe("no"); // "Features working: 0 of 23"
    expect(fields.port_leader).toBe("VIctory-NVIDIA");
    expect(fields.leader_completion_pct).toBeNull(); // features on one PC are not a completion %
    expect(fields.claimed_last_updated_at).toBe("2026-12-01T02:10:00.000Z"); // "Live · updated 46 h ago"
    expect(fields.citations_count).toBe(7);
    expect(fields.top_source).toBe("techradar.com");
    expect(fields.claimed_refresh_minutes).toBe(1); // "Refreshes every 30 seconds", rounded up to a minute
    expect(fields.leader_status).toBeNull(); // the card says "SOURCE CLEAN", an audit verdict, not up/down
    expect(fields.completion_scale).toBeNull(); // no completion figure at all
    expect(errors).toEqual([]);
  });

  it("eldavier888 GTA VI Port Check: the live-age banner is out of the content hash", () => {
    const w = getWatcher("eldavier888-port-check")!;
    const text = normalizedVisibleText(portCheck, w.ignore);
    expect(text).not.toContain("Live · updated");
    expect(text).toContain("Features working");
  });

  it("rczk101 PortPulse VI: 'Presque.', headline markers, hardcoded 2026-11-25 snapshot", () => {
    const { fields, errors } = run("rczk101-portpusle", portpulse);
    expect(fields.port_status).toBe("unknown"); // "Presque." (almost)
    expect(fields.contenders).toEqual([
      { name: "Doomsday", pct: 78.7 },
      { name: "DexNom", pct: 78 },
      { name: "Belobug", pct: 77.4 },
      { name: "ZETTROX", pct: 64.2 },
      { name: "suri", pct: 61 },
      { name: "hyphennn", pct: 59.8 },
    ].map((c) => expect.objectContaining(c)));
    expect(fields.port_leader).toBe("Doomsday");
    expect(fields.leader_completion_pct).toBe(78.7);
    expect(fields.claimed_last_updated_at).toBe("2026-11-25T00:00:00.000Z");
    expect(fields.citations_count).toBe(2);
    expect(fields.top_source).toBe("github.com/DexNom");
    expect(fields.completion_scale).toBe("pct");
    expect(fields.leader_status).toBeNull(); // Doomsday carries no badge; only the (ignored) Lab says "Statut : removed" for DexNom and Belobug
    expect(fields.contenders!.every((c) => c.status === undefined)).toBe(true);
    expect(fields.claimed_refresh_minutes).toBeNull(); // "SUIVI EN DIRECT", no cadence
    expect(errors).toEqual([]);
  });

  it.each(ENGLISH_FORKS)("%s: shares the recsi22 fixture and extracts the full board", (id) => {
    const { fields, errors } = run(id, pwFork);
    expect(fields.port_status).toBe("unknown"); // "Mostly."
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBe(91.3);
    expect(fields.contenders!.length).toBe(6);
    expect(fields.contenders!.map((c) => c.name)).toContain("VIctory-NVIDIA");
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T23:10:00.000Z"); // "Updated 1h ago"
    expect(fields.citations_count).toBe(18);
    expect(fields.leader_status).toBe("removed"); // "Leader: Belobug private build on VIctory."
    expect(fields.claimed_refresh_minutes).toBe(180); // "refreshed every 3 hours by the scout"
    expect(fields.completion_scale).toBe("pct");
    expect(errors).toEqual([]);
  });

  it("forks: the static shell lacks the score, which is why they need rendering", () => {
    const w = getWatcher("recsi22-portwatch-vi")!;
    const { fields } = run("recsi22-portwatch-vi", pwFork.replace(/<span id="ov-score">[^<]*<\/span>/, '<span id="ov-score"></span>'));
    expect(requiredMissing(w.extract, { ...fields, leader_completion_pct: null, contenders: null })).toBe(true);
  });

  it("hubby121 fork (older 30 FPS ladder): 'Not yet.', VIctory 67%", () => {
    const { fields, errors } = run("hubby121-portwatch-vi", pwOld);
    expect(fields.port_status).toBe("no");
    expect(fields.port_leader).toBe("VIctory");
    expect(fields.leader_completion_pct).toBe(67);
    expect(fields.contenders!.map((c) => c.name)).toEqual(["PercyScarlett", "TuxBox", "Five Star Recomp", "Xbox2Windows", "XCL", "VIctory"]);
    expect(fields.claimed_last_updated_at).toBe("2026-12-02T15:10:00.000Z"); // "Updated 9h ago"
    expect(fields.citations_count).toBe(18);
    expect(fields.leader_status).toBe("dmca"); // its own #1 card: "Repo gone (404)", "DMCA notice 2026-12-01"
    expect(fields.claimed_refresh_minutes).toBe(180);
    expect(fields.completion_scale).toBe("pct");
    expect(errors).toEqual([]);
  });

  it("konem Russian fork: 'Почти.', same board, day-first updated stamp", () => {
    const { fields, errors } = run("konem-portwatch-ru", pwRu);
    expect(fields.port_status).toBe("unknown"); // "Почти." (mostly)
    expect(fields.port_leader).toBe("Belobug");
    expect(fields.leader_completion_pct).toBe(91.3);
    expect(fields.contenders!.length).toBe(6);
    expect(fields.claimed_last_updated_at).toBe("2026-12-01T17:02:53.000Z"); // title="01.12.2026, 17:02:53"
    expect(fields.citations_count).toBe(18);
    expect(fields.leader_status).toBe("removed"); // "приватная сборка на базе VIctory" (private build)
    expect(fields.claimed_refresh_minutes).toBe(180); // "обновляются скаутом каждые 3 часа"
    expect(fields.completion_scale).toBe("pct");
    expect(errors).toEqual([]);
  });

  it("forks: a public leader takes its status from race #1's tags, and an untagged #1 is active", () => {
    // Drop the private badge so the recsi22 leader line names a public project: the #1 card (VIctory-NVIDIA) is DMCA-tagged.
    const publicLeader = pwFork.replace(/<span class="ov-private">.*?<\/a>\.<\/span>/, "");
    expect(publicLeader).not.toContain("ov-private");
    expect(run("recsi22-portwatch-vi", publicLeader).fields.leader_status).toBe("dmca");
    const untagged = publicLeader.replace(/<span class="tag tag-stale">Repo gone \(404\)<\/span>/g, "").replace(/<a class="tag tag-stale"[^>]*>DMCA notice [^<]*<\/a>/g, "");
    expect(run("recsi22-portwatch-vi", untagged).fields.leader_status).toBe("active");
  });

  it("konem Russian fork: Russian relative times are kept out of the content hash", () => {
    const w = getWatcher("konem-portwatch-ru")!;
    const text = normalizedVisibleText(pwRu, w.ignore);
    expect(text).not.toMatch(/(мин|ч|дн) назад/);
    expect(text).toContain("Почти");
  });
});
