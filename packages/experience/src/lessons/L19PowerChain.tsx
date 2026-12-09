"use client";
// Study 19 · Electrical Power System · "Generation, conversion, storage and distribution"
//
// Where every watt goes between the solar cell and the radio: the engine's day (L1 mission run,
// exact bus balance at every sample) drawn as a live power-flow diagram, the daily energy ledger from
// sunlight on the cells to the loads, the battery in and out, curtailment, and the EPS L2 refinement:
// the 5 V and 3.3 V regulators and the load switches (eps/regulator.ts, eps/load-switch.ts, unchanged),
// routed with power-chain.ts. L1 and L2 are kept visibly separate.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, REFERENCE_REGULATORS, regulatorPoint, scenarioParameters, stateAt, type AttitudeMode, type SimulationResult } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { distribution, loadBreakdown, totalLoad } from "../../../core/src/power-chain";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, VarTable } from "../learn/kit";
import { ClockTimeline, eclipseBands, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import { ATTITUDE_LABEL } from "./shared";
import type { LessonModuleProps } from "../learn/loaders";
import PowerFlow, { type FlowState } from "./l19/PowerFlow";

const NOMINAL = scenarioParameters("nominal");
const V_BAT = 7.4; // pack voltage for the L2 distribution (2S Li-ion mid-charge; stated)
const WH = 3600;

function flowAt(run: SimulationResult, t: number, cellEff: number): FlowState {
  const s = stateAt(run, t).sample;
  return { sunW: s.pvW / cellEff, pvW: s.pvW, busW: s.busW, convHeatW: s.converterHeatW, chargeW: s.chargeW, dischargeW: s.dischargeW, batteryHeatW: s.batteryHeatW, curtailedW: s.curtailedW, servedW: s.servedW, unmetW: s.unmetW, shadow: s.shadow, soc: s.soc, mode: s.mode };
}

function Flow({ run, clock, params }: { run: SimulationResult; clock: Clock; params: typeof NOMINAL }) {
  const t = useClockTime(clock);
  const f = flowAt(run, t, params.solar.cellEfficiency);
  const s = stateAt(run, t).sample;
  const b = loadBreakdown(params, s);
  // one band scale for the whole day: the day's peak sunlight on the cells
  const peakSunW = useMemo(() => run.samples.reduce((m, x) => Math.max(m, x.pvW), 0) / params.solar.cellEfficiency, [run, params.solar.cellEfficiency]);
  return <PowerFlow f={f} loads={b} dist={distribution(b, V_BAT)} peakSunW={peakSunW} />;
}

function daily(run: SimulationResult, p: typeof NOMINAL) {
  const L = run.ledger;
  let distLoss = 0;
  for (const s of run.samples) distLoss += distribution(loadBreakdown(p, s), V_BAT).lossW * s.dt;
  return { sun: L.pvJ / p.solar.cellEfficiency / WH, pv: L.pvJ / WH, bus: L.busJ / WH, conv: L.converterHeatJ / WH, served: L.servedJ / WH, charge: L.chargeJ / WH, discharge: L.dischargeJ / WH, batHeat: L.batteryHeatJ / WH, curtailed: L.curtailedJ / WH, unmet: L.unmetJ / WH, stored: (L.storedEndJ - L.storedStartJ) / WH, residual: L.electricalResidualJ, distLoss: distLoss / WH };
}

export default function L19PowerChain({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [att, setAtt] = useState<AttitudeMode>("sun-face");
  const params = useMemo(() => applyOverrides(NOMINAL, { operations: { attitude: att } }), [att]);
  const [run, setRun] = useState<SimulationResult | null>(null);
  const [other, setOther] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; setRun(null); runSimulation(params).then((r) => { if (a) setRun(r); }); return () => { a = false; }; }, [params]);
  const otherAtt: AttitudeMode = att === "sun-face" ? "nadir" : "sun-face";
  const otherParams = useMemo(() => applyOverrides(NOMINAL, { operations: { attitude: otherAtt } }), [otherAtt]);
  useEffect(() => { let a = true; runSimulation(otherParams).then((r) => { if (a) setOther(r); }); return () => { a = false; }; }, [otherParams]);
  const pb = usePlaybackClock(86400, { initial: 1800, speed: 300, autoplay: !reduced });
  const d = useMemo(() => (run ? daily(run, params) : null), [run, params]);
  const d2 = useMemo(() => (other ? daily(other, otherParams) : null), [other, otherParams]);

  const regCurve = useMemo(() => Array.from({ length: 40 }, (_, k) => 0.005 * Math.pow(1.17, k)).filter((i) => i <= 1.5).map((i) => ({ i, e5: regulatorPoint(REFERENCE_REGULATORS["5V"], V_BAT, i).efficiency, e3: regulatorPoint(REFERENCE_REGULATORS["3V3"], V_BAT, i).efficiency })), []);

  const checks = useMemo(() => {
    if (!run || !d) return [];
    let worstBus = 0, worstLoads = 0;
    for (const s of run.samples) { worstBus = Math.max(worstBus, Math.abs(s.busW + s.dischargeW - s.servedW - s.chargeW - s.curtailedW)); worstLoads = Math.max(worstLoads, Math.abs(totalLoad(loadBreakdown(params, s)) - s.loadW)); }
    const rp = regulatorPoint(REFERENCE_REGULATORS["5V"], V_BAT, 0.3);
    const lossSum = Object.values(rp.losses).reduce((a, x) => a + x, 0);
    return [
      { name: "The engine's daily electrical ledger closes", pass: Math.abs(d.residual) < 1e-3, detail: `residual ${d.residual.toExponential(1)} J over 24 h` },
      { name: "Bus balance at every sample: bus + discharge = served + charge + curtailed", pass: worstBus < 1e-9, detail: `worst ${worstBus.toExponential(1)} W over ${run.samples.length} samples` },
      { name: "The named loads add up to the engine's load at every sample", pass: worstLoads < 1e-9, detail: `worst ${worstLoads.toExponential(1)} W (OBC, EPS, ADCS, radio, payload, heater)` },
      { name: "5 V regulator power balance: P_in = P_out + losses + quiescent", pass: Math.abs(rp.pInW - (rp.pOutW + lossSum + rp.quiescentW)) < 1e-9, detail: `at 0.3 A: ${rp.pInW.toFixed(4)} = ${rp.pOutW.toFixed(4)} + ${lossSum.toFixed(4)} + ${rp.quiescentW.toFixed(4)} W; efficiency ${(rp.efficiency * 100).toFixed(1)} %` },
      { name: "L2 distribution costs a few percent of the day's load energy", pass: d.distLoss > 0 && d.distLoss < 0.2 * d.served, detail: `${d.distLoss.toFixed(2)} Wh of ${d.served.toFixed(2)} Wh served (${((100 * d.distLoss) / d.served).toFixed(1)} %), not in the L1 run` },
    ];
  }, [run, d, params]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [guess, setGuess] = useState<number | null>(null);

  const questions: Question[] = useMemo(() => [
    { id: "biggest", prompt: "Over a day, where is most of the sunlight that lands on CT-REF-3U's cells lost?", options: ["In the battery", "In the cells themselves: most photons' energy is never converted", "In the radio", "In the regulators"], answer: 1,
      explain: <>{d ? `${d.sun.toFixed(0)} Wh of sunlight on the cells became ${d.pv.toFixed(1)} Wh of electricity: ${(100 - (100 * d.pv) / d.sun).toFixed(0)} % stays behind as heat (Study 13).` : "Most of it: the cell efficiency is about 28 %."}</> },
    { id: "bus", prompt: "At every instant, the bus must balance. Which equation holds in the engine?", options: ["PV = loads", "bus + battery discharge = loads served + battery charge + curtailed", "loads = battery", "sunlight = loads"], answer: 1,
      explain: <>The bus cannot store energy; whatever arrives must leave the same instant. Validate checks this at all {run?.samples.length ?? "the"} samples.</> },
    { id: "curtail", prompt: "Why can energy be curtailed while the battery is not full in eclipse a few minutes later?", options: ["The engine is wrong", "In sunlight a full battery cannot accept more, or the charge-power limit is reached; surplus that cannot be stored is shed", "Curtailment means the radio is off", "It never happens"], answer: 1,
      explain: <>Curtailed energy is the array's surplus at that moment: {d ? `${d.curtailed.toFixed(2)} Wh today in ${ATTITUDE_LABEL[att].toLowerCase()} attitude` : "see the ledger"}. Pointing better does not help once the battery is full.</> },
    { id: "rail", prompt: "Why does the OBC on the 3.3 V rail cost the battery more than its own 0.4 W?", options: ["It does not", "The 3.3 V regulator and the load switch have losses, worst at light load", "The battery is old", "The OBC transmits"], answer: 1,
      explain: <>At light load a forced-PWM buck spends a fixed amount on gate drive and ripple; the L2 view puts the day's distribution losses at {d ? `${d.distLoss.toFixed(2)} Wh` : "a few percent"}.</> },
  ], [d, run, att]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="Sunlight lands on four faces of cells, becomes current, passes a tracking converter, meets the battery on the bus, is stepped down to 5 V and 3.3 V and switched out to each subsystem. Each stage keeps some of it. Follow a whole engine day, instant by instant, and add up where every watt went."
      objectives={[
        "Trace CT-REF-3U's power architecture: arrays, array converters, the battery bus, regulators, load switches, loads.",
        "Read an instantaneous power balance and explain why the bus must balance at every instant.",
        "Build the daily energy ledger: sunlight on cells, cell and conversion losses, battery in and out, curtailment, loads.",
        "Explain why regulators lose more at light load, and estimate distribution losses with the L2 parts.",
        "Compare attitudes by their daily energy, and say what the L1 engine includes and what it does not.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="EPS board" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="CT-REF-3U's EPS board: array converters, regulators and load switches." className="ct-stage-fill" look="cinematic" focus="eps" selectedPart="eps" explode={0.5} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Bolt /> One day of CT-REF-3U's power</p>
          {d ? (
            <div className="l10-hero-readouts">
              <div><span>Sunlight on cells</span><b>{d.sun.toFixed(0)} Wh</b></div>
              <div><span>Electricity</span><b>{d.pv.toFixed(1)} Wh</b></div>
              <div><span>Used by loads</span><b data-metric="l19-hero-served" data-value={d.served}>{d.served.toFixed(1)} Wh</b></div>
            </div>
          ) : <p className="ct-small" role="status">The engine is flying the day…</p>}
          <p className="l01-def">Engine L1 day, {ATTITUDE_LABEL[att].toLowerCase()}, 500 km, β ≈ 0. Sunlight on cells = cell output ÷ the {(NOMINAL.solar.cellEfficiency * 100).toFixed(0)} % cell efficiency.</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="EPS board" className="l01-fs">
            {webgl ? <HardwareStage label="The EPS board with its regulators and load switches." className="ct-stage-fill" focus="eps" selectedPart="eps:U603" explode={0.4} xray reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the power-flow diagram carries the study.</p></div>}
            <div className="l05-hud"><b>EPS: convert, store, regulate, switch</b><span>eps · MPPT bucks · 5 V and 3.3 V regulators · LSW1–LSW6</span></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="power flow" className="l01-fs">
            <div className="l13-wrap">{run ? <Flow run={run} clock={pb.clock} params={params} /> : <p className="ct-small" role="status">The engine is flying the day…</p>}</div>
            <div className="l10-dock"><ClockTimeline pb={pb} bands={eclipseBands(run)} reducedMotion={reduced} step={300} /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["solar.body-mounted.l1", "battery.energy.l1", "eps.balance-modes.l1", "runtime.hybrid.l1"]}
      references={["NASA SE Handbook", "SST-SoA"]}
      extraReferences={[
        { key: "patel", citation: "M. R. Patel, Spacecraft Power Systems, CRC Press, 2005.", supports: "Power-system architecture: direct-energy transfer and MPPT arrays, battery bus, regulation and distribution.", status: "Not yet verified" },
        { key: "eps-arch", citation: "CT-REF-3U EPS architecture (H0-REFERENCE-HARDWARE-ARCHITECTURE §5, eps-l2.json): load-switch channel table, 5 V and 3.3 V regulators.", supports: "Which load sits on which rail and switch; regulator and switch parameters.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="From photon to packet." lead="Of the sunlight that lands on CT-REF-3U's cells in a day, how much ends up running the spacecraft?">
        <div className="l14-predict" role="radiogroup" aria-label="Your guess">{["Almost all", "About half", "About a fifth", "Under 5 %"].map((x, i) => <button data-analytics-id="l19power-chain-button-1" data-analytics-event="feature_use" key={x} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : undefined} onClick={() => setGuess(i)}>{x}</button>)}</div>
        {guess !== null && d && <p className="ct-body l09-reveal" role="status">{guess === 2 ? "Right." : "Not quite."} {d.served.toFixed(1)} Wh of {d.sun.toFixed(0)} Wh ({((100 * d.served) / d.sun).toFixed(0)} %). Most is lost in the cells; the rest of the gap is conversion, battery losses and surplus the full battery could not take.</p>}
      </Stage>

      <Stage id="observe" title="Watch a day of power." lead="Play the timeline: in sunlight the arrays feed the bus and charge the battery; in eclipse the battery takes over; during passes the radio's band widens.">
        <div className="ct-seg" role="radiogroup" aria-label="Attitude">{(["sun-face", "nadir"] as AttitudeMode[]).map((a) => <button data-analytics-id="l19power-chain-button-2" data-analytics-event="feature_use" key={a} type="button" role="radio" aria-checked={att === a} onClick={() => setAtt(a)}>{ATTITUDE_LABEL[a]}</button>)}</div>
        {d && (
          <div className="l14-readouts">
            <Readout label="Cell electricity" value={d.pv} unit="Wh/day" d={1} tone="solar" m="l19-pv" />
            <Readout label="Served to loads" value={d.served} unit="Wh/day" d={1} tone="power" />
            <Readout label="Battery charged" value={d.charge} unit="Wh/day" d={1} tone="charge" />
            <Readout label="Curtailed" value={d.curtailed} unit="Wh/day" d={2} tone="data" />
          </div>
        )}
      </Stage>

      <Stage id="understand" title="Five jobs of an EPS." lead="Generate, condition, store, regulate, distribute.">
        <Ideas items={[
          { key: "gen", title: "Generate", body: <p>Four body-mounted faces, each a six-cell string with its own MPPT converter (Studies 13–15). Output depends on attitude, β and temperature; it is zero in eclipse.</p> },
          { key: "bus", title: "The battery bus", body: <p>The converters charge a bus held at the battery's voltage (7.2 V nominal). Surplus charges the battery; deficit draws from it. A bus has no storage of its own, so power in equals power out at every instant.</p> },
          { key: "store", title: "Store", body: <p>The 2S pack carries the spacecraft through each eclipse and through power-hungry passes in sunlight. Every joule in and out pays about 5 % in the L1 model.</p> },
          { key: "reg", title: "Regulate", body: <p>Electronics want steady 5 V and 3.3 V; two synchronous buck regulators make them from the varying battery voltage. Their efficiency is high at moderate load and falls at light load, where fixed losses dominate.</p> },
          { key: "dist", title: "Distribute and protect", body: <p>Six current-limited load switches (eps:U601–U606) feed the OBC, ADCS, payload, radio, heater and sensors; a short on one load trips its switch instead of the bus (Study 21).</p> },
          { key: "levels", title: "L1 and L2", body: <p>The engine's L1 mission run uses one array-to-bus efficiency and lumps distribution into the loads; the L2 parts model the rails and switches. This study shows both and keeps them apart.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="The balance equations." lead="Instant and daily.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "P_{pv} = \\eta_{cell}\\, G \\sum_f A_f \\max(0, \\cos\\theta_f),\\qquad P_{bus} = \\eta_{conv} P_{pv}", say: <>Array output and the bus after the array converters (L1: η_cell = {NOMINAL.solar.cellEfficiency}, η_conv = {NOMINAL.solar.conversionEfficiency}).</> },
            { tex: "P_{bus} + P_{dis} = P_{served} + P_{ch} + P_{curt}", say: <>Instantaneous bus balance (exact at every engine sample).</> },
            { tex: "\\dot E = \\eta_c P_{ch} - P_{dis}/\\eta_d", say: <>Battery energy: charging stores η_c of what it takes; discharging costs 1/η_d of what it gives.</> },
            { tex: "E_0 + \\int P_{bus}\\,dt - \\int P_{served}\\,dt - \\int P_{curt}\\,dt - \\int P_{bat,heat}\\,dt = E_{end}", say: <>Daily ledger; the engine's residual is {d ? d.residual.toExponential(1) : "≈ 0"} J.</> },
            { tex: "P_{in,rail} = \\frac{P_{out,rail}}{\\eta_{reg}(I_{out})},\\qquad P_{sw} = I^2 R_{on}", say: <>L2 distribution: regulator efficiency depends on load current; each switch loses I² R_on.</> },
          ]} />
          {d && <VarTable caption="Today's ledger (engine)" rows={[
            { sym: "E_{sun}", meaning: "sunlight on the cells", unit: "Wh", value: d.sun.toFixed(1), source: "ledger pvJ ÷ η_cell" },
            { sym: "E_{pv}", meaning: "cell electricity", unit: "Wh", value: d.pv.toFixed(2), source: "ledger pvJ" },
            { sym: "E_{conv}", meaning: "conversion heat", unit: "Wh", value: d.conv.toFixed(2), source: "ledger converterHeatJ" },
            { sym: "E_{served}", meaning: "served to loads", unit: "Wh", value: d.served.toFixed(2), source: "ledger servedJ" },
            { sym: "E_{bat,heat}", meaning: "battery losses", unit: "Wh", value: d.batHeat.toFixed(2), source: "ledger batteryHeatJ" },
            { sym: "\\Delta E", meaning: "stored energy change", unit: "Wh", value: d.stored.toFixed(2), source: "ledger" },
          ]} />}
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Every watt that arrives has to go somewhere immediately: into the loads, into the battery, or thrown away. Over a day, the battery ends up with whatever was left over, minus its own losses.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Loads and distribution, in code." lead="How the study names the engine's loads, and routes them through the L2 rails and switches.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.distribution.ts} extra={[{ label: "Named loads", lang: "TypeScript", excerpt: excerpts.loads.ts }, { label: "L1 battery", lang: "TypeScript", excerpt: excerpts.battery.ts }]} />
          <Note kind="honest" title="Verified against the engine">The named loads are tested to sum to the engine's own load at every sample of a nominal and a payload-heavy (safe-mode) day; the bus balance and conversion identity hold to 10⁻⁹ W (<span className="ct-mono">power-chain.test.ts</span>). The L2 rails use the H2 regulator model unchanged.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The code reads what the spacecraft is doing, lists each device's power, and sends each through its regulator and switch to see what the battery really pays.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Regulators, attitudes and the day's energy." lead="First the regulators' efficiency across load; then two attitudes' days side by side.">
        <LineChart title={`Regulator efficiency against output current (input ${V_BAT} V)`} xLabel="output current" yLabel="efficiency" yUnit="%" xUnit="A" fluid table xMax={1.5} yMin={0} yMax={100}
          series={[{ id: "5", label: "5 V rail", color: "#7cc8ff", points: regCurve.map((x) => ({ x: x.i, y: x.e5 * 100 })) }, { id: "3", label: "3.3 V rail", color: "#45e0a8", dash: "4 3", points: regCurve.map((x) => ({ x: x.i, y: x.e3 * 100 })) }]} />
        <p className="ct-small">The OBC alone draws about {(NOMINAL.loads.obc / 3.3 * 1000).toFixed(0)} mA from the 3.3 V rail, where the regulator is at {(regulatorPoint(REFERENCE_REGULATORS["3V3"], V_BAT, NOMINAL.loads.obc / 3.3).efficiency * 100).toFixed(0)} %.</p>
        {d && d2 && (
          <div className="ct-table-wrap"><table className="ct-table">
            <caption className="ct-sr">Daily energy by attitude</caption>
            <thead><tr><th scope="col">Wh per day</th><th scope="col">{ATTITUDE_LABEL[att]}</th><th scope="col">{ATTITUDE_LABEL[otherAtt]}</th></tr></thead>
            <tbody>{([["Sunlight on the cells", "sun"], ["Cell electricity", "pv"], ["Conversion heat", "conv"], ["Served to loads", "served"], ["Battery charged", "charge"], ["Battery discharged", "discharge"], ["Battery losses", "batHeat"], ["Curtailed", "curtailed"], ["Unmet", "unmet"], ["L2 distribution losses (not in L1)", "distLoss"]] as const).map(([label, key]) => <tr key={key}><td>{label}</td><td className="num">{d[key].toFixed(2)}</td><td className="num">{d2[key].toFixed(2)}</td></tr>)}</tbody>
          </table></div>
        )}
        <div className="ct-grid-2">
          <Launch href="/research/orientation-energy-autonomy" title="Study 14: attitude and energy" kind="lesson">Why the two attitudes differ so much.</Launch>
          <Launch href={links.platform} title="The platform's power view" kind="platform">The same day with every subsystem.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Every joule accounted for." lead="Run live on the day you are watching.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">The L1 run uses one array-to-bus efficiency and constant battery efficiencies; distribution losses (L2) are estimated after the fact at a constant {V_BAT} V and are not fed back into the battery; no harness resistance, no converter dynamics. The mission is CT-REF-3U's reference scenario, not flight telemetry.</Note>
      </Stage>

      <Stage id="research" title="Closing the gaps." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">L2 in the loop</h3><p>Feed the distribution losses back into the engine's battery request. How much lower is the day's minimum SOC, and when does it matter?</p><span className="ct-chip warning">Engine coupling (H3)</span></li>
          <li><h3 className="ct-h3">Architectures</h3><p>Compare a regulated bus with this battery bus and with direct energy transfer arrays: efficiency, mass, complexity. Which suits a 3U CubeSat?</p><span className="ct-chip data">Trade study</span></li>
          <li><h3 className="ct-h3">Burst mode</h3><p>Regulators lose efficiency at light load. Estimate the energy saved per day by a regulator that skips pulses below 50 mA.</p><span className="ct-chip data">eps/regulator.ts</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
