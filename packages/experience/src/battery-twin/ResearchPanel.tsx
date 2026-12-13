// The optional PyBaMM reference-cell experiment of the Battery Digital Twin: a local research service
// (python -m battery_service) is contacted only when the researcher asks. Moved unchanged out of BatteryTwin.tsx so the
// guide's electrochemistry lesson can embed the same panel without loading the 3D workspace.
import { useMemo, useState } from "react";
import { probeResearchService, researchServiceUrl, runResearchExperiment, type ResearchResult, type ServiceStatus } from "@cubetwin/core";
import { LineChart } from "../ui/primitives";

/** The optional PyBaMM reference-cell experiment (also embedded in the guide's electrochemistry lesson). */
export function ResearchPanel() {
  const url = useMemo(() => (typeof window === "undefined" ? null : researchServiceUrl(window.location)), []);
  // Contacted only when the researcher asks (no request, and no console error, on an ordinary page load).
  const [status, setStatus] = useState<ServiceStatus | { state: "checking" } | { state: "idle" }>(() => (url ? { state: "idle" } : { state: "unavailable", reason: "The research service runs only next to a locally served page." }));
  const [model, setModel] = useState<"ecm" | "spm" | "spme" | "dfn">("spm");
  const [cRate, setCRate] = useState(1);
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ result?: ResearchResult; error?: string } | null>(null);
  const check = () => { setStatus({ state: "checking" }); void probeResearchService(url).then(setStatus); };
  if (status.state === "checking") return <p className="ct-small" role="status">Looking for the local research service…</p>;
  if (status.state === "idle") return (
    <div className="bt-research">
      <p className="ct-small">PyBaMM reference-cell experiments run in a local research service (<span className="ct-mono">python -m battery_service</span>).</p>
      <button data-analytics-id="battery-twin-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={check}>Connect to the local research service</button>
    </div>
  );
  if (status.state !== "connected") {
    return (
      <div className="bt-research off">
        <p><span className="ct-chip"><i />Research service not connected</span></p>
        <p className="ct-small">{status.reason} {url && <button data-analytics-id="battery-twin-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={check}>Try again</button>} PyBaMM electrochemical experiments (equivalent circuit, single particle, single particle with electrolyte, Doyle–Fuller–Newman) run on a published reference cell in a local service: start <span className="ct-mono">python -m battery_service</span> next to a locally served CubeTwin (the Mac app or <span className="ct-mono">npm run dev</span>). No result is shown without it.</p>
      </div>
    );
  }
  const caps = status.capabilities;
  const m = caps.models.find((x) => x.id === model) ?? caps.models[0]!;
  const set = caps.parameterSets.find((p) => p.id === m.parameterSets[0]);
  const until = set?.lowerCutoffV ?? 3;
  const run = async () => {
    setBusy(true); setOut(null);
    const r = await runResearchExperiment(status.url, { model: m.id, parameterSet: m.parameterSets[0]!, initialSoc: 1, steps: [{ kind: "discharge", cRate, untilV: until }] });
    setOut(r.ok ? { result: r.result } : { error: `${r.kind}: ${r.message}` });
    setBusy(false);
  };
  const res = out?.result;
  return (
    <div className="bt-research">
      <p><span className="ct-chip nominal"><i />Research service connected</span> <span className="ct-small ct-mono">PyBaMM {caps.versions.pybamm} · Python {caps.versions.python}</span></p>
      <div className="bt-row">
        <label>Model<select data-analytics-id="battery-twin-select-1" data-analytics-event="parameter_change" value={model} onChange={(e) => setModel(e.target.value as typeof model)}>{caps.models.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
        <label>Discharge rate (C)<input data-analytics-id="battery-twin-input-1" data-analytics-event="parameter_change" type="number" min={0.1} max={5} step={0.1} value={cRate} onChange={(e) => setCRate(+e.target.value)} /></label>
        <button data-analytics-id="battery-twin-button-3" data-analytics-event="feature_use" type="button" className="ct-btn small" disabled={busy} onClick={() => void run()}>{busy ? "Solving…" : "Run reference cell"}</button>
      </div>
      <p className="bt-disclose ct-small"><b>Reference electrochemical cell, not the CubeTwin battery.</b> Parameter set <span className="ct-mono">{set?.id}</span> ({set?.nominalCapacityAh} Ah nominal, {set?.lowerCutoffV}–{set?.upperCutoffV} V): {set?.relationToHardware}</p>
      {out?.error && <p className="ct-small bt-error" role="alert">{out.error}. No result is shown.</p>}
      {res && (
        <>
          <LineChart title={`PyBaMM ${m.label}, ${set?.id}: voltage`} xLabel="time (min)" yLabel="V" yUnit="V" xUnit="min" fluid height={200}
            series={[{ id: "v", label: "cell voltage (reference cell)", color: "var(--ct-data)", points: res.series.time_s.map((t, i) => ({ x: t / 60, y: res.series.voltage_V[i]! })) }]} />
          <p className="ct-small ct-mono">Run {res.record.runId} · {res.record.termination} · solved in {res.record.runtimeS} s · IDAKLU rtol {caps.tolerances.rtol}, atol {caps.tolerances.atol} · SIMULATED</p>
        </>
      )}
    </div>
  );
}
