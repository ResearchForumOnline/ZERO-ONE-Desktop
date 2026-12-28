import { describe, expect, it } from "vitest";
import { bits14, inspect14, words } from "./v14";

describe("ZMath V14 inspector", () => {
  it("reports both signed conventions explicitly", () => {
    expect(inspect14(words[16])).toMatchObject({ payload: 16, offset16: 0, twos5: -16 });
    expect(inspect14(words[31])).toMatchObject({ payload: 31, offset16: 15, twos5: -1 });
    expect(inspect14(words[0])).toMatchObject({ payload: 0, offset16: -16, twos5: 0 });
  });
  it("checks every bit combination without accepting malformed values", () => {
    const counts = [0, 0, 0, 0];
    for (let raw = 0; raw < 16384; raw++) {
      const result = inspect14(raw);
      counts[result?.flips ?? 3]++;
      if (result && (raw ^ result.mask) !== words[result.payload]) throw Error("Wrong mask for " + raw);
    }
    expect(counts).toEqual([32, 448, 2912, 12992]);
    for (const value of [NaN, -1, 16384, 1.5, Infinity]) expect(inspect14(value)).toBeNull();
    expect(bits14(1)).toBe("00000000000001");
  });
});
