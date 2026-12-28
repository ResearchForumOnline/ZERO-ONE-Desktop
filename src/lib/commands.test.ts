import { describe, expect, it } from "vitest";
import { searchCommands } from "./commands";

describe("Desktop command palette", () => {
  it("keeps the original command order for an empty search", () => {
    expect(searchCommands("", true).map(action => action.view)).toEqual([
      "zerothink", "notes", "home", "shield", "agents", "pilot", "service:openzero", "settings",
    ]);
  });
  it("matches across words and hints, in either order", () => {
    for (const [query, view] of [
      ["  research ZERO think ", "zerothink"], ["private Z notes", "notes"],
      ["pilot browser", "pilot"], ["V 14 ZMath", "service:openzero"],
      ["fit3 local", "service:openzero"], ["Z-Chip GGUF", "service:openzero"],
      ["open zero", "service:openzero"], ["settings secure", "settings"],
    ]) expect(searchCommands(query, true).map(item => item.view)).toEqual([view]);
  });
  it("does not offer a local inspector in server-only mode", () => {
    expect(searchCommands("V14", false)).toEqual([]);
    expect(searchCommands("Fit 3", false)).toEqual([]);
    expect(searchCommands("runtime panel", false)[0]?.view).toBe("service:openzero");
  });
});
