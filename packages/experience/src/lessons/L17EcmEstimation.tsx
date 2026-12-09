"use client";
// Study 17 · Battery Engineering · "Equivalent-circuit models, voltage response and state estimation"
//
// Why the voltage drops the moment the radio transmits: the Thevenin equivalent circuit of the L2
// cell (eps/battery-ecm.ts, unchanged) under CT-REF-3U's real load steps (engine load powers), its
// instant ohmic step and slower RC polarisation on an oscilloscope, and then the consequence for
// knowing the state of charge: coulomb counting, voltage lookup and an extended Kalman filter race on
// seeded noisy measurements (ecm-estimation.ts), with uncertainty bounds and a consistency check.
import { useMemo, useRef, useState } from "react";
import { HardwareStage } from "@cubetwin/three";
import { EPS_L2_PARAMETERS, REFERENCE_CELL_ECM, scenarioParameters, type CellEcmParams } from "@cubetwin/core";
import { profileResponse, runEstimators, stepResponse, type ProfileSegment } from "../../../core/src/ecm-estimation";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { ClockTimeline, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import CircuitScope, { type ScopePoint } from "./l17/CircuitScope";

const NOMINAL = scenarioParameters("nominal");
const L = NOMINAL.loads;
const PACK_V = EPS_L2_PARAMETERS.pack.cellsInSeries.value * EPS_L2_PARAMETERS.batteryCell.nominalVoltage.value;
const BASE_W = L.obc + L.epsOverhead + L.adcsPointing + L.radioReceive;
const TX_W = L.obc + L.epsOverhead + L.adcsPointing + L.radioTransmit;
const I_BASE = BASE_W / PACK_V, I_TX = TX_W / PACK_V; // series cells carry the pack current
const WINDOW = 240;

function radioProfile(minutes: number, iTx: number, payload: boolean): ProfileSegment[] {
  const extra = payload ? L.payload / PACK_V : 0;
  return Array.from({ length: minutes }, (_, k) => (k % 5 === 2 ? { durationS: 60, currentA: iTx + extra, label: "transmit" } : { durationS: 60, currentA: I_BASE + extra, label: "nominal" }));
}

function Scope({ trace, clock, p, reduced }: { trace: ScopePoint[]; clock: Clock; p: CellEcmParams; reduced: boolean }) {
  const t = useClockTime(clock);
  const idx = Math.min(trace.length - 1, Math.max(0, Math.round(t)));
  return <CircuitScope now={trace[idx]!} trace={trace} windowS={WINDOW} r0={p.r0Ohm} r1={p.r1Ohm} c1={p.c1F} reduced={reduced} />;
}

export default function L17EcmEstimation({ info, links }: LessonModuleProps) {
  const reduced = useReducedMotion();
  const webgl = useWebGL();
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [r0, setR0] = useState(REFERENCE_CELL_ECM.r0Ohm);
  const [r1, setR1] = useState(REFERENCE_CELL_ECM.r1Ohm);
  const [tau, setTau] = useState(REFERENCE_CELL_ECM.r1Ohm * REFERENCE_CELL_ECM.c1F);
  const [txW, setTxW] = useState(L.radioTransmit);
  const [payload, setPayload] = useState(false);
  const p: CellEcmParams = useMemo(() => ({ ...REFERENCE_CELL_ECM, r0Ohm: r0, r1Ohm: r1, c1F: tau / r1 }), [r0, r1, tau]);
  const iTx = (TX_W - L.radioTransmit + txW) / PACK_V;
  const trace: ScopePoint[] = useMemo(() => profileResponse(p, radioProfile(20, iTx, payload), { soc: 0.8, v1V: I_BASE * p.r1Ohm }, 1).map((x) => ({ t: x.tS, v: x.v, i: x.i, ocv: x.ocv, v1: x.v1, tx: x.label === "transmit" })), [p, iTx, payload]);
  const pb = usePlaybackClock(trace.at(-1)!.t, { initial: WINDOW, speed: 30, autoplay: !reduced });

  /* estimator race */
  const [guess, setGuessSoc] = useState(0.6);
  const [bias, setBias] = useState(0);
  const [vSigma, setVSigma] = useState(0.005);
  const [seed, setSeed] = useState(7);
  const race = useMemo(() => runEstimators(REFERENCE_CELL_ECM, radioProfile(180, I_TX, true), { trueStart: { soc: 0.85, v1V: 0 }, assumedSoc: guess, dt: 5, seed, sensors: { currentSigmaA: 0.02, currentBiasA: bias, voltageSigmaV: vSigma }, ekfInitialSigma: 0.2 }), [guess, bias, vSigma, seed]);
  const step = Math.max(1, Math.floor(race.length / 180));
  const thin = race.filter((_, k) => k % step === 0);
  const last = race.at(-1)!;
  const rms = (sel: (x: (typeof race)[number]) => number) => Math.sqrt(race.slice(Math.floor(race.length / 2)).reduce((a, x) => a + (sel(x) - x.trueSoc) ** 2, 0) / Math.ceil(race.length / 2));
  const neesMean = race.slice(Math.floor(race.length / 3)).reduce((a, x) => a + x.nees, 0) / Math.ceil((2 * race.length) / 3);

  /* validation */
  const checks = useMemo(() => {
    const P = REFERENCE_CELL_ECM, dI = I_TX - I_BASE;
    const fine = stepResponse(P, 0.8, I_BASE, I_TX, 1, 0.001);
    const jump = fine[0]!.v - fine[1]!.v;
    const tauR = P.r1Ohm * P.c1F;
    const rcRun = profileResponse(P, [{ durationS: 60, currentA: I_TX, label: "transmit" }], { soc: 0.8, v1V: I_BASE * P.r1Ohm }, 1);
    const rcModel = rcRun[60]!.v1 - rcRun[0]!.v1, rcExact = dI * P.r1Ohm * (1 - Math.exp(-60 / tauR));
    const conv = runEstimators(P, radioProfile(90, I_TX, true), { trueStart: { soc: 0.85, v1V: 0 }, assumedSoc: 0.65, dt: 5, seed: 7, sensors: { currentSigmaA: 0.02, currentBiasA: 0.01, voltageSigmaV: 0.005 }, ekfInitialSigma: 0.2 }).at(-1)!;
    const cons = runEstimators(P, radioProfile(240, I_TX, true), { trueStart: { soc: 0.9, v1V: 0 }, assumedSoc: 0.9, dt: 5, seed: 11, sensors: { currentSigmaA: 0.02, currentBiasA: 0, voltageSigmaV: 0.005 }, ekfInitialSigma: 0.02 });
    const nm = cons.slice(80).reduce((a, x) => a + x.nees, 0) / (cons.length - 80);
    const dr = runEstimators(P, radioProfile(60, I_TX, false), { trueStart: { soc: 0.9, v1V: 0 }, assumedSoc: 0.9, dt: 5, seed: 3, sensors: { currentSigmaA: 0, currentBiasA: bias, voltageSigmaV: 0.005 }, ekfInitialSigma: 0.02 }).at(-1)!;
    const drift = { end: dr, expected: (bias * dr.tS) / (3600 * P.capacityAh) };
    return [
      { name: "The instant drop is ΔI × R0", pass: Math.abs(jump - dI * P.r0Ohm) < 2e-5, detail: `${(jump * 1000).toFixed(2)} mV after 1 ms vs ${(dI * 1000).toFixed(0)} mA × ${(P.r0Ohm * 1000).toFixed(0)} mΩ = ${(dI * P.r0Ohm * 1000).toFixed(2)} mV` },
      { name: "The slow droop follows ΔI R1 (1 − e^(−t/τ))", pass: Math.abs(rcModel - rcExact) < 1e-9, detail: `RC voltage rise after 60 s: model ${(rcModel * 1000).toFixed(4)} mV, exact ${(rcExact * 1000).toFixed(4)} mV, τ = ${tauR.toFixed(0)} s` },
      { name: "The EKF recovers from a 20-point wrong start", pass: Math.abs(conv.ekfSoc - conv.trueSoc) < 0.02, detail: `after 90 min: EKF ${(conv.ekfSoc * 100).toFixed(1)} %, truth ${(conv.trueSoc * 100).toFixed(1)} %, coulomb counting ${(conv.coulombSoc * 100).toFixed(1)} %` },
      { name: "The EKF's uncertainty is honest (NEES ≈ 2)", pass: nm > 0.5 && nm < 5, detail: `mean normalised estimation error squared ${nm.toFixed(2)} for two states` },
      { name: "Coulomb counting drifts exactly b·t/(3600 Q)", pass: Math.abs(drift.end.trueSoc - drift.end.coulombSoc - drift.expected) < 1e-9, detail: `bias ${(bias * 1000).toFixed(0)} mA for ${(drift.end.tS / 60).toFixed(0)} min: ${((drift.end.trueSoc - drift.end.coulombSoc) * 100).toFixed(4)} vs ${(drift.expected * 100).toFixed(4)} SOC points` },
    ];
  }, [bias]);

  const questions: Question[] = useMemo(() => [
    { id: "instant", prompt: "The radio switches on and the voltage drops at once. Which element causes the instant drop?", options: ["The RC pair", "The series resistance R0: ΔV = ΔI × R0", "The OCV source", "The capacitor C1"], answer: 1,
      explain: <>An ohmic resistance responds instantly: {((I_TX - I_BASE) * 1000).toFixed(0)} mA more current × {(REFERENCE_CELL_ECM.r0Ohm * 1000).toFixed(0)} mΩ = {((I_TX - I_BASE) * REFERENCE_CELL_ECM.r0Ohm * 1000).toFixed(0)} mV.</> },
    { id: "slow", prompt: "After the step, the voltage keeps sagging for about a minute. Why?", options: ["The cell is breaking", "Polarisation: the R1–C1 pair charges with time constant τ = R1 C1", "The SOC collapses", "Measurement noise"], answer: 1,
      explain: <>The RC voltage approaches ΔI R1 exponentially; τ = {(REFERENCE_CELL_ECM.r1Ohm * REFERENCE_CELL_ECM.c1F).toFixed(0)} s here. Physically: concentration gradients in the electrolyte and particles.</> },
    { id: "lookup", prompt: "Reading the SOC straight from the terminal voltage during a transmission gives…", options: ["the right answer", "too low a SOC, because the IR drop and polarisation pull the voltage below the OCV", "too high a SOC", "nothing at all"], answer: 1,
      explain: <>Voltage lookup assumes V = OCV. Under load V is lower, so the SOC reads low; in the race its error is {(rms((x) => x.lookupSoc) * 100).toFixed(1)} points RMS.</> },
    { id: "ekf", prompt: "Why does the Kalman filter beat coulomb counting from a wrong start?", options: ["It uses a faster processor", "It integrates the current like coulomb counting but corrects with every voltage measurement through the circuit model", "It ignores the current", "It needs no model"], answer: 1,
      explain: <>Coulomb counting never learns its initial error and drifts with sensor bias; the EKF weighs prediction against measurement by their uncertainties. RMS errors in the race: EKF {(rms((x) => x.ekfSoc) * 100).toFixed(2)}, coulomb {(rms((x) => x.coulombSoc) * 100).toFixed(1)} points.</> },
  ], [race]); // eslint-disable-line react-hooks/exhaustive-deps

  const scope = <Scope trace={trace} clock={pb.clock} p={p} reduced={reduced} />;
  const raceChart = (
    <LineChart title="State of charge: truth and three estimators over three hours" xLabel="time" yLabel="SOC" yUnit="%" xUnit="min" fluid table height={380} yMin={0} yMax={100} xMax={180}
      series={[
        { id: "ekf", label: "EKF ± 2σ", color: "#45e0a8", points: thin.map((x) => ({ x: x.tS / 60, y: x.ekfSoc * 100 })), band: thin.map((x) => ({ x: x.tS / 60, lo: (x.ekfSoc - 2 * x.ekfSigma) * 100, hi: (x.ekfSoc + 2 * x.ekfSigma) * 100 })) },
        { id: "truth", label: "Truth (hidden)", color: "#f5f6f8", points: thin.map((x) => ({ x: x.tS / 60, y: x.trueSoc * 100 })) },
        { id: "coulomb", label: "Coulomb counting", color: "#ffd166", dash: "5 3", points: thin.map((x) => ({ x: x.tS / 60, y: x.coulombSoc * 100 })) },
        { id: "lookup", label: "Voltage lookup", color: "#ff5468", markers: true, points: thin.filter((_, k) => k % 3 === 0).map((x) => ({ x: x.tS / 60, y: x.lookupSoc * 100 })) },
      ]} />
  );

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="When CT-REF-3U's radio starts transmitting, the battery voltage dips at once and then keeps sagging for a minute. A three-element circuit explains both, and the same circuit lets the flight computer estimate how much charge is left from noisy voltage and current readings."
      objectives={[
        "Build the Thevenin equivalent circuit of a cell: OCV source, series resistance, one RC pair.",
        "Predict the instant ohmic step and the RC relaxation of the terminal voltage for a load step.",
        "Explain why reading SOC from voltage under load is biased and why coulomb counting drifts.",
        "Describe the extended Kalman filter: predict with the current, correct with the voltage, track uncertainty.",
        "Check an estimator's consistency (NEES) and its convergence from a wrong start.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="radio and battery" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="CT-REF-3U's UHF transceiver, the largest load step on the battery." className="ct-stage-fill" look="cinematic" focus="radio-uhf" selectedPart="radio-uhf" explode={0.45} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Signal /> The radio transmits for one minute in five</p>
          <div className="l10-hero-readouts">
            <div><span>Transmit adds</span><b>{((I_TX - I_BASE) * 1000).toFixed(0)} mA</b></div>
            <div><span>Instant drop</span><b data-metric="l17-hero-jump" data-value={(I_TX - I_BASE) * REFERENCE_CELL_ECM.r0Ohm}>{((I_TX - I_BASE) * REFERENCE_CELL_ECM.r0Ohm * 1000).toFixed(0)} mV</b></div>
            <div><span>After 1 min</span><b>{((I_TX - I_BASE) * (REFERENCE_CELL_ECM.r0Ohm + REFERENCE_CELL_ECM.r1Ohm * (1 - Math.exp(-60 / (REFERENCE_CELL_ECM.r1Ohm * REFERENCE_CELL_ECM.c1F)))) * 1000).toFixed(0)} mV</b></div>
          </div>
          <p className="l01-def">Loads from the engine ({BASE_W.toFixed(1)} W, {TX_W.toFixed(1)} W transmitting) at the {PACK_V.toFixed(1)} V pack; one cell of the L2 model.</p>
        </div>
      }
      visual={(active) => (
        <div className="l01-visual">
          <FullscreenFrame label={active === "experiment" ? "estimator race" : "circuit and scope"} className="l01-fs">
            {active === "experiment" ? <div className="l17-chart-wrap">{raceChart}</div> : <><div className="l13-wrap">{scope}</div><div className="l10-dock"><ClockTimeline pb={pb} reducedMotion={reduced} step={10} /></div></>}
          </FullscreenFrame>
        </div>
      )}
      models={["battery.energy.l1", "eps.balance-modes.l1"]}
      references={[]}
      extraReferences={[
        { key: "plett1", citation: "G. L. Plett, Battery Management Systems, Vol. I: Battery Modeling, Artech House, 2015.", supports: "Thevenin equivalent-circuit models, the RC polarisation and the exact zero-order-hold discretisation.", status: "Not yet verified" },
        { key: "plett2", citation: "G. L. Plett, Battery Management Systems, Vol. II: Equivalent-Circuit Methods, Artech House, 2015.", supports: "Extended Kalman filtering of SOC on an equivalent-circuit model.", status: "Not yet verified" },
        { key: "barshalom", citation: "Y. Bar-Shalom, X. R. Li and T. Kirubarajan, Estimation with Applications to Tracking and Navigation, Wiley, 2001.", supports: "Filter consistency and the normalised estimation error squared (NEES).", status: "Not yet verified" },
        { key: "hd3", citation: "CT-REF-3U decision HD3 and eps-l2.json: R0 40 mΩ, R1 20 mΩ, C1 1500 F (τ = 30 s), representative values.", supports: "The circuit parameters (assumptions, not measurements).", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Watch the scope." lead="Every fifth minute the radio transmits. The trace on the left is the battery's terminal voltage; the dashed line is what the voltage would be with no current.">
        <p className="ct-body">Two things happen at each transmission: a vertical step, then a slow curve. Two different physical effects, two elements of a circuit. When the radio stops, both reverse. Play the timeline and watch them.</p>
      </Stage>

      <Stage id="observe" title="Change the cell, change the response." lead="Adjust the circuit and the load; the scope and the circuit labels follow.">
        <div className="l01-controls">
          <Slider label="Series resistance R0" value={r0} min={0.01} max={0.12} step={0.005} onChange={setR0} format={(v) => `${(v * 1000).toFixed(0)} mΩ`} />
          <Slider label="Polarisation resistance R1" value={r1} min={0.005} max={0.06} step={0.005} onChange={setR1} format={(v) => `${(v * 1000).toFixed(0)} mΩ`} />
          <Slider label="Time constant τ = R1 C1" value={tau} min={5} max={120} step={5} onChange={setTau} format={(v) => `${v} s`} />
          <Slider label="Radio transmit power" value={txW} min={1} max={10} step={0.5} onChange={setTxW} format={(v) => `${v.toFixed(1)} W`} />
        </div>
        <label className="l09-toggle"><input data-analytics-id="l17ecm-estimation-input-1" data-analytics-event="parameter_change" type="checkbox" checked={payload} onChange={(e) => setPayload(e.target.checked)} /> payload on (+{L.payload} W)</label>
        <div className="l14-readouts">
          <Readout label="Step at transmit" value={(iTx - I_BASE) * r0 * 1000} unit="mV" d={1} tone="discharge" m="l17-jump" />
          <Readout label="Polarisation after 60 s" value={(iTx - I_BASE) * r1 * (1 - Math.exp(-60 / tau)) * 1000} unit="mV" d={1} tone="discharge" />
          <Readout label="Transmit current" value={iTx} unit="A" d={3} tone="power" />
        </div>
      </Stage>

      <Stage id="understand" title="Three elements, three physical effects." lead="What each part of the circuit stands for.">
        <Ideas items={[
          { key: "ocv", title: "OCV: the chemistry", body: <p>The voltage source is the open-circuit voltage at the present SOC (Study 16). It changes slowly, only as charge leaves.</p> },
          { key: "r0", title: "R0: the instant part", body: <p>Electronic and ionic resistance of current collectors, electrodes and electrolyte. It acts immediately: the vertical step on the scope.</p> },
          { key: "rc", title: "R1 ∥ C1: the slow part", body: <p>Charge-transfer and diffusion: lithium concentration gradients build up near the electrode surfaces. One RC pair is the simplest model of this; it charges with time constant τ = R1 C1 and relaxes the same way when the load stops.</p> },
          { key: "lookup", title: "Why voltage lies", body: <p>Under load the terminal voltage sits below the OCV by I R0 + v1. Looking the SOC up from it reads low during every transmission, and high briefly after charging.</p> },
          { key: "cc", title: "Why counting drifts", body: <p>Coulomb counting integrates current. It is smooth, but it never corrects a wrong starting value, and a small sensor bias adds up: 10 mA for three hours is 30 mAh, 1 % of this cell.</p> },
          { key: "kf", title: "The Kalman filter", body: <p>Predict with the current (like coulomb counting), then compare the predicted terminal voltage with the measured one and correct, weighing both by their uncertainties. The filter also tracks how sure it is: the ±2σ band in the experiment.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="The circuit as equations." lead="Continuous model, exact discretisation, and the filter.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "V = \\mathrm{OCV}(SOC) - R_0 I - v_1,\\qquad C_1 \\dot v_1 = I - \\frac{v_1}{R_1}", say: <>Thevenin model with one RC pair; I positive when discharging.</> },
            { tex: "\\Delta V_{instant} = \\Delta I\\,R_0,\\qquad v_1(t) = \\Delta I\\,R_1\\,(1 - e^{-t/\\tau}),\\ \\tau = R_1 C_1", say: <>Step response from rest: the ohmic jump, then the exponential approach.</> },
            { tex: "v_1^+ = e^{-\\Delta t/\\tau} v_1 + (1 - e^{-\\Delta t/\\tau}) R_1 I,\\qquad SOC^+ = SOC - \\frac{I\\,\\Delta t}{3600\\,Q}", say: <>Exact discretisation for constant current over a step: no integration error.</> },
            { tex: "\\hat x^- = f(\\hat x, I_m),\\quad P^- = F P F^\\top + Q,\\quad F = \\mathrm{diag}(1, e^{-\\Delta t/\\tau})", say: <>EKF prediction with the measured current I_m.</> },
            { tex: "K = P^- H^\\top (H P^- H^\\top + R)^{-1},\\quad H = \\left[\\tfrac{d\\,\\mathrm{OCV}}{d\\,SOC},\\ -1\\right],\\quad \\hat x = \\hat x^- + K (V_m - \\hat V)", say: <>Correction with the measured voltage V_m; the OCV slope makes the voltage informative about SOC.</> },
          ]} />
          <VarTable caption="Circuit and sensors" rows={[
            { sym: "R_0", meaning: "series resistance", unit: "mΩ", value: (REFERENCE_CELL_ECM.r0Ohm * 1000).toFixed(0), source: "eps-l2.json (assumption)" },
            { sym: "R_1, C_1", meaning: "polarisation pair", unit: "mΩ, F", value: `${(REFERENCE_CELL_ECM.r1Ohm * 1000).toFixed(0)}, ${REFERENCE_CELL_ECM.c1F}`, source: "eps-l2.json (assumption)" },
            { sym: "\\sigma_I, b_I", meaning: "current sensor noise, bias", unit: "mA", value: `20, ${(bias * 1000).toFixed(0)}`, source: "experiment setting" },
            { sym: "\\sigma_V", meaning: "voltage sensor noise", unit: "mV", value: (vSigma * 1000).toFixed(1), source: "experiment setting (cf. Study 08's ADC)" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">A battery behaves like an ideal voltage with a resistor in front of it (instant losses) and a small slow sponge (delayed losses). Knowing that shape lets software tell a busy battery from an empty one.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="The filter, in code." lead="The EKF as the engine runs it, and the exact cell step it predicts with.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.ekf.ts} extra={[{ label: "Cell step (exact)", lang: "TypeScript", excerpt: excerpts["ecm-step"].ts }]} />
          <Note kind="honest" title="Synthetic measurements">The "truth" is the L2 cell model and the sensors are seeded Gaussian noise plus bias: a simulation of an estimator, not flight data. <span className="ct-mono">ecm-estimation.test.ts</span> checks the step response, the OCV inversion, convergence from a wrong start, NEES consistency and the coulomb-counting drift law.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">Every few seconds the code guesses the new state from the current, guesses what the voltmeter should read, and nudges its guess by how wrong that was.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Race the estimators." lead="Three hours on the battery alone (arrays off, so the charge falls steadily) with transmissions and the payload on. Start the estimators wrong, then bias the current sensor: the filter, whose model has no bias, grows overconfident and NEES rises far above 2.">
        <div className="l01-controls">
          <Slider label="Estimators' initial SOC (truth 85 %)" value={guess} min={0.4} max={1} step={0.01} onChange={setGuessSoc} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Current-sensor bias" value={bias} min={-0.05} max={0.05} step={0.005} onChange={setBias} format={(v) => `${(v * 1000).toFixed(0)} mA`} />
          <Slider label="Voltage noise σ" value={vSigma} min={0.001} max={0.02} step={0.001} onChange={setVSigma} format={(v) => `${(v * 1000).toFixed(0)} mV`} />
          <Slider label="Noise seed" value={seed} min={1} max={50} step={1} onChange={setSeed} format={(v) => `${v}`} />
        </div>
        <div className="l14-readouts">
          <Readout label="EKF error, 2nd half RMS" value={rms((x) => x.ekfSoc) * 100} unit="pts" d={2} tone="nominal" m="l17-ekf" />
          <Readout label="Coulomb counting RMS" value={rms((x) => x.coulombSoc) * 100} unit="pts" d={1} tone="data" />
          <Readout label="Voltage lookup RMS" value={rms((x) => x.lookupSoc) * 100} unit="pts" d={1} tone="fault" />
          <Readout label="EKF consistency (NEES)" value={neesMean} d={2} tone={neesMean > 0.5 && neesMean < 5 ? "nominal" : "fault"} note="≈ 2 is honest" />
        </div>
        <p className="ct-small">End of run: truth {(last.trueSoc * 100).toFixed(1)} %, EKF {(last.ekfSoc * 100).toFixed(1)} ± {(2 * last.ekfSigma * 100).toFixed(1)} %, coulomb {(last.coulombSoc * 100).toFixed(1)} %, lookup {(last.lookupSoc * 100).toFixed(1)} %.</p>
        <div className="ct-grid-2">
          <Launch href="/research/what-is-a-digital-twin" title="Study 01: the shadow twin" kind="lesson">The same filter idea on the engine's energy model.</Launch>
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">Why the SOC estimate decides safe mode.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the circuit and the filter." lead="Run live.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">One RC pair at one temperature with constant R0, R1, C1 (real values depend on SOC, temperature and age, Study 18); the filter uses the same model as the truth (no model mismatch, which flatters it); sensors are white Gaussian noise plus a constant bias. A filter tuned on a model must be validated on a real cell before it is trusted.</Note>
      </Stage>

      <Stage id="research" title="Harder estimation." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Model mismatch</h3><p>Run the truth with R0 50 % higher than the filter believes. How large does the SOC error get, and does NEES reveal the mismatch?</p><span className="ct-chip data">ecm-estimation.ts</span></li>
          <li><h3 className="ct-h3">Estimate R0 too</h3><p>Add R0 as a slowly varying third state (joint estimation). Can the filter track a resistance that grows with age?</p><span className="ct-chip data">Study 18</span></li>
          <li><h3 className="ct-h3">Fit the circuit</h3><p>From the scope's step responses, identify R0, R1 and τ by least squares (Study 02's fit.ts). How much data is enough?</p><span className="ct-chip data">fit.ts</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
