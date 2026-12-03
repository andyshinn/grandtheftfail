import { describe, expect, it } from "vitest";
import { WATCHERS } from "../config/watchers.ts";

// Roster-wide invariants. Per-site extraction tests live in test/roster-*.test.ts.
describe("roster", () => {
  it("has unique ids, urls and team colours, and valid configs", () => {
    const ids = WATCHERS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    const urls = WATCHERS.map((w) => new URL(w.url).href);
    expect(new Set(urls).size).toBe(urls.length);
    const colors = WATCHERS.filter((w) => w.active).map((w) => w.team_color.toLowerCase());
    expect(new Set(colors).size).toBe(colors.length);
    for (const w of WATCHERS) {
      expect(w.id, w.id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(w.url, w.id).toMatch(/^https:\/\//);
      expect(w.team_color, w.id).toMatch(/^#[0-9a-f]{6}$/i);
      for (const spec of Object.values(w.extract)) {
        for (const re of [JSON.stringify(spec).match(/"regex":"((?:[^"\\]|\\.)*)"/g) ?? []].flat()) {
          expect(() => new RegExp(JSON.parse(`{${re}}`).regex), `${w.id} ${re}`).not.toThrow();
        }
      }
    }
  });
});
