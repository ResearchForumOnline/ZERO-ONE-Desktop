import { describe, expect, it } from "vitest";
import { rankSearch, type SearchFields } from "./search";
import { advanceMatch, relevance } from "./search-table";

describe("ZMath offline search", () => {
  it("checks all transitions and final ranks against the evidence ordering", () => {
    for (let state = 0; state <= 4; state++) {
      for (let mask = 0; mask < 16; mask++) {
        const tier = [1, 2, 4, 8].findIndex(flag => (mask & flag) !== 0);
        const expected = tier < 0 ? 0 : Math.min(state, 4 - tier);
        expect(advanceMatch[state][mask]).toBe(expected);
        const exact = [1, 2, 4].findIndex(flag => (mask & flag) !== 0);
        const rank = exact < 0 ? state * 2 + Number(mask >= 8) : 12 - exact;
        expect(relevance[state][mask]).toBe(state === 0 ? 0 : rank);
      }
    }
  });

  it("ranks exact titles ahead of prefixes, keywords and body-only matches without changing the input", () => {
    const entries: SearchFields[] = [
      { title: "First", description: "ZChip help" },
      { title: "Second", description: "ZChip help" },
      { title: "Local", description: "", keywords: ["ZChip"] },
      { title: "ZChip Auto", description: "" },
      { title: "ZChip", description: "" },
    ];
    const titles = (q: string) => rankSearch(entries, q, x => x).map(x => x.title);
    expect(titles("  Z‑chip  ")).toEqual(["ZChip", "ZChip Auto", "Local", "First", "Second"]);
    expect(titles("help ZChip")).toEqual(["First", "Second"]);
    expect(titles("help unknown ZChip")).toEqual([]);
    expect(titles("  ")).toEqual(["First", "Second", "Local", "ZChip Auto", "ZChip"]);
  });
});
