// Generate all transitions offline, so even a WebView without BigInt can search.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = new URL("../src/lib/search-table.ts", import.meta.url);
const [mode, compiler = "zmath"] = process.argv.slice(2);
if (mode !== "--write" && mode !== "--check") throw new Error("Use --check or --write and a ZMath compiler path.");
const values = execFileSync(compiler, ["run", "zmath/search.zm"], { cwd: root, encoding: "utf8" })
  .trim().split(/\s+/).map(Number);
if (values.length !== 160 || !values.every(n => Number.isInteger(n) && n >= 0 && n <= 12)) {
  throw new Error("Expected 160 integer search decisions from zmath/search.zm");
}
const table = (name, offset) => "export const " + name + " = [\n" +
  Array.from({ length: 5 }, (_, state) => {
    const start = 32 * state + offset;
    return "  [" + values.slice(start, start + 16).join(", ") + "],";
  }).join("\n") + "\n] as const;\n";
const source = "// Generated from zmath/search.zm by scripts/search-table.mjs. Do not edit.\n" +
  table("advanceMatch", 0) + "\n" + table("relevance", 16);
if (mode === "--write") writeFileSync(output, source);
if (readFileSync(output, "utf8").replace(/\r\n/g, "\n") !== source) {
  throw new Error("Stale search table. Regenerate with node scripts/search-table.mjs --write /path/to/zmath");
}
console.log("All 160 search decisions match ZMath.");
