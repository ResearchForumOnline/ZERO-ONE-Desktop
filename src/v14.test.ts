import { describe, expect, it } from "vitest";
import { bits14, inspect14, signedExample, words } from "./v14";
import { zmathNumber } from "./inspect.mjs";

describe("ZMath V14 inspector", () => {
  it("preserves the shipped V14 mapping in payload order", () => {
    expect(words).toEqual([
      3629, 7257, 6325, 4461, 733, 1465, 2929, 5857,
      6458, 2894, 4002, 1658, 5578, 4782, 7270, 502,
      15882, 9114, 11602, 10806, 14726, 12382, 13490, 9926,
      10525, 13453, 14917, 15649, 11921, 10057, 9125, 12753,
    ]);
  });
  it("runs the signed example and all 1024 products in the bundled ZMath program", () => {
    expect(zmathNumber("main")).toBe(-23);
    expect(signedExample(3, -4, -5, 2)?.score).toBe(-23);
    for (let x = -16; x <= 15; x++) {
      for (let w = -16; w <= 15; w++) {
        const result = signedExample(x, 3, w, -5);
        if (!result || result.pairs[0].product !== x * w || result.score !== x * w - 15 ||
            inspect14(result.pairs[0].inputWord)?.twos5 !== x ||
            inspect14(result.pairs[0].weightWord)?.offset16 !== w) {
          throw new Error(`Incorrect mixed product for ${x}, ${w}`);
        }
      }
    }
  });
  it("refuses malformed values and never performs arithmetic on a damaged word", () => {
    for (const value of [-17, 16, 0.5, NaN, Infinity]) {
      expect(signedExample(value, 0, 0, 0)).toBeNull();
      expect(signedExample(0, 0, 0, value)).toBeNull();
    }
    const damaged = words[3] ^ 1;
    expect(inspect14(damaged)?.flips).toBe(1);
    expect(() => zmathNumber("mixed_product", damaged, words[0])).toThrow();
    expect(() => zmathNumber("mixed_product", words[0], damaged)).toThrow();
  });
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
