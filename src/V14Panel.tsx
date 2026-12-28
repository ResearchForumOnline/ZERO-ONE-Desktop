import { useRef, useState } from "react";
import { bits14, inspect14, words } from "./v14";
import SignedExample from "./SignedExample";
import source from "../zmath/inspect.zm?raw";
import "./v14.css";

export default function V14Panel() {
  const [payload, setPayload] = useState(16);
  const binaryField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(bits14(words[16]));
  const raw = /^[01]{14}$/.test(draft) ? parseInt(draft, 2) : -1;
  const result = inspect14(raw);
  const reset = (p: number) => {
    setPayload(p);
    setDraft(bits14(words[p]));
  };
  return <section className="managed-local-card v14" aria-label="ZMath V14 inspector">
    <div className="managed-local-title"><div><p>ZMATH · OFFLINE</p><h2>Inspect a V14 word</h2></div></div>
    <p>Choose a 5-bit payload, paste 14 binary digits, or flip individual bits to see how recovery works.</p>
    <div className="v14-controls">
      <label>Encode payload<select value={payload} onChange={e => reset(Number(e.target.value))}>
        {words.map((word, i) => <option key={word} value={i}>{i}</option>)}
      </select></label>
      <label>Binary word<input ref={binaryField} type="text" spellCheck={false} autoComplete="off" value={draft} aria-invalid={raw < 0}
        onChange={e => setDraft(e.target.value.replace(/\s/g, ""))} /></label>
      <button type="button" className="secondary-action" onClick={() => reset(payload)}>Reset bits</button>
    </div>
    {raw >= 0 && <div className="v14-bits" role="group" aria-label="Flip bits from highest to lowest">
      {Array.from(draft, (bit, i) => {
        const mask = 1 << (13 - i);
        return <button type="button" key={i} aria-label={`Bit ${13 - i}`} aria-pressed={bit === "1"}
          className={result && (result.mask & mask) ? "different" : ""}
          onClick={() => setDraft(bits14(raw ^ mask))}>{bit}</button>;
      })}
    </div>}
    <div role="status" aria-live="polite">
      {raw < 0 ? <p>Enter exactly 14 digits using only 0 and 1.</p> : !result
        ? <p>Word {raw} has no candidate within two bit flips.</p>
        : <>
          <p>{result.flips === 0 ? `Valid word · ${raw}` : `Possible original · ${bits14(result.word)} · ${result.flips} bit${result.flips === 1 ? "" : "s"} different`}</p>
          <div className="managed-local-facts">
            <span>Payload <b>{result.payload}</b></span>
            <span>ZChip offset16 <b>{result.offset16}</b></span>
            <span>ZMath twos5 <b>{result.twos5}</b></span>
          </div>
          {result.flips > 0 && <button type="button" className="secondary-action" onClick={() => reset(result.payload)}>Use candidate here</button>}
        </>}
    </div>
    <p>Recovery assumes at most two flipped bits. A different valid word can pass this check. Compare with a trusted original before relying on it.</p>
    <SignedExample inspect={word => {
      const selected = inspect14(word);
      if (selected?.flips === 0) {
        reset(selected.payload);
        binaryField.current?.focus();
      }
    }} />
    <details><summary>Show ZMath code and credits</summary>
      <p>The app runs this ZMath program locally as bundled JavaScript. Its example uses the initial values.</p>
      <pre tabIndex={0} aria-label="ZMath inspector source">{source}</pre>
      <small>Word table adapted to integer payloads from Shafaet Brady Hussain, Quantum Seal V (2026), doi:10.5281/zenodo.25464668. CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/</small>
    </details>
  </section>;
}
