import { useAnalyticsEvent } from "../../../analytics/src/react";
import { trackEvent, trackOperation } from "../../../analytics/src";
// CubeTwin — Battery Digital Twin, B1 workspace: the existing CT-REF-3U Battery Pack (registry geometry, tree and
// Engineering Inspector, reused unchanged) operated by the CubeTwin circuit and BMS model, with an optional PyBaMM
// reference-cell experiment from a local research service. One run is the single authoritative state: the 3D
// selection, the component state, the circuit view, the charts, the events, the ledger and the export all read
// the same sample at the same time t. Nothing is shown that a model did not compute.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  BALANCING_OHM, CIRCUIT_BMS_MODEL, CLOSED, DEFAULT_CONFIG, REFERENCE_BMS, UNSPECIFIED, configWarnings, hardwareById, probeResearchService,
  quantityDefinitions, researchServiceUrl, runPackTwin, runResearchExperiment, runToCsv, runToJson, validateConfig,
  type PackTwinConfig, type ProtocolStep, type ResearchResult, type ServiceStatus, type SwitchState, type TwinRun, type TwinSample,
} from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import HardwareTree from "../hardware/HardwareTree";
import Inspector, { type Tab } from "../hardware/Inspector";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Gauge } from "../design/widgets";
import { ClockTimeline, useClockTime, usePlaybackClock } from "../learn/lab";
import CircuitView from "./CircuitView";
import "./battery-twin.css";

type Workspace = "hardware" | "operate";
type Preset = "discharge" | "cccv" | "pulse";

const inBattery = (id: string | null): boolean => {
  for (let r = id ? hardwareById(id) : null, k = 0; r && k < 8; r = hardwareById(r.parent ?? ""), k++) if (r.id === "battery") return true;
  return false;
};
const initialSelection = () => {
  if (typeof window === "undefined") return "battery";
  const id = decodeURIComponent(window.location.hash.slice(1));
  return inBattery(id) ? id : "battery";
};
const EVENT_LABEL: Record<string, string> = {
  overVoltage: "Over-voltage fault", underVoltage: "Under-voltage fault", overCurrentDischarge: "Discharge over-current (latched)", overCurrentCharge: "Charge over-current (latched)",
  overTemperature: "Over-temperature fault", underTemperatureCharge: "Charge blocked (cold)", "charge-start": "CC/CV charge started", "charge-terminated": "Charge terminated (C/20)", "cv-entry": "Constant-voltage phase",
};
const fmt = (v: number, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : "—");
const sampleAt = (s: readonly TwinSample[], t: number) => {
  let lo = 0, hi = s.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m]!.tS <= t) lo = m; else hi = m - 1; }
  return s[lo];
};

function stepsFor(p: Preset, f: { currentA: number; minutes: number; restMin: number; pulseA: number; pulseS: number; pulseRestS: number; pulses: number; hours: number }): ProtocolStep[] {
  if (p === "cccv") return [{ kind: "charge-cccv", durationS: Math.round(f.hours * 3600 / 5) * 5 }];
  if (p === "pulse") return [{ kind: "profile", segments: Array.from({ length: f.pulses }, () => [{ currentA: f.pulseA, durationS: f.pulseS }, { currentA: 0, durationS: f.pulseRestS }]).flat() }];
  return [{ kind: "discharge", currentA: f.currentA, durationS: Math.round(f.minutes * 60 / 5) * 5 }, ...(f.restMin > 0 ? [{ kind: "rest" as const, durationS: Math.round(f.restMin * 60 / 5) * 5 }] : [])];
}

function download(name: string, text: string, type: string) {
  trackEvent("experiment_export", { experiment_name: "battery-twin", file_type: type === "text/csv" ? "csv" : "json" });
  trackEvent("file_download", { feature_name: "battery-twin", file_type: type === "text/csv" ? "csv" : "json" });
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** What the run says about one registry component at the current sample. Unmodelled behaviour is stated. */
function ComponentState({ id, s, run }: { id: string; s: TwinSample | undefined; run: TwinRun | null }) {
  const r = hardwareById(id);
  if (!run || !s) return <p className="ct-small">Run an experiment in <b>Operate</b> to see this component's state.</p>;
  const cell = /^battery:B([12])/.exec(id);
  const rows: [string, ReactNode][] = [];
  const temp = run.record.boundaryConditions.cellTemperatureC;
  if (id === "battery" || id === "battery:J901") rows.push(["Pack voltage", `${fmt(s.packV)} V`], ["Pack current", `${fmt(s.iA)} A`], ["Pack power", `${fmt(s.packPowerW)} W`], ["Pack SOC (lowest cell)", `${fmt(s.socPack * 100, 1)} %`]);
  if (cell) { const k = Number(cell[1]) - 1; rows.push(["Cell voltage", `${fmt(s.cellV[k]!)} V`], ["SOC (charge)", `${fmt(s.soc[k]! * 100, 2)} %`], ["SOC (energy)", `${fmt(s.socEnergy[k]! * 100, 2)} %`], ["RC overpotential", `${fmt(s.v1V[k]! * 1000, 1)} mV`], ["Series current", `${fmt(s.iA)} A`]); }
  if (id === "bms" || id === "battery:U1") rows.push(["BMS mode", s.mode], ["Charge FET (Q1)", s.chargeFet ? "on" : "off"], ["Discharge FET (Q2)", s.dischargeFet ? "on" : "off"]);
  if (id === "battery:Q1") rows.push(["State", s.chargeFet ? "on (conducting)" : "off (open)"], ["Ratings", "Not specified"]);
  if (id === "battery:Q2") rows.push(["State", s.dischargeFet ? "on (conducting)" : "off (open)"], ["Ratings", "Not specified"]);
  if (id === "battery:R1") rows.push(["Current", `${fmt(s.iA)} A`], ["Sense voltage I·R", `${fmt(s.iA * 5, 2)} mV`], ["Basis", "model current × registry value 5 mΩ (assumption)"]);
  if (id === "battery:F1" || id.startsWith("battery/strip")) rows.push(["Current", `${fmt(s.iA)} A`], ["Resistance", "Not modelled (not specified)"]);
  if (id === "battery:R2" || id === "battery:Q3") rows.push(["Balancing cell 1", s.balancing[0] ? "bleeding" : "off"], ["Bleed resistance", `${run.record.parameters.balancingOhm} Ω (configured)`]);
  if (id === "battery:R3" || id === "battery:Q4") rows.push(["Balancing cell 2", s.balancing[1] ? "bleeding" : "off"], ["Bleed resistance", `${run.record.parameters.balancingOhm} Ω (configured)`]);
  if (id === "battery:RT1" || id === "battery:RT2") rows.push(["Cell temperature", `${temp} °C — configured input, not computed or measured`]);
  if (id === "battery:HTR1" || id === "thermal-heater-battery") rows.push(["Heater", "Not modelled by the circuit model (isothermal). The mission engine's thermostat is off in the reference mission."]);
  if (!rows.length) rows.push(["Behaviour", "None modelled for this part in the circuit and BMS model."]);
  return (
    <dl className="bt-state">
      <div className="bt-state-head"><span className="ct-chip data"><i />SIMULATED</span><span className="ct-small">t = {fmt(s.tS / 60, 1)} min · {r?.name ?? id}</span></div>
      {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="ct-mono">{v}</dd></div>)}
    </dl>
  );
}

function ResearchPanel() {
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

function Stat({ label, value, unit, note, tone, small }: { label: string; value: string; unit: string; note?: string; tone?: "fault"; small?: boolean }) {
  return (
    <div className={`ct-stat sm bt-stat${tone ? ` ${tone}` : ""}${small ? " word" : ""}`}>
      <span className="ct-stat-label">{label}</span>
      <span className="ct-stat-value">{value}{unit && <small>{unit}</small>}</span>
      {note && <span className="bt-stat-note">{note}</span>}
    </div>
  );
}

function ChartCard({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return <section data-analytics-section="battery-twin-section-1" className="bt-card ct-glass bt-chart"><div className="bt-card-head"><h3 className="bt-card-title">{title}</h3><span className="bt-card-note">{note}</span></div>{children}</section>;
}

export default function BatteryTwin({ nav }: { nav?: ReactNode }) {
  const webgl = useWebGL();
  const reducedMotion = useReducedMotion();
  // A link from a component (the Explorer's "Launch Battery Digital Twin") opens the Hardware workspace with that
  // component selected; ?ws= keeps the workspace across a reload.
  const [ws, setWs] = useState<Workspace>(() => {
    if (typeof window === "undefined") return "operate";
    const q = new URLSearchParams(window.location.search).get("ws");
    return q === "hardware" || q === "operate" ? q : window.location.hash.length > 1 ? "hardware" : "operate";
  });
  const [selected, setSelected] = useState<string>(initialSelection);
  const [tab, setTab] = useState<Tab>("Overview");
  useAnalyticsEvent("component_select", { component_name: selected });
  const [focusNonce, setFocusNonce] = useState(0);
  const [isolate, setIsolate] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [preset, setPreset] = useState<Preset>("discharge");
  const [form, setForm] = useState({ currentA: 1.4, minutes: 60, restMin: 15, pulseA: 2.8, pulseS: 60, pulseRestS: 120, pulses: 10, hours: 3 });
  const [soc, setSoc] = useState<[number, number]>([0.9, 0.9]);
  const [temperatureC, setTemperatureC] = useState(20);
  const [cells, setCells] = useState<PackTwinConfig["cells"]>("reference");
  const [balancingOhm, setBalancingOhm] = useState<number>(BALANCING_OHM.model);
  const config: PackTwinConfig = useMemo(() => ({ ...DEFAULT_CONFIG, initialSoc: soc, temperatureC, cells, balancingOhm, steps: stepsFor(preset, form) }), [soc, temperatureC, cells, balancingOhm, preset, form]);
  const errors = validateConfig(config);
  const warnings = configWarnings(config);
  const [run, setRun] = useState<TwinRun | null>(null);
  const [ranWith, setRanWith] = useState<string>("");
  const stale = !!run && ranWith !== JSON.stringify(config);
  const end = run?.samples.at(-1)?.tS ?? 0;
  const pb = usePlaybackClock(end, { speed: 60 });
  const t = useClockTime(pb.clock);
  const s = run ? sampleAt(run.samples, t) : undefined;
  const sw: SwitchState = s ? { ...CLOSED, chargeFet: s.chargeFet, dischargeFet: s.dischargeFet, balance1: s.balancing[0]!, balance2: s.balancing[1]! } : CLOSED;

  useEffect(() => { // the selected component is the URL hash, as in the Hardware Explorer; the workspace is ?ws=
    const want = `${window.location.pathname}?ws=${ws}#${encodeURIComponent(selected)}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== want) window.history.replaceState(null, "", want);
  }, [selected, ws]);
  const go = () => { trackEvent("experiment_start", { experiment_name: "battery-twin" }); const r = trackOperation(() => runPackTwin(config), "battery-twin"); trackEvent("experiment_complete", { experiment_name: "battery-twin", completion_status: "completed" }); setRun(r); setRanWith(JSON.stringify(config)); pb.clock.set(0); };
  useEffect(() => { go(); /* first run with the defaults */ }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const series = (pick: (x: TwinSample) => number, id: string, label: string, color: string, dashed?: boolean) =>
    ({ id, label, color, dashed, points: (run?.samples ?? []).filter((_, i, a) => a.length < 1500 || i % Math.ceil(a.length / 1500) === 0).map((x) => ({ x: x.tS / 60, y: pick(x) })) });
  const L = run?.ledger;
  const wh = (j: number) => (Math.abs(j / 3600) < 5e-5 ? "0.0000" : fmt(j / 3600, 4));
  const selectedName = hardwareById(selected)?.name ?? selected;

  return (
    <div className="bt" data-ws={ws}>
      {nav}
      <header className="bt-head">
        <div className="bt-head-main">
          <p className="ct-eyebrow">Subsystem 01 · CT-REF-3U battery pack · two cells in series, one BMS</p>
          <h1 className="bt-title">Battery Digital Twin</h1>
          <p className="bt-sub">Physics-Based Battery Engineering, Simulation &amp; Experimental Research</p>
          <div className="bt-chips">
            <span className="ct-chip data"><i />{CIRCUIT_BMS_MODEL.label}</span>
            <span className="ct-chip"><i />Mode · Simulation</span>
            <span className="ct-chip"><i />Physical battery · not connected</span>
            <span className={`ct-chip ${stale ? "warning" : run?.record.status === "completed" ? "nominal" : ""}`}><i />{run ? (stale ? "Inputs changed · run to update" : `Run ${run.record.runId}`) : "No run yet"}</span>
          </div>
        </div>
        <div className="ct-seg bt-ws" role="radiogroup" aria-label="Workspace">
          {(["hardware", "operate"] as const).map((w) => <button data-analytics-id="battery-twin-button-4" data-analytics-event="view_mode_change" key={w} type="button" role="radio" aria-checked={ws === w} aria-label={`${w === "hardware" ? "Hardware" : "Operate"} workspace`} onClick={() => setWs(w)}>{w === "hardware" ? "Hardware" : "Operate"}</button>)}
        </div>
      </header>

      {ws === "hardware" ? (
        <div className="bt-hw">
          <aside className="bt-tree" aria-label="Hardware hierarchy"><HardwareTree selected={selected} hovered={null} onSelect={setSelected} onHover={() => {}} /></aside>
          <section data-analytics-section="battery-twin-section-2" className="bt-stage" aria-label="3D battery pack">
            <FullscreenFrame label="battery pack model" className="bt-fs">
              {webgl ? (
                <HardwareStage label={`CT-REF-3U battery pack, ${selectedName} selected.`} className="bt-canvas" focus={selected} focusNonce={focusNonce}
                  isolate={isolate ? "battery" : null} isolateMode="hide" revealInternals={reveal} reducedMotion={reducedMotion} selected={null} selectedPart={selected}
                  onSelectPart={(id) => { if (id && inBattery(id)) setSelected(id); }} onHoverPart={() => {}} showHarness={false} />
              ) : <div className="ctk-fallback"><p>3D needs WebGL, which this browser has turned off. The hierarchy, state and inspector still work.</p></div>}
              {run && run.samples.length > 0 && <div className="bt-dock"><ClockTimeline pb={pb} label="Simulation time" step={run.record.solver.dtS} reducedMotion={reducedMotion} format={(x) => `${(x / 60).toFixed(1)} min`} /></div>}
            </FullscreenFrame>
          </section>
          <aside className="bt-side" aria-label="Component state and engineering inspector">
            <h2 className="bt-h">Operating state</h2>
            <ComponentState id={selected} s={s} run={run} />
            <Inspector id={selected} tab={tab} onTab={setTab} onSelect={setSelected} onHover={() => {}} result={null} params={null} t={0}
              actions={{ focus: () => setFocusNonce((n) => n + 1), isolate: () => setIsolate((v) => !v), isolated: isolate, reveal: () => setReveal((v) => !v), revealed: reveal, cutaway: () => {}, cut: false }} />
          </aside>
        </div>
      ) : (
        <div className="bt-op">
          <section data-analytics-section="battery-twin-section-3" className="bt-config ct-glass" aria-label="Experiment configuration">
            <h2 className="bt-h">Protocol</h2>
            <div className="ct-seg bt-proto" role="radiogroup" aria-label="Protocol">
              {([["discharge", "Discharge"], ["cccv", "CC/CV charge"], ["pulse", "Pulses"]] as const).map(([k, l]) => <button data-analytics-id="battery-twin-button-5" data-analytics-event="feature_use" key={k} type="button" role="radio" aria-checked={preset === k} onClick={() => setPreset(k)}>{l}</button>)}
            </div>
            <div className="bt-fields">
              {preset === "discharge" && <>
                <label>Current (A)<input data-analytics-id="battery-twin-input-2" data-analytics-event="parameter_change" type="number" min={0.1} max={6} step={0.1} value={form.currentA} onChange={(e) => setForm({ ...form, currentA: +e.target.value })} /></label>
                <label>Duration (min)<input data-analytics-id="battery-twin-input-3" data-analytics-event="parameter_change" type="number" min={1} max={1440} value={form.minutes} onChange={(e) => setForm({ ...form, minutes: +e.target.value })} /></label>
                <label>Rest after (min)<input data-analytics-id="battery-twin-input-4" data-analytics-event="parameter_change" type="number" min={0} max={600} value={form.restMin} onChange={(e) => setForm({ ...form, restMin: +e.target.value })} /></label>
              </>}
              {preset === "cccv" && <label>Duration (h)<input data-analytics-id="battery-twin-input-5" data-analytics-event="parameter_change" type="number" min={0.25} max={12} step={0.25} value={form.hours} onChange={(e) => setForm({ ...form, hours: +e.target.value })} /></label>}
              {preset === "pulse" && <>
                <label>Pulse current (A)<input data-analytics-id="battery-twin-input-6" data-analytics-event="parameter_change" type="number" min={0.1} max={6} step={0.1} value={form.pulseA} onChange={(e) => setForm({ ...form, pulseA: +e.target.value })} /></label>
                <label>Pulse (s)<input data-analytics-id="battery-twin-input-7" data-analytics-event="parameter_change" type="number" min={5} step={5} value={form.pulseS} onChange={(e) => setForm({ ...form, pulseS: +e.target.value })} /></label>
                <label>Rest (s)<input data-analytics-id="battery-twin-input-8" data-analytics-event="parameter_change" type="number" min={5} step={5} value={form.pulseRestS} onChange={(e) => setForm({ ...form, pulseRestS: +e.target.value })} /></label>
                <label>Pulses<input data-analytics-id="battery-twin-input-9" data-analytics-event="parameter_change" type="number" min={1} max={200} value={form.pulses} onChange={(e) => setForm({ ...form, pulses: +e.target.value })} /></label>
              </>}
              <p className="bt-group">Initial conditions</p>
              <label>Initial SOC B1 (%)<input data-analytics-id="battery-twin-input-10" data-analytics-event="parameter_change" type="number" min={0} max={100} value={Math.round(soc[0] * 100)} onChange={(e) => setSoc([+e.target.value / 100, soc[1]])} /></label>
              <label>Initial SOC B2 (%)<input data-analytics-id="battery-twin-input-11" data-analytics-event="parameter_change" type="number" min={0} max={100} value={Math.round(soc[1] * 100)} onChange={(e) => setSoc([soc[0], +e.target.value / 100])} /></label>
              <label>Cell temperature (°C, input)<input data-analytics-id="battery-twin-input-12" data-analytics-event="parameter_change" type="number" min={-40} max={85} value={temperatureC} onChange={(e) => setTemperatureC(+e.target.value)} /></label>
              <p className="bt-group">Model configuration</p>
              <label className="wide">Cells<select data-analytics-id="battery-twin-select-2" data-analytics-event="parameter_change" value={cells} onChange={(e) => setCells(e.target.value as PackTwinConfig["cells"])}><option value="reference">Reference spread (seeded)</option><option value="identical">Identical</option></select></label>
              <label className="wide">Balancing resistor<select data-analytics-id="battery-twin-select-3" data-analytics-event="parameter_change" value={balancingOhm} onChange={(e) => setBalancingOhm(+e.target.value)}>
                <option value={BALANCING_OHM.model}>{BALANCING_OHM.model} Ω · circuit model (legacy)</option><option value={BALANCING_OHM.hardwareRecord}>{BALANCING_OHM.hardwareRecord} Ω · hardware record</option></select></label>
            </div>
            {errors.map((e) => <p key={e} className="ct-small bt-error" role="alert">{e}</p>)}
            {warnings.map((w) => <p key={w} className="ct-small bt-warn">{w}</p>)}
            <button data-analytics-id="battery-twin-button-6" data-analytics-event="feature_use" type="button" className="ct-btn primary bt-runbtn" disabled={errors.length > 0} onClick={go}>{stale ? "Run simulation · inputs changed" : "Run simulation"}</button>
            <p className="ct-small">BMS thresholds are a research configuration (UV {REFERENCE_BMS.uvV} V, OV {REFERENCE_BMS.ovV} V per cell, OC {REFERENCE_BMS.ocDischargeA} A / {REFERENCE_BMS.ocChargeA} A, CC/CV {REFERENCE_BMS.chargeCurrentA} A to {REFERENCE_BMS.chargeVoltageV} V), not data of a BMS IC.</p>
          </section>

          <section data-analytics-section="battery-twin-section-4" className="bt-results" aria-label="Simulation results">
            {run && run.samples.length > 0 && s ? (
              <>
                {stale && <p className="bt-stale" role="status">These results are for the previous inputs. Run the simulation to update them.</p>}
                <div className="bt-card bt-readout ct-glass">
                  <Gauge value={s.socPack} tone={s.iA > 1e-9 ? "discharge" : s.iA < -1e-9 ? "charge" : "idle"} label="Pack state of charge (lowest cell, charge-based)"
                    state={s.iA > 1e-9 ? `discharging ${fmt(s.iA, 2)} A` : s.iA < -1e-9 ? `charging ${fmt(-s.iA, 2)} A` : "at rest"} markers={[]} />
                  <div className="bt-stats">
                    <Stat label="Pack voltage" value={fmt(s.packV, 3)} unit="V" />
                    <Stat label="Pack current" value={fmt(s.iA, 3)} unit="A" note="+ = discharge" />
                    <Stat label="Pack power" value={fmt(s.packPowerW, 2)} unit="W" />
                    <Stat label="Cell B1" value={fmt(s.cellV[0]!, 3)} unit="V" note={`SOC ${fmt(s.soc[0]! * 100, 1)} %${s.balancing[0] ? " · bleeding" : ""}`} />
                    <Stat label="Cell B2" value={fmt(s.cellV[1]!, 3)} unit="V" note={`SOC ${fmt(s.soc[1]! * 100, 1)} %${s.balancing[1] ? " · bleeding" : ""}`} />
                    <Stat label="BMS" value={s.mode.replace("charging-", "charging ")} unit="" small note={`CHG FET ${s.chargeFet ? "on" : "off"} · DSG FET ${s.dischargeFet ? "on" : "off"}`} tone={s.mode === "fault" ? "fault" : undefined} />
                  </div>
                  <p className="bt-readout-foot"><span className="ct-chip data"><i />SIMULATED</span><span className="ct-mono">t = {fmt(s.tS / 60, 1)} min of {fmt(end / 60, 1)} min</span></p>
                </div>
                <div className="bt-card ct-glass">
                  <div className="bt-card-head"><h3 className="bt-card-title">Pack circuit</h3>
                    <p className="bt-legend"><i className="dis" />discharge <i className="chg" />charge <i className="bal" />balancing <i className="open" />open switch <i className="inf" />inferred connection</p></div>
                  <CircuitView state={sw} currentA={s.iA} selected={selected} onSelect={(id) => { setSelected(id); }} />
                  <ClockTimeline pb={pb} label="Simulation time" step={run.record.solver.dtS} reducedMotion={reducedMotion} format={(x) => `${(x / 60).toFixed(1)} min`} />
                </div>
                <div className="bt-charts">
                  <ChartCard title="Cell voltages" note="BMS thresholds: research configuration">
                    <LineChart title="Cell voltages" xLabel="time (min)" yLabel="V" yUnit="V" xUnit="min" fluid height={200} cursor={t / 60}
                      thresholds={[{ y: REFERENCE_BMS.uvV, label: "UV trip", color: "var(--ct-fault)" }, { y: REFERENCE_BMS.chargeVoltageV, label: "CV 4.2 V", color: "var(--ct-warning)" }]}
                      series={[series((x) => x.cellV[0]!, "c1", "B1", "var(--ct-data)"), series((x) => x.cellV[1]!, "c2", "B2", "var(--ct-discharge)", true)]} />
                  </ChartCard>
                  <ChartCard title="Pack current" note="positive in discharge">
                    <LineChart title="Pack current" xLabel="time (min)" yLabel="A" yUnit="A" xUnit="min" fluid height={200} cursor={t / 60}
                      series={[series((x) => x.iA, "i", "pack current", "var(--ct-power)")]} />
                  </ChartCard>
                  <ChartCard title="State of charge" note="charge-based, per cell">
                    <LineChart title="State of charge" xLabel="time (min)" yLabel="%" yUnit="%" xUnit="min" fluid height={200} cursor={t / 60} yMin={0} yMax={100}
                      series={[series((x) => x.soc[0]! * 100, "s1", "B1", "var(--ct-charge)"), series((x) => x.soc[1]! * 100, "s2", "B2", "var(--ct-discharge)", true)]} />
                  </ChartCard>
                  <ChartCard title="Pack power" note="V × I at the terminals">
                    <LineChart title="Pack power" xLabel="time (min)" yLabel="W" yUnit="W" xUnit="min" fluid height={200} cursor={t / 60}
                      series={[series((x) => x.packPowerW, "p", "pack power", "var(--ct-solar)")]} />
                  </ChartCard>
                </div>
              </>
            ) : <p className="ct-small" role="status">{run?.record.status === "invalid" ? run.record.termination : "Computing…"}</p>}
          </section>

          <aside className="bt-run" aria-label="Run record, energy ledger and export">
            <div className="bt-card ct-glass">
            <h2 className="bt-h">Run record</h2>
            {run && <dl className="bt-state">
              <div><dt>Model</dt><dd className="ct-mono">{run.record.model.id} {run.record.model.version}</dd></div>
              <div><dt>Parameters</dt><dd>{run.record.parameterSet.relationToHardware}</dd></div>
              <div><dt>Solver</dt><dd className="ct-mono">step {run.record.solver.dtS} s · events ±{run.record.solver.eventToleranceS} s</dd></div>
              <div><dt>Termination</dt><dd>{run.record.termination}</dd></div>
              <div><dt>Runtime</dt><dd className="ct-mono">{run.record.runtimeMs} ms</dd></div>
            </dl>}
            {L && <>
              <h3 className="bt-h">Energy ledger (exact, Wh)</h3>
              <dl className="bt-state">
                <div><dt>Chemical released</dt><dd className="ct-mono">{wh(L.chemicalJ)}</dd></div>
                <div><dt>At the terminals</dt><dd className="ct-mono">{wh(L.terminalJ)}</dd></div>
                <div><dt>Heat in R0 / R1</dt><dd className="ct-mono">{wh(L.heatR0J)} / {wh(L.heatR1J)}</dd></div>
                <div><dt>RC stored / balancing</dt><dd className="ct-mono">{wh(L.rcStoredJ)} / {wh(L.balanceJ)}</dd></div>
                <div><dt>Closure residual</dt><dd className="ct-mono">{run!.ledgerResidualJ.toExponential(2)} J</dd></div>
              </dl>
            </>}
            {run && run.events.length > 0 && <>
              <h3 className="bt-h">Events</h3>
              <ul className="bt-events">{run.events.map((e, i) => <li key={i}><button data-analytics-id="battery-twin-button-7" data-analytics-event="feature_use" type="button" onClick={() => pb.clock.set(e.tS)} className="ct-mono">{fmt(e.tS / 60, 2)} min</button> {EVENT_LABEL[e.kind] ?? e.kind}</li>)}</ul>
            </>}
            {run && run.samples.length > 0 && <div className="bt-row bt-export">
              <button data-analytics-id="battery-twin-button-8" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => download(`cubetwin-battery-${run.record.runId}.csv`, runToCsv(run), "text/csv")}>Export CSV</button>
              <button data-analytics-id="battery-twin-button-9" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => download(`cubetwin-battery-${run.record.runId}.json`, runToJson(run), "application/json")}>Export JSON</button>
            </div>}
            </div>
            <div className="bt-card ct-glass">
            <h2 className="bt-h">Reference electrochemical cell · PyBaMM</h2>
            <ResearchPanel />
            <details className="bt-details"><summary data-analytics-id="battery-twin-summary-1" data-analytics-event="feature_open">Canonical quantities and what is not specified</summary>
              <dl className="bt-state">{quantityDefinitions().filter((q) => q.value !== undefined).map((q) => <div key={q.id}><dt>{q.name}</dt><dd className="ct-mono">{fmt(q.value!, 3)} {q.unit}</dd></div>)}</dl>
              <ul className="ct-small">{UNSPECIFIED.map((u) => <li key={u}>{u}: not specified</li>)}</ul>
            </details>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
