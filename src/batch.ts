import { inspect14 } from './v14';
import { zmathNumber } from './inspect.mjs';

export const maxWords = 128;
export const maxPaste = 4096;

export function inspectBatch(input: string) {
  if (input.length > maxPaste) return { error: 'Use at most 4,096 characters.' } as const;
  const cells = input.trim() ? input.trim().split(/[\s,;]+/u).filter(Boolean) : [];
  if (cells.length > maxWords) return { error: 'Inspect up to 128 words at a time.' } as const;
  const counts = { exact: 0, possible: 0, unresolved: 0, invalid: 0 };
  const rows = cells.map((text, i) => {
    const base = { index: i + 1, text };
    if (!/^[01]{14}$/.test(text)) {
      counts.invalid++;
      return { ...base, raw: null, label: 'Expected 14 bits' };
    }
    const raw = parseInt(text, 2);
    const status = zmathNumber('inspection_status', raw);
    const value = inspect14(raw);
    if (status === 3 || !value) {
      counts.unresolved++;
      return { ...base, raw, label: 'No candidate' };
    }
    if (!status) {
      counts.exact++;
      return { ...base, raw, label: 'Exact · payload ' + value.payload };
    }
    counts.possible++;
    return { ...base, raw, label: 'Possible ' + value.payload + ' · ' + status + (status === 1 ? ' bit' : ' bits') };
  });
  return { counts, rows } as const;
}
