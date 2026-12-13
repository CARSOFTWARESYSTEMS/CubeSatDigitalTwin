"use client";
// Stage 03 labs: characterisation, the charge and energy integrals, the Thévenin equivalent circuit, SOC estimation,
// heat generation, the optional PyBaMM reference cell and ageing. The cell is the twin's reference ECM
// (eps/battery-ecm.ts) and every curve is computed by the engine; "measurements" are synthetic and seeded.
import { useMemo, useState } from "react";
import { REFERENCE_CELL_ECM, ocvAt, type CellEcmParams } from "../../../../core/src/eps/battery-ecm";
import { gaussian, profileResponse, runEstimators, stepResponse, type ProfileSegment } from "../../../../core/src/ecm-estimation";
import { leastSquares } from "../../../../core/src/fit";
import { xoshiro128ss } from "../../../../core/src/prng";
import { REFERENCE_AGEING, agedCell, monteCarloSoh, percentiles, sohAfter } from "../../../../core/src/battery-ageing";
import { DEFAULT_CONFIG, runPackTwin } from "../../../../core/src/battery-twin/pack-twin";
import { hardwareById } from "../../../../core/src/hardware/registry";
import { ResearchPanel } from "../../battery-twin/ResearchPanel";
import { LabFrame, Num, Out, Outs, Plot, Range, Toggle, fmt, provenanceCsv, saveText, thin } from "./kit";

const CELL = REFERENCE_CELL_ECM;
const TAU = CELL.r1Ohm * CELL.c1F;

/* ------------------------------------------------------------------ L11 · characterisation (synthetic HPPC pulse) */
export function CharacterizationLab() {
  const [soc, setSoc] = useState(0.5);
  const [iA, setI] = useState(2.8);
  const [noise, setNoise] = useState(2);
  const [seed, setSeed] = useState(11);
  const pulseS = 30, restS = 240;
  const data = useMemo(() => {
    const profile: ProfileSegment[] = [{ durationS: 10, currentA: 0, label: "rest" }, { durationS: pulseS, currentA: iA, label: "pulse" }, { durationS: restS, currentA: 0, label: "relax" }];
    const truth = profileResponse(CELL, profile, { soc, v1V: 0 }, 1);
    const n = gaussian(xoshiro128ss(seed));
    const meas = truth.map((p) => ({ ...p, vm: p.v + (noise / 1000) * n() }));
    // R0 from the instantaneous jump at the start of the pulse (one sample before and after).
    const before = meas[10]!.vm, after = meas[11]!.vm;
    const r0 = (before - after) / iA;
    // R1 and τ from the relaxation after the pulse: V(t) = V∞ − ΔV e^{−t/τ}; V∞ from the last 20 s,
    // then ln(V∞ − V) = ln ΔV − t/τ fitted by least squares over the first 120 s of relaxation.
    const relax = meas.filter((p) => p.tS > 10 + pulseS);
    const vInf = relax.slice(-20).reduce((a, p) => a + p.vm, 0) / 20;
    const pts = relax.filter((p) => p.tS - (10 + pulseS) <= 120 && vInf - p.vm > 3 * (noise / 1000 + 1e-4));
    let tau = NaN, r1 = NaN, rms = NaN;
    if (pts.length >= 4) {
      const fit = leastSquares(pts.map((p) => [1, -(p.tS - 10 - pulseS)]), pts.map((p) => Math.log(vInf - p.vm)));
      tau = 1 / fit.coef[1]!; rms = fit.rms;
      const dV = Math.exp(fit.coef[0]!);
      r1 = dV / (iA * (1 - Math.exp(-pulseS / tau)));
    }
    return { meas, r0, r1, tau, rms, vInf, ocv: ocvAt(CELL.ocv, soc - (iA * pulseS) / (3600 * CELL.capacityAh)) };
  }, [soc, iA, noise, seed]);
  return (
    <LabFrame title="Identify R0, R1 and τ from a pulse test" evidence={["SYNTHETIC", "SIMULATED", "REPRESENTATIVE PARAMETERS"]}
      concept="A current pulse makes the voltage jump at once (R0) and then sag slowly (the RC pair); after the pulse it relaxes back. Fitting the relaxation gives R1 and τ = R1·C1."
      model={<>“Measurements” are the reference ECM's exact response (profileResponse) plus seeded Gaussian voltage noise; identification uses the twin's least-squares solver (Householder QR).</>}
      inputs={<>
        <Range label="SOC at the pulse" value={soc} min={0.1} max={0.95} step={0.05} onChange={setSoc} format={(v) => `${Math.round(v * 100)} %`} />
        <Num label="Pulse current" unit="A" value={iA} min={0.2} max={6} step={0.1} onChange={setI} />
        <Num label="Voltage noise (1σ)" unit="mV" value={noise} min={0} max={10} step={0.5} onChange={setNoise} />
        <Num label="Noise seed" value={seed} min={1} max={9999} onChange={setSeed} />
      </>}
      onReset={() => { setSoc(0.5); setI(2.8); setNoise(2); setSeed(11); }}
      limits={<>A real HPPC test uses a measured cell, a calibrated cycler and several SOC and temperature points. Here the true parameters are known (the reference values), so the identification error is visible; real data has no such answer key. One RC pair only.</>}>
      <Plot title="Synthetic pulse test" summary={`Voltage drops by ${fmt(data.r0 * iA * 1000, 0)} mV at the start of a ${iA} A pulse and relaxes afterwards.`} xLabel="time (s)" yLabel="V" yUnit="V" xUnit="s"
        series={[{ id: "m", label: "synthetic measurement", color: "var(--ct-data)", points: data.meas.map((p) => ({ x: p.tS, y: p.vm })) },
          { id: "t", label: "model truth", color: "var(--ct-ink-3)", dashed: true, points: data.meas.map((p) => ({ x: p.tS, y: p.v })) }]} />
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Parameter</th><th scope="col">Identified</th><th scope="col">Reference value</th><th scope="col">Error</th></tr></thead>
        <tbody>
          <tr><th scope="row">R0 (mΩ)</th><td className="ct-mono">{fmt(data.r0 * 1000, 2)}</td><td className="ct-mono">{fmt(CELL.r0Ohm * 1000, 2)}</td><td className="ct-mono">{fmt(((data.r0 - CELL.r0Ohm) / CELL.r0Ohm) * 100, 1)} %</td></tr>
          <tr><th scope="row">R1 (mΩ)</th><td className="ct-mono">{fmt(data.r1 * 1000, 2)}</td><td className="ct-mono">{fmt(CELL.r1Ohm * 1000, 2)}</td><td className="ct-mono">{fmt(((data.r1 - CELL.r1Ohm) / CELL.r1Ohm) * 100, 1)} %</td></tr>
          <tr><th scope="row">τ (s)</th><td className="ct-mono">{fmt(data.tau, 2)}</td><td className="ct-mono">{fmt(TAU, 2)}</td><td className="ct-mono">{fmt(((data.tau - TAU) / TAU) * 100, 1)} %</td></tr>
        </tbody>
      </table></div>
      <Outs><Out label="Fit residual (log)" value={data.rms} d={4} /><Out label="Relaxed voltage" value={data.vInf} unit="V" d={4} note={`OCV at the new SOC ${fmt(data.ocv, 4)} V`} /></Outs>
      <p className="bg-p"><button data-analytics-id="battery-guide-model-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => saveText(`cubetwin-synthetic-pulse-soc${Math.round(soc * 100)}.csv`, provenanceCsv({
        provenance: "SYNTHETIC", generator: "CubeTwin battery guide, lesson 11 (profileResponse of the reference ECM + seeded Gaussian noise)", cell: "reference ECM, one cell (not a measured cell)",
        true_r0_ohm: String(CELL.r0Ohm), true_r1_ohm: String(CELL.r1Ohm), true_tau_s: String(TAU), noise_sigma_mV: String(noise), seed: String(seed), sign_convention: "current positive in discharge",
      }, ["time_s", "cell_current_A", "cell_voltage_V"], data.meas.map((p) => [p.tS, p.i, p.vm.toFixed(6)])))}>Download this synthetic dataset (CSV)</button></p>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L12 · charge and energy integrals, Coulomb counting */
export function CoulombLab() {
  const [iA, setI] = useState(1.4);
  const [hours, setH] = useState(1);
  const [bias, setBias] = useState(20);
  const segs: ProfileSegment[] = useMemo(() => [{ durationS: Math.round(hours * 3600 / 10) * 10, currentA: iA, label: "discharge" }], [iA, hours]);
  const est = useMemo(() => runEstimators(CELL, segs, { trueStart: { soc: 1, v1V: 0 }, assumedSoc: 1, dt: 10, seed: 3, sensors: { currentSigmaA: 0, currentBiasA: bias / 1000, voltageSigmaV: 0.001 }, ekfInitialSigma: 0.05 }), [segs, bias]);
  const last = est.at(-1)!;
  const ah = iA * (segs[0]!.durationS / 3600);
  const resp = useMemo(() => profileResponse(CELL, segs, { soc: 1, v1V: 0 }, 10), [segs]);
  const whTerm = resp.reduce((a, p, k) => (k ? a + p.v * p.i * ((p.tS - resp[k - 1]!.tS) / 3600) : a), 0);
  const drift = (bias / 1000) * (segs[0]!.durationS / 3600) / CELL.capacityAh;
  return (
    <LabFrame title="State of charge is an integral of current" evidence={["SIMULATED", "EDUCATIONAL CALCULATION"]}
      concept="Charge-based SOC falls by the charge drawn divided by the capacity. Counting it with a biased current sensor adds an error that grows linearly with time."
      model={<>Reference ECM stepped exactly (profileResponse); the counter integrates the measured current with a constant bias (runEstimators). Closed form for comparison: ΔSOC = I·t / (3600·Q).</>}
      inputs={<>
        <Num label="Discharge current" unit="A" value={iA} min={0.1} max={2.8} step={0.1} onChange={setI} />
        <Num label="Duration" unit="h" value={hours} min={0.25} max={1.9} step={0.05} onChange={setH} />
        <Num label="Current-sensor bias" unit="mA" value={bias} min={-200} max={200} onChange={setBias} />
      </>}
      onReset={() => { setI(1.4); setH(1); setBias(20); }}
      limits="Charge-based SOC of one cell; the capacity is the reference value and constant. The mission engine uses an energy-based SOC, which differs (see the quantities definition).">
      <Plot title="True and counted SOC" summary={`After ${hours} h at ${iA} A the true SOC is ${fmt(last.trueSoc * 100, 1)} % and the biased count reads ${fmt(last.coulombSoc * 100, 1)} %.`}
        xLabel="time (min)" yLabel="SOC" yUnit="%" xUnit="min" yMin={0} yMax={100}
        series={[{ id: "true", label: "true SOC", color: "var(--ct-charge)", points: thin(est).map((p) => ({ x: p.tS / 60, y: p.trueSoc * 100 })) },
          { id: "cc", label: "Coulomb count (biased sensor)", color: "var(--ct-warning)", dashed: true, points: thin(est).map((p) => ({ x: p.tS / 60, y: p.coulombSoc * 100 })) }]} />
      <Outs>
        <Out label="Charge drawn" value={ah} unit="Ah" d={3} />
        <Out label="SOC fall (closed form)" value={(ah / CELL.capacityAh) * 100} unit="%" d={2} />
        <Out label="SOC fall (engine)" value={(1 - last.trueSoc) * 100} unit="%" d={2} />
        <Out label="Energy at the terminals" value={whTerm} unit="Wh" d={3} note="∫V·I dt of the engine response" />
        <Out label="Counting error" value={(last.coulombSoc - last.trueSoc) * 100} unit="% SOC" d={3} tone={Math.abs(last.coulombSoc - last.trueSoc) > 0.01 ? "warning" : undefined} note={`closed form ${fmt(-drift * 100, 3)} %`} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L13 · Thévenin ECM */
export function EcmLab() {
  const [r0, setR0] = useState(CELL.r0Ohm);
  const [r1, setR1] = useState(CELL.r1Ohm);
  const [tau, setTau] = useState(TAU);
  const [iA, setI] = useState(2.8);
  const [soc, setSoc] = useState(0.8);
  const p: CellEcmParams = useMemo(() => ({ ...CELL, r0Ohm: r0, r1Ohm: r1, c1F: tau / r1 }), [r0, r1, tau]);
  const pulse = 120, rest = 240;
  const resp = useMemo(() => profileResponse(p, [{ durationS: pulse, currentA: iA, label: "pulse" }, { durationS: rest, currentA: 0, label: "rest" }], { soc, v1V: 0 }, 1), [p, iA, soc]);
  const ocv0 = ocvAt(p.ocv, soc);
  // Constant-OCV approximation, the textbook formula: V = OCV − I R0 − I R1 (1 − e^{−t/τ}).
  const approx = resp.map((x) => ({ x: x.tS, y: x.tS <= pulse ? ocv0 - iA * r0 - iA * r1 * (1 - Math.exp(-x.tS / tau)) : ocv0 - iA * r1 * (1 - Math.exp(-pulse / tau)) * Math.exp(-(x.tS - pulse) / tau) }));
  const endPulse = resp.find((x) => x.tS === pulse)!;
  const step = stepResponse(p, soc, 0, iA, 1, 1);
  return (
    <LabFrame title="The Thévenin equivalent circuit, step by step" evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]}
      concept="An OCV source that depends on SOC, a series resistance R0 for the instant drop and one R1‖C1 pair for the slow polarisation with time constant τ = R1·C1."
      model={<>cellStep: the exact solution for constant current over each step (no integration error), with the OCV table of the reference parameter set. Dashed: the constant-OCV textbook formula.</>}
      inputs={<>
        <Num label="R0" unit="mΩ" value={Math.round(r0 * 10000) / 10} min={5} max={200} step={1} onChange={(v) => setR0(v / 1000)} />
        <Num label="R1" unit="mΩ" value={Math.round(r1 * 10000) / 10} min={2} max={200} step={1} onChange={(v) => setR1(v / 1000)} />
        <Num label="τ = R1·C1" unit="s" value={tau} min={2} max={600} step={1} onChange={setTau} />
        <Num label="Pulse current" unit="A" value={iA} min={-3} max={6} step={0.1} onChange={setI} hint="−3 to 6 A; negative charges" />
        <Range label="Initial SOC" value={soc} min={0.1} max={1} step={0.05} onChange={setSoc} format={(v) => `${Math.round(v * 100)} %`} />
      </>}
      onReset={() => { setR0(CELL.r0Ohm); setR1(CELL.r1Ohm); setTau(TAU); setI(2.8); setSoc(0.8); }}
      limits="One RC pair, isothermal, parameters independent of SOC and temperature (in the twin; temperature enters only through the ageing model). No hysteresis, no diffusion: the PyBaMM lesson shows what this leaves out.">
      <Plot title="Terminal voltage for a 120 s pulse and 240 s rest" summary={`The voltage drops ${fmt((ocv0 - step[1]!.v) * 1000, 0)} mV instantly and ${fmt((ocv0 - endPulse.v) * 1000, 0)} mV by the end of the pulse.`}
        xLabel="time (s)" yLabel="V" yUnit="V" xUnit="s"
        series={[{ id: "exact", label: "engine (exact steps)", color: "var(--ct-data)", points: resp.map((x) => ({ x: x.tS, y: x.v })) },
          { id: "approx", label: "constant-OCV formula", color: "var(--ct-warning)", dashed: true, points: approx },
          { id: "ocv", label: "OCV(SOC)", color: "var(--ct-ink-3)", dashed: true, points: resp.map((x) => ({ x: x.tS, y: x.ocv })) }]} />
      <Outs>
        <Out label="Instant drop I·R0" value={iA * r0 * 1000} unit="mV" d={1} />
        <Out label="RC overpotential at end of pulse" value={endPulse.v1 * 1000} unit="mV" d={1} note={`limit I·R1 = ${fmt(iA * r1 * 1000, 1)} mV`} />
        <Out label="OCV change (SOC)" value={(ocv0 - endPulse.ocv) * 1000} unit="mV" d={1} note="ignored by the textbook formula" />
        <Out label="Power at end of pulse" value={endPulse.v * iA} unit="W" d={3} note="V × I, one cell" />
        <Out label="Heat at end of pulse" value={iA * iA * r0 + (endPulse.v1 * endPulse.v1) / r1} unit="W" d={3} note="I²R0 + v₁²/R1" />
        <Out label="C1" value={tau / r1} unit="F" d={0} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L14 · SOC estimation and SOH */
export function EstimationLab() {
  const [guess, setGuess] = useState(0.6);
  const [bias, setBias] = useState(30);
  const [vSigma, setVSigma] = useState(5);
  const [soh, setSoh] = useState(1);
  const cell = useMemo(() => (soh < 1 ? agedCell(CELL, soh, 25) : CELL), [soh]);
  const profile: ProfileSegment[] = useMemo(() => Array.from({ length: 40 }, (_, k) => (k % 4 === 1 ? { durationS: 120, currentA: 2.8, label: "high load" } : { durationS: 120, currentA: 0.6, label: "base load" })), []);
  const est = useMemo(() => runEstimators(cell, profile, { trueStart: { soc: 0.9, v1V: 0 }, assumedSoc: guess, dt: 2, seed: 17, sensors: { currentSigmaA: 0.02, currentBiasA: bias / 1000, voltageSigmaV: vSigma / 1000 }, ekfInitialSigma: 0.2 }), [cell, profile, guess, bias, vSigma]);
  const last = est.at(-1)!;
  const neesMean = est.reduce((a, x) => a + x.nees, 0) / est.length;
  const pts = thin(est, 500);
  return (
    <LabFrame title="Three ways to know the state of charge" evidence={["SIMULATED", "SYNTHETIC"]}
      concept="Coulomb counting drifts with sensor bias and keeps a wrong start; reading SOC off the voltage is noisy and biased under load; an extended Kalman filter combines both and states its own uncertainty."
      model={<>runEstimators: truth from the reference ECM ({soh < 1 ? `aged to SOH ${fmt(soh * 100, 0)} %` : "new cell"}); seeded sensor noise and bias; two-state EKF on [SOC, v₁]. The filter assumes the new-cell capacity.</>}
      inputs={<>
        <Range label="Estimators' initial SOC" value={guess} min={0.3} max={1} step={0.05} onChange={setGuess} format={(v) => `${Math.round(v * 100)} % (true 90 %)`} />
        <Num label="Current-sensor bias" unit="mA" value={bias} min={-200} max={200} onChange={setBias} />
        <Num label="Voltage noise (1σ)" unit="mV" value={vSigma} min={0.5} max={30} step={0.5} onChange={setVSigma} />
        <Range label="True state of health" value={soh} min={0.7} max={1} step={0.05} onChange={setSoh} format={(v) => `${Math.round(v * 100)} %`} />
      </>}
      onReset={() => { setGuess(0.6); setBias(30); setVSigma(5); setSoh(1); }}
      limits="Synthetic sensors with Gaussian noise and constant bias; no quantisation, no temperature. The EKF's model equals the truth's model except for capacity when SOH < 100 %: real estimators also face model error.">
      <Plot title="SOC estimates against the truth" summary={`After ${fmt(last.tS / 60, 0)} min: true ${fmt(last.trueSoc * 100, 1)} %, Coulomb ${fmt(last.coulombSoc * 100, 1)} %, voltage lookup ${fmt(last.lookupSoc * 100, 1)} %, EKF ${fmt(last.ekfSoc * 100, 1)} ± ${fmt(2 * last.ekfSigma * 100, 1)} %.`}
        xLabel="time (min)" yLabel="SOC" yUnit="%" xUnit="min" yMin={0} yMax={100}
        series={[
          { id: "t", label: "truth", color: "var(--ct-charge)", points: pts.map((p) => ({ x: p.tS / 60, y: p.trueSoc * 100 })) },
          { id: "cc", label: "Coulomb counting", color: "var(--ct-warning)", dashed: true, points: pts.map((p) => ({ x: p.tS / 60, y: p.coulombSoc * 100 })) },
          { id: "lk", label: "voltage lookup", color: "var(--ct-ink-3)", points: pts.map((p) => ({ x: p.tS / 60, y: p.lookupSoc * 100 })) },
          { id: "ekf", label: "EKF", color: "var(--ct-data)", points: pts.map((p) => ({ x: p.tS / 60, y: p.ekfSoc * 100 })) },
        ]} />
      <Outs>
        <Out label="Coulomb error" value={(last.coulombSoc - last.trueSoc) * 100} unit="% SOC" d={2} />
        <Out label="Lookup error" value={(last.lookupSoc - last.trueSoc) * 100} unit="% SOC" d={2} />
        <Out label="EKF error" value={(last.ekfSoc - last.trueSoc) * 100} unit="% SOC" d={2} note={`2σ = ${fmt(2 * last.ekfSigma * 100, 2)} %`} />
        <Out label="Mean NEES" value={neesMean} d={2} note="≈ 2 for a consistent 2-state filter" tone={neesMean > 6 ? "warning" : undefined} />
        <Out label="Capacity used by the truth" value={cell.capacityAh} unit="Ah" d={3} note={`SOH = ${fmt(cell.capacityAh / CELL.capacityAh * 100, 1)} % of ${CELL.capacityAh} Ah`} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L16 · heat */
export function HeatLab() {
  const [iA, setI] = useState(2.8);
  const [minutes, setMin] = useState(30);
  const [cp, setCp] = useState(1000);
  const [g, setG] = useState(0.05);
  const massKg = ((hardwareById("battery:B1") as { mass?: { valueG?: number } } | undefined)?.mass?.valueG ?? 46) / 1000;
  const run = useMemo(() => runPackTwin({ ...DEFAULT_CONFIG, cells: "identical", initialSoc: [1, 1], steps: [{ kind: "discharge", currentA: iA, durationS: Math.round(minutes * 12) * 5 }] }, () => 0), [iA, minutes]);
  const L = run.ledger, dur = run.samples.at(-1)?.tS ?? 1;
  const heatJ = L.heatR0J + L.heatR1J;
  const perCellW = heatJ / dur / 2;
  const C = massKg * cp;
  const tauT = C / g;
  const temp = run.samples.filter((_, k) => k % 6 === 0).map((s) => ({ x: s.tS / 60, y: (perCellW / g) * (1 - Math.exp(-s.tS / tauT)) }));
  return (
    <LabFrame title="How much heat a cell makes, and how warm it gets" evidence={["SIMULATED", "EDUCATIONAL CALCULATION"]}
      concept="Irreversible heat is the power lost in the resistances: I²R0 plus the power in R1. How much the cell warms depends on its heat capacity and on how well it is coupled to its surroundings."
      model={<>Heat from the circuit and BMS model's exact energy ledger (runPackTwin, identical cells). Temperature rise is an educational first-order calculation with your c<sub>p</sub> and conductance; the twin itself is isothermal.</>}
      inputs={<>
        <Num label="Pack discharge current" unit="A" value={iA} min={0.2} max={5.5} step={0.1} onChange={setI} />
        <Num label="Duration" unit="min" value={minutes} min={1} max={90} onChange={setMin} />
        <Num label="Specific heat cₚ (assumed)" unit="J/(kg·K)" value={cp} min={500} max={1500} step={10} onChange={setCp} hint="your assumption: no measured value for this cell" />
        <Num label="Conductance to the board (assumed)" unit="W/K" value={g} min={0.005} max={1} step={0.005} onChange={setG} />
      </>}
      onReset={() => { setI(2.8); setMin(30); setCp(1000); setG(0.05); }}
      limits={<>Reversible (entropic) heat (Bernardi 1985) and the temperature dependence of R0 are not included; cₚ and conductance are inputs, not properties of the CT-REF-3U pack. The spacecraft thermal network treats the battery as part of a node, not as its own body.</>}>
      <Plot title="Temperature rise of one cell above its surroundings" summary={`About ${fmt(perCellW, 3)} W per cell; after ${minutes} min the rise is ${fmt(temp.at(-1)?.y ?? 0, 2)} K with your assumptions.`}
        xLabel="time (min)" yLabel="ΔT" yUnit="K" xUnit="min" series={[{ id: "dt", label: "ΔT (educational)", color: "var(--ct-solar)", points: temp }]} />
      <Outs>
        <Out label="Heat in R0 + R1" value={heatJ / 3600} unit="Wh" d={4} note={`R0 ${fmt(L.heatR0J / 3600, 4)} · R1 ${fmt(L.heatR1J / 3600, 4)} Wh`} />
        <Out label="Mean heat per cell" value={perCellW} unit="W" d={4} />
        <Out label="I²·R0 per cell" value={iA * iA * CELL.r0Ohm} unit="W" d={4} note="steady part, reference R0" />
        <Out label="Adiabatic rise" value={(perCellW * dur) / C} unit="K" d={2} note={`no cooling, m = ${fmt(massKg * 1000, 0)} g (registry)`} />
        <Out label="Steady rise P/G" value={perCellW / g} unit="K" d={2} note={`thermal time constant ${fmt(tauT / 60, 0)} min`} />
        <Out label="Run termination" text={run.record.termination.length > 40 ? "BMS event" : run.record.termination} note={run.record.termination.length > 40 ? run.record.termination : undefined} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L17 · PyBaMM */
export function PybammLab() {
  return (
    <LabFrame title="A reference electrochemical cell, solved by PyBaMM" evidence={["REFERENCE-CELL MODEL", "PHYSICAL BATTERY NOT CONNECTED"]}
      concept="Physics-based models resolve lithium transport in the particles and electrolyte. They need many parameters, so they run here on a published reference cell, not on the CubeTwin cell."
      model={<>The local research service (python/battery_service) runs PyBaMM's ECM, SPM, SPMe or DFN on the Chen 2020 LG M50 parameter set. No result is shown unless the service answers.</>}
      limits={<>The LG M50 is a 21700 cell (about 5 Ah), not the CT-REF-3U 18650 cell. The service is optional, local-only and never contacted on page load. The hosted site cannot reach it.</>}>
      <ResearchPanel />
      <details className="bg-details"><summary data-analytics-id="battery-guide-model-summary-1" data-analytics-event="feature_open">Run the research service locally</summary>
        <pre className="bg-pre">{`# once (network needed): the solver environment, Python 3.12
python3.12 -m venv python/.venv-solvers
python/.venv-solvers/bin/pip install -r python/battery_service/requirements.txt

# start (local only, http://127.0.0.1:8765/v1/); Ctrl+C stops it
npm run research:battery

# then serve CubeTwin locally (npm run dev) and press Connect above`}</pre>
      </details>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L18 · ageing */
export function AgeingLab() {
  const [tC, setT] = useState(20);
  const [meanSoc, setSoc] = useState(0.7);
  const [efc, setEfc] = useState(5);
  const [years, setYears] = useState(3);
  const [mc, setMc] = useState(true);
  const days = Math.round(years * 365);
  const curve = useMemo(() => Array.from({ length: 61 }, (_, k) => { const d = (days * k) / 60; const r = sohAfter(d, { tC, meanSoc, efcPerDay: efc }); return { d, ...r }; }), [days, tC, meanSoc, efc]);
  const band = useMemo(() => (mc ? Array.from({ length: 13 }, (_, k) => { const d = (days * k) / 12; return { d, ...percentiles(monteCarloSoh(d, { tC, meanSoc, efcPerDay: efc }, 300)) }; }) : []), [mc, days, tC, meanSoc, efc]);
  const end = curve.at(-1)!;
  const aged = agedCell(CELL, end.soh, tC);
  return (
    <LabFrame title="Calendar and cycle ageing over a mission" evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]}
      concept="Capacity fades with time (calendar, √t) and with use (cycles, linear in equivalent full cycles); both speed up with temperature (Arrhenius). Resistance rises as capacity falls."
      model={<>Semi-empirical model (battery-ageing.ts) with representative coefficients (calendar {fmt(REFERENCE_AGEING.aCal * Math.sqrt(365) * 100, 1)} %/√year at 25 °C, cycle {fmt(REFERENCE_AGEING.bCyc * 100, 3)} % per EFC). Monte Carlo: seeded coefficient, temperature and capacity spread.</>}
      inputs={<>
        <Num label="Cell temperature" unit="°C" value={tC} min={-10} max={50} onChange={setT} />
        <Range label="Mean SOC" value={meanSoc} min={0.2} max={1} step={0.05} onChange={setSoc} format={(v) => `${Math.round(v * 100)} %`} />
        <Num label="Equivalent full cycles per day" unit="EFC/d" value={efc} min={0} max={16} step={0.5} onChange={setEfc} hint="LEO at 20 % DoD ≈ 15 orbits × 0.2 = 3" />
        <Num label="Mission duration" unit="years" value={years} min={0.5} max={10} step={0.5} onChange={setYears} />
        <Toggle label="Uncertainty band" on={mc} onChange={setMc} words={["off", "5–95 %"]} />
      </>}
      onReset={() => { setT(20); setSoc(0.7); setEfc(5); setYears(3); setMc(true); }}
      limits={<>The coefficients are representative, not fitted to this cell: the functional form follows the semi-empirical literature, but no coefficient was taken from a verified source. Use for trends and sensitivities, not lifetime claims.</>}>
      <Plot title="State of health over the mission" summary={`After ${years} years SOH is ${fmt(end.soh * 100, 1)} % (calendar ${fmt(end.calendar * 100, 1)} %, cycle ${fmt(end.cycle * 100, 1)} % fade).`}
        xLabel="time (years)" yLabel="SOH" yUnit="%" xUnit="y" yMin={Math.max(0, Math.floor(Math.min(end.soh, band.at(-1)?.p5 ?? 1) * 10) * 10 - 5)} yMax={100}
        series={[
          { id: "soh", label: "SOH (nominal)", color: "var(--ct-data)", points: curve.map((c) => ({ x: c.d / 365, y: c.soh * 100 })) },
          { id: "cal", label: "calendar only", color: "var(--ct-ink-3)", dashed: true, points: curve.map((c) => ({ x: c.d / 365, y: (1 - c.calendar) * 100 })) },
          ...(mc ? [{ id: "p5", label: "5th percentile", color: "var(--ct-warning)", dashed: true, points: band.map((b) => ({ x: b.d / 365, y: b.p5 * 100 })) },
            { id: "p95", label: "95th percentile", color: "var(--ct-warning)", dashed: true, points: band.map((b) => ({ x: b.d / 365, y: b.p95 * 100 })) }] : []),
        ]} />
      <Outs>
        <Out label="SOH at end" value={end.soh * 100} unit="%" d={1} tone={end.soh < 0.8 ? "warning" : undefined} />
        {mc && band.at(-1) && <Out label="5–95 % range" text={`${fmt(band.at(-1)!.p5 * 100, 1)} – ${fmt(band.at(-1)!.p95 * 100, 1)} %`} />}
        <Out label="Capacity at end" value={aged.capacityAh} unit="Ah" d={3} note={`at ${tC} °C`} />
        <Out label="R0 at end" value={aged.r0Ohm * 1000} unit="mΩ" d={1} note={`new: ${fmt(CELL.r0Ohm * 1000, 1)} mΩ at 25 °C`} />
        <Out label="Total cycles" value={efc * days} d={0} unit="EFC" />
      </Outs>
    </LabFrame>
  );
}

