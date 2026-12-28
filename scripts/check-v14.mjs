// Node 24. Use ZMath Code 0.1.9+ for recovery checks, 0.1.11 for --host.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { words, inspect14, signedExample } from "../src/v14.ts";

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
  const dir = mkdtempSync(join(tmpdir(), "zero-one-zmath-"));
  try {
    const output = join(dir, "inspect.mjs");
    execFileSync(compiler, ["emit-host", "zmath/inspect.zm", "-o", output]);
    const read = file => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    assert.ok(read(output) === read("src/inspect.mjs"), "Regenerate src/inspect.mjs with ZMath Code 0.1.11");
    console.log("Bundled module matches fresh ZMath output.");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
