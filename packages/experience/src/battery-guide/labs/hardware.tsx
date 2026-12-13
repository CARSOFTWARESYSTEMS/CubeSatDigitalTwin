"use client";
// Stage 02 labs on the hardware: the registry 3D model of the CT-REF-3U battery pack (the same geometry and records
// the twin and the Hardware Explorer use) with select, highlight, inspect, isolate, explode, reset and full screen;
// and the pack circuit, whose switch states come either from the circuit and BMS model or from the learner.
import { lazy, Suspense, useMemo, useRef, useState } from "react";
import { hardwareById } from "../../../../core/src/hardware/registry";
import { CLOSED, POWER_BRANCHES, SIGNAL_LINKS, UNSPECIFIED, balancingPaths, currentPath, powerPathClosed, type SwitchState } from "../../../../core/src/battery-twin/circuit";
import { DEFAULT_CONFIG, runPackTwin } from "../../../../core/src/battery-twin/pack-twin";
import { REFERENCE_BMS } from "../../../../core/src/eps/battery-ecm";
import CircuitView from "../../battery-twin/CircuitView";
import { useReducedMotion, useWebGL } from "../../ui/capabilities";
import { FullscreenFrame } from "../../ui/primitives";
import { useInView } from "../../learn/lab";
import { twinHref } from "../curriculum";
import { useGuide } from "../parts";
import { LabFrame, Out, Outs, Range, Seg, Toggle, fmt } from "./kit";

// The 3D stage is its own chunk: lessons without a model never download three.js.
const HardwareStage = lazy(() => import("../../../../three/src/HardwareStage"));

export type HardwarePreset = "cell" | "pack" | "bms";
const PARTS: Record<HardwarePreset, string[]> = {
  cell: ["battery:B1", "battery:B1#can", "battery:B1#jelly-roll", "battery:B1#cap", "battery:B2", "battery:RT1", "battery:RT2"],
  pack: ["battery", "battery:B1", "battery:B2", "battery/holder-1", "battery/holder-2", "battery/strip-1", "battery/strip-2", "battery/strip-3", "battery:J1", "battery:J901", "battery:J902", "battery:HTR1"],
  bms: ["bms", "battery:U1", "battery:Q1", "battery:Q2", "battery:F1", "battery:R1", "battery:R2", "battery:Q3", "battery:R3", "battery:Q4", "battery:C1", "battery:C2"],
};
const START: Record<HardwarePreset, string> = { cell: "battery:B1", pack: "battery", bms: "battery:Q1" };

function massText(id: string) {
  const m = (hardwareById(id) as { mass?: { valueG?: number; basis?: string } } | undefined)?.mass;
  return m?.valueG !== undefined ? `${m.valueG < 0.1 ? m.valueG.toFixed(3) : m.valueG.toFixed(m.valueG < 10 ? 2 : 1)} g (${m.basis ?? "basis not stated"})` : "not stated";
}

/** What the twin's models do with a part, and where (registry ID → behaviour and source). */
export const PART_MODEL: Record<string, { model: string; code: string }> = {
  battery: { model: "Pack of two cells in series; pack voltage = Σ cell voltages; the run record and ledger are per pack.", code: "battery-twin/pack-twin.ts · runPackTwin" },
  bms: { model: "Protection state machine with hysteresis and latching; sets the two FETs; CC/CV charge phases.", code: "eps/battery-ecm.ts · bmsEvaluate" },
  "battery:B1": { model: "Thévenin cell: OCV(SOC) − I·R0 − v₁, one RC pair, exact step.", code: "eps/battery-ecm.ts · cellStep" },
  "battery:B2": { model: "Thévenin cell (seeded spread against B1).", code: "eps/battery-ecm.ts · cellStep, referencePack" },
  "battery:U1": { model: "The BMS logic is modelled as a state machine; the IC itself (part number, pins, filtering) is not specified.", code: "eps/battery-ecm.ts · bmsEvaluate" },
  "battery:Q1": { model: "Charge FET: closed or open (ideal switch). Ratings and body diode not specified.", code: "battery-twin/circuit.ts · currentPath" },
  "battery:Q2": { model: "Discharge FET: closed or open (ideal switch). Ratings and body diode not specified.", code: "battery-twin/circuit.ts · currentPath" },
  "battery:F1": { model: "In the current path; resistance and fuse curve not modelled (5 A rating only).", code: "battery-twin/circuit.ts · POWER_BRANCHES" },
  "battery:R1": { model: "Carries the pack current; I·R sense voltage from the registry's 5 mΩ (assumption).", code: "battery-twin/circuit.ts · POWER_BRANCHES" },
  "battery:R2": { model: "Bleed resistor of cell 1 while balancing (configured resistance).", code: "eps/battery-ecm.ts · runPack (balancing)" },
  "battery:R3": { model: "Bleed resistor of cell 2 while balancing (configured resistance).", code: "eps/battery-ecm.ts · runPack (balancing)" },
  "battery:Q3": { model: "Balancing switch of cell 1 (on above the balancing threshold).", code: "eps/battery-ecm.ts · runPack (balancing)" },
  "battery:Q4": { model: "Balancing switch of cell 2.", code: "eps/battery-ecm.ts · runPack (balancing)" },
  "battery:RT1": { model: "Temperature is a configured input (isothermal model); the flight sensing path is not specified.", code: "battery-twin/pack-twin.ts · temperatureC" },
  "battery:RT2": { model: "As RT1.", code: "battery-twin/pack-twin.ts · temperatureC" },
  "battery:HTR1": { model: "Not modelled by the circuit model; the mission engine's thermostat is off in the reference mission.", code: "simulate.ts (heater, off)" },
  "battery:C1": { model: "Decoupling capacitor: no DC path, not part of the current path.", code: "battery-twin/circuit.ts · POWER_BRANCHES" },
  "battery:C2": { model: "Decoupling capacitor: no DC path.", code: "battery-twin/circuit.ts · POWER_BRANCHES" },
};

/** Registry facts of one part, as recorded (no value is invented here). */
export function PartFacts({ id, state }: { id: string; state?: [string, string][] }) {
  const r = hardwareById(id) as (ReturnType<typeof hardwareById> & { role?: string; value?: string | null; conceptual?: boolean; fidelity?: { visual: string; behavioral: string }; geometry?: { source?: string; package?: string | null; dimensionsMm?: number[] | null }; limitations?: string[]; principles?: string[] }) | undefined;
  if (!r) return <p className="bg-p">No registry record for {id}.</p>;
  const g = r.geometry;
  return (
    <dl className="bg-facts">
      <div><dt>Registry ID</dt><dd className="ct-mono">{r.id}</dd></div>
      <div><dt>Name</dt><dd>{r.name}</dd></div>
      {r.role && <div><dt>Role</dt><dd>{r.role}</dd></div>}
      {r.value && <div><dt>Value</dt><dd className="ct-mono">{r.value}</dd></div>}
      <div><dt>Mass</dt><dd className="ct-mono">{massText(id)}</dd></div>
      <div><dt>Geometry</dt><dd>{g?.source ?? "—"}{g?.package ? ` · ${g.package}` : ""}{g?.dimensionsMm ? ` · ${g.dimensionsMm.join(" × ")} mm` : ""}{r.conceptual ? " · conceptual (not to scale)" : ""}</dd></div>
      {r.fidelity && <div><dt>Fidelity</dt><dd className="ct-mono">visual {r.fidelity.visual} · behaviour {r.fidelity.behavioral}</dd></div>}
      {!!r.principles?.length && <div><dt>Principle</dt><dd>{r.principles[0]}</dd></div>}
      {!!r.limitations?.length && <div><dt>Limitation</dt><dd>{r.limitations[0]}</dd></div>}
      {PART_MODEL[id] && <div><dt>In the model</dt><dd>{PART_MODEL[id]!.model}</dd></div>}
      {PART_MODEL[id] && <div><dt>Code</dt><dd className="ct-mono">{PART_MODEL[id]!.code}</dd></div>}
      {state?.map(([k, v]) => <div key={k} className="bg-facts-state"><dt>{k}</dt><dd className="ct-mono">{v}</dd></div>)}
    </dl>
  );
}

const inBatteryPart = (id: string) => id.startsWith("battery") || id === "bms" || id === "thermal-heater-battery";

/** The registry 3D stage, loaded when it scrolls into view; one WebGL context per lab; readable fallback without WebGL. */
export function Stage3D({ sel, onSelect, isolate = true, reveal = false, explode = 0, nonce = 0, label }: { sel: string; onSelect: (id: string) => void; isolate?: boolean; reveal?: boolean; explode?: number; nonce?: number; label?: string }) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const visible = useInView(box, "300px");
  const name = hardwareById(sel)?.name ?? sel;
  return (
    <div className="bg-hw-stage" ref={box}>
      <FullscreenFrame label={label ?? "battery pack model"} className="bg-fs">
        {!webgl ? (
          <div className="ctk-fallback"><p>3D needs WebGL, which this browser has turned off. The part list, the schematic and the registry facts still work.</p></div>
        ) : visible ? (
          <Suspense fallback={<div className="bg-hw-wait" role="status">Loading the 3D model…</div>}>
            <HardwareStage label={`CT-REF-3U battery pack, ${name} selected. Drag to rotate, pinch or scroll to zoom.`} className="bg-canvas" focus={sel} focusNonce={nonce}
              isolate={isolate ? "battery" : null} isolateMode="hide" revealInternals={reveal} localExplode={explode} reducedMotion={reduced}
              selected={null} selectedPart={sel} showHarness={false} autoRotate={false}
              onSelectPart={(id) => { if (id && inBatteryPart(id)) onSelect(id); }} onHoverPart={() => {}} />
          </Suspense>
        ) : <div className="bg-hw-wait">The 3D model loads when it scrolls into view.</div>}
      </FullscreenFrame>
    </div>
  );
}

export function HardwareLab({ preset = "pack" }: { preset?: HardwarePreset }) {
  const { packs } = useGuide();
  const [sel, setSel] = useState(START[preset]);
  const [isolate, setIsolate] = useState(true);
  const [reveal, setReveal] = useState(preset !== "pack");
  const [explode, setExplode] = useState(preset === "pack" ? 0.6 : 0);
  const [nonce, setNonce] = useState(0);
  const reset = () => { setSel(START[preset]); setIsolate(true); setReveal(preset !== "pack"); setExplode(preset === "pack" ? 0.6 : 0); setNonce((n) => n + 1); };
  const list = PARTS[preset];
  return (
    <LabFrame title={preset === "cell" ? "Inside the 18650 cells of the pack" : preset === "bms" ? "The protection electronics on the battery board" : "The CT-REF-3U battery pack, part by part"}
      evidence={["REGISTRY GEOMETRY", "CONCEPTUAL MODEL"]}
      concept={preset === "cell" ? "Each cell is a wound jelly roll in a steel can; the positive cap carries a safety vent. The pack holds two cells in series." : preset === "bms" ? "Two back-to-back MOSFETs disconnect the pack, a shunt measures its current and two bleed resistors balance the cells." : "Select a part in the list or in the model: it is highlighted and its registry record is shown."}
      model={<>Hardware registry (HW-A) and its parametric/layout-generated geometry, drawn by the same 3D stage as the twin. Internal cell layers are conceptual.</>}
      inputs={<>
        <Toggle label="Isolate battery" on={isolate} onChange={setIsolate} words={["whole spacecraft", "battery only"]} />
        <Toggle label="Internals" on={reveal} onChange={setReveal} words={["hidden", "revealed"]} />
        <Range label="Exploded view" value={explode} min={0} max={1} step={0.05} onChange={setExplode} format={(v) => `${Math.round(v * 100)} %`} />
        <button data-analytics-id="battery-guide-hardware-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setNonce((n) => n + 1)}>Frame selection</button>
      </>}
      onReset={reset}
      limits={<>Geometry is a reference design, not a flight drawing; part numbers are not specified for several parts (see “Not specified” in the circuit lab). Masses marked “estimate” are typical package values.</>}>
      <div className="bg-hw">
        <ul className="bg-hw-list" aria-label="Parts">
          {list.map((id) => (
            <li key={id}><button data-analytics-id="battery-guide-hardware-button-2" data-analytics-event="feature_use" type="button" aria-pressed={sel === id} className={sel === id ? "on" : ""} onClick={() => { setSel(id); setNonce((n) => n + 1); }}>
              <span className="bg-hw-id ct-mono">{id.replace(/^battery[:/]/, "")}</span><span className="bg-hw-name">{hardwareById(id)?.name ?? id}</span>
            </button></li>
          ))}
        </ul>
        <Stage3D sel={sel} onSelect={setSel} isolate={isolate} reveal={reveal} explode={explode} nonce={nonce} />
        <aside className="bg-hw-facts" aria-label="Registry record">
          <PartFacts id={sel} />
          <a className="ct-btn small" href={twinHref("hardware", packs, sel)}>Open {sel.replace(/^battery[:/]/, "")} in the Hardware workspace</a>
        </aside>
      </div>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ pack circuit */
const SW_LABEL: Record<keyof SwitchState, string> = { chargeFet: "Charge FET Q1", dischargeFet: "Discharge FET Q2", balance1: "Balance B1 (Q3)", balance2: "Balance B2 (Q4)", fuse: "Fuse F1" };
// A short engine run in which the BMS acts: a discharge from a low SOC trips the under-voltage protection.
const TRIP_CONFIG = { ...DEFAULT_CONFIG, initialSoc: [0.16, 0.13] as [number, number], steps: [{ kind: "discharge" as const, currentA: 1.4, durationS: 1800 }, { kind: "rest" as const, durationS: 300 }] };

export function CircuitLab() {
  const [source, setSource] = useState<"run" | "manual">("run");
  const run = useMemo(() => runPackTwin(TRIP_CONFIG, () => 0), []);
  const end = run.samples.at(-1)?.tS ?? 0;
  const trip = run.events.find((e) => e.kind === "underVoltage")?.tS ?? end;
  const [t, setT] = useState(Math.max(0, Math.round((trip - 120) / 5) * 5));
  const [manual, setManual] = useState<SwitchState>(CLOSED);
  const [manualA, setManualA] = useState(1.4);
  const s = run.samples.reduce((best, x) => (x.tS <= t ? x : best), run.samples[0]!);
  const sw: SwitchState = source === "run" ? { ...CLOSED, chargeFet: s.chargeFet, dischargeFet: s.dischargeFet, balance1: s.balancing[0]!, balance2: s.balancing[1]! } : manual;
  const closed = powerPathClosed(sw);
  const iA = source === "run" ? s.iA : closed ? manualA : 0;
  const path = currentPath(sw);
  const bleed = balancingPaths(sw);
  const [sel, setSel] = useState<string>("battery:Q2");
  const [show3d, setShow3d] = useState(false);
  const opState = (id: string): [string, string][] => {
    const cell = /^battery:B([12])/.exec(id);
    if (cell) { const k = Number(cell[1]) - 1; return source === "run" ? [["Cell voltage", `${fmt(s.cellV[k]!)} V`], ["SOC", `${fmt(s.soc[k]! * 100, 1)} %`], ["Current", `${fmt(iA, 2)} A`]] : [["Current", `${fmt(iA, 2)} A`]]; }
    if (id === "battery:Q1") return [["State", sw.chargeFet ? "closed (conducting)" : "open"]];
    if (id === "battery:Q2") return [["State", sw.dischargeFet ? "closed (conducting)" : "open"]];
    if (id === "battery:F1") return [["State", sw.fuse ? "intact" : "blown"], ["Current", `${fmt(iA, 2)} A`]];
    if (id === "battery:R1") return [["Current", `${fmt(iA, 2)} A`], ["Sense voltage", `${fmt(iA * 5, 2)} mV`]];
    if (id === "battery:R2" || id === "battery:Q3") return [["Balancing B1", sw.balance1 ? "bleeding" : "off"]];
    if (id === "battery:R3" || id === "battery:Q4") return [["Balancing B2", sw.balance2 ? "bleeding" : "off"]];
    if (id === "bms" || id === "battery:U1") return source === "run" ? [["Mode", s.mode], ["CHG / DSG FET", `${s.chargeFet ? "on" : "off"} / ${s.dischargeFet ? "on" : "off"}`]] : [["FETs", `${sw.chargeFet ? "on" : "off"} / ${sw.dischargeFet ? "on" : "off"}`]];
    return [];
  };
  const TREE = ["battery", "battery:B1", "battery:B2", "battery/strip-1", "bms", "battery:Q1", "battery:Q2", "battery:F1", "battery:R1", "battery:R2", "battery:Q3", "battery:R3", "battery:Q4", "battery:U1"];
  const counts = POWER_BRANCHES.reduce((a, b) => ({ ...a, [b.class]: (a[b.class] ?? 0) + 1 }), {} as Record<string, number>);
  return (
    <LabFrame title="Current flow through the pack and its protection switches" evidence={source === "run" ? ["SIMULATED", "REPRESENTATIVE PARAMETERS"] : ["CONCEPTUAL MODEL"]}
      concept="The pack current flows from pack negative through the shunt, the two protection FETs, both cells, the series strip and the fuse to pack positive. Open any series element and no current flows."
      model={source === "run" ? <>Circuit and BMS model (runPackTwin), 1.4 A discharge from 16 % / 13 % SOC: switch states and current at t. Topology: battery-twin/circuit.ts, path found by graph search.</> : <>Topology only (battery-twin/circuit.ts): the path is found by graph search over the switches you set; the current is the value you enter.</>}
      inputs={<>
        <Seg label="Switch states from" value={source} onChange={setSource} options={[["run", "Circuit + BMS model"], ["manual", "Set by hand"]]} />
        {source === "run" ? (
          <Range label="Time in the run" unit="min" value={t / 60} min={0} max={end / 60} step={5 / 60} onChange={(v) => setT(Math.round((v * 60) / 5) * 5)} format={(v) => v.toFixed(1)} />
        ) : <>
          {(Object.keys(SW_LABEL) as (keyof SwitchState)[]).map((k) => <Toggle key={k} label={SW_LABEL[k]} on={manual[k]} onChange={(v) => setManual({ ...manual, [k]: v })} words={k === "fuse" ? ["blown", "intact"] : k.startsWith("balance") ? ["off", "bleeding"] : ["open", "closed"]} />)}
          <Range label="Requested pack current" unit="A" value={manualA} min={-2} max={3} step={0.1} onChange={setManualA} format={(v) => v.toFixed(1)} />
        </>}
      </>}
      onReset={() => { setSource("run"); setManual(CLOSED); setManualA(1.4); setT(Math.max(0, Math.round((trip - 120) / 5) * 5)); }}
      limits={<>The FET body diodes, the fuse curve and the strip resistance are not modelled. Which FET blocks which direction when one is open is not specified, so the model treats either open FET as an open pack.</>}>
      <div className="bg-circuit">
        <CircuitView state={sw} currentA={iA} selected={sel} onSelect={setSel} />
        <p className="bt-legend bg-legend-row"><i className="dis" />discharge <i className="chg" />charge <i className="bal" />balancing <i className="open" />open switch <i className="inf" />inferred connection</p>
      </div>
      <div className={`bg-hw bg-sync${show3d ? "" : " no3d"}`}>
        <ul className="bg-hw-list" aria-label="Component tree">
          {TREE.map((id) => (
            <li key={id}><button data-analytics-id="battery-guide-hardware-button-3" data-analytics-event="feature_use" type="button" aria-pressed={sel === id} className={`${sel === id ? "on" : ""}${path.includes(id) ? " path" : ""}`} onClick={() => setSel(id)}>
              <span className="bg-hw-id ct-mono">{id.replace(/^battery[:/]/, "")}</span><span className="bg-hw-name">{hardwareById(id)?.name ?? id}{path.includes(id) ? " · in the current path" : ""}</span>
            </button></li>
          ))}
        </ul>
        {show3d && <Stage3D sel={sel} onSelect={setSel} reveal label="battery pack model, synchronised with the schematic" />}
        <aside className="bg-hw-facts" aria-label="Engineering inspector">
          <PartFacts id={sel} state={opState(sel)} />
          <Toggle label="3D view" on={show3d} onChange={setShow3d} words={["off", "on"]} />
        </aside>
      </div>
      <Outs>
        <Out label="Power path" text={closed ? "closed" : "open"} tone={closed ? "nominal" : "fault"} note={closed ? `${path.length} elements in series` : "no current can flow"} />
        <Out label="Pack current" value={iA} unit="A" d={2} tone={iA > 0 ? "discharge" : iA < 0 ? "charge" : undefined} note="+ = discharge" />
        {source === "run" && <Out label="Cell voltages" text={`${fmt(s.cellV[0]!)} V · ${fmt(s.cellV[1]!)} V`} note={`UV trip at ${REFERENCE_BMS.uvV} V per cell`} />}
        {source === "run" && <Out label="BMS mode" text={s.mode} tone={s.mode === "fault" ? "fault" : undefined} note={`t = ${fmt(s.tS / 60, 1)} min · trip at ${fmt(trip / 60, 1)} min`} />}
        <Out label="Balancing" text={bleed.length ? bleed.map((b) => b.map((x) => x.replace("battery:", "")).join("+")).join(", ") : "none"} />
      </Outs>
      <details className="bg-details">
        <summary data-analytics-id="battery-guide-hardware-summary-1" data-analytics-event="feature_open">Connection evidence ({counts.documented ?? 0} documented · {counts.inferred ?? 0} inferred · {counts.unspecified ?? 0} unspecified power branches; {SIGNAL_LINKS.length} signal links)</summary>
        <div className="bg-scroll" tabIndex={0}><table className="bg-table">
          <thead><tr><th scope="col">Part</th><th scope="col">From → to</th><th scope="col">Class</th><th scope="col">Evidence</th></tr></thead>
          <tbody>{POWER_BRANCHES.map((b) => <tr key={b.part + b.a}><td className="ct-mono">{b.part.replace("battery:", "")}</td><td className="ct-mono">{b.a} → {b.b}</td><td>{b.class}</td><td>{b.evidence}</td></tr>)}</tbody>
        </table></div>
        <p className="bg-p"><b>Not specified:</b> {UNSPECIFIED.join("; ")}.</p>
      </details>
    </LabFrame>
  );
}
