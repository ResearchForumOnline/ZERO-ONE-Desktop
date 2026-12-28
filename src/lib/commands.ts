import { SERVICES } from "./services";
import { rankSearch } from "./search";

export function searchCommands(query: string, localWorkspace: boolean) {
  const choices = [
    { label: "Open ZeroThink", hint: "Local research and evidence maps", view: "zerothink" },
    { label: "Open ZNotes", hint: "Private on-device notes", view: "notes" },
    { label: "Open command center", hint: "Dashboard", view: "home" },
    { label: "Open ZSEC Shield", hint: "Deterministic endpoint security", view: "shield" },
    { label: "Inspect 16-agent lattice", hint: "Autonomy", view: "agents" },
    { label: "Open Browser Pilot", hint: "One-tab governed browser control", view: "pilot" },
    ...SERVICES.map(service => ({
      label: "Open " + service.name,
      hint: localWorkspace ? "Local models · Fit 3 · V14 inspector" : service.eyebrow,
      keywords: localWorkspace ? ["ZMath", "ZChip", "SpectraMind", "GGUF", service.eyebrow] : [],
      view: `service:${service.id}` as const,
    })),
    { label: "Open secure settings", hint: "Configuration", view: "settings" },
  ] as const;
  return rankSearch(choices, query, action => ({
    title: action.label,
    keywords: "keywords" in action ? action.keywords : [],
    description: action.hint,
  }));
}
