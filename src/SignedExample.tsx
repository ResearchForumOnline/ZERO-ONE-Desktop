import { useState } from "react";
import { bits14, signedExample } from "./v14";

const start = [3, -4, -5, 2] as const;
const options = Array.from({ length: 32 }, (_, i) => i - 16);

export default function SignedExample({ inspect }: { inspect: (word: number) => void }) {
  const [data, setData] = useState<number[]>([...start]);
  const result = signedExample(data[0], data[1], data[2], data[3]);
  const operand = (index: number, name: string, word: number) =>
    <div className="v14-operand">
      <label>{name}
        <select aria-label={name} value={data[index]} onChange={e => {
          const value = Number(e.target.value);
          setData(previous => previous.map((item, i) => i === index ? value : item));
        }}>
          {options.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
      <button type="button" aria-label={`Inspect ${name} as V14 · ${bits14(word)}`}
        onClick={() => inspect(word)}>{bits14(word)}</button>
    </div>;

  return <div className="v14-example">
    <h3>Try a signed dot product</h3>
    <p>Each input uses ZMath two’s complement. Each weight uses ZChip offset 16.
      Pick values from −16 to 15. Select any binary word to inspect it above.</p>
    {result && <>
      <div className="v14-pairs">
        {result.pairs.map(({ inputWord, weightWord, product }, i) =>
          <div className="v14-pair" key={i}>
            {operand(i, `Input ${i + 1}`, inputWord)}
            {operand(i + 2, `Weight ${i + 1}`, weightWord)}
            <div className="v14-term">{data[i]} × {data[i + 2]} = <b>{product}</b></div>
          </div>)}
      </div>
      <div className="v14-total">
        <output aria-live="polite" aria-atomic="true">Dot product <strong>{result.score}</strong></output>
        <button type="button" className="secondary-action" onClick={() => setData([...start])}>Reset example</button>
      </div>
      <details className="v14-compare">
        <summary>Compare signed weights</summary>
        <p>What if both ZChip weights were read as ZMath two’s complement? The stored bits stay the same.</p>
        <button type="button" className="secondary-action" onClick={() => setData([1, 1, 1, -1])}>Try cancellation</button>
        <div role="status" aria-live="polite" aria-atomic="true">
          {result.pairs.map((pair, i) =>
            <div className="v14-term" key={i}>
              <span>Term {i + 1} · {pair.product}</span>
              <span>Misread {data[i]} × {pair.misreadWeight} = <b>{pair.misreadProduct}</b></span>
            </div>)}
          <div className="v14-total"><span>Correct <strong>{result.score}</strong></span>
            <span>Misread <strong>{result.misreadScore}</strong></span></div>
          <p>{result.comparison === 1
            ? "Both products changed. The errors cancel. Change Input 1 to see the totals separate."
            : result.comparison === 0
            ? "Both inputs are zero, so all products stay zero."
            : "The totals differ. Check how each weight was encoded."}</p>
        </div>
      </details>
    </>}
  </div>;
}
