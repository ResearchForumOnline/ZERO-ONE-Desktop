// Node 24. The policy itself is compatible with 0.1.12. CommonJS output uses 0.1.13.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import policy from "../electron/runtime.cjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const [compiler = "zmath", target = "cjs"] = process.argv.slice(2);
assert.ok(["mjs", "cjs"].includes(target));
const tmp = mkdtempSync(join(tmpdir(), "zero-engine-"));
try {
  const out = join(tmp, "runtime." + target);
  execFileSync(compiler, ["emit-host", "zmath/runtime.zm", "-o", out], { cwd: root });
  const source = readFileSync(out, "utf8");
  const bundled = readFileSync(join(root, "electron/runtime.cjs"), "utf8");
  const program = text => text.match(/Integer program SHA-256 ([0-9a-f]{64})/)[1];
  assert.equal(program(source), program(bundled));
  if (target === "cjs") {
    const clean = text => text.replace(/\r\n/g, "\n");
    assert.equal(clean(source), clean(bundled));
  }
  const fresh = await import(pathToFileURL(out));
  const run = (fresh.default ?? fresh).zmathNumber;
  let tested = 0;
  function check(expected, name, ...args) {
    assert.equal(policy.zmathNumber(name, ...args), expected, name);
    assert.equal(run(name, ...args), expected, name);
    tested++;
  }
  const gb = 1024 ** 3;
  for (const memory of [0, 8 * gb - 1, 8 * gb, 16 * gb - 1, 16 * gb, 64 * gb]) {
    for (const floor of [8 * gb, 16 * gb]) check(Number(memory >= floor), "model_allowed", memory, floor);
    check(memory >= 16 * gb ? 8192 : 4096, "context_size", memory);
  }
  for (let cores = 1; cores <= 64; cores++) {
    for (let allowed = 1; allowed <= 32; allowed++) {
      check(Math.max(1, Math.min(8, Math.floor(Math.min(cores, allowed) / 2))), "worker_threads", cores, allowed);
    }
  }
  for (const block of [1, 511, 4096, 65536]) {
    for (const tail of [0, 1, 511, 8192, 1e9]) {
      const min = Math.ceil((tail + 536870912) / block);
      for (const free of [min-1, min, min+1]) check(Number(free >= min), "room_to_download", free, block, 1e9, 1e9-tail);
    }
  }
  for (const status of [200, 206, 416]) {
    for (const offset of [-1, 0, 1, 9, 10]) {
      for (const length of [-2, -1, 0, 1, 9, 10, 11]) {
        const size = 10;
        const valid = offset >= 0 && offset < size && status !== 416 &&
          (length === -1 || length === (status === 206 ? size - offset : size));
        check(valid ? offset ? status === 206 ? 1 : 2 : 0 : -1, "download_mode", status, offset, size, length);
      }
    }
  }
  for (const ctx of [4096, 8192]) {
    const chars = ctx === 4096 ? 10000 : 24000;
    check(1, "input_status", ctx, [chars-1, 1]);
    check(2, "input_status", ctx, [chars-1, 2]);
    check(0, "input_status", ctx, new Array(65).fill(0));
    for (const output of [-9, 0, 1, 256, 2048, 65536]) {
      const cap = Math.max(1, Math.min(output || 1024, 2048));
      const room = ctx - 512 - cap;
      for (const n of [0, 1, room-1, room, room+1, ctx]) {
        check(n > 0 && n <= room ? cap : 0, "reply_limit", ctx, n, output);
      }
    }
  }
  console.log("Verified",tested,"device, model and request decisions against",target,"generation.");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
