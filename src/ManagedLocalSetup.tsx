import { useCallback, useEffect, useRef, useState } from "react";
import "./managed-local.css";

const busyPhases = new Set(["downloading", "verifying", "starting"]);
const gb = (bytes: number) => `${(bytes / 1_000_000_000).toFixed(2)} GB`;

export function useManagedLocalStatus() {
  const [status, setStatus] = useState<ManagedLocalStatus>({ phase: "idle", detail: "Checking the built-in CPU engine…" });
  const refresh = useCallback(async () => {
    if (!window.zeroOne.getManagedLocalStatus) return;
    try { setStatus(await window.zeroOne.getManagedLocalStatus()); }
    catch (error) { setStatus({ phase: "error", detail: error instanceof Error ? error.message : "Local setup could not be checked." }); }
  }, []);
  useEffect(() => {
    void refresh();
    return window.zeroOne.onManagedLocalStatus?.(setStatus);
  }, [refresh]);
  return { status, refresh };
}

export default function ManagedLocalSetup({ autoStart = false, compact = false, onReady }: { autoStart?: boolean; compact?: boolean; onReady?: () => void }) {
  const { status, refresh } = useManagedLocalStatus();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [choice, setChoice] = useState<boolean | null>(null);
  const fit3 = choice ?? (status.fit3 === true);
  const current = fit3 === Boolean(status.fit3);
  const ready = current && status.phase === "ready";
  const termsAccepted = (current && status.termsAccepted === true) || acceptTerms;
  const automaticAttempt = useRef(false);
  const busy = pending || busyPhases.has(status.phase);
  const total = fit3 ? 30_130_932_032 : 3_416_119_872;
  const completed = current ? status.completed || 0 : 0;
  const percent = Math.max(0, Math.min(100, Math.round(completed / total * 100)));
  const setup = useCallback(async () => {
    if (!window.zeroOne.setupManagedLocal || pending || !termsAccepted) return;
    automaticAttempt.current = true;
    setPending(true); setError("");
    try {
      const result = await (fit3
        ? window.zeroOne.setupManagedLocal({ acceptTerms: termsAccepted, fit3: true })
        : window.zeroOne.setupManagedLocal({ acceptTerms: termsAccepted }));
      if (!result) return;
      setAcceptTerms(false);
      await refresh();
      onReady?.();
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Setup could not finish. Retry when the connection is available."); await refresh(); }
    finally { setPending(false); }
  }, [pending, refresh, onReady, termsAccepted, fit3]);
  useEffect(() => {
    if (!autoStart || choice !== null || fit3 || busy || ready || automaticAttempt.current || !status.termsAccepted) return;
    void setup();
  }, [autoStart, setup, choice, fit3, status.termsAccepted, busy, ready]);
  const heading = ready ? "Your CPU AI is ready" : status.phase === "downloading" ? `Downloading your model · ${percent}%` : status.phase === "verifying" ? "Verifying the model" : status.phase === "starting" ? "Loading the model on your CPU" : busy ? "Preparing local AI" : "Choose your local AI";
  const choose = (next: boolean) => {
    if (fit3 === next) return;
    setChoice(next);
    setAcceptTerms(false);
    setError("");
  };
  const modelTerms = fit3
    ? "https://huggingface.co/shafire/SpectraMind-Q-ZChip-GGUF/blob/2f5f32af3dc60094c353c0866d1c215429d9804d/README.md"
    : "https://huggingface.co/shafire/OpenZero-Gemma4-E2B-Agentic-GGUF/blob/5e7205c17e2ed3085a45416da01add508be357e7/README.md";
  return <section className={`managed-local-card ${compact ? "compact" : ""}`} aria-label="Built-in CPU AI setup" aria-busy={busy}>
    <div className="managed-local-title"><span aria-hidden="true">Ø</span><div><p>OPENZERO · BUILT-IN CPU ENGINE</p><h2>{heading}</h2></div><span className="managed-local-phase">{current ? status.phase.toUpperCase() : "SELECTED"}</span></div>
    <div role="group" aria-label="Local model" className="local-model-choices">
      <button type="button" aria-pressed={!fit3} disabled={busy} onClick={() => choose(false)}>Gemma4 E2B<small>Lightweight · 3.42 GB download</small></button>
      <button type="button" aria-pressed={fit3} disabled={busy} onClick={() => choose(true)}>SpectraMind Q · Fit 3<small>Use your ZChip file · 30.13 GB</small></button>
    </div>
    <p>{fit3 ? <>Select <code>SpectraMind-Q-ZChip-Fit3-UD-IQ3_S.gguf</code> from TalkToAi Code or a verified ZChip recovery. ZERO ONE checks it in place. Choose it again each time you open the app.</> : "The built-in CPU engine runs OpenZero Gemma4 E2B locally. No API key, GPU or separate runtime installation is needed."}</p>
    {!compact && <div className="managed-local-facts"><span>{fit3 ? "16 GB RAM minimum · 32 GB or more recommended" : "8 GB RAM minimum"}</span><span>Prompts stay on this computer in local mode</span></div>}
    <p role="status" aria-live="polite">{error || (!current ? (status.phase === "ready" ? "Starting this model will release the active model." : "") : status.detail || status.message)}</p>
    {status.phase === "downloading" && <><progress max={100} value={percent} aria-label="Model download progress" /><small>{gb(completed)} of {gb(total)}</small></>}
    {status.phase === "verifying" && <small>The full SHA-256 hash is checked before the model is used.</small>}
    {fit3 && current && status.phase === "verifying" && <><progress max={total} value={completed} aria-label="Fit 3 verification progress" /><small>{gb(completed)} of {gb(total)} checked</small></>}
    {status.phase === "starting" && <small>Loading can take time on older processors. This is a real local process; the app remains usable.</small>}
    {!(current && status.termsAccepted) && !busy && !ready && <div className="managed-local-terms">
      <p>{fit3 ? "SpectraMind Q weights have their own terms." : "Model weights have Google Gemma and OpenZero Community Source terms, separate from the app’s Apache license."}</p>
      <button type="button" className="secondary-action" onClick={() => void window.zeroOne.openExternal(modelTerms)}>Review model terms</button>
      <label><input type="checkbox" checked={acceptTerms} onChange={event => setAcceptTerms(event.target.checked)} /> I have reviewed and accept the model terms{fit3 ? "." : ` and the one-time ${gb(total)} download.`}</label>
    </div>}
    <div className="managed-local-actions">
      {!ready && <button type="button" className="primary-action" disabled={busy || !termsAccepted} onClick={() => void setup()}>{busy ? "Setting up…" : fit3 ? "Choose Fit 3 file" : error || status.phase === "error" || status.phase === "cancelled" ? "Retry CPU setup" : "Set up my CPU AI"}</button>}
      {busy && <button type="button" className="secondary-action" onClick={async () => { await window.zeroOne.cancelManagedLocalSetup(); await refresh(); }}>Cancel setup</button>}
      {status.phase === "ready" && <button type="button" className="secondary-action" onClick={async () => { await window.zeroOne.stopManagedLocal(); await refresh(); }}>Release model memory</button>}
      <button type="button" className="secondary-action" disabled={busy} onClick={() => void refresh()}>Check status</button>
    </div>
    {!compact && <small>{fit3 ? "Only the pinned Fit 3 revision is supported. No model download or copy is made." : "Model weights are downloaded from a pinned Hugging Face revision and verified."} Large requests can be slow on a CPU. You can choose your own server or API profile in the Vault.</small>}
  </section>;
}
