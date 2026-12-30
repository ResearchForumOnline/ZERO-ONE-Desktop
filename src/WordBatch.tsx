import { useMemo, useState } from 'react';
import { bits14, words } from './v14';
import { inspectBatch } from './batch';

export default function WordBatch({ inspect }: { inspect: (word: string) => void }) {
  const [text, setText] = useState('');
  const result = useMemo(() => inspectBatch(text), [text]);
  return <details className="word-batch">
    <summary>Check a list of V14 words</summary>
    <p>Paste up to 128 words separated by spaces, commas or line breaks. Suggestions assume at most two flipped bits. Your original words stay unchanged.</p>
    <label>Binary words<textarea rows={3} spellCheck={false} autoComplete="off" autoCorrect="off"
      placeholder="One word per line" value={text} onChange={e => setText(e.currentTarget.value)} /></label>
    <div className="word-tools">
      <button type="button" onClick={() => setText([words[4], words[9] ^ 1, words[20] ^ 3].map(bits14).join('\n'))}>Try a sample</button>
      <button type="button" disabled={!text} onClick={() => setText('')}>Clear</button>
    </div>
    {'error' in result ? <p role="alert">{result.error}</p> : result.rows.length > 0 && <>
      <p role="status">{result.counts.exact} exact · {result.counts.possible} possible · {result.counts.unresolved} unresolved · {result.counts.invalid} invalid</p>
      <ol>{result.rows.map(row => <li key={row.index}>
        <button type="button" disabled={row.raw === null} onClick={() => inspect(row.text)}
          aria-label={'Inspect word ' + row.index + ', ' + row.label}>
          <code>{row.text.slice(0, 24)}{row.text.length > 24 ? '…' : ''}</code><span>{row.label}</span>
        </button></li>)}</ol>
    </>}
  </details>;
}
