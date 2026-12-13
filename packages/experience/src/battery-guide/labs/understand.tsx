"use client";
// Stage 01 labs: what a twin is, why a satellite needs a battery, the fundamental quantities, how a cell works and
// how a battery is sized. Numbers come from the engine (mission engine, circuit model, eclipse geometry) or are
// labelled educational calculations.
import { useMemo, useState } from "react";
import { referenceMission } from "../../../../core/src/reference";
import { applyOverrides } from "../../../../core/src/mission";
import { simulate } from "../../../../core/src/simulate";
import { eclipseFraction } from "../../../../core/src/eclipse";
import { orbitalPeriod, semiMajorAxis } from "../../../../core/src/orbit";
import { REFERENCE_CELL_ECM, REFERENCE_OCV, ocvAt } from "../../../../core/src/eps/battery-ecm";
import { constantCurrentDischarge } from "../../../../core/src/battery-lab";
import { nameplateEnergyWh, openCircuitEnergyWh } from "../../../../core/src/battery-twin/quantities";
import { hardwareById } from "../../../../core/src/hardware/registry";
import { eclipseBands } from "../../learn/lab";
import { useReducedMotion } from "../../ui/capabilities";
import { Plot, LabFrame, Num, Out, Outs, Range, Seg, Toggle, fmt, thin } from "./kit";

/* ------------------------------------------------------------------ L01 · twin maturity */
type Maturity = "model" | "simulation" | "emulation" | "shadow" | "twin";
const MATURITY: { id: Maturity; label: string; text: string; links: Record<"measure" | "estimate" | "predict" | "advise" | "act", "auto" | "manual" | "none" | "sim"> }[] = [
  { id: "model", label: "Model", text: "Equations and parameters that describe the battery. No time history, no data from the battery.", links: { measure: "none", estimate: "none", predict: "none", advise: "none", act: "none" } },
  { id: "simulation", label: "Simulation", text: "The model run through time with assumed inputs (a load profile, an orbit). Predictions, but of an assumed battery, not of a particular one.", links: { measure: "none", estimate: "none", predict: "sim", advise: "none", act: "none" } },
  { id: "emulation", label: "Emulation", text: "The simulation behaves like the device at its interfaces (same telemetry format, timing) so that other systems can be tested against it. Still no physical battery.", links: { measure: "sim", estimate: "sim", predict: "sim", advise: "none", act: "none" } },
  { id: "shadow", label: "Digital shadow", text: "Measurements from one identified battery flow automatically into the model, which estimates its state. Information flows one way: from the asset to the model.", links: { measure: "auto", estimate: "auto", predict: "auto", advise: "manual", act: "none" } },
  { id: "twin", label: "Digital twin", text: "A digital shadow whose state is kept synchronised and validated, and whose predictions flow back to decisions about the asset. For a spacecraft battery that return path is advisory (operators decide); no remote actuation is implied here.", links: { measure: "auto", estimate: "auto", predict: "auto", advise: "auto", act: "manual" } },
];

export function TwinMaturityLab() {
  const [m, setM] = useState<Maturity>("simulation");
  const cur = MATURITY.find((x) => x.id === m)!;
  const L = cur.links;
  const cls = (s: string) => `bg-link ${s}`;
  return (
    <LabFrame title="From a model to a physically synchronised twin" evidence={["CONCEPTUAL MODEL", "PHYSICAL BATTERY NOT CONNECTED"]}
      concept="The same equations can be a model, a simulation or part of a twin: what changes is where the data comes from and where the results go."
      model="Conceptual diagram (after the model / shadow / twin distinction by level of data integration, Kritzinger et al. 2018). Not a simulation."
      inputs={<Seg label="Maturity" value={m} onChange={setM} options={MATURITY.map((x) => [x.id, x.label] as const)} />}
      onReset={() => setM("simulation")}
      limits="CubeTwin's battery twin is at the Simulation level today: no physical battery, sensor or telemetry link is connected. Levels above it need an identified battery and its data.">
      <svg className="bg-diagram" viewBox="0 0 900 230" role="img" aria-label={`${cur.label}: ${cur.text}`}>
        {[["Physical battery", 20, L.measure === "auto" || L.act !== "none"], ["Sensors & BMS", 200, L.measure !== "none"], ["State estimation", 380, L.estimate !== "none"], ["Battery model", 560, true], ["Decisions & operators", 740, L.advise !== "none"]].map(([t, x, on]) => (
          <g key={t as string} className={`bg-node${on ? " on" : ""}`}><rect x={x as number} y={70} width={140} height={64} rx={14} /><text x={(x as number) + 70} y={107} textAnchor="middle">{t as string}</text></g>
        ))}
        <line className={cls(L.measure)} x1={160} y1={102} x2={200} y2={102} markerEnd="url(#bg-ah)" />
        <line className={cls(L.estimate)} x1={340} y1={102} x2={380} y2={102} markerEnd="url(#bg-ah)" />
        <line className={cls(L.predict === "none" ? "none" : L.estimate === "none" ? "sim" : "auto")} x1={520} y1={102} x2={560} y2={102} markerEnd="url(#bg-ah)" />
        <line className={cls(L.advise)} x1={700} y1={102} x2={740} y2={102} markerEnd="url(#bg-ah)" />
        <path className={cls(L.act)} d="M810 134 V190 H90 V136" fill="none" markerEnd="url(#bg-ah)" />
        <text className="bg-diagram-note" x={450} y={212} textAnchor="middle">{L.act === "none" ? "No return path to the physical battery" : "Return path: advisory decisions by operators (no remote actuation)"}</text>
        <text className="bg-diagram-note" x={450} y={40} textAnchor="middle">{m === "simulation" || m === "model" ? "Inputs are assumptions (orbit, loads), not measurements" : m === "emulation" ? "The model stands in for the battery at its interfaces" : "Measurements of one identified battery drive the model"}</text>
        <defs><marker id="bg-ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" fill="currentColor" /></marker></defs>
      </svg>
      <p className="bg-p"><b>{cur.label}.</b> {cur.text}</p>
      <p className="bg-legend"><i className="auto" />automatic data flow <i className="manual" />manual or advisory <i className="sim" />simulated stand-in <i className="none" />absent</p>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L02 · one orbit of energy */
export function OrbitEnergyLab() {
  const [beta, setBeta] = useState(0);
  const [attitude, setAttitude] = useState<"sun-face" | "nadir">("sun-face");
  const [tMin, setTMin] = useState(40);
  const run = useMemo(() => {
    const base = referenceMission();
    const period = orbitalPeriod(semiMajorAxis(base.orbit.altitude));
    return simulate(applyOverrides(base, { environment: { betaAngle: beta }, operations: { attitude }, simulation: { duration: Math.round(period) } }));
  }, [beta, attitude]);
  const end = run.samples.at(-1)!.t;
  const s = run.samples[Math.min(run.samples.length - 1, Math.max(0, Math.round((tMin * 60) / end * (run.samples.length - 1))))]!;
  const bands = eclipseBands(run).map((b) => ({ from: b.from / 60, to: b.to / 60 }));
  const pts = thin(run.samples, 500);
  const w = (x: number) => Math.max(1.5, Math.min(14, x * 1.6));
  const battW = s.chargeW > 1e-6 ? -s.chargeW : s.dischargeW;
  return (
    <LabFrame title="One orbit of the reference spacecraft's energy" evidence={["SIMULATED"]}
      concept="Sunlight reaches the array only part of each orbit. The battery charges when generation exceeds the loads and discharges when it does not, above all in eclipse."
      model={<>Mission engine <span className="ct-mono">battery.energy.l1</span> (orbit, Sun and β, cylindrical eclipse, attitude, body-mounted array, energy reservoir), reference mission CT-REF-3U, 500 km circular orbit, one orbit at a 10 s step.</>}
      inputs={<>
        <Range label="Sun angle to the orbit plane β" unit="°" value={beta} min={0} max={80} step={5} onChange={setBeta} />
        <Seg label="Attitude" value={attitude} onChange={setAttitude} options={[["sun-face", "Sun-pointing"], ["nadir", "Earth-pointing"]]} />
        <Range label="Time in the orbit" unit="min" value={tMin} min={0} max={Math.floor(end / 60)} step={1} onChange={setTMin} />
      </>}
      onReset={() => { setBeta(0); setAttitude("sun-face"); setTMin(40); }}
      limits="Energy model only (no voltage or current); constant loads per mode; no thermal coupling of the battery. Fictional reference spacecraft.">
      <svg className="bg-diagram" viewBox="0 0 900 190" role="img" aria-label={`At ${tMin} min: ${s.shadow ? "in eclipse" : "in sunlight"}, array ${fmt(s.pvW, 2)} W, loads ${fmt(s.servedW, 2)} W, battery ${battW >= 0 ? "discharging" : "charging"} ${fmt(Math.abs(battW), 2)} W, SOC ${fmt(s.soc * 100, 1)} %.`}>
        <g className={`bg-node${s.shadow ? "" : " on solar"}`}><rect x={20} y={60} width={150} height={70} rx={14} /><text x={95} y={92} textAnchor="middle">{s.shadow ? "Eclipse" : "Sun"}</text><text className="bg-num" x={95} y={114} textAnchor="middle">{fmt(s.incidentW, 1)} W on array</text></g>
        <g className="bg-node on"><rect x={250} y={60} width={150} height={70} rx={14} /><text x={325} y={92} textAnchor="middle">Solar array</text><text className="bg-num" x={325} y={114} textAnchor="middle">{fmt(s.pvW, 2)} W</text></g>
        <g className="bg-node on"><rect x={480} y={60} width={150} height={70} rx={14} /><text x={555} y={92} textAnchor="middle">Power bus (EPS)</text><text className="bg-num" x={555} y={114} textAnchor="middle">{fmt(s.busW, 2)} W in</text></g>
        <g className="bg-node on"><rect x={720} y={10} width={160} height={64} rx={14} /><text x={800} y={38} textAnchor="middle">Loads</text><text className="bg-num" x={800} y={58} textAnchor="middle">{fmt(s.servedW, 2)} W · {s.mode}</text></g>
        <g className={`bg-node on ${battW > 0 ? "discharge" : "charge"}`}><rect x={720} y={112} width={160} height={64} rx={14} /><text x={800} y={140} textAnchor="middle">Battery · SOC {fmt(s.soc * 100, 1)} %</text><text className="bg-num" x={800} y={160} textAnchor="middle">{battW > 1e-6 ? `discharging ${fmt(battW, 2)} W` : battW < -1e-6 ? `charging ${fmt(-battW, 2)} W` : "idle"}</text></g>
        <line className="bg-flow solar" x1={170} y1={95} x2={250} y2={95} style={{ strokeWidth: w(s.pvW) }} />
        <line className="bg-flow power" x1={400} y1={95} x2={480} y2={95} style={{ strokeWidth: w(s.busW) }} />
        <line className="bg-flow power" x1={630} y1={85} x2={720} y2={42} style={{ strokeWidth: w(s.servedW) }} />
        <line className={`bg-flow ${battW > 0 ? "discharge" : "charge"}`} x1={630} y1={105} x2={720} y2={144} style={{ strokeWidth: w(Math.abs(battW)) }} />
      </svg>
      <Outs>
        <Out label="Orbit period" value={run.metrics.periodS / 60} unit="min" d={1} />
        <Out label="Eclipse in this orbit" value={(run.orbits[0]?.eclipseS ?? 0) / 60} unit="min" d={1} note={`β = ${beta}°`} />
        <Out label="Generated (bus)" value={run.orbits[0]?.generatedWh ?? 0} unit="Wh" d={2} tone="solar" />
        <Out label="Served to loads" value={run.orbits[0]?.servedWh ?? 0} unit="Wh" d={2} />
        <Out label="Lowest SOC" value={(run.orbits[0]?.minSoc ?? 0) * 100} unit="%" d={1} />
        <Out label="Energy balance" value={run.orbits[0]?.balanceWh ?? 0} unit="Wh" d={2} note="+ surplus, − deficit" tone={(run.orbits[0]?.balanceWh ?? 0) < 0 ? "warning" : "nominal"} />
      </Outs>
      <Plot title="Array power, load and battery state of charge" summary={`Over one ${fmt(run.metrics.periodS / 60, 1)} min orbit the array produces power only outside the shaded eclipse; SOC falls in eclipse and recovers in sunlight.`}
        series={[
          { id: "pv", label: "array W", color: "var(--ct-solar)", points: pts.map((x) => ({ x: x.t / 60, y: x.pvW })) },
          { id: "load", label: "loads W", color: "var(--ct-power)", dashed: true, points: pts.map((x) => ({ x: x.t / 60, y: x.servedW })) },
          { id: "soc", label: "SOC × 10 (%/10)", color: "var(--ct-charge)", points: pts.map((x) => ({ x: x.t / 60, y: x.soc * 10 })) },
        ]} xLabel="time (min)" yLabel="W · SOC/10" xUnit="min" bands={bands} cursor={tMin} />
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L03 · fundamentals */
const F0 = { q: 2.8, v: 3.6, n: 2, i: 1.4, r: 40, soc: 90, soh: 100, socMin: 10, eta: 95 };
export function FundamentalsLab() {
  const [f, setF] = useState(F0);
  const set = (k: keyof typeof F0) => (v: number) => setF({ ...f, [k]: v });
  const Rp = (f.n * f.r) / 1000, Vp = f.n * f.v, I = f.i;
  const usableAh = f.q * (f.soh / 100) * Math.max(0, f.soc - f.socMin) / 100;
  const cell = useMemo(() => ({ ...REFERENCE_CELL_ECM, capacityAh: f.q, r0Ohm: f.r / 1000 }), [f.q, f.r]);
  const engine = useMemo(() => { try { return constantCurrentDischarge(cell, I, 3.0, { soc: 1, v1V: 0 }, 10); } catch { return null; } }, [cell, I]);
  return (
    <LabFrame title="The quantities of a battery, with units" evidence={["EDUCATIONAL CALCULATION", "SIMULATED"]}
      concept="Capacity counts charge (Ah); energy counts charge times voltage (Wh); power is the rate (W). Internal resistance turns part of it into heat."
      model={<>Formulas below (educational); the cross-check row runs the circuit model <span className="ct-mono">battery.thevenin.l2</span> (one cell with your capacity and R0, representative OCV, R1 = 20 mΩ, C1 = 1500 F) in a constant-current discharge from full to 3.0 V.</>}
      inputs={<>
        <Num label="Cell capacity Q" unit="Ah" value={f.q} min={0.5} max={10} step={0.1} onChange={set("q")} />
        <Num label="Cell nominal voltage" unit="V" value={f.v} min={1} max={4.5} step={0.05} onChange={set("v")} />
        <Num label="Cells in series" value={f.n} min={1} max={8} onChange={set("n")} />
        <Num label="Current I" unit="A" value={f.i} min={0.05} max={10} step={0.05} onChange={set("i")} hint="+ = discharge" />
        <Num label="Cell resistance R0" unit="mΩ" value={f.r} min={5} max={200} onChange={set("r")} />
        <Num label="State of charge" unit="%" value={f.soc} min={0} max={100} onChange={set("soc")} />
        <Num label="State of health" unit="%" value={f.soh} min={50} max={100} onChange={set("soh")} />
        <Num label="Lowest allowed SOC" unit="%" value={f.socMin} min={0} max={90} onChange={set("socMin")} />
        <Num label="Discharge efficiency η" unit="%" value={f.eta} min={50} max={100} onChange={set("eta")} />
      </>}
      onReset={() => setF(F0)}
      limits="The formulas treat voltage as constant; the real terminal voltage follows the OCV curve and the current. That is exactly what the engine row shows.">
      <Outs>
        <Out label="Pack nominal voltage n·V" value={Vp} unit="V" d={2} />
        <Out label="Nameplate energy n·V·Q" value={Vp * f.q} unit="Wh" d={2} />
        <Out label="Charge Q in coulombs" value={f.q * 3600} unit="C" d={0} note="1 Ah = 3600 C" />
        <Out label="C-rate I/Q" value={I / f.q} unit="C" d={2} note={`${fmt(f.q / I, 2)} h for a full discharge at this rate`} />
        <Out label="Power at nominal voltage" value={Vp * I} unit="W" d={2} />
        <Out label="Ohmic drop I·R0·n" value={I * Rp * 1000} unit="mV" d={0} tone="discharge" />
        <Out label="Heat I²·R0·n" value={I * I * Rp} unit="W" d={3} />
        <Out label="Usable charge Q·SOH·(SOC − SOC_min)" value={usableAh} unit="Ah" d={3} />
        <Out label="Runtime at I" value={(usableAh / I) * 60} unit="min" d={1} />
        <Out label="Energy to the load η·V·usable" value={(f.eta / 100) * Vp * usableAh} unit="Wh" d={2} note="depth of discharge = SOC − SOC_min" />
      </Outs>
      <div className="bg-cross">
        <p className="bg-cross-k">Engine cross-check · full to 3.0 V per cell at {fmt(I, 2)} A</p>
        {engine ? <Outs>
          <Out label="Delivered charge" value={engine.deliveredAh} unit="Ah" d={3} note={`${fmt((engine.deliveredAh / f.q) * 100, 1)} % of Q`} tone="data" />
          <Out label="Delivered energy (pack)" value={f.n * engine.deliveredWh} unit="Wh" d={2} note={`nameplate ${fmt(Vp * f.q, 2)} Wh`} tone="data" />
          <Out label="Heat in the cells" value={f.n * engine.heatWh} unit="Wh" d={3} />
          <Out label="Mean cell voltage" value={engine.deliveredWh / Math.max(1e-9, engine.deliveredAh)} unit="V" d={3} note={`your nominal ${fmt(f.v, 2)} V`} />
        </Outs> : <p className="bg-p">The engine needs a positive current.</p>}
      </div>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L04 · cell cross-section */
// Layer thicknesses of the published reference cell (PyBaMM parameter set Chen2020, read from PyBaMM 26.11):
// Cu collector 12 µm, negative electrode 85.2 µm, separator 12 µm, positive electrode 75.6 µm, Al collector 16 µm.
const LAYERS = [["Cu current collector", 12, "cu"], ["Negative electrode (graphite)", 85.2, "neg"], ["Separator + electrolyte", 12, "sep"], ["Positive electrode (metal oxide)", 75.6, "pos"], ["Al current collector", 16, "al"]] as const;
export function CellSectionLab() {
  const [mode, setMode] = useState<"discharge" | "charge">("discharge");
  const [soc, setSoc] = useState(60);
  const reduced = useReducedMotion();
  const total = LAYERS.reduce((a, l) => a + l[1], 0);
  let x = 40;
  const geo = LAYERS.map(([name, th, k]) => { const w = (th / total) * 620; const g = { name, th, k, x, w }; x += w; return g; });
  const neg = geo[1]!, pos = geo[3]!;
  const ocv = ocvAt(REFERENCE_OCV, soc / 100);
  const dir = mode === "discharge" ? 1 : -1;
  const ions = [0.18, 0.34, 0.5, 0.66, 0.82];
  return (
    <LabFrame title="Inside a lithium-ion cell" evidence={["CONCEPTUAL MODEL"]}
      concept="Lithium ions cross the electrolyte and separator inside the cell; electrons cannot, so they take the outside path through the load. Both flows reverse when charging."
      model={<>Conceptual picture, not an electrochemical simulation. Layer proportions are those of a published reference cell (PyBaMM <span className="ct-mono">Chen2020</span>), not of the CT-REF-3U cell. The rest voltage shown is the engine's representative OCV table.</>}
      inputs={<>
        <Seg label="Direction" value={mode} onChange={setMode} options={[["discharge", "Discharge (powering a load)"], ["charge", "Charge"]]} />
        <Range label="State of charge" unit="%" value={soc} min={0} max={100} step={5} onChange={setSoc} />
      </>}
      onReset={() => { setMode("discharge"); setSoc(60); }}
      limits="Ion paths are drawn straight and uniformly spaced; real transport is diffusion and migration through porous electrodes (lesson 17 models it). Lithium fill levels are illustrative, proportional to SOC.">
      <svg className={`bg-diagram bg-cell${reduced ? " still" : ""}`} viewBox="0 0 700 300" role="img" aria-label={`${mode === "discharge" ? "Discharge" : "Charge"}: lithium ions move ${mode === "discharge" ? "from the negative to the positive electrode" : "from the positive to the negative electrode"} through the separator; electrons move ${mode === "discharge" ? "from the negative terminal through the load to the positive terminal" : "from the charger into the negative terminal"}. Rest voltage at ${soc} % SOC: ${ocv.toFixed(3)} V.`}>
        {geo.map((g) => <g key={g.k} className={`bg-layer ${g.k}`}><rect x={g.x} y={70} width={g.w} height={150} /><text x={g.x + g.w / 2} y={240} textAnchor="middle" className="bg-layer-t">{g.k === "cu" ? "Cu" : g.k === "al" ? "Al" : g.k === "sep" ? "Sep." : g.k === "neg" ? "Negative" : "Positive"}</text><text x={g.x + g.w / 2} y={256} textAnchor="middle" className="bg-layer-u">{g.th} µm</text></g>)}
        <rect className="bg-li neg" x={neg.x} y={70 + 150 * (1 - soc / 100)} width={neg.w} height={150 * (soc / 100)} />
        <rect className="bg-li pos" x={pos.x} y={70 + 150 * (soc / 100)} width={pos.w} height={150 * (1 - soc / 100)} />
        {ions.map((f, i) => (
          <g key={i} className={`bg-ion ${mode}`} style={{ animationDelay: `${-i * 0.4}s` }}>
            <line x1={neg.x + neg.w * 0.55} y1={70 + 150 * f} x2={pos.x + pos.w * 0.45} y2={70 + 150 * f} />
            <text x={(neg.x + pos.x + pos.w) / 2} y={66 + 150 * f} textAnchor="middle">Li⁺ {dir > 0 ? "→" : "←"}</text>
          </g>
        ))}
        <path className={`bg-eflow ${mode}`} d={`M${geo[0]!.x + 6} 70 V28 H${geo[4]!.x + geo[4]!.w - 6} V70`} fill="none" />
        <g className="bg-loadbox"><rect x={300} y={14} width={100} height={28} rx={8} /><text x={350} y={33} textAnchor="middle">{mode === "discharge" ? "Load" : "Charger"}</text></g>
        <text className="bg-diagram-note" x={350} y={290} textAnchor="middle">electrons (e⁻) {mode === "discharge" ? "Cu → load → Al" : "charger → Cu (pushed against the cell voltage)"} · not to scale in the vertical direction</text>
      </svg>
      <Outs>
        <Out label="Rest voltage (OCV) at this SOC" value={ocv} unit="V" d={3} tone="data" note="engine's representative OCV table" />
        <Out label="Negative electrode lithium" text={`${soc} % (illustrative)`} />
        <Out label="Ion flow in the electrolyte" text={mode === "discharge" ? "negative → positive" : "positive → negative"} />
        <Out label="Electron flow outside" text={mode === "discharge" ? "negative terminal → load → positive" : "charger → negative terminal"} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L05 · sizing */
const Z0 = { altKm: 500, beta: 0, loadW: 1.7, dod: 30, eolSoh: 80, eta: 95, years: 2 };
export function SizingLab() {
  const m = referenceMission();
  const [z, setZ] = useState(Z0);
  const set = (k: keyof typeof Z0) => (v: number) => setZ({ ...z, [k]: v });
  const a = semiMajorAxis(z.altKm * 1000), period = orbitalPeriod(a), ecl = eclipseFraction(a, z.beta) * period;
  const needWh = (z.loadW * ecl) / 3600 / (z.eta / 100);
  const reqNameplate = needWh / ((z.dod / 100) * (z.eolSoh / 100));
  const have = nameplateEnergyWh(), oc = openCircuitEnergyWh();
  const dodBol = needWh / have, dodEol = needWh / (have * (z.eolSoh / 100));
  const cycles = ecl > 0 ? (z.years * 365.25 * 86400) / period : 0;
  const cellMass = (hardwareById("battery:B1")?.mass?.valueG ?? 0) * 2;
  const baseline = m.loads.obc + m.loads.epsOverhead + m.loads.adcsPointing + m.loads.radioReceive;
  return (
    <LabFrame title="Size a battery for an orbit" evidence={["EDUCATIONAL CALCULATION", "SIMULATED"]}
      concept="The battery must carry the eclipse load with margin at end of life, without exceeding a depth of discharge chosen for cycle life."
      model={<>Orbit period and eclipse duration from the engine (<span className="ct-mono">orbitalPeriod</span>, cylindrical-shadow <span className="ct-mono">eclipseFraction</span>); energy arithmetic below is an educational sizing calculation. CT-REF-3U nameplate from the circuit model's parameters.</>}
      inputs={<>
        <Num label="Altitude" unit="km" value={z.altKm} min={300} max={1500} step={10} onChange={set("altKm")} />
        <Num label="β angle" unit="°" value={z.beta} min={0} max={85} onChange={set("beta")} hint="0 to 85°; above about 68° at 500 km there is no eclipse" />
        <Num label="Mean load in eclipse" unit="W" value={z.loadW} min={0.1} max={30} step={0.1} onChange={set("loadW")} hint={`reference baseline ${fmt(baseline, 1)} W (OBC, EPS, ADCS, receiver)`} />
        <Num label="Max depth of discharge per eclipse" unit="%" value={z.dod} min={5} max={100} onChange={set("dod")} hint="design choice for cycle life" />
        <Num label="State of health at end of life" unit="%" value={z.eolSoh} min={50} max={100} onChange={set("eolSoh")} hint="design assumption" />
        <Num label="Discharge path efficiency" unit="%" value={z.eta} min={50} max={100} onChange={set("eta")} hint={`reference mission ${m.battery.dischargeEfficiency * 100} %`} />
        <Num label="Mission lifetime" unit="years" value={z.years} min={0.25} max={10} step={0.25} onChange={set("years")} />
      </>}
      onReset={() => setZ(Z0)}
      limits="Constant eclipse load; no heater, temperature or rate effects; nameplate energy is not deliverable energy (lesson 3). Margins and depth-of-discharge limits must come from the mission's own requirements and cell test data.">
      <Outs>
        <Out label="Orbit period" value={period / 60} unit="min" d={1} />
        <Out label="Eclipse duration" value={ecl / 60} unit="min" d={1} note={ecl ? `${fmt((ecl / period) * 100, 1)} % of the orbit` : "no eclipse at this β"} tone="data" />
        <Out label="Energy drawn per eclipse" value={needWh} unit="Wh" d={2} note="load × duration ÷ η" />
        <Out label="Required nameplate energy" value={reqNameplate} unit="Wh" d={1} note="≥ energy ÷ (DoD × SOH_EOL)" />
        <Out label="CT-REF-3U nameplate (2S, 2.8 Ah)" value={have} unit="Wh" d={2} note={`open-circuit content ${fmt(oc, 2)} Wh`} />
        <Out label="Depth of discharge, beginning of life" value={dodBol * 100} unit="%" d={1} tone={dodBol * 100 > z.dod ? "warning" : "nominal"} note={dodBol * 100 > z.dod ? "above your limit" : "within your limit"} />
        <Out label="Depth of discharge, end of life" value={dodEol * 100} unit="%" d={1} tone={dodEol * 100 > z.dod ? "warning" : "nominal"} note={dodEol * 100 > z.dod ? "above your limit" : "within your limit"} />
        <Out label="Charge/discharge cycles over the mission" value={cycles} d={0} note="one per orbit with an eclipse" />
        <Out label="Cell mass (registry estimate)" value={cellMass} unit="g" d={0} note={`${fmt(have / (cellMass / 1000), 0)} Wh/kg at cell level`} />
      </Outs>
    </LabFrame>
  );
}
