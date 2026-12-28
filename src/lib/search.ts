import { advanceMatch, relevance } from "./search-table";

export interface SearchFields {
  title: string;
  keywords?: readonly string[];
  description: string;
}

// Text stays in the renderer. The two ZMath tables only receive small integer flags.
function fold(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/[-‐‑–—_]+/g, " ")
    .replace(/\s+/g, " ").trim()
    .replace(/\b(fit|v) (\d+)\b/g, "$1$2")
    .replace(/\bz (chip|math|notes|sec)\b/g, "z$1")
    .replace(/\bopen zero\b/g, "openzero")
    .replace(/\bzero think\b/g, "zerothink")
    .replace(/\btalk to ai\b/g, "talktoai");
}

export function rankSearch<T>(entries: readonly T[], input: string, fields: (item: T) => SearchFields): T[] {
  if (!input.trim()) return [...entries];
  const query = fold(input);
  if (!query) return [];
  const terms = [...new Set(query.split(" "))];
  const ranked: { item: T; score: number }[] = [];
  for (const item of entries) {
    const source = fields(item);
    const title = fold(source.title);
    const tags = fold((source.keywords ?? []).join(" "));
    const body = fold(source.description);
    const words = " " + title;
    let state = 4;
    for (const term of terms) {
      const flags = Number(words.includes(" " + term)) |
        (Number(title.includes(term)) << 1) |
        (Number(tags.includes(term)) << 2) |
        (Number(body.includes(term)) << 3);
      state = advanceMatch[state][flags];
      if (!state) break;
    }
    const phrase = Number(title === query) |
      (Number(title.startsWith(query)) << 1) |
      (Number(title.includes(query)) << 2) |
      (Number(tags.includes(query) || body.includes(query)) << 3);
    const score = relevance[state][phrase];
    if (score) ranked.push({ item, score });
  }
  // ES2019 stable sort keeps the original order for equal relevance.
  return ranked.sort((a, b) => b.score - a.score).map(row => row.item);
}
