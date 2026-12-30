import { useRef, useState } from "react";
import { bits14, changedBit, flipBit, inspect14, inspectEdit, words } from "./v14";
import WordBatch from "./WordBatch";
import SignedExample from "./SignedExample";
import source from "../zmath/inspect.zm?raw";
import "./v14.css";

export default function V14Panel() {
  const [payload, setPayload] = useState(16);
  const [tracking, setTracking] = useState(true);
  const binaryField = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(bits14(words[16]));
  const raw = /^[01]{14}$/.test(draft) ? parseInt(draft, 2) : -1;
  const edit = inspectEdit(raw, tracking ? payload : null);
  const result = edit?.candidate;
  const reset = (p: number) => {
    setPayload(p);
    setTracking(true);
    setDraft(bits14(words[p]));
  };
  const toggle = (position: number) => {
    const next = flipBit(raw, position);
    if (next === null) return;
    if (!tracking && result?.flips === 0) {
      setPayload(result.payload);
      setTracking(true);
    }
    setDraft(bits14(next));
  };
  return <section className="managed-local-card v14" aria-label="ZMath V14 inspector">
    <div className="managed-local-title"><div><p>ZMATH · OFFLINE</p><h2>Inspect a V14 word</h2></div></div>
    <p>Choose a 5-bit payload, paste 14 binary digits, or flip individual bits to see how recovery works.</p>
    <div className="v14-controls">
      <label>Encode payload<select value={payload} onChange={e => reset(Number(e.target.value))}>
        {words.map((word, i) => <option key={word} value={i}>{i}</option>)}
      </select></label>
      <label>Binary word<input ref={binaryField} type="text" spellCheck={false} autoComplete="off" value={draft} aria-invalid={raw < 0}
        onChange={e => { setTracking(false); setDraft(e.target.value.replace(/\s/g, "")); }} /></label>
      <button type="button" className="secondary-action" onClick={() => reset(payload)}>Reset bits</button>
    </div>
    {raw >= 0 && <div className="v14-bits" role="group" aria-label="Flip bits from highest to lowest">
      {Array.from(draft, (bit, i) => {
        const position = 13 - i;
        const changed = changedBit(edit?.mask ?? 0, position);
        return <button type="button" key={i} aria-label={`Bit ${position}${changed ? ", different" : ""}`} aria-pressed={bit === "1"}
          className={changed ? "different" : ""}
          onClick={() => toggle(position)}>{bit}</button>;
      })}
    </div>}
    <div role="status" aria-live="polite">
      {raw < 0 ? <p>Enter exactly 14 digits using only 0 and 1.</p> : tracking && edit && !result
        ? <p>{edit.flips} bits differ from payload {payload}. That exceeds the two-bit limit. Undo a highlighted change or reset the bits.</p>
        : !result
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
    <WordBatch inspect={word => {
      setTracking(false);
      setDraft(word);
      binaryField.current?.focus();
    }} />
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
