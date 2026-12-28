// Node 24. Use ZMath Code 0.1.9+ for recovery checks, 0.1.12 for --host.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { words, inspect14, signedExample } from "../src/v14.ts";
import { zmathNumber } from "../src/inspect.mjs";

const verifyHost = process.argv[2] === "--host";
const compiler = (verifyHost && process.argv[3]) || "zmath";
const run = name => execFileSync(compiler, ["run", "zmath/" + name + ".zm"], { encoding: "utf8" })
  .trim().split(/\s+/).map(Number);
assert.deepEqual(run("v14"), words);
const score = signedExample(3, -4, -5, 2)?.score;
assert.equal(score, -23);
assert.deepEqual(run("inspect"), [score]);
const reference = run("recover");
assert.equal(reference.length, 16384);
for (const [raw, expected] of reference.entries()) {
  assert.equal(inspect14(raw)?.payload ?? -1, expected, "word " + raw);
}
console.log("ZMath agrees on all 32 primary words, all 16,384 recovery results and the signed dot product.");
if (verifyHost) {
  execFileSync(process.execPath, ["scripts/search-table.mjs", "--check", compiler], { stdio: "inherit" });
  const dir = mkdtempSync(join(tmpdir(), "zero-one-zmath-"));
  try {
    const output = join(dir, "inspect.mjs");
    execFileSync(compiler, ["emit-host", "zmath/inspect.zm", "-o", output]);
    const read = file => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    assert.ok(read(output) === read("src/inspect.mjs"), "Regenerate src/inspect.mjs with ZMath Code 0.1.12");
    console.log("Bundled module matches fresh ZMath output.");
    // The tester knows the original, even when the received value happens
    // to be within two bits of a different word. Check every such pair.
    let misleadingFourBitCases = 0;
    for (const [original, word] of words.entries()) {
      for (const [raw, blind] of reference.entries()) {
        const distance = (raw ^ word).toString(2).split("1").length - 1;
        const expected = distance > 2 ? -1 : original;
        const actual = zmathNumber("edit_candidate", raw, original);
        if (expected !== actual) throw new Error("Incorrect edited candidate for " + original + " and " + raw);
        if (distance === 4 && blind >= 0 && blind !== original) misleadingFourBitCases++;
      }
    }
    assert.equal(misleadingFourBitCases, 10080);
    console.log("524,288 manual trials checked. All 10,080 misleading four-bit candidates were withheld.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
