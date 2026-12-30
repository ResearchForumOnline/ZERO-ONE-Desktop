import { it, expect } from 'vitest';
import { inspectBatch } from './batch';
import { inspect14, words, bits14 } from './v14';
import { zmathNumber } from './inspect.mjs';

it('classifies all possible 14-bit inputs with the same uncertainty as the single inspector', () => {
  for (let i=0;i<16384;i++) {
    const result = inspect14(i);
    const status = zmathNumber('inspection_status', i);
    if (status !== (result?.flips ?? 3)) throw Error(String(i));
  }
});
it('keeps leading zeros, invalid input, ordering and repeated entries', () => {
  const texts=[words[4],words[9]^1,words[20]^3,words[4]].map(bits14);
  const result=inspectBatch(texts.join(', \n')+'\n111 0x00');
  expect(result.counts).toEqual({exact:2,possible:2,unresolved:0,invalid:2});
  expect(result.rows?.slice(0,4).map(row => row.text)).toEqual(texts);
  expect(result.rows?.[4].raw).toBeNull();
});
it('accepts the full limit and rejects overflow as a whole', () => {
  expect(inspectBatch(' '.repeat(4097)).error).toBeTruthy();
  expect(inspectBatch('00000000000000 '.repeat(129)).error).toBeTruthy();
  expect(inspectBatch('00000000000000 '.repeat(128)).rows).toHaveLength(128);
  expect(inspectBatch('').rows).toHaveLength(0);
});
