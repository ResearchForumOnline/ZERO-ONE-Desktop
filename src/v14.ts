// The generated host module is bundled with the renderer. Keep validation at
// this boundary so malformed UI input never reaches a signed kernel call.
import { zmathNumber } from "./inspect.mjs";

export const words = Object.freeze(Array.from({ length: 32 }, (_, p) => zmathNumber("primary", p)));

export function inspect14(raw: number) {
  if (!Number.isInteger(raw) || raw < 0 || raw >= 16384) return null;
  const payload = zmathNumber("candidate", raw);
  if (payload < 0) return null;
  const word = words[payload];
  const mask = zmathNumber("difference", raw, payload);
  return {
    payload, word, mask,
    flips: zmathNumber("flips", mask),
    offset16: zmathNumber("offset16", word),
    twos5: zmathNumber("twos5", word),
  };
}

export function signedExample(x0: number, x1: number, w0: number, w1: number) {
  if (![x0, x1, w0, w1].every(n => Number.isInteger(n) && n >= -16 && n <= 15)) return null;
  const pair = (x: number, w: number) => {
    const inputWord = zmathNumber("activation", x);
    const weightWord = zmathNumber("weight", w);
    return { inputWord, weightWord, product: zmathNumber("mixed_product", inputWord, weightWord) };
  };
  const first = pair(x0, w0);
  const second = pair(x1, w1);
  return {
    pairs: [first, second],
    score: zmathNumber("mixed_dot", first.inputWord, second.inputWord, first.weightWord, second.weightWord),
  };
}

export function bits14(raw: number) {
  return raw.toString(2).padStart(14, "0");
}
