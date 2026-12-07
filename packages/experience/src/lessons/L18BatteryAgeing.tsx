"use client";
// Lesson 18 · Battery Engineering · "Temperature, ageing, state of health and uncertainty"
//
// How much sooner an aged battery runs out, and how sure we can be: calendar and cycle ageing with
// Arrhenius temperature and SOC stress (battery-ageing.ts, stated representative coefficients), the
// cold's double effect (locked capacity, higher resistance), the CT-REF-3U duty taken from an engine
// day (equivalent full cycles, mean SOC, temperature, eclipse demand), a seeded Monte Carlo fan of
// state of health over the mission, and the engine flying a day at the P5 / P50 / P95 health.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, EPS_L2_PARAMETERS, REFERENCE_CELL_ECM, scenarioParameters, type SimulationResult } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { agedCell, AGEING_UNCERTAINTY, arrhenius, monteCarloSoh, percentiles, REFERENCE_AGEING, sohAfter } from "../../../core/src/battery-ageing";
import { storedEnergyWh } from "../../../core/src/battery-lab";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import HealthGauge from "./l18/HealthGauge";

const NOMINAL = scenarioParameters("nominal");
const P = REFERENCE_CELL_ECM;
const NS = EPS_L2_PARAMETERS.pack.cellsInSeries.value;
const K = 273.15;

/** The duty of a CT-REF-3U day from an engine run. */
function dutyFrom(r: SimulationResult) {
  let dis = 0, socSum = 0, tSum = 0, wsum = 0, ecl = 0, eclMax = 0, inEcl = false;
  for (const s of r.samples) {
    dis += s.dischargeW * s.dt; socSum += s.soc * s.dt; tSum += (s.temperatureK - K) * s.dt; wsum += s.dt;
    if (s.shadow) { ecl += s.dischargeW * s.dt; inEcl = true; } else if (inEcl) { eclMax = Math.max(eclMax, ecl); ecl = 0; inEcl = false; }
  }
  const packWh = NOMINAL.battery.nominalEnergy;
  return { efcPerDay: dis / 3600 / packWh, meanSoc: socSum / wsum, meanTc: tSum / wsum, eclipseNeedWh: eclMax / 3600 };
}

export default function L18BatteryAgeing({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [day, setDay] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(NOMINAL).then((r) => { if (a) setDay(r); }); return () => { a = false; }; }, []);
  const duty = useMemo(() => (day ? dutyFrom(day) : { efcPerDay: 0.6, meanSoc: 0.8, meanTc: 15, eclipseNeedWh: 2 }), [day]);

  const [years, setYears] = useState(3);
  const [tC, setTC] = useState(20);
  const [meanSoc, setMeanSoc] = useState(0.85);
  const [efc, setEfc] = useState(0.6);
  useEffect(() => { if (day) { setMeanSoc(Math.round(duty.meanSoc * 100) / 100); setEfc(Math.round(duty.efcPerDay * 100) / 100); } }, [day]); // eslint-disable-line react-hooks/exhaustive-deps
  const cond = { tC, meanSoc, efcPerDay: efc };
  const age = sohAfter(years * 365, cond);
  const cell = agedCell(P, age.soh, tC);
  const coldLocked = age.soh - cell.capacityAh / P.capacityAh;
  const packUsableWh = NS * storedEnergyWh(cell, 1) * (1 - NOMINAL.battery.socMin);
  const gauge = { calendar: age.calendar, cycle: age.cycle, coldLocked, usable: cell.capacityAh / P.capacityAh, tC, ageingRate: arrhenius(tC, REFERENCE_AGEING.eaCal), rFactor: cell.r0Ohm / P.r0Ohm, r0mOhm: cell.r0Ohm * 1000, packUsableWh, eclipseNeedWh: duty.eclipseNeedWh, years };

  const [heroYears, setHeroYears] = useState(5);
  const heroAge = sohAfter(heroYears * 365, { tC: 20, meanSoc: duty.meanSoc, efcPerDay: duty.efcPerDay });

  /* uncertainty fan */
  const fan = useMemo(() => Array.from({ length: 25 }, (_, k) => k * 3).map((m) => ({ m, p: percentiles(monteCarloSoh(m * 30.4, cond, 300, 1806 + m)) })), [tC, meanSoc, efc]); // eslint-disable-line react-hooks/exhaustive-deps
  const atYears = percentiles(monteCarloSoh(years * 365, cond, 400, 99));
  const [runs, setRuns] = useState<{ label: string; soh: number; r: SimulationResult }[] | null>(null);
  useEffect(() => {
    let a = true; setRuns(null);
    const set = [{ label: "P95 (healthy)", soh: atYears.p95 }, { label: "P50", soh: atYears.p50 }, { label: "P5 (worn)", soh: atYears.p5 }];
    Promise.all(set.map((x) => runSimulation(applyOverrides(NOMINAL, { initial: { soh: Math.max(0.05, Math.min(1, x.soh)) } }), 4))).then((rs) => { if (a) setRuns(set.map((x, i) => ({ ...x, r: rs[i]! }))); });
    return () => { a = false; };
  }, [atYears.p5, atYears.p50, atYears.p95]);

  const checks = useMemo(() => {
    const c = { tC: 25, meanSoc: 0.5, efcPerDay: 0 };
    const mc1 = monteCarloSoh(365, { tC: 20, meanSoc: 0.7, efcPerDay: 1 }, 200, 9), mc2 = monteCarloSoh(365, { tC: 20, meanSoc: 0.7, efcPerDay: 1 }, 200, 9);
    const p1 = percentiles(monteCarloSoh(365, { tC: 20, meanSoc: 0.7, efcPerDay: 1 }, 600)), p5 = percentiles(monteCarloSoh(5 * 365, { tC: 20, meanSoc: 0.7, efcPerDay: 1 }, 600));
    const mono = runs ? runs[0]!.r.metrics.minSoc >= runs[2]!.r.metrics.minSoc - 1e-12 : true;
    return [
      { name: "Arrhenius factor is 1 at 25 °C and ×1.9 per +10 K (50 kJ/mol)", pass: Math.abs(arrhenius(25, 50e3) - 1) < 1e-12 && Math.abs(arrhenius(35, 50e3) - 1.92) < 0.03, detail: `k(25 °C) = ${arrhenius(25, 50e3).toFixed(6)}, k(35 °C) = ${arrhenius(35, 50e3).toFixed(3)}` },
      { name: "Calendar fade follows √t", pass: Math.abs(sohAfter(400, c).calendar / sohAfter(100, c).calendar - 2) < 1e-12, detail: `q(400 d) / q(100 d) = ${(sohAfter(400, c).calendar / sohAfter(100, c).calendar).toFixed(6)}` },
      { name: "Reference calibration: 3 % per year calendar, 20 % per 1000 full cycles", pass: Math.abs(sohAfter(365, c).calendar - 0.03) < 1e-12 && Math.abs(sohAfter(1000, { ...c, efcPerDay: 1 }).cycle - 0.2) < 1e-12, detail: "stated representative coefficients (not fitted to CT-REF-3U cells)" },
      { name: "Monte Carlo is reproducible and its spread grows with time", pass: JSON.stringify(mc1) === JSON.stringify(mc2) && p5.p95 - p5.p5 > p1.p95 - p1.p5, detail: `P5–P95 width: ${((p1.p95 - p1.p5) * 100).toFixed(1)} pts after 1 year, ${((p5.p95 - p5.p5) * 100).toFixed(1)} pts after 5 years` },
      { name: "In the engine, the worn battery's day never ends higher", pass: mono, detail: runs ? runs.map((x) => `${x.label}: SOH ${(x.soh * 100).toFixed(0)} % → min SOC ${(x.r.metrics.minSoc * 100).toFixed(1)} %`).join(" · ") : "engine runs in progress" },
    ];
  }, [runs]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const questions: Question[] = useMemo(() => [
    { id: "calendar", prompt: "Two identical batteries sit unused for a year: one at 40 °C and 100 % charge, one at 15 °C and 50 %. Which ages more?", options: ["The cool, half-charged one", "The warm, full one: calendar ageing accelerates with temperature and state of charge", "Neither: unused batteries do not age", "Both the same"], answer: 1,
      explain: <>At 40 °C the Arrhenius factor is ×{arrhenius(40, REFERENCE_AGEING.eaCal).toFixed(1)}, at 15 °C ×{arrhenius(15, REFERENCE_AGEING.eaCal).toFixed(2)}; high SOC adds a further stress factor.</> },
    { id: "sqrt", prompt: "Calendar fade grows like √t. What does that mean for a mission?", options: ["Fade is fastest early and slows down later", "Fade speeds up every year", "Fade is linear", "There is no fade after a year"], answer: 0,
      explain: <>A diffusion-limited surface layer (SEI) grows like √t: the first year costs as much as the next three combined.</> },
    { id: "cold", prompt: "In a cold eclipse the battery seems \"smaller\". Why?", options: ["It lost lithium permanently", "Accessible capacity falls and resistance rises in the cold; both come back when it warms", "The thermistor is wrong", "It is overcharged"], answer: 1,
      explain: <>At {tC} °C the model locks {(Math.max(0, coldLocked) * 100).toFixed(1)} % of capacity and multiplies R0 by {(cell.r0Ohm / P.r0Ohm / (1 + REFERENCE_AGEING.gR * (1 - age.soh))).toFixed(2)}: why CT-REF-3U carries a battery heater.</> },
    { id: "unc", prompt: "Which state of health should the eclipse energy budget use?", options: ["The median (P50)", "A pessimistic percentile such as P5, because the budget must hold for most plausible batteries", "The as-new value", "The most recent telemetry only"], answer: 1,
      explain: <>After {years} years the model's P5–P95 band spans {(atYears.p5 * 100).toFixed(1)}–{(atYears.p95 * 100).toFixed(1)} %; designing to the median fails half the time.</> },
  ], [tC, coldLocked, cell, age, years, atYears]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="A battery does not just empty and refill; it slowly gets smaller and stiffer. Heat and a full charge speed that up, every cycle adds a little, and cold makes it feel smaller still. None of it is known exactly, so the honest answer to “how long will it last?” is a range."
      objectives={[
        "Explain calendar and cycle ageing and why heat and a high state of charge accelerate them (Arrhenius).",
        "Define state of health and its effects: less capacity, more resistance, less eclipse margin.",
        "Separate reversible temperature effects (cold-locked capacity, resistance) from irreversible ageing.",
        "Derive CT-REF-3U's ageing duty from an engine day: cycles per day, mean SOC, temperature.",
        "Propagate coefficient uncertainty with Monte Carlo and design to a percentile, not to a single number.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="battery pack" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="CT-REF-3U's battery pack with its thermistor and heater." className="ct-stage-fill" look="cinematic" focus="battery" selectedPart="battery" explode={0.4} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Battery /> The same battery, years later</p>
          <Slider label="Mission time" value={heroYears} min={0} max={8} step={0.5} onChange={setHeroYears} format={(v) => `${v} years`} />
          <div className="l10-hero-readouts">
            <div><span>Health</span><b data-metric="l18-hero-soh" data-value={heroAge.soh}>{(heroAge.soh * 100).toFixed(0)} %</b></div>
            <div><span>Calendar</span><b>−{(heroAge.calendar * 100).toFixed(1)} %</b></div>
            <div><span>Cycling</span><b>−{(heroAge.cycle * 100).toFixed(1)} %</b></div>
          </div>
          <p className="l01-def">At 20 °C with CT-REF-3U's engine duty: {duty.efcPerDay.toFixed(2)} full cycles a day at a mean {(duty.meanSoc * 100).toFixed(0)} % SOC. Representative coefficients, stated uncertainty.</p>
        </div>
      }
      visual={(active) => {
        if (active === "experiment" || active === "validate") return (
          <div className="l01-visual"><FullscreenFrame label="state-of-health uncertainty" className="l01-fs"><div className="l17-chart-wrap">
            <LineChart title={`State of health over six years at ${tC} °C (Monte Carlo, 300 batteries per point)`} xLabel="mission time" yLabel="state of health" yUnit="%" xUnit="months" fluid table height={380} xMax={72} yMin={50} yMax={102} cursor={years * 12}
              thresholds={[{ y: 80, label: "80 %: common end-of-life", color: "#ffc53d" }]}
              series={[{ id: "p50", label: "median, with P5–P95 band", color: "#45e0a8", points: fan.map((x) => ({ x: x.m, y: x.p.p50 * 100 })), band: fan.map((x) => ({ x: x.m, lo: x.p.p5 * 100, hi: x.p.p95 * 100 })) }]} />
          </div></FullscreenFrame></div>
        );
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="battery pack" className="l01-fs">
            {webgl ? <HardwareStage label="The pack, its thermistor RT1 and its heater." className="ct-stage-fill" focus="battery" selectedPart="battery:RT1" explode={0.5} xray reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the health gauge carries the lesson.</p></div>}
            <div className="l05-hud"><b>Temperature is measured and controlled</b><span>battery:RT1 thermistor (lesson 08) · heater on LSW5</span></div>
          </FullscreenFrame></div>
        );
        return <div className="l01-visual"><FullscreenFrame label="battery health" className="l01-fs"><div className="l13-wrap"><HealthGauge d={gauge} /></div></FullscreenFrame></div>;
      }}
      models={["battery.energy.l1", "thermal.one-node.l1"]}
      references={[]}
      extraReferences={[
        { key: "schmalstieg", citation: "J. Schmalstieg, S. Käbitz, M. Ecker and D. U. Sauer, A holistic aging model for Li(NiMnCo)O2 based 18650 lithium-ion batteries, J. Power Sources 257, 325–334 (2014).", supports: "Structure of the ageing law: calendar fade ∝ √t with temperature and SOC stress, cycle fade with charge throughput, resistance growth.", status: "Not yet verified" },
        { key: "birkl", citation: "C. R. Birkl et al., Degradation diagnostics for lithium ion cells, J. Power Sources 341, 373–386 (2017).", supports: "Degradation modes (loss of lithium inventory, loss of active material) behind capacity fade and resistance growth.", status: "Not yet verified" },
        { key: "ageing-coeffs", citation: "CubeTwin representative ageing coefficients (battery-ageing.ts): 3 %/year calendar at 25 °C, 50 % SOC; 20 % per 1000 full cycles; Eₐ 50 / 30 / 25 kJ/mol; ±30 % coefficient uncertainty.", supports: "Every number of this lesson's ageing results. Illustrative, not fitted to any CT-REF-3U cell.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="How much sooner does it run out?" lead="On launch day the battery holds 20 Wh. Five years later, at the same eclipse, how much is left, and how sure are we?">
        <p className="ct-body">Move the years in the panel above. Every lap of Earth is a small charge and discharge; every hour at a warm full charge is calendar wear. CT-REF-3U carries a thermistor on its cells (lesson 08) and a heater on load switch LSW5 for a reason: temperature is the lever operations can pull.</p>
      </Stage>

      <Stage id="observe" title="Age it, heat it, cool it." lead="The gauge on the left splits one cell's as-new capacity into what is gone, what is locked by the cold, and what is usable.">
        <div className="l01-controls">
          <Slider label="Mission time" value={years} min={0} max={8} step={0.25} onChange={setYears} format={(v) => `${v.toFixed(2)} years`} />
          <Slider label="Battery temperature" value={tC} min={-20} max={50} step={1} onChange={setTC} format={(v) => `${v} °C`} />
          <Slider label="Mean state of charge" value={meanSoc} min={0.3} max={1} step={0.01} onChange={setMeanSoc} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Equivalent full cycles per day" value={efc} min={0} max={3} step={0.05} onChange={setEfc} format={(v) => `${v.toFixed(2)} / day`} />
        </div>
        <div className="l14-readouts">
          <Readout label="State of health" value={age.soh * 100} unit="%" d={1} tone={age.soh > 0.8 ? "nominal" : "warning"} m="l18-soh" />
          <Readout label="Usable now" value={(cell.capacityAh / P.capacityAh) * 100} unit="%" d={1} tone="charge" />
          <Readout label="R0" value={cell.r0Ohm * 1000} unit="mΩ" d={0} tone="discharge" />
          <Readout label="Eclipse margin" value={packUsableWh / Math.max(1e-9, duty.eclipseNeedWh)} unit="×" d={1} tone="data" m="l18-margin" />
        </div>
        <p className="ct-small">Engine duty (nominal day): {duty.efcPerDay.toFixed(2)} cycles/day, mean SOC {(duty.meanSoc * 100).toFixed(0)} %, one-node temperature {duty.meanTc.toFixed(0)} °C, longest eclipse draws {duty.eclipseNeedWh.toFixed(2)} Wh.</p>
      </Stage>

      <Stage id="understand" title="Wear, cold and doubt." lead="Six ideas.">
        <Ideas items={[
          { key: "sei", title: "Why cells age", body: <p>Side reactions consume lithium and electrolyte: a passivation layer (SEI) grows on the graphite, particles crack, lithium gets stranded. The result is less capacity (fewer usable ions) and more resistance (thicker layers).</p> },
          { key: "cal", title: "Calendar ageing", body: <p>Happens even on the shelf, faster when warm and full. Because the layer slows its own growth, fade goes like √t: the first year costs most.</p> },
          { key: "cyc", title: "Cycle ageing", body: <p>Every charge and discharge moves lithium in and out and strains the particles. Counting in equivalent full cycles, a LEO battery doing sixteen shallow cycles a day does about {duty.efcPerDay.toFixed(1)} full cycles of throughput.</p> },
          { key: "arr", title: "Arrhenius", body: <p>Chemical rates grow exponentially with temperature: with 50 kJ/mol, every 10 K roughly doubles calendar ageing. Cold slows ageing, but costs performance now.</p> },
          { key: "cold", title: "Cold is reversible", body: <p>Below about 25 °C less capacity is accessible and the resistance climbs; warming restores both. Charging in the cold risks lithium plating, which is why the BMS blocks charge below its temperature limit (lesson 21).</p> },
          { key: "unc", title: "State of health is uncertain", body: <p>Coefficients vary from cell to cell and are known only roughly; the temperature history is uncertain too. Propagating that spread gives a band, and design uses its pessimistic edge.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="The ageing law." lead="Semi-empirical forms of the kind fitted to cell tests; this lesson's coefficients are representative.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "k(T) = \\exp\\!\\left[-\\frac{E_a}{R}\\left(\\frac{1}{T} - \\frac{1}{T_{ref}}\\right)\\right]", say: <>Arrhenius acceleration relative to 25 °C; at {tC} °C, k = {arrhenius(tC, REFERENCE_AGEING.eaCal).toFixed(2)} for calendar ageing.</> },
            { tex: "q_{cal} = a\\,k_{cal}(T)\\,s(\\overline{SOC})\\,\\sqrt{t},\\qquad s = 0.6 + 0.8\\,\\overline{SOC}", say: <>Calendar fade; a = 3 %/√year at the reference condition.</> },
            { tex: "q_{cyc} = b\\,k_{cyc}(T)\\,N_{EFC},\\qquad N_{EFC} = \\frac{\\int |I|\\,dt}{2Q}", say: <>Cycle fade with equivalent full cycles; b = 0.02 % per cycle.</> },
            { tex: "SOH = 1 - q_{cal} - q_{cyc},\\qquad R_0 = R_{0,ref}\\,k_R(T)\\,[1 + g(1 - SOH)]", say: <>Health and resistance; g = {REFERENCE_AGEING.gR} (+50 % R0 at 80 % SOH).</> },
            { tex: "SOH_{p} = \\text{percentile}_p\\{SOH(a_i, b_i, T_i, Q_i)\\}_{i=1}^{N}", say: <>Monte Carlo over the coefficient uncertainties: a and b lognormal ±{(AGEING_UNCERTAINTY.aCal * 100).toFixed(0)} %, temperature ±{AGEING_UNCERTAINTY.temperatureK} K, initial capacity ±{(AGEING_UNCERTAINTY.initialCapacity * 100).toFixed(0)} %.</> },
          ]} />
          <VarTable caption="Representative coefficients" rows={[
            { sym: "a", meaning: "calendar fade per √day (25 °C, 50 % SOC)", unit: "1/√d", value: REFERENCE_AGEING.aCal.toExponential(2), source: "stated (3 %/year)" },
            { sym: "b", meaning: "cycle fade per full cycle (25 °C)", unit: "–", value: REFERENCE_AGEING.bCyc.toExponential(1), source: "stated (20 %/1000 cycles)" },
            { sym: "E_{a,cal}, E_{a,cyc}, E_{a,R}", meaning: "activation energies", unit: "kJ/mol", value: `${REFERENCE_AGEING.eaCal / 1000}, ${REFERENCE_AGEING.eaCyc / 1000}, ${REFERENCE_AGEING.eaR / 1000}`, source: "stated, typical magnitude" },
            { sym: "N_{EFC}/\\mathrm{day}", meaning: "CT-REF-3U cycling", unit: "1/d", value: duty.efcPerDay.toFixed(3), source: "engine nominal day" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Heat and a full charge make batteries wear out faster; every cycle wears them a little; cold makes them weaker for a while. Because we do not know the exact numbers, we predict a range and plan for the bad end of it.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Ageing and uncertainty, in code." lead="The ageing law and the aged cell, as the lessons and experiments call them.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.ageing.ts} />
          <Note kind="honest" title="An illustrative model">The forms follow published semi-empirical ageing models; the coefficients are representative and stated, not fitted to CT-REF-3U's cells. <span className="ct-mono">battery-ageing.test.ts</span> checks the Arrhenius normalisation, the √t law, the stated calibration, Monte Carlo reproducibility and that the engine's day only gets worse with lower health.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">A few formulas turn time, temperature, charge level and cycles into a health number; a loop repeats them hundreds of times with slightly different coefficients to see how much the answer could vary.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="The fan, and the engine at its edges." lead="The left chart is the Monte Carlo band at your temperature, SOC and cycling. Then the engine flies a day with the P95, P50 and P5 batteries of your chosen year.">
        <div className="l01-controls">
          <Slider label="Year for the engine runs" value={years} min={0.5} max={8} step={0.5} onChange={setYears} format={(v) => `${v} years`} />
          <Slider label="Battery temperature" value={tC} min={-10} max={45} step={1} onChange={setTC} format={(v) => `${v} °C`} />
        </div>
        <div className="l14-readouts">
          <Readout label="P95 (healthy)" value={atYears.p95 * 100} unit="% SOH" d={1} tone="nominal" />
          <Readout label="P50" value={atYears.p50 * 100} unit="% SOH" d={1} tone="data" m="l18-p50" />
          <Readout label="P5 (worn)" value={atYears.p5 * 100} unit="% SOH" d={1} tone="warning" />
        </div>
        {runs ? (
          <LineChart title="Battery state of charge over one engine day for the three batteries" xLabel="hours" yLabel="SOC" yUnit="%" xUnit="h" fluid table yMin={0} yMax={100}
            thresholds={[{ y: NOMINAL.operations.reserveSoc * 100, label: "reserve", color: "#ffc53d" }]}
            series={runs.map((x, k) => ({ id: `s${k}`, label: `${x.label}, SOH ${(x.soh * 100).toFixed(0)} %`, color: ["#45e0a8", "#7cc8ff", "#ff8a3d"][k]!, dash: ["", "4 3", "2 3"][k], points: x.r.samples.filter((_, i) => i % 3 === 0).map((s) => ({ x: s.t / 3600, y: s.soc * 100 })) }))} />
        ) : <p className="ct-small" role="status">The engine is flying three days…</p>}
        {runs && <p className="ct-small">Minimum SOC: {runs.map((x) => `${x.label} ${(x.r.metrics.minSoc * 100).toFixed(1)} %`).join(" · ")}; safe-mode entries: {runs.map((x) => x.r.metrics.safeEntries).join(" / ")}. The engine's SOC is a fraction of the aged capacity, so the same energy use is a deeper cycle for a worn battery.</p>}
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">Fly the long night with an aged battery.</Launch>
          <Launch href="/lesson/battery-capacity-energy-soc" title="Lesson 16: capacity and energy" kind="lesson">What the percentages count.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the ageing model." lead="Run live.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Representative coefficients, one constant temperature and duty per run, no knee (the accelerated fade late in life), no lithium plating, no ageing of the OCV curve; Monte Carlo spreads are assumed, not measured. Verification shows the code implements these equations; validation would need cell ageing tests under CT-REF-3U's conditions.</Note>
      </Stage>

      <Stage id="research" title="Toward a real health model." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Fit to data</h3><p>Use a published 18650 ageing dataset to fit a, b and the activation energies. How wide are the confidence intervals, and how do they change the fan?</p><span className="ct-chip warning">Needs measured data</span></li>
          <li><h3 className="ct-h3">Operate for life</h3><p>Lower the mean SOC by charging to 90 % instead of 100 %. What does it cost in eclipse margin today, and what does it buy in five years?</p><span className="ct-chip data">battery-ageing.ts + engine</span></li>
          <li><h3 className="ct-h3">Estimate health in orbit</h3><p>Combine lesson 17's filter with a slowly varying capacity state. How many days of telemetry does it take to see a 2 % fade?</p><span className="ct-chip data">ecm-estimation.ts</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
