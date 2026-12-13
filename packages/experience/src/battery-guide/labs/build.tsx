"use client";
// Stage 04 labs: how the software of a battery twin is put together. The architecture map states what exists in this
// repository and what does not; the engine and BMS labs call the engine's own functions one step at a time; the
// sensor, telemetry and synchronisation labs are educational or future contracts (no hardware is connected).
import { useMemo, useState } from "react";
import { REFERENCE_BMS, REFERENCE_CELL_ECM, bmsEvaluate, bmsReset, cellStep, cellTerminalVoltage, initialBms, ocvAt, type BmsState, type CellEcmState } from "../../../../core/src/eps/battery-ecm";
import { profileResponse, gaussian } from "../../../../core/src/ecm-estimation";
import { xoshiro128ss } from "../../../../core/src/prng";
import { DEFAULT_CONFIG, runPackTwin } from "../../../../core/src/battery-twin/pack-twin";
import { classifyStream, telemetryTopic, validateTelemetry, TELEMETRY_SCHEMA, type BatteryTelemetry, type StreamStatus } from "../telemetry";
import { compare } from "../metrics";
import { LabFrame, Num, Out, Outs, Plot, Range, Seg, Toggle, fmt } from "./kit";

/* ------------------------------------------------------------------ L19 · architecture */
type Status = "implemented" | "reusable" | "future" | "not-connected";
const STATUS_LABEL: Record<Status, string> = { implemented: "implemented here", reusable: "implemented elsewhere in CubeTwin, reused", future: "future work (contract or plan only)", "not-connected": "not connected (no hardware)" };
const LAYERS: { id: string; title: string; status: Status; does: string; files: string[] }[] = [
  { id: "phys", title: "Physical battery and sensors", status: "not-connected", does: "Cells, BMS, shunt, thermistors of one identified pack.", files: ["packages/core/src/hardware/registry.ts (reference design records)"] },
  { id: "fw", title: "Acquisition firmware", status: "future", does: "Samples voltages, current and temperatures; converts counts with a calibration record; time-stamps at the sample.", files: ["(not in this repository)"] },
  { id: "link", title: "Read-only telemetry link", status: "future", does: "Carries messages (for example over MQTT) from the acquisition side to the twin. No commands flow back.", files: ["packages/experience/src/battery-guide/telemetry.ts (draft contract and stream checks)"] },
  { id: "ingest", title: "Ingestion and validation", status: "implemented", does: "Checks schema, units, ranges, consistency, duplicates, order, gaps and staleness before a message changes the state.", files: ["packages/experience/src/battery-guide/telemetry.ts"] },
  { id: "est", title: "State estimation", status: "reusable", does: "Coulomb counting, voltage lookup and an extended Kalman filter for SOC, with uncertainty.", files: ["packages/core/src/ecm-estimation.ts"] },
  { id: "model", title: "Models", status: "implemented", does: "Thévenin cell, pack with BMS, parallel network, mission energy, ageing; optional PyBaMM reference cell.", files: ["packages/core/src/eps/battery-ecm.ts", "packages/core/src/battery-twin/network.ts", "packages/core/src/battery-twin/pack-twin.ts", "packages/core/src/simulate.ts", "packages/core/src/battery-ageing.ts", "python/battery_service/engine.py"] },
  { id: "exp", title: "Experiments and verification", status: "implemented", does: "Protocols, run records with provenance, energy ledgers, residuals and tests.", files: ["packages/core/src/battery-twin/battery-twin.test.ts", "packages/core/src/battery-twin/network.test.ts"] },
  { id: "ui", title: "Workspaces and export", status: "implemented", does: "Hardware and Operate workspaces, 3D, charts, CSV/JSON export and this guide.", files: ["packages/experience/src/battery-twin/BatteryTwin.tsx", "packages/three/src/HardwareStage.tsx", "packages/core/src/battery-twin/export.ts"] },
];

export function ArchitectureLab() {
  const [sel, setSel] = useState("model");
  const [view, setView] = useState<"flow" | "status">("status");
  const cur = LAYERS.find((l) => l.id === sel)!;
  return (
    <LabFrame title="The layers of a battery digital twin, and which exist here" evidence={["CONCEPTUAL MODEL", "PHYSICAL BATTERY NOT CONNECTED"]}
      concept="Data rises from the battery through acquisition, a read-only link, validation and estimation into the models; results go to people. CubeTwin implements the upper layers; the lower ones need hardware."
      model="Architecture map of this repository (files listed are the actual sources)."
      inputs={<Seg label="Colour by" value={view} onChange={setView} options={[["status", "Implementation status"], ["flow", "Data flow"]]} />}
      onReset={() => { setSel("model"); setView("status"); }}
      limits="No acquisition firmware, transport or physical battery exists in this repository. The telemetry contract is a draft; nothing sends commands to a battery.">
      <ol className="bg-arch" data-view={view}>
        {[...LAYERS].reverse().map((l) => (
          <li key={l.id}><button data-analytics-id="battery-guide-build-button-1" data-analytics-event="feature_use" type="button" className={`bg-arch-l ${l.status}${sel === l.id ? " on" : ""}`} aria-pressed={sel === l.id} onClick={() => setSel(l.id)}>
            <b>{l.title}</b><span>{view === "status" ? STATUS_LABEL[l.status] : l.does}</span>
          </button></li>
        ))}
      </ol>
      <div className="bg-arch-detail">
        <p className="bg-p"><b>{cur.title}</b> · {STATUS_LABEL[cur.status]}. {cur.does}</p>
        <ul className="bg-files">{cur.files.map((f) => <li key={f}><code className="ct-mono">{f}</code></li>)}</ul>
      </div>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L20 · the exact cell step, by hand */
export function EngineWalkLab() {
  const [soc, setSoc] = useState(0.8);
  const [v1, setV1] = useState(0);
  const [iA, setI] = useState(2.8);
  const [dt, setDt] = useState(10);
  const [history, setHistory] = useState<{ t: number; soc: number; v: number }[]>([]);
  const p = REFERENCE_CELL_ECM;
  const s: CellEcmState = { soc, v1V: v1 };
  const st = cellStep(p, s, iA, dt);
  const residual = st.chemicalJ - (st.terminalJ + st.heatR0J + st.heatR1J + st.rcStoredJ);
  const tNow = history.at(-1)?.t ?? 0;
  const take = () => { setHistory((h) => [...(h.length ? h : [{ t: 0, soc, v: cellTerminalVoltage(p, s, iA) }]), { t: tNow + dt, soc: st.state.soc, v: cellTerminalVoltage(p, st.state, iA) }].slice(-200)); setSoc(st.state.soc); setV1(st.state.v1V); };
  return (
    <LabFrame title="One exact step of the cell model, quantity by quantity" evidence={["SIMULATED", "NUMERICALLY VERIFIED"]}
      concept="With the current held constant over a step, the RC equation has an exact solution, so the step has no integration error; the energy terms then close to rounding."
      model={<>cellStep (eps/battery-ecm.ts), the function every battery run calls, with the reference cell parameters.</>}
      inputs={<>
        <Range label="SOC before the step" value={soc} min={0.02} max={1} step={0.01} onChange={setSoc} format={(v) => `${(v * 100).toFixed(1)} %`} />
        <Num label="RC voltage v₁ before" unit="mV" value={Math.round(v1 * 10000) / 10} min={-200} max={200} step={0.1} onChange={(v) => setV1(v / 1000)} />
        <Num label="Current (held)" unit="A" value={iA} min={-6} max={6} step={0.1} onChange={setI} hint="−6 to 6 A; + = discharge" />
        <Num label="Step dt" unit="s" value={dt} min={0.1} max={600} step={0.1} onChange={setDt} />
        <button data-analytics-id="battery-guide-build-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small primary" onClick={take} disabled={st.state.soc < 0 || st.state.soc > 1}>Take this step</button>
      </>}
      onReset={() => { setSoc(0.8); setV1(0); setI(2.8); setDt(10); setHistory([]); }}
      limits="SOC outside 0–1 is not prevented by cellStep itself: the BMS and the runners stop before it. One RC pair; parameters constant.">
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Quantity</th><th scope="col">Expression</th><th scope="col">Value</th></tr></thead>
        <tbody>
          <tr><th scope="row">SOC after</th><td className="ct-mono">SOC − I·dt / (3600 Q)</td><td className="ct-mono">{fmt(st.state.soc * 100, 4)} %</td></tr>
          <tr><th scope="row">v₁ after</th><td className="ct-mono">I R₁ + (v₁ − I R₁) e^(−dt/τ)</td><td className="ct-mono">{fmt(st.state.v1V * 1000, 3)} mV</td></tr>
          <tr><th scope="row">Terminal voltage after</th><td className="ct-mono">OCV(SOC) − I R₀ − v₁</td><td className="ct-mono">{fmt(cellTerminalVoltage(p, st.state, iA), 4)} V</td></tr>
          <tr><th scope="row">Chemical energy released</th><td className="ct-mono">Q·[U(SOC₀) − U(SOC₁)]</td><td className="ct-mono">{fmt(st.chemicalJ, 4)} J</td></tr>
          <tr><th scope="row">At the terminals</th><td className="ct-mono">I ∫V dt</td><td className="ct-mono">{fmt(st.terminalJ, 4)} J</td></tr>
          <tr><th scope="row">Heat in R₀</th><td className="ct-mono">I² R₀ dt</td><td className="ct-mono">{fmt(st.heatR0J, 4)} J</td></tr>
          <tr><th scope="row">Heat in R₁</th><td className="ct-mono">∫v₁² dt / R₁</td><td className="ct-mono">{fmt(st.heatR1J, 4)} J</td></tr>
          <tr><th scope="row">Stored in C₁</th><td className="ct-mono">½C₁(v₁′² − v₁²)</td><td className="ct-mono">{fmt(st.rcStoredJ, 4)} J</td></tr>
          <tr><th scope="row">Closure residual</th><td className="ct-mono">chemical − (terminal + heat + stored)</td><td className="ct-mono">{residual.toExponential(2)} J</td></tr>
        </tbody>
      </table></div>
      <Outs><Out label="OCV before" value={ocvAt(p.ocv, soc)} unit="V" d={4} /><Out label="τ = R₁C₁" value={p.r1Ohm * p.c1F} unit="s" d={1} /><Out label="Steps taken" text={String(Math.max(0, history.length - 1))} note={`t = ${fmt(tNow, 1)} s`} /></Outs>
      {history.length > 1 && <Plot title="Your steps" summary={`${history.length - 1} steps taken; terminal voltage now ${fmt(history.at(-1)!.v, 4)} V.`} xLabel="time (s)" yLabel="V" yUnit="V" xUnit="s" height={180}
        series={[{ id: "v", label: "terminal voltage", color: "var(--ct-data)", points: history.map((h) => ({ x: h.t, y: h.v })) }]} />}
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L21 · BMS logic */
const FAULT_WORDS: Record<string, string> = { overVoltage: "over-voltage", underVoltage: "under-voltage", overCurrentDischarge: "discharge over-current (latched)", overCurrentCharge: "charge over-current (latched)", overTemperature: "over-temperature", underTemperatureCharge: "cold: charge blocked" };
export function BmsLogicLab() {
  const b = REFERENCE_BMS;
  const [v, setV] = useState<[number, number]>([3.7, 3.7]);
  const [iA, setI] = useState(1.4);
  const [tC, setT] = useState(20);
  const [st, setSt] = useState<BmsState>(initialBms);
  const [log, setLog] = useState<{ k: number; text: string }[]>([]);
  const evalNow = () => {
    const next = bmsEvaluate(b, st, v, iA, tC);
    const changed = Object.keys(next.faults).filter((k) => next.faults[k as keyof BmsState["faults"]] !== st.faults[k as keyof BmsState["faults"]]);
    setSt(next);
    setLog((l) => [{ k: (l[0]?.k ?? 0) + 1, text: `${v[0].toFixed(3)} / ${v[1].toFixed(3)} V, ${iA} A, ${tC} °C → ${changed.length ? changed.map((c) => `${FAULT_WORDS[c]} ${next.faults[c as keyof BmsState["faults"]] ? "set" : "released"}`).join(", ") : "no change"}; CHG ${next.chargeFet ? "on" : "off"}, DSG ${next.dischargeFet ? "on" : "off"}` }, ...l].slice(0, 12));
  };
  const active = Object.entries(st.faults).filter(([, x]) => x).map(([k]) => FAULT_WORDS[k]);
  return (
    <LabFrame title="The protection state machine, one evaluation at a time" evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]}
      concept="Each fault sets at a threshold and releases only past a second threshold (hysteresis), so the FETs do not chatter. Over-current latches until a reset; under-voltage releases only while charging."
      model={<>bmsEvaluate (eps/battery-ecm.ts), called with your inputs and the previous state. Thresholds: research configuration, not data of a BMS IC.</>}
      inputs={<>
        <Num label="Cell B1 voltage" unit="V" value={v[0]} min={2} max={4.5} step={0.01} onChange={(x) => setV([x, v[1]])} />
        <Num label="Cell B2 voltage" unit="V" value={v[1]} min={2} max={4.5} step={0.01} onChange={(x) => setV([v[0], x])} />
        <Num label="Pack current" unit="A" value={iA} min={-10} max={10} step={0.1} onChange={setI} hint="−10 to 10 A; + = discharge" />
        <Num label="Temperature" unit="°C" value={tC} min={-40} max={85} onChange={setT} />
        <button data-analytics-id="battery-guide-build-button-3" data-analytics-event="feature_use" type="button" className="ct-btn small primary" onClick={evalNow}>Evaluate the BMS</button>
        <button data-analytics-id="battery-guide-build-button-4" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => { setSt(bmsReset(st)); setLog((l) => [{ k: (l[0]?.k ?? 0) + 1, text: "Reset command: latched over-current faults cleared" }, ...l].slice(0, 12)); }}>Send reset</button>
      </>}
      onReset={() => { setV([3.7, 3.7]); setI(1.4); setT(20); setSt(initialBms()); setLog([]); }}
      limits="Evaluated at the instant you press, not continuously; a real BMS IC also filters and delays its comparators (not specified for U1).">
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Protection</th><th scope="col">Sets at</th><th scope="col">Releases at</th></tr></thead>
        <tbody>
          <tr><th scope="row">Over-voltage</th><td className="ct-mono">≥ {b.ovV} V</td><td className="ct-mono">≤ {b.ovReleaseV} V</td></tr>
          <tr><th scope="row">Under-voltage</th><td className="ct-mono">≤ {b.uvV} V</td><td className="ct-mono">≥ {b.uvReleaseV} V and charging</td></tr>
          <tr><th scope="row">Over-current</th><td className="ct-mono">&gt; {b.ocDischargeA} A dis. / &gt; {b.ocChargeA} A chg.</td><td>latched until reset</td></tr>
          <tr><th scope="row">Over-temperature</th><td className="ct-mono">≥ {b.otC} °C</td><td className="ct-mono">≤ {b.otReleaseC} °C</td></tr>
          <tr><th scope="row">Cold charge block</th><td className="ct-mono">≤ {b.utChargeC} °C</td><td className="ct-mono">≥ {b.utChargeReleaseC} °C</td></tr>
        </tbody>
      </table></div>
      <Outs>
        <Out label="Mode" text={st.mode} tone={st.mode === "fault" ? "fault" : "nominal"} />
        <Out label="Charge FET" text={st.chargeFet ? "on" : "off"} tone={st.chargeFet ? undefined : "fault"} />
        <Out label="Discharge FET" text={st.dischargeFet ? "on" : "off"} tone={st.dischargeFet ? undefined : "fault"} />
        <Out label="Active faults" text={active.length ? active.join(", ") : "none"} />
      </Outs>
      {log.length > 0 && <ol className="bg-log" aria-label="Evaluations, newest first">{log.map((l) => <li key={l.k}><span className="ct-mono">#{l.k}</span> {l.text}</li>)}</ol>}
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L22 · sensing: shunt, amplifier, ADC */
export function AdcLab() {
  const [bits, setBits] = useState(12);
  const [gain, setGain] = useState(50);
  const [vref, setVref] = useState(3.3);
  const [noise, setNoise] = useState(0.5);
  const [divider, setDivider] = useState(true);
  const shunt = 0.005; // R1, registry value (assumption)
  const lsb = vref / 2 ** bits;
  const iLsb = lsb / (gain * shunt);
  const range = vref / (gain * shunt);
  const k = divider ? 3 : 1; // pack voltage (up to 8.4 V) through a 1:3 divider (educational)
  const vLsb = lsb * k;
  const packOver = 8.4 / k > vref;
  const truth = useMemo(() => profileResponse(REFERENCE_CELL_ECM, [{ durationS: 20, currentA: 0.6, label: "base" }, { durationS: 30, currentA: 2.8, label: "pulse" }, { durationS: 60, currentA: 0.6, label: "base" }], { soc: 0.8, v1V: 0.012 }, 1), []);
  const meas = useMemo(() => {
    const n = gaussian(xoshiro128ss(5));
    return truth.map((p) => {
      const vin = Math.min(vref, Math.max(0, p.i * shunt * gain + (noise / 1000) * n()));
      const code = Math.round(vin / lsb);
      return { t: p.tS, iTrue: p.i, iMeas: (code * lsb) / (gain * shunt), sat: vin >= vref };
    });
  }, [truth, vref, gain, noise, lsb]);
  const err = compare(meas.map((m) => ({ t: m.t, v: m.iMeas })), meas.map((m) => ({ t: m.t, v: m.iTrue })));
  return (
    <LabFrame title="From an analogue current to a number the twin can use" evidence={["EDUCATIONAL CALCULATION", "PHYSICAL BATTERY NOT CONNECTED"]}
      concept="The pack current makes a small voltage across the shunt; an amplifier scales it into the ADC range, which rounds it to a code. Resolution, range and noise follow from shunt, gain, reference and bits."
      model={<>Educational signal chain: current from the reference ECM (profileResponse), shunt R1 = 5 mΩ (registry value, an assumption), your gain and ADC, seeded input noise. No firmware exists for this pack.</>}
      inputs={<>
        <Range label="ADC resolution" unit="bits" value={bits} min={8} max={16} step={1} onChange={setBits} />
        <Num label="Amplifier gain" unit="V/V" value={gain} min={1} max={500} onChange={setGain} />
        <Num label="ADC reference" unit="V" value={vref} min={1} max={5} step={0.1} onChange={setVref} />
        <Num label="Input noise (1σ)" unit="mV" value={noise} min={0} max={20} step={0.1} onChange={setNoise} />
        <Toggle label="Pack voltage divider" on={divider} onChange={setDivider} words={["direct", "1 : 3"]} />
      </>}
      onReset={() => { setBits(12); setGain(50); setVref(3.3); setNoise(0.5); setDivider(true); }}
      limits="No offset, gain error, temperature drift or anti-aliasing filter; U1's real measurement chain is not specified. The divider ratio is illustrative.">
      <Plot title="True and digitised pack current" summary={`Resolution ${fmt(iLsb * 1000, 2)} mA per code; RMS error ${fmt(err.rmse * 1000, 2)} mA over the profile.`} xLabel="time (s)" yLabel="A" yUnit="A" xUnit="s" height={200}
        series={[{ id: "t", label: "true current", color: "var(--ct-ink-3)", dashed: true, points: meas.map((m) => ({ x: m.t, y: m.iTrue })) }, { id: "m", label: "ADC reading", color: "var(--ct-data)", points: meas.map((m) => ({ x: m.t, y: m.iMeas })) }]} />
      <Outs>
        <Out label="Current per code" value={iLsb * 1000} unit="mA" d={3} />
        <Out label="Measurable range" value={range} unit="A" d={2} tone={range < 2.8 ? "fault" : undefined} note={range < 2.8 ? "the 2.8 A pulse saturates" : "0 A to full scale (unipolar)"} />
        <Out label="RMS error" value={err.rmse * 1000} unit="mA" d={2} />
        <Out label="Shunt dissipation at 2.8 A" value={2.8 * 2.8 * shunt * 1000} unit="mW" d={1} />
        <Out label="Pack-voltage resolution" value={vLsb * 1000} unit="mV" d={2} note={packOver ? `8.4 V pack ÷ ${k} exceeds the ${vref} V reference: saturates` : `8.4 V pack ÷ ${k} = ${fmt(8.4 / k, 2)} V at full charge`} tone={packOver ? "warning" : undefined} />
        {meas.some((m) => m.sat) && <Out label="Saturation" text="yes" tone="fault" note="ADC input at the reference" />}
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L23 · telemetry contract and stream checks */
type Fault = "none" | "duplicate" | "reorder" | "gap" | "stale" | "units" | "sum";
export function TelemetryLab() {
  const [fault, setFault] = useState<Fault>("none");
  const run = useMemo(() => runPackTwin({ ...DEFAULT_CONFIG, steps: [{ kind: "discharge", currentA: 1.4, durationS: 60 }] }, () => 0), []);
  const base = Date.parse("2026-12-13T10:00:00Z");
  const msgs = useMemo(() => {
    const ms = run.samples.slice(0, 7).map((s, k): { message: BatteryTelemetry; receivedAtMs: number } => ({
      receivedAtMs: base + s.tS * 1000 + 400,
      message: {
        schema: TELEMETRY_SCHEMA, batteryId: "CT-REF-3U/P1", utc: new Date(base + s.tS * 1000).toISOString(), seq: 100 + k,
        source: { id: "cubetwin-sim", kind: "SIMULATED" }, pack: { voltageV: +s.packV.toFixed(4), currentA: +s.iA.toFixed(4) },
        cells: s.cellV.map((v, j) => ({ id: `B${j + 1}`, voltageV: +v.toFixed(4) })), temperatures: [{ sensor: "RT1", valueC: 20 }, { sensor: "RT2", valueC: 20 }],
        bms: { chargeFet: s.chargeFet, dischargeFet: s.dischargeFet, faults: [] }, units: { voltage: "V", current: "A", temperature: "degC" },
        calibration: null, quality: "good",
      },
    }));
    const m = ms.map((x) => ({ ...x, message: { ...x.message } }));
    if (fault === "duplicate") m.splice(4, 0, { ...m[3]!, receivedAtMs: m[3]!.receivedAtMs + 200 });
    if (fault === "reorder") { const a = m[3]!; m[3] = m[4]!; m[4] = a; }
    if (fault === "gap") m.splice(3, 2);
    if (fault === "stale") m[4] = { ...m[4]!, receivedAtMs: m[4]!.receivedAtMs + 45_000 };
    if (fault === "units") m[4] = { ...m[4]!, message: { ...m[4]!.message, units: { ...m[4]!.message.units, voltage: "mV" as "V" }, cells: m[4]!.message.cells.map((c) => ({ ...c, voltageV: c.voltageV * 1000 })) } };
    if (fault === "sum") m[4] = { ...m[4]!, message: { ...m[4]!.message, pack: { ...m[4]!.message.pack, voltageV: m[4]!.message.pack.voltageV + 0.6 } } };
    return m;
  }, [run, fault, base]);
  const cls = classifyStream(msgs);
  const tone = (s: StreamStatus) => (s === "accepted" ? "nominal" : s === "invalid" ? "fault" : "warning");
  const first = msgs[0]!.message;
  return (
    <LabFrame title="A read-only telemetry message and the checks before it is trusted" evidence={["FUTURE CONTRACT", "SIMULATED", "PHYSICAL BATTERY NOT CONNECTED"]}
      concept="Every message carries its schema, units, measurement time, sequence number, source and calibration. The twin rejects or quarantines messages that are invalid, duplicated, out of order or stale, and counts gaps."
      model={<>Messages built from a circuit and BMS model run (SIMULATED source); checks by validateTelemetry and classifyStream (draft contract <span className="ct-mono">{TELEMETRY_SCHEMA}</span>).</>}
      inputs={<Seg label="Inject a fault" value={fault} onChange={setFault} options={[["none", "None"], ["duplicate", "Duplicate"], ["reorder", "Reordered"], ["gap", "Gap"], ["stale", "Late"], ["units", "Wrong units"], ["sum", "Inconsistent"]]} />}
      onReset={() => setFault("none")}
      limits="A draft for discussion, not the interface of any BMS or firmware. Read-only by design: no command, charge control or protection override is defined or accepted.">
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Arrival</th><th scope="col">seq</th><th scope="col">Measured (UTC)</th><th scope="col">Pack V</th><th scope="col">Status</th><th scope="col">Reason</th></tr></thead>
        <tbody>{msgs.map((m, k) => <tr key={k}><td className="ct-mono">{k + 1}</td><td className="ct-mono">{m.message.seq}</td><td className="ct-mono">{m.message.utc.slice(11, 19)}</td><td className="ct-mono">{m.message.pack.voltageV.toFixed(3)}</td>
          <td><span className={`ct-chip ${tone(cls[k]!.status)}`}><i />{cls[k]!.status}</span></td><td>{cls[k]!.reasons.join("; ") || "—"}</td></tr>)}</tbody>
      </table></div>
      <Outs>
        <Out label="Topic (suggested)" text={telemetryTopic(first)} />
        <Out label="Accepted" text={`${cls.filter((c) => c.status === "accepted").length} of ${cls.length}`} />
        <Out label="Missing" text={String(cls.reduce((a, c) => a + c.missingBefore, 0))} />
        <Out label="First message valid" text={validateTelemetry(first).length ? "no" : "yes"} />
      </Outs>
      <details className="bg-details"><summary data-analytics-id="battery-guide-build-summary-1" data-analytics-event="feature_open">The first message as JSON</summary><pre className="bg-pre">{JSON.stringify(first, null, 2)}</pre></details>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L24 · synchronisation: aligning a record with the model */
export function ReplayLab() {
  const [offset, setOffset] = useState(6);
  const [bias, setBias] = useState(4);
  const [noise, setNoise] = useState(3);
  const profile = useMemo(() => Array.from({ length: 8 }, (_, k) => ({ durationS: 60, currentA: k % 2 ? 2.8 : 0.6, label: k % 2 ? "pulse" : "base" })), []);
  const model = useMemo(() => profileResponse(REFERENCE_CELL_ECM, profile, { soc: 0.85, v1V: 0 }, 1).map((p) => ({ t: p.tS, v: p.v })), [profile]);
  // A synthetic "recording": the model's own response, shifted in time (a clock offset), with a bias and noise.
  const record = useMemo(() => { const n = gaussian(xoshiro128ss(9)); return model.filter((_, k) => k % 2 === 0).map((p) => ({ t: p.t + offset, v: p.v + bias / 1000 + (noise / 1000) * n() })); }, [model, offset, bias, noise]);
  const shifted = (d: number) => record.map((p) => ({ t: p.t - d, v: p.v }));
  const raw = compare(record, model);
  const scan = useMemo(() => { let best = { d: 0, rmse: Infinity }; for (let d = -20; d <= 20; d += 0.5) { const r = compare(shifted(d), model).rmse; if (r < best.rmse) best = { d, rmse: r }; } return best; }, [record, model]); // eslint-disable-line react-hooks/exhaustive-deps
  const aligned = compare(shifted(scan.d), model);
  return (
    <LabFrame title="Before comparing, put the record and the model on one clock" evidence={["SYNTHETIC", "SIMULATED"]}
      concept="A few seconds of clock offset between a recording and the model look like a large model error at every load step. Estimating the offset first separates timing from physics."
      model={<>Model: the reference ECM response to the profile. Recording: the same response with your clock offset, bias and seeded noise (synthetic). Offset estimated by scanning ±20 s for the lowest RMSE.</>}
      inputs={<>
        <Num label="Clock offset of the recording" unit="s" value={offset} min={-20} max={20} step={0.5} onChange={setOffset} />
        <Num label="Voltage bias" unit="mV" value={bias} min={-50} max={50} onChange={setBias} />
        <Num label="Voltage noise (1σ)" unit="mV" value={noise} min={0} max={20} step={0.5} onChange={setNoise} />
      </>}
      onReset={() => { setOffset(6); setBias(4); setNoise(3); }}
      limits="Synthetic data from the model itself, so the model is right by construction; a real record also differs in physics. Constant offset only (no clock drift).">
      <Plot title="Recording, aligned recording and model" summary={`Estimated offset ${scan.d} s; RMSE ${fmt(raw.rmse * 1000, 1)} mV before and ${fmt(aligned.rmse * 1000, 1)} mV after alignment.`}
        xLabel="time (s)" yLabel="V" yUnit="V" xUnit="s"
        series={[{ id: "m", label: "model", color: "var(--ct-data)", points: model.filter((_, k) => k % 2 === 0).map((p) => ({ x: p.t, y: p.v })) },
          { id: "r", label: "recording (raw clock)", color: "var(--ct-warning)", dashed: true, points: record.map((p) => ({ x: p.t, y: p.v })) },
          { id: "a", label: "recording (aligned)", color: "var(--ct-charge)", points: shifted(scan.d).map((p) => ({ x: p.t, y: p.v })) }]} />
      <Outs>
        <Out label="Estimated offset" value={scan.d} unit="s" d={1} note={`true ${offset} s`} />
        <Out label="RMSE, raw clock" value={raw.rmse * 1000} unit="mV" d={2} tone="warning" />
        <Out label="RMSE, aligned" value={aligned.rmse * 1000} unit="mV" d={2} tone="nominal" />
        <Out label="Mean residual (bias)" value={aligned.bias * 1000} unit="mV" d={2} note={`true ${bias} mV`} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L25 · the application map */
const MODULES: { layer: "engine" | "twin" | "3d" | "guide" | "service" | "tests"; path: string; what: string }[] = [
  { layer: "engine", path: "packages/core/src/eps/battery-ecm.ts", what: "Cell model (exact step), pack runner, BMS state machine" },
  { layer: "engine", path: "packages/core/src/battery-twin/pack-twin.ts", what: "Single-pack experiments, run record, validation" },
  { layer: "engine", path: "packages/core/src/battery-twin/network.ts", what: "Parallel packs: Newton on KCL/KVL, isolation, ledgers" },
  { layer: "engine", path: "packages/core/src/battery-twin/export.ts", what: "CSV and JSON export of a run" },
  { layer: "engine", path: "packages/core/src/simulate.ts", what: "Mission energy engine (orbits, eclipse, loads)" },
  { layer: "engine", path: "packages/core/src/ecm-estimation.ts", what: "Coulomb counting, voltage lookup, EKF" },
  { layer: "engine", path: "packages/core/src/battery-ageing.ts", what: "Calendar and cycle ageing, Monte Carlo" },
  { layer: "twin", path: "packages/experience/src/battery-twin/BatteryTwin.tsx", what: "Hardware and Operate workspaces" },
  { layer: "twin", path: "packages/experience/src/battery-twin/BenchViews.tsx", what: "Bench readout, comparison, charts, ledgers" },
  { layer: "twin", path: "packages/experience/src/battery-twin/CircuitView.tsx", what: "Pack circuit diagram from the topology" },
  { layer: "3d", path: "packages/three/src/HardwareStage.tsx", what: "Registry 3D stage: focus, isolate, explode" },
  { layer: "3d", path: "packages/three/src/BatteryBench.tsx", what: "Bench of 2–4 packs" },
  { layer: "guide", path: "packages/experience/src/battery-guide/curriculum.ts", what: "Six stages, 39 lessons, evidence labels" },
  { layer: "guide", path: "packages/experience/src/battery-guide/labs/", what: "The interactive experiments of this guide" },
  { layer: "service", path: "python/battery_service/server.py", what: "Optional local PyBaMM research service" },
  { layer: "tests", path: "packages/core/src/battery-twin/battery-twin.test.ts", what: "Pack twin: ledger closure, BMS events, export" },
  { layer: "tests", path: "packages/core/src/battery-twin/network.test.ts", what: "Network: KCL/KVL residuals, isolation, determinism" },
  { layer: "tests", path: "packages/experience/src/battery-guide/battery-guide.test.ts", what: "Guide: curriculum, sources, contracts, metrics" },
];
export function AppMapLab() {
  const [layer, setLayer] = useState<"all" | (typeof MODULES)[number]["layer"]>("all");
  const rows = MODULES.filter((m) => layer === "all" || m.layer === layer);
  return (
    <LabFrame title="Where everything lives" evidence={["CONCEPTUAL MODEL"]}
      concept="The engine is plain TypeScript with no browser dependencies; the workspaces and this guide render its results; the 3D stage draws the registry; the PyBaMM service is optional and separate."
      model="Source map of the battery twin (the same files the standalone package contains)."
      inputs={<Seg label="Layer" value={layer} onChange={setLayer} options={[["all", "All"], ["engine", "Engine"], ["twin", "Twin UI"], ["3d", "3D"], ["guide", "Guide"], ["service", "PyBaMM"], ["tests", "Tests"]]} />}
      onReset={() => setLayer("all")}
      limits="Paths are relative to the repository root (and to the standalone package, which keeps the same layout).">
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Layer</th><th scope="col">Path</th><th scope="col">What it does</th></tr></thead>
        <tbody>{rows.map((m) => <tr key={m.path}><td>{m.layer}</td><td className="ct-mono">{m.path}</td><td>{m.what}</td></tr>)}</tbody>
      </table></div>
    </LabFrame>
  );
}
