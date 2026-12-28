// Optional independent check with Node 24 and ZMath Code 0.1.9.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { words, inspect14 } from "../src/v14.ts";

const run = name => execFileSync("zmath", ["run", "zmath/" + name + ".zm"], { encoding: "utf8" })
  .trim().split(/\s+/).map(Number);
assert.deepEqual(run("v14"), words);
const reference = run("recover");
assert.equal(reference.length, 16384);
for (const [raw, expected] of reference.entries()) {
  assert.equal(inspect14(raw)?.payload ?? -1, expected, "word " + raw);
}
console.log("ZMath agrees on all 32 primary words and all 16,384 recovery results.");
