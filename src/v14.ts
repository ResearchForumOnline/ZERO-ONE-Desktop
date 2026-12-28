// The generated host module is bundled with the renderer. Keep validation at
// this boundary so malformed UI input never reaches a signed kernel call.
import { zmathNumber } from "./inspect.mjs";

export const words = Object.freeze(Array.from({ length: 32 }, (_, p) => zmathNumber("primary", p)));

const isWord = (n: number) => Number.isInteger(n) && n >= 0 && n < 16384;
const isBit = (n: number) => Number.isInteger(n) && n >= 0 && n < 14;

export function flipBit(raw: number, position: number) {
  return isWord(raw) && isBit(position) ? zmathNumber("flip_bit", raw, position) : null;
}

export function changedBit(mask: number, position: number) {
  return isWord(mask) && isBit(position) && zmathNumber("changed_bit", mask, position) === 1;
}

export function inspectEdit(raw: number, original: number | null) {
  if (!isWord(raw)) return null;
  if (original !== null && (!Number.isInteger(original) || original < 0 || original >= words.length)) return null;
  const payload = zmathNumber("edit_candidate", raw, original ?? -1);
  const reference = original ?? payload;
  const mask = reference < 0 ? 0 : zmathNumber("difference", raw, reference);
  const flips = zmathNumber("flips", mask);
  if (payload < 0) return { mask, flips, candidate: null };
  const word = words[payload];
  return {
    mask, flips,
    candidate: {
      payload, word, mask, flips,
      offset16: zmathNumber("offset16", word),
      twos5: zmathNumber("twos5", word),
    },
  };
}

export function inspect14(raw: number) {
  return inspectEdit(raw, null)?.candidate ?? null;
}

export function signedExample(x0: number, x1: number, w0: number, w1: number) {
  if (![x0, x1, w0, w1].every(n => Number.isInteger(n) && n >= -16 && n <= 15)) return null;
  const pair = (x: number, w: number) => {
    const inputWord = zmathNumber("activation", x);
    const weightWord = zmathNumber("weight", w);
    return {
      inputWord, weightWord, product: zmathNumber("mixed_product", inputWord, weightWord),
      misreadWeight: zmathNumber("twos5", weightWord),
      misreadProduct: zmathNumber("misread_product", inputWord, weightWord),
    };
  };
  const first = pair(x0, w0);
  const second = pair(x1, w1);
  return {
    pairs: [first, second],
    score: zmathNumber("mixed_dot", first.inputWord, second.inputWord, first.weightWord, second.weightWord),
    misreadScore: zmathNumber("misread_dot", first.inputWord, second.inputWord, first.weightWord, second.weightWord),
    comparison: zmathNumber("comparison", first.inputWord, second.inputWord, first.weightWord, second.weightWord),
  };
}

export function bits14(raw: number) {
  return raw.toString(2).padStart(14, "0");
}
