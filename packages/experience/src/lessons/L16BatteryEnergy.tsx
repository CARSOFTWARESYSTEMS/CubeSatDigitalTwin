"use client";
// Study 16 · Battery Engineering · "Electrochemistry, capacity, energy and state of charge"
//
// What "20 Wh, 80 % charged" means: lithium shuttling between graphite and oxide (an animated cell),
// charge in ampere-hours, energy as the area under the open-circuit voltage curve, power and C-rate,
// two meanings of state of charge (charge-based in the L2 cell model, energy-based in the L1 engine),
// the 2S pack, and what a constant-current discharge actually delivers. Models: eps/battery-ecm.ts
// (H2, unchanged), battery-lab.ts (procedures on it), battery.ts (L1 energy model).
import { useMemo, useRef, useState } from "react";
import { EPS_L2_PARAMETERS, ocvAt, REFERENCE_CELL_ECM, REFERENCE_OCV, scenarioParameters } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { constantCurrentDischarge, energyFraction, storedEnergyWh } from "../../../core/src/battery-lab";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import CellCross from "./l16/CellCross";
import OcvArea from "./l16/OcvArea";

const P = REFERENCE_CELL_ECM;
const NOMINAL = scenarioParameters("nominal");
const NS = EPS_L2_PARAMETERS.pack.cellsInSeries.value;
const CUTOFF = 2.5;
const RATES = [0.2, 0.5, 1, 2] as const;
const RATE_COLORS = ["#45e0a8", "#7cc8ff", "#ffd166", "#ff5468"];
/** L1 engine: energy the bus can draw from an energy-SOC down to the window floor. */
const l1Usable = (soc: number) => Math.max(0, soc - NOMINAL.battery.socMin) * NOMINAL.battery.nominalEnergy * NOMINAL.battery.dischargeEfficiency;

export default function L16BatteryEnergy({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [heroSoc, setHeroSoc] = useState(0.8);
  const [soc, setSoc] = useState(0.8);
  const [cRate, setCRate] = useState(0.5);
  const iA = cRate * P.capacityAh;
  const ocv = ocvAt(P.ocv, soc);
  const terminal = ocv - iA * (P.r0Ohm + P.r1Ohm); // steady polarisation v1 = I R1
  const [pick, setPick] = useState(1);
  const runs = useMemo(() => RATES.map((c) => ({ c, r: constantCurrentDischarge(P, P.capacityAh * c, CUTOFF) })), []);
  const sel = runs[pick]!;

  const checks = useMemo(() => {
    const t = REFERENCE_OCV;
    let mono = true; for (let k = 1; k < t.soc.length; k++) if (!(t.ocvV[k]! > t.ocvV[k - 1]!)) mono = false;
    const r = runs[2]!.r;
    const fullPack = NS * storedEnergyWh(P, 1);
    return [
      { name: "OCV rises monotonically from 2.5 to 4.2 V", pass: mono && Math.abs(t.ocvV[0]! - 2.5) < 0.05 && Math.abs(t.ocvV.at(-1)! - 4.2) < 0.05, detail: `${t.soc.length} points, ${t.ocvV[0]!.toFixed(3)} → ${t.ocvV.at(-1)!.toFixed(3)} V (Chen 2020 shape)` },
      { name: "Energy ledger of a 1 C discharge closes", pass: Math.abs(r.residualWh) < 1e-9, detail: `chemical ${r.chemicalWh.toFixed(4)} = terminal ${r.deliveredWh.toFixed(4)} + heat ${r.heatWh.toFixed(4)} + ΔE_C1 (residual ${r.residualWh.toExponential(1)} Wh)` },
      { name: "Coulomb counting: charge out equals the SOC drop × Q", pass: Math.abs(r.deliveredAh - (1 - r.endSoc) * P.capacityAh) < 1e-9, detail: `${r.deliveredAh.toFixed(5)} Ah vs (1 − ${r.endSoc.toFixed(4)}) × ${P.capacityAh} Ah` },
      { name: "The 2S pack's chemical energy matches the engine's 20 Wh nominal", pass: Math.abs(fullPack - NOMINAL.battery.nominalEnergy) / NOMINAL.battery.nominalEnergy < 0.05, detail: `${NS} × ${P.capacityAh} Ah × ∫OCV = ${fullPack.toFixed(2)} Wh; L1 nominal ${NOMINAL.battery.nominalEnergy} Wh` },
      { name: "Faster discharge delivers less energy", pass: runs.every((x, k) => k === 0 || x.r.deliveredWh < runs[k - 1]!.r.deliveredWh), detail: runs.map((x) => `${x.c} C: ${x.r.deliveredWh.toFixed(2)} Wh`).join(" · ") },
    ];
  }, [runs]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [guess, setGuess] = useState<number | null>(null);
  const usable80 = l1Usable(0.8);

  const questions: Question[] = useMemo(() => [
    { id: "ahwh", prompt: "What is the difference between ampere-hours and watt-hours?", options: ["None: they are the same", "Ah counts charge; Wh counts energy, the charge times the voltage it was delivered at", "Wh is for chargers, Ah for loads", "Ah is larger"], answer: 1,
      explain: <>E = ∫V dQ. One cell holds {P.capacityAh} Ah and {storedEnergyWh(P, 1).toFixed(2)} Wh, because its voltage averages {(storedEnergyWh(P, 1) / P.capacityAh).toFixed(2)} V over the discharge.</> },
    { id: "pack", prompt: `CT-REF-3U puts ${NS} cells in series. Compared with one cell, the pack has…`, options: ["the same voltage, twice the Ah", "twice the voltage, the same Ah, twice the Wh", "twice everything", "half the energy"], answer: 1,
      explain: <>Series cells carry the same current, so the charge (Ah) is one cell's while the voltages add: {(NS * ocvAt(P.ocv, 0.5)).toFixed(2)} V at half charge, {(NS * storedEnergyWh(P, 1)).toFixed(1)} Wh in total.</> },
    { id: "usable", prompt: "The display says \"20 Wh, 80 % charged\". With the engine's 10 % floor and 95 % discharge efficiency, what can the bus actually draw?", options: ["20 Wh", "16 Wh", `About ${usable80.toFixed(1)} Wh`, "8 Wh"], answer: 2,
      explain: <>(0.80 − 0.10) × 20 Wh × 0.95 = {usable80.toFixed(2)} Wh. The bottom 10 % is reserved to protect the cells, and the conversion costs 5 %.</> },
    { id: "rate", prompt: "The same cell is discharged at 2 C instead of 0.2 C. What changes?", options: ["Nothing", "Less energy reaches the load: more is lost as heat in the internal resistance, and the cut-off is reached earlier", "More energy is delivered", "The capacity in Ah grows"], answer: 1,
      explain: <>{runs[0]!.r.deliveredWh.toFixed(2)} Wh at 0.2 C against {runs[3]!.r.deliveredWh.toFixed(2)} Wh at 2 C, with {(runs[3]!.r.heatWh / runs[3]!.r.chemicalWh * 100).toFixed(1)} % of the chemical energy turned into heat.</> },
  ], [runs, usable80]);

  return (
    <LessonShell
      info={info}
      duration="40–50 min"
      summary="A battery stores energy as lithium waiting on the wrong side of the cell. How much is left can be counted as charge, as energy or as a percentage, and the three numbers do not move together. Getting them straight is the first step to knowing whether CT-REF-3U survives the night."
      objectives={[
        "Describe what happens inside a lithium-ion cell during charge and discharge.",
        "Distinguish charge (Ah), capacity, energy (Wh), power (W) and C-rate, and convert between them.",
        "Compute stored energy as the area under the open-circuit voltage curve, and explain why energy-SOC ≠ charge-SOC.",
        "Work out pack voltage, capacity and energy from cells in series and parallel.",
        "Explain why faster discharges deliver less energy, and read \"20 Wh, 80 %\" in the engine's terms.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="battery pack" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="CT-REF-3U's battery pack: two 18650 cells in series." className="ct-stage-fill" look="cinematic" focus="battery" selectedPart="battery" explode={0.4} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Battery /> “20 Wh, {(heroSoc * 100).toFixed(0)} % charged”</p>
          <Slider label="State of charge (charge-based)" value={heroSoc} min={0} max={1} step={0.01} onChange={setHeroSoc} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <div className="l10-hero-readouts">
            <div><span>Charge left</span><b>{(heroSoc * P.capacityAh).toFixed(2)} Ah</b></div>
            <div><span>Energy left</span><b data-metric="l16-hero-energy" data-value={NS * storedEnergyWh(P, heroSoc)}>{(NS * storedEnergyWh(P, heroSoc)).toFixed(1)} Wh</b></div>
            <div><span>Pack OCV</span><b>{(NS * ocvAt(P.ocv, heroSoc)).toFixed(2)} V</b></div>
          </div>
          <p className="l01-def">2S pack of {P.capacityAh} Ah cells; energy = the area under the OCV curve. The engine's own bookkeeping would let the bus draw {l1Usable(heroSoc).toFixed(1)} Wh of it.</p>
        </div>
      }
      visual={(active) => {
        if (active === "derive" || active === "implement" || active === "experiment" || active === "validate") return <div className="l01-visual"><FullscreenFrame label="OCV curve and energy" className="l01-fs"><div className="l13-wrap"><OcvArea table={P.ocv} soc={soc} capacityAh={P.capacityAh} cutoffV={CUTOFF} discharge={active === "experiment" ? { label: `${sel.c} C`, points: sel.r.points.map((x) => ({ soc: x.soc, v: x.v })) } : null} /></div></FullscreenFrame></div>;
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="battery pack" className="l01-fs">
            {webgl ? <HardwareStage label="The battery pack with its cells, thermistor and heater." className="ct-stage-fill" focus="battery" selectedPart="battery" explode={0.5} xray reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the cell diagram carries the study.</p></div>}
            <div className="l05-hud"><b>2S1P Li-ion pack</b><span>battery · 2 × {P.capacityAh} Ah · RT1 thermistor · heater</span></div>
          </FullscreenFrame></div>
        );
        return <div className="l01-visual"><FullscreenFrame label="inside the cell" className="l01-fs"><div className="l13-wrap"><CellCross soc={soc} iA={iA} ocvV={ocv} terminalV={terminal} reduced={reduced} capacityAh={P.capacityAh} /></div></FullscreenFrame></div>;
      }}
      models={["battery.energy.l1"]}
      references={["NASA SE Handbook"]}
      extraReferences={[
        { key: "chen2020", citation: "C.-H. Chen et al., Development of experimental techniques for parameterization of multi-scale lithium-ion battery models, J. Electrochem. Soc. 167, 080534 (2020).", supports: "Electrode open-circuit potentials (LG M50) giving the OCV shape used by the cell model (via PyBaMM's Chen2020 set).", status: "Partly verified" },
        { key: "plett", citation: "G. L. Plett, Battery Management Systems, Vol. I: Battery Modeling, Artech House, 2015.", supports: "Charge-based state of charge, coulomb counting, energy as ∫OCV dQ, equivalent-circuit models.", status: "Not yet verified" },
        { key: "hd3", citation: "CT-REF-3U decision HD3: generic 18650 Li-ion cell, 2.8 Ah rated, 2S1P pack (eps-l2.json).", supports: "Cell capacity and pack topology; a representative cell, not a specific qualified product.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="“20 Wh, 80 % charged”" lead="Telemetry says exactly that. Before eclipse, operations asks: how much energy can the spacecraft actually use?">
        <div className="l14-predict" role="radiogroup" aria-label="Your guess">{["20 Wh", "16 Wh", `About ${usable80.toFixed(0)} Wh`, "8 Wh"].map((x, i) => <button data-analytics-id="l16battery-energy-button-1" data-analytics-event="feature_use" key={x} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : undefined} onClick={() => setGuess(i)}>{x}</button>)}</div>
        {guess !== null && <p className="ct-body l09-reveal" role="status">{guess === 2 ? "Right." : "Not quite."} In the engine's bookkeeping, 80 % of 20 Wh is 16 Wh stored, the bottom 10 % is off-limits and drawing it costs 5 %: (0.8 − 0.1) × 20 × 0.95 = {usable80.toFixed(2)} Wh. And "80 %" itself has two meanings, as you will see.</p>}
      </Stage>

      <Stage id="observe" title="Watch the lithium move." lead="Set the state of charge and a current. Positive discharges into the spacecraft; negative charges from the arrays.">
        <div className="l01-controls">
          <Slider label="State of charge" value={soc} min={0.02} max={1} step={0.01} onChange={setSoc} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Current (C-rate)" value={cRate} min={-1} max={2} step={0.1} onChange={setCRate} format={(v) => `${v > 0 ? "discharge" : v < 0 ? "charge" : "rest"} ${Math.abs(v).toFixed(1)} C · ${Math.abs(v * P.capacityAh).toFixed(2)} A`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Open-circuit voltage" value={ocv} unit="V" d={3} tone="charge" m="l16-ocv" />
          <Readout label="Terminal voltage" value={terminal} unit="V" d={3} tone={cRate > 0 ? "discharge" : "charge"} />
          <Readout label="Power at the terminals" value={terminal * iA} unit="W" d={2} tone="power" />
          <Readout label="Energy fraction at this SOC" value={energyFraction(P, soc) * 100} unit="%" d={1} tone="data" m="l16-efrac" />
        </div>
        <p className="ct-small">Charging raises the terminal voltage above the OCV; discharging pulls it below: the internal resistance in action (Study 17).</p>
      </Stage>

      <Stage id="understand" title="Charge, energy, power, percentage." lead="Seven ideas, built on the cell on the left.">
        <Ideas items={[
          { key: "chem", title: "Rocking-chair chemistry", body: <p>Charging pushes lithium out of the oxide cathode and into the graphite layers of the anode; discharging lets it flow back. Ions cross the electrolyte, electrons take the external path, through the spacecraft. Nothing is "used up": the lithium rocks between the two electrodes.</p> },
          { key: "ah", title: "Charge and capacity (Ah)", body: <p>Capacity Q is how much charge moves from full to empty: {P.capacityAh} Ah per cell, i.e. {P.capacityAh} A for one hour. Counting current over time (coulomb counting) tracks the charge left.</p> },
          { key: "ocv", title: "Voltage depends on how full", body: <p>The open-circuit voltage is the difference of the two electrodes' potentials, and both depend on how much lithium they hold. For this cell it runs from 2.5 V empty to 4.2 V full, steep at both ends and flatter in the middle.</p> },
          { key: "wh", title: "Energy (Wh) is the area", body: <p>Energy is charge times voltage, added up as the charge leaves: E = Q ∫ OCV dSOC, the shaded area of the OCV curve (Derive). One cell: {storedEnergyWh(P, 1).toFixed(2)} Wh.</p> },
          { key: "soc", title: "Two kinds of SOC", body: <p>Charge-SOC is the charge left over the capacity. Energy-SOC is the energy left over the full energy. Because the top of the charge sits at the highest voltage, 80 % of the charge holds only {(energyFraction(P, 0.8) * 100).toFixed(1)} % of the energy. The engine's L1 model tracks energy; the L2 cell model tracks charge.</p> },
          { key: "pw", title: "Power and C-rate", body: <p>Power is V × I right now; energy is power over time. The C-rate expresses current relative to capacity: 1 C = {P.capacityAh} A empties the cell in about an hour, 0.5 C in two.</p> },
          { key: "pack", title: "Packs", body: <p>Cells in series add voltage; in parallel they add charge; either way energies add. CT-REF-3U's 2S1P pack: {(NS * 3.6).toFixed(1)} V nominal, {P.capacityAh} Ah, ≈ {(NS * storedEnergyWh(P, 1)).toFixed(1)} Wh.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="From charge to energy." lead="The left view is the OCV curve; the shaded area up to the current SOC is the energy stored.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\frac{d\\,SOC}{dt} = -\\frac{I}{3600\\,Q},\\qquad Q\\ \\text{in Ah}", say: <>Charge-based SOC by coulomb counting; current positive when discharging.</> },
            { tex: "V_{oc} = U_+(\\theta_+) - U_-(\\theta_-)", say: <>The open-circuit voltage is the cathode potential minus the anode potential, each a function of its lithium fraction θ (Chen 2020 electrode curves).</> },
            { tex: "E(SOC) = 3600\\,Q \\int_0^{SOC} V_{oc}(s)\\,ds \\quad[\\mathrm J]", say: <>Chemical energy stored: {storedEnergyWh(P, soc).toFixed(3)} Wh per cell at {(soc * 100).toFixed(0)} %.</> },
            { tex: "SOC_E = \\frac{E(SOC)}{E(1)} \\neq SOC", say: <>Energy-SOC differs from charge-SOC because V_oc is not constant.</> },
            { tex: "E_{pack} = N_s N_p\\,E_{cell},\\quad V_{pack} = N_s V_{cell},\\quad Q_{pack} = N_p Q_{cell}", say: <>Series and parallel cells; CT-REF-3U: N_s = {NS}, N_p = 1.</> },
          ]} />
          <VarTable caption="Cell and pack" rows={[
            { sym: "Q", meaning: "cell capacity", unit: "Ah", value: P.capacityAh, source: "eps-l2.json (HD3)" },
            { sym: "V_{oc}", meaning: "open-circuit voltage at this SOC", unit: "V", value: ocv.toFixed(3), source: "OCV table (Chen 2020 shape)" },
            { sym: "E_{cell}", meaning: "full cell energy", unit: "Wh", value: storedEnergyWh(P, 1).toFixed(3), source: "battery-lab.ts" },
            { sym: "E_{nom}", meaning: "engine L1 nominal pack energy", unit: "Wh", value: NOMINAL.battery.nominalEnergy, source: "reference-3u.json" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Energy is how much charge you have multiplied by how hard it is pushed (the voltage). The voltage falls as the battery empties, so the last part of the charge carries the least energy.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Counting charge and energy, in code." lead="The engine's exact cell step (H2 model) and the discharge procedure built on it.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts["cc-discharge"].ts} extra={[{ label: "Cell step (exact)", lang: "TypeScript", excerpt: excerpts["ecm-step"].ts }, { label: "L1 battery", lang: "TypeScript", excerpt: excerpts.battery.ts }]} />
          <Note kind="honest" title="Two models, one battery">The L1 mission run tracks energy with fixed 95 % charge and discharge efficiencies and a 10–100 % window. The L2 cell model tracks charge with an OCV curve and resistances, and closes its energy ledger exactly (<span className="ct-mono">battery-ecm.test.ts</span>, <span className="ct-mono">battery-lab.test.ts</span>).</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The code takes small, exact steps of constant current, adds up the charge and the energy that come out, and stops when the voltage reaches its lower limit.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Empty the cell four ways." lead="Constant-current discharges from full to 2.5 V. Pick one to overlay its terminal voltage on the OCV curve.">
        <div className="ct-seg" role="radiogroup" aria-label="Discharge rate">{RATES.map((c, k) => <button data-analytics-id="l16battery-energy-button-2" data-analytics-event="feature_use" key={c} type="button" role="radio" aria-checked={pick === k} onClick={() => setPick(k)}>{c} C</button>)}</div>
        <LineChart title="Terminal voltage against charge delivered" xLabel="charge delivered" yLabel="voltage" yUnit="V" xUnit="Ah" fluid table yMin={2.4} yMax={4.3} xMax={P.capacityAh}
          series={runs.map((x, k) => ({ id: `r${k}`, label: `${x.c} C`, color: RATE_COLORS[k]!, dash: k === pick ? undefined : "4 3", points: x.r.points.map((p) => ({ x: p.ah, y: p.v })) }))} />
        <div className="ct-table-wrap"><table className="ct-table">
          <caption className="ct-sr">Discharge results</caption>
          <thead><tr><th scope="col">Rate</th><th scope="col">Current</th><th scope="col">Time</th><th scope="col">Charge delivered</th><th scope="col">Energy delivered</th><th scope="col">Heat</th></tr></thead>
          <tbody>{runs.map((x, k) => <tr key={x.c} className={k === pick ? "on" : undefined}><td>{x.c} C</td><td className="num">{(x.c * P.capacityAh).toFixed(2)} A</td><td className="num">{(x.r.points.at(-1)!.tS / 60).toFixed(0)} min</td><td className="num">{x.r.deliveredAh.toFixed(3)} Ah</td><td className="num">{x.r.deliveredWh.toFixed(3)} Wh</td><td className="num">{(x.r.heatWh * 1000).toFixed(0)} mWh</td></tr>)}</tbody>
        </table></div>
        <LineChart title="Energy fraction against charge fraction (the two SOCs)" xLabel="charge-SOC" yLabel="energy-SOC" yUnit="%" xUnit="%" fluid table xMax={100} yMin={0} yMax={100} cursor={soc * 100}
          series={[{ id: "e", label: "Energy-SOC of this cell", color: "#45e0a8", points: Array.from({ length: 51 }, (_, k) => ({ x: k * 2, y: energyFraction(P, k / 50) * 100 })) }, { id: "d", label: "Equal (if the voltage were constant)", color: "#8a919c", dash: "4 3", points: [{ x: 0, y: 0 }, { x: 100, y: 100 }] }]} />
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">The pack carrying the spacecraft through the night.</Launch>
          <Launch href="/research/equivalent-circuit-state-estimation" title="Next: the voltage response" kind="lesson">Why the voltage drops the moment the radio transmits.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the bookkeeping." lead="Run live with the cell model.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Representative cell (generic 2.8 Ah 18650 with a published OCV shape), not a measured CT-REF-3U pack. One temperature, no ageing (Study 18), no hysteresis between charge and discharge OCV, no concentration (diffusion) limits beyond one RC element. "Capacity" here is the model's Q; real capacity depends on rate and temperature.</Note>
      </Stage>

      <Stage id="research" title="What a percentage hides." lead="Questions for better battery bookkeeping.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Usable energy, not stored energy</h3><p>Define a state of energy that accounts for the load's current and the cut-off voltage. How different is it from charge-SOC at 2 C?</p><span className="ct-chip data">battery-lab.ts</span></li>
          <li><h3 className="ct-h3">L1 against L2</h3><p>Run the engine's day with the L1 energy model and replay its battery power through the L2 cell. Where do their SOCs disagree, and by how much?</p><span className="ct-chip warning">Engine coupling (H3)</span></li>
          <li><h3 className="ct-h3">OCV hysteresis</h3><p>Real cells show different OCV after charge and after discharge. How would that bias a voltage-based SOC estimate?</p><span className="ct-chip warning">Needs measured data</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
