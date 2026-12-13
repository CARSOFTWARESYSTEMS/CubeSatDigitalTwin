"use client";
// Stage 06 labs: verification (does the code solve the equations right?) as live checks against independent
// solutions; validation (are they the right equations?) against a dataset, synthetic by default or imported by the
// learner; calibration with parameter uncertainty and a hold-out check; qualification as a map of what a model can
// and cannot evidence; and a sandbox for a learner's own cell. No result here is "experimentally validated".
import { useMemo, useState } from "react";
import { REFERENCE_CELL_ECM, cellStep, ocvAt, ocvTable, type CellEcmParams, type CellEcmState } from "../../../../core/src/eps/battery-ecm";
import { socFromOcv } from "../../../../core/src/ecm-estimation";
import { leastSquares } from "../../../../core/src/fit";
import { constantCurrentDischarge } from "../../../../core/src/battery-lab";
import { DEFAULT_CONFIG, runPackTwin, runIdOf } from "../../../../core/src/battery-twin/pack-twin";
import { DEFAULT_NETWORK_CONFIG, runNetwork } from "../../../../core/src/battery-twin/network";
import { eclipseFraction, inCylindricalShadow } from "../../../../core/src/eclipse";
import { semiMajorAxis } from "../../../../core/src/orbit";
import { compare, parseTimeSeriesCsv } from "../metrics";
import { SYNTHETIC_SEED, TRUTH, replay, synthetic, syntheticRecordingCsv } from "../synthetic";
import { LabFrame, Num, Out, Outs, Plot, Range, Seg, Toggle, fmt, saveText, thin } from "./kit";

const CELL = REFERENCE_CELL_ECM;

/* ------------------------------------------------------------------ L35 · verification */
interface Check { id: string; what: string; reference: string; value: number; tol: number; unit: string }
function runChecks(): Check[] {
  const p = CELL, tau = p.r1Ohm * p.c1F, I = 2.8;
  // 1 · RC branch against its analytic solution, for three step sizes (exactness does not depend on dt).
  const rcErr = Math.max(...[1, 7, 60].map((dt) => {
    let s: CellEcmState = { soc: 0.9, v1V: 0 }, t = 0, worst = 0;
    while (t < 600 - 1e-9) { s = cellStep(p, s, I, dt).state; t += dt; worst = Math.max(worst, Math.abs(s.v1V - I * p.r1Ohm * (1 - Math.exp(-t / tau)))); }
    return worst;
  }));
  // 2 · charge balance: SOC change equals I·t / (3600 Q).
  let s: CellEcmState = { soc: 0.9, v1V: 0 };
  for (let k = 0; k < 360; k++) s = cellStep(p, s, I, 10).state;
  const socErr = Math.abs(0.9 - s.soc - (I * 3600) / (3600 * p.capacityAh));
  // 3 · energy ledger closure of a complete pack run (CC/CV charge with balancing).
  const pack = runPackTwin({ ...DEFAULT_CONFIG, initialSoc: [0.3, 0.25], steps: [{ kind: "charge-cccv", durationS: 3 * 3600 }] }, () => 0);
  // 4 · network: Kirchhoff residuals over a 3-pack run with one weak pack.
  const net = runNetwork({ ...DEFAULT_NETWORK_CONFIG, packCount: 3, overrides: { "P3.B1": { r0Ohm: 0.08 }, "P3.B2": { r0Ohm: 0.08 } } }, () => 0);
  // 5 · determinism: the same configuration twice gives identical samples.
  const a = runPackTwin(DEFAULT_CONFIG, () => 0), b = runPackTwin(DEFAULT_CONFIG, () => 0);
  const det = a.samples.reduce((m, x, k) => Math.max(m, Math.abs(x.packV - b.samples[k]!.packV)), 0) + (runIdOf(DEFAULT_CONFIG) === a.record.runId ? 0 : 1);
  // 6 · eclipse fraction against brute-force sampling of the cylindrical shadow test around the orbit.
  const ecl = Math.max(...[0, 30, 60].map((beta) => {
    const r = semiMajorAxis(500e3), bb = (beta * Math.PI) / 180, n = 20000;
    const sun = [Math.cos(bb), 0, Math.sin(bb)] as const;
    let dark = 0;
    for (let k = 0; k < n; k++) { const u = (2 * Math.PI * (k + 0.5)) / n; if (inCylindricalShadow([r * Math.cos(u), r * Math.sin(u), 0], sun)) dark++; }
    return Math.abs(dark / n - eclipseFraction(r, beta));
  }));
  return [
    { id: "rc", what: "RC voltage vs. analytic solution I·R1(1 − e^(−t/τ)), dt = 1, 7, 60 s", reference: "closed form", value: rcErr, tol: 1e-12, unit: "V" },
    { id: "soc", what: "SOC change vs. I·t / (3600 Q) after 1 h at 2.8 A", reference: "charge balance", value: socErr, tol: 1e-12, unit: "–" },
    { id: "ledger", what: "Energy ledger closure of a 3 h CC/CV charge with balancing", reference: "conservation", value: Math.abs(pack.ledgerResidualJ), tol: 1e-6, unit: "J" },
    { id: "kcl", what: "Network KCL residual, 3 packs, one with doubled R0", reference: "Kirchhoff current law", value: net.residuals.maxKclA, tol: 1e-9, unit: "A" },
    { id: "kvl", what: "Network KVL residual, same run", reference: "Kirchhoff voltage law", value: net.residuals.maxKvlV, tol: net.record.solver.kvlAcceptV, unit: "V" },
    { id: "det", what: "Two identical runs: largest sample difference (+1 if run IDs differ)", reference: "determinism", value: det, tol: 0, unit: "V" },
    { id: "ecl", what: "Eclipse fraction vs. 20 000-point sampling of the shadow test, β = 0°, 30°, 60°", reference: "independent numerical check", value: ecl, tol: 1e-4, unit: "–" },
  ];
}

export function VerificationLab() {
  const [res, setRes] = useState<{ checks: Check[]; ms: number } | null>(null);
  const go = () => { const t0 = performance.now(); const checks = runChecks(); setRes({ checks, ms: performance.now() - t0 }); };
  const passed = res?.checks.filter((c) => c.value <= c.tol).length ?? 0;
  return (
    <LabFrame title="Run the verification checks in your browser" evidence={["NUMERICALLY VERIFIED"]}
      concept="Verification asks whether the code solves its equations correctly: compare with closed-form solutions, conservation laws and independent calculations, at tolerances near rounding."
      model="The engine functions the twin runs (cellStep, runPackTwin, runNetwork, eclipseFraction) against the references named in each row."
      inputs={<p className="bg-p bg-small">Seven checks; they run here, on your device, in well under a second.</p>}
      run={{ onRun: go, stale: false, label: res ? "Run again" : "Run the checks" }}
      limits="Verification says nothing about whether the model matches a real battery: that is validation (next lesson). The full automated test suite covers far more (npm test).">
      {res ? <>
        <div className="bg-scroll" tabIndex={0}><table className="bg-table">
          <thead><tr><th scope="col">Check</th><th scope="col">Reference</th><th scope="col">Deviation</th><th scope="col">Tolerance</th><th scope="col">Result</th></tr></thead>
          <tbody>{res.checks.map((c) => <tr key={c.id}><td>{c.what}</td><td>{c.reference}</td><td className="ct-mono">{c.value === 0 ? "0" : c.value.toExponential(2)} {c.unit}</td><td className="ct-mono">{c.tol === 0 ? "0" : c.tol.toExponential(0)} {c.unit}</td>
            <td><span className={`ct-chip ${c.value <= c.tol ? "nominal" : "fault"}`}><i />{c.value <= c.tol ? "pass" : "fail"}</span></td></tr>)}</tbody>
        </table></div>
        <Outs><Out label="Passed" text={`${passed} of ${res.checks.length}`} tone={passed === res.checks.length ? "nominal" : "fault"} /><Out label="Time" value={res.ms} unit="ms" d={0} /></Outs>
      </> : <p className="bg-p">Press <b>Run the checks</b>.</p>}
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L36 · validation */
export function ValidationLab() {
  const [noise, setNoise] = useState(4);
  const [file, setFile] = useState<{ name: string; time: number[]; current: number[]; voltage: number[]; source: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const data = file ?? { name: "synthetic", source: "SYNTHETIC", ...synthetic(SYNTHETIC_SEED, noise, TRUTH) };
  const soc0 = socFromOcv(CELL, data.voltage[0]! / 2);
  const pred = useMemo(() => replay(CELL, data.time, data.current, soc0), [data, soc0]);
  const meas = data.time.map((t, k) => ({ t, v: data.voltage[k]! }));
  const m = compare(meas, pred);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setErr(null);
    try {
      const ts = parseTimeSeriesCsv(await f.text());
      setFile({ name: f.name, time: ts.time, current: ts.current, voltage: ts.voltage, source: ts.meta.provenance ?? ts.meta.source ?? "IMPORTED (provenance not stated in the file)" });
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <LabFrame title="Compare the model with a recording" evidence={file ? ["SIMULATED"] : ["SYNTHETIC", "SIMULATED"]}
      concept="Validation asks whether the model represents the real battery well enough for its purpose: replay the recorded current through the model and compare voltages with stated metrics."
      model={<>Reference ECM (two identical cells in series), stepped exactly between the recorded rows with the recorded current; initial SOC from the first voltage via the OCV table. Default data: a synthetic recording from a cell with different, hidden parameters.</>}
      inputs={<>
        {!file && <Num label="Synthetic noise (1σ)" unit="mV" value={noise} min={0} max={30} onChange={setNoise} />}
        <label className="bg-file"><span className="bg-num-label">Import a CSV (time s, current A, voltage V)</span><input data-analytics-id="battery-guide-validate-input-1" data-analytics-event="feature_use" type="file" accept=".csv,text/csv" onChange={(e) => void onFile(e.target.files?.[0])} /></label>
        {file && <button data-analytics-id="battery-guide-validate-button-1" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setFile(null)}>Back to the synthetic recording</button>}
        {!file && <button data-analytics-id="battery-guide-validate-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => saveText("cubetwin-synthetic-pack-recording.csv", syntheticRecordingCsv(noise))}>Download the synthetic recording (CSV)</button>}
      </>}
      onReset={() => { setFile(null); setNoise(4); setErr(null); }}
      limits={<>A pack-level voltage comparison with one temperature and one RC pair; current positive in discharge. An imported file is labelled with the provenance it states; nothing here makes it “experimentally validated”, which needs a documented test, calibrated instruments and acceptance criteria agreed in advance. Files stay in your browser.</>}>
      {err && <p className="bg-error" role="alert">{err}</p>}
      <p className="bg-p bg-small">Data: <b>{data.name}</b> · {data.time.length} rows · provenance <span className="ct-mono">{data.source}</span>{file ? "" : " (generated here; the hidden cell has +25 % R0, +40 % R1, +60 % τ and −4 % capacity)"}</p>
      <Plot title="Recorded and predicted pack voltage" summary={`RMSE ${fmt(m.rmse * 1000, 1)} mV, mean residual ${fmt(m.bias * 1000, 1)} mV, largest ${fmt(m.maxAbs * 1000, 1)} mV at ${fmt(m.tAtMax / 60, 1)} min.`}
        xLabel="time (min)" yLabel="V" yUnit="V" xUnit="min"
        series={[{ id: "m", label: file ? "imported" : "synthetic recording", color: "var(--ct-ink-3)", points: thin(meas, 700).map((p) => ({ x: p.t / 60, y: p.v })) }, { id: "p", label: "model", color: "var(--ct-data)", points: thin(pred, 700).map((p) => ({ x: p.t / 60, y: p.v })) }]} />
      <Outs>
        <Out label="RMSE" value={m.rmse * 1000} unit="mV" d={1} />
        <Out label="Mean residual (bias)" value={m.bias * 1000} unit="mV" d={1} />
        <Out label="Largest residual" value={m.maxAbs * 1000} unit="mV" d={1} note={`at ${fmt(m.tAtMax / 60, 1)} min`} />
        <Out label="Compared points" text={String(m.n)} />
        <Out label="Initial SOC (from OCV)" value={soc0 * 100} unit="%" d={1} />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L37 · calibration and uncertainty */
export function CalibrationLab() {
  const [noise, setNoise] = useState(4);
  const [seed, setSeed] = useState(21);
  const [split, setSplit] = useState(0.5);
  const fit = useMemo(() => {
    const d = synthetic(seed, noise, TRUTH);
    const soc0 = socFromOcv(CELL, d.voltage[0]! / 2);
    const nTrain = Math.max(20, Math.floor(d.time.length * split));
    // For a fixed τ the model is linear in R0 and R1:  V/2 − OCV(SOC) = −R0·I − R1·g(t),  g = I filtered by τ.
    const solve = (tau: number) => {
      const rows: number[][] = [], y: number[] = [];
      let soc = soc0, g = 0;
      for (let k = 0; k < d.time.length; k++) {
        if (k > 0) { const dt = d.time[k]! - d.time[k - 1]!, i = d.current[k - 1]!; soc -= (i * dt) / (3600 * CELL.capacityAh); g = i + (g - i) * Math.exp(-dt / tau); }
        rows.push([-d.current[k]!, -g]); y.push(d.voltage[k]! / 2 - ocvAt(CELL.ocv, soc));
      }
      const train = leastSquares(rows.slice(0, nTrain), y.slice(0, nTrain));
      const test = rows.slice(nTrain).map((r, k) => y[nTrain + k]! - (r[0]! * train.coef[0]! + r[1]! * train.coef[1]!));
      return { tau, train, rows, testRms: Math.sqrt(test.reduce((a, x) => a + x * x, 0) / Math.max(1, test.length)) };
    };
    let best = solve(5);
    for (let tau = 6; tau <= 150; tau += 1) { const s = solve(tau); if (s.train.rms < best.train.rms) best = s; }
    // Standard errors from (AᵀA)⁻¹ s² on the training rows.
    const A = best.rows.slice(0, nTrain);
    const a = A.reduce((s, r) => s + r[0]! * r[0]!, 0), b = A.reduce((s, r) => s + r[0]! * r[1]!, 0), c = A.reduce((s, r) => s + r[1]! * r[1]!, 0);
    const s2 = (best.train.rms ** 2 * nTrain) / Math.max(1, nTrain - 3), det = a * c - b * b;
    const se = [Math.sqrt((c / det) * s2), Math.sqrt((a / det) * s2)];
    return { ...best, se, nTrain, n: d.time.length };
  }, [noise, seed, split]);
  const [r0, r1] = fit.train.coef as [number, number];
  const tauTrue = TRUTH.r1Ohm * TRUTH.c1F;
  return (
    <LabFrame title="Calibrate R0, R1 and τ, with uncertainty and a hold-out test" evidence={["SYNTHETIC", "SIMULATED"]}
      concept="Calibration fits parameters to data; uncertainty says how well the data constrain them; a hold-out segment the fit never saw shows whether the model predicts or only memorises."
      model={<>Least squares (Householder QR) for R0 and R1 at each τ on a 1 s grid, best τ by training residual; standard errors from (AᵀA)⁻¹s². Synthetic recording from a hidden cell (the answer key is shown).</>}
      inputs={<>
        <Num label="Noise (1σ)" unit="mV" value={noise} min={0.5} max={30} step={0.5} onChange={setNoise} />
        <Num label="Noise seed" value={seed} min={1} max={9999} onChange={setSeed} />
        <Range label="Training share" value={split} min={0.2} max={0.9} step={0.05} onChange={setSplit} format={(v) => `${Math.round(v * 100)} % of the record`} />
      </>}
      onReset={() => { setNoise(4); setSeed(21); setSplit(0.5); }}
      limits="Capacity and the OCV table are held at the reference values (their error ends up in the residual); errors in τ are not propagated into the R0/R1 intervals. The intervals assume independent Gaussian noise.">
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Parameter</th><th scope="col">Calibrated</th><th scope="col">± 2 SE</th><th scope="col">Hidden truth</th><th scope="col">Reference start</th></tr></thead>
        <tbody>
          <tr><th scope="row">R0 (mΩ)</th><td className="ct-mono">{fmt(r0 * 1000, 2)}</td><td className="ct-mono">{fmt(2 * fit.se[0]! * 1000, 2)}</td><td className="ct-mono">{fmt(TRUTH.r0Ohm * 1000, 2)}</td><td className="ct-mono">{fmt(CELL.r0Ohm * 1000, 2)}</td></tr>
          <tr><th scope="row">R1 (mΩ)</th><td className="ct-mono">{fmt(r1 * 1000, 2)}</td><td className="ct-mono">{fmt(2 * fit.se[1]! * 1000, 2)}</td><td className="ct-mono">{fmt(TRUTH.r1Ohm * 1000, 2)}</td><td className="ct-mono">{fmt(CELL.r1Ohm * 1000, 2)}</td></tr>
          <tr><th scope="row">τ (s)</th><td className="ct-mono">{fit.tau}</td><td>grid 1 s</td><td className="ct-mono">{fmt(tauTrue, 1)}</td><td className="ct-mono">{fmt(CELL.r1Ohm * CELL.c1F, 1)}</td></tr>
        </tbody>
      </table></div>
      <Outs>
        <Out label="Training RMS (per cell)" value={fit.train.rms * 1000} unit="mV" d={2} note={`${fit.nTrain} rows`} />
        <Out label="Hold-out RMS (per cell)" value={fit.testRms * 1000} unit="mV" d={2} note={`${fit.n - fit.nTrain} rows never fitted`} tone={fit.testRms > 2 * fit.train.rms ? "warning" : "nominal"} />
        <Out label="Noise per cell" value={noise / 2} unit="mV" d={2} note="the floor an ideal fit reaches" />
      </Outs>
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L38 · qualification */
const QUAL: { id: string; test: string; why: string; twin: "supports" | "partial" | "none"; how: string }[] = [
  { id: "screen", test: "Cell screening and lot acceptance", why: "Cells from one lot differ; outliers in capacity or resistance are rejected before pack assembly.", twin: "partial", how: "The seeded spread shows the effect of mismatch; it cannot screen real cells." },
  { id: "perf", test: "Capacity and impedance at temperature", why: "Confirms the energy and voltage the mission analysis assumes, at the temperatures of the mission.", twin: "partial", how: "The twin predicts them for the reference parameters; real values must be measured and then calibrated (lesson 37)." },
  { id: "cycle", test: "Charge/discharge cycling at mission depth", why: "Shows capacity fade and resistance growth under the orbit cycle.", twin: "partial", how: "Representative ageing trends and sensitivities (lessons 18, 30); not a lifetime prediction." },
  { id: "prot", test: "Protection tests: over-charge, over-discharge, over-current, external short", why: "Shows the BMS and the fuse act at the intended thresholds without a hazardous outcome.", twin: "partial", how: "The BMS logic and its thresholds are simulated (lessons 21, 26–31); the real IC, FETs and fuse must be tested." },
  { id: "vib", test: "Random vibration and shock", why: "Launch loads must not loosen cells, cracks welds or move the pack.", twin: "none", how: "Not modelled: no structural model of the pack. Levels come from the launch provider and the applicable standard (e.g. GSFC-STD-7000, GEVS)." },
  { id: "tvac", test: "Thermal vacuum and thermal cycling", why: "Operation and survival at temperature extremes in vacuum, including venting and leak behaviour.", twin: "none", how: "The battery model is isothermal; the spacecraft thermal network is a whole-spacecraft model. Physical test required." },
  { id: "safety", test: "Launch-provider safety review", why: "Lithium-ion batteries are a hazard to the launcher and co-passengers.", twin: "none", how: "Documentation and test evidence for the provider's requirements; a model cannot replace either." },
];
export function QualificationLab() {
  const [filter, setFilter] = useState<"all" | "supports" | "partial" | "none">("all");
  const [open, setOpen] = useState("prot");
  const rows = QUAL.filter((q) => filter === "all" || q.twin === filter);
  const cur = QUAL.find((q) => q.id === open);
  return (
    <LabFrame title="What a twin can and cannot evidence for qualification" evidence={["CONCEPTUAL MODEL", "PHYSICAL BATTERY NOT CONNECTED"]}
      concept="Qualification shows by test that a design meets its requirements with margin, under the environments of launch and orbit. A model can plan, explain and extrapolate tests; it cannot replace them."
      model="Activity map (no test levels or numbers are given: those come from the launch provider's requirements and the applicable standard)."
      inputs={<Seg label="Show" value={filter} onChange={setFilter} options={[["all", "All"], ["partial", "Twin supports partly"], ["none", "Physical test only"]]} />}
      onReset={() => { setFilter("all"); setOpen("prot"); }}
      limits="CubeTwin is not a qualification tool and holds no test evidence. The list is an orientation, not a complete test plan.">
      <ul className="bg-qual">{rows.map((q) => (
        <li key={q.id}><button data-analytics-id="battery-guide-validate-button-3" data-analytics-event="feature_use" type="button" aria-pressed={open === q.id} className={open === q.id ? "on" : ""} onClick={() => setOpen(q.id)}>
          <b>{q.test}</b><span className={`ct-chip ${q.twin === "none" ? "fault" : "warning"}`}><i />{q.twin === "none" ? "physical test only" : "twin supports partly"}</span>
        </button></li>))}</ul>
      {cur && <div className="bg-arch-detail"><p className="bg-p"><b>{cur.test}.</b> {cur.why}</p><p className="bg-p"><b>What the twin contributes:</b> {cur.how}</p></div>}
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L39 · extend: your own cell */
const tEnd = (r: { points: { tS: number }[] }) => r.points.at(-1)?.tS ?? 0;
export function ExtendLab() {
  const [q, setQ] = useState(3.0);
  const [r0, setR0] = useState(30);
  const [r1, setR1] = useState(15);
  const [tau, setTau] = useState(40);
  const [iA, setI] = useState(1.5);
  const [ocvShift, setShift] = useState(0);
  const [show, setShow] = useState(false);
  const mine: CellEcmParams = useMemo(() => ({ ...CELL, capacityAh: q, r0Ohm: r0 / 1000, r1Ohm: r1 / 1000, c1F: tau / (r1 / 1000), ocv: ocvTable(CELL.ocv.soc, CELL.ocv.ocvV.map((v) => v + ocvShift / 1000)) }), [q, r0, r1, tau, ocvShift]);
  const ref = useMemo(() => constantCurrentDischarge(CELL, iA, 3.0, { soc: 1, v1V: 0 }, 10), [iA]);
  const own = useMemo(() => constantCurrentDischarge(mine, iA, 3.0, { soc: 1, v1V: 0 }, 10), [mine, iA]);
  const json = JSON.stringify({ id: "my-cell", class: "user-defined research input", capacityAh: q, r0Ohm: r0 / 1000, r1Ohm: r1 / 1000, c1F: +(tau / (r1 / 1000)).toFixed(3), ocvTable: ocvShift ? `reference OCV + ${ocvShift} mV` : "reference OCV", source: "state where each value comes from" }, null, 2);
  return (
    <LabFrame title="Your own cell in the same engine" evidence={["SIMULATED", "EDUCATIONAL CALCULATION"]}
      concept="Extending the twin starts with parameters you can defend. Change the cell, keep the engine: the same exact step, ledger and protections apply to any Thévenin cell."
      model={<>constantCurrentDischarge (the circuit model's cell runner) for the reference cell and for yours, to 3.0 V. Your values are research inputs, not data of a real part.</>}
      inputs={<>
        <Num label="Capacity" unit="Ah" value={q} min={0.5} max={10} step={0.1} onChange={setQ} />
        <Num label="R0" unit="mΩ" value={r0} min={5} max={200} onChange={setR0} />
        <Num label="R1" unit="mΩ" value={r1} min={2} max={200} onChange={setR1} />
        <Num label="τ" unit="s" value={tau} min={2} max={600} onChange={setTau} />
        <Num label="OCV offset" unit="mV" value={ocvShift} min={-200} max={200} onChange={setShift} hint="a crude stand-in for another chemistry's curve" />
        <Num label="Discharge current" unit="A" value={iA} min={0.1} max={6} step={0.1} onChange={setI} />
        <Toggle label="Parameter file" on={show} onChange={setShow} words={["hidden", "shown"]} />
      </>}
      onReset={() => { setQ(3.0); setR0(30); setR1(15); setTau(40); setI(1.5); setShift(0); setShow(false); }}
      limits="Shifting the OCV curve is not a new chemistry: a real extension uses a measured OCV table (lesson 11) and calibrated resistances (lesson 37), each with its source.">
      <Plot title="Constant-current discharge to 3.0 V" summary={`Reference: ${fmt(ref.deliveredAh, 3)} Ah in ${fmt(tEnd(ref) / 60, 0)} min; yours: ${fmt(own.deliveredAh, 3)} Ah in ${fmt(tEnd(own) / 60, 0)} min.`} xLabel="charge delivered (Ah)" yLabel="V" yUnit="V" xUnit="Ah"
        series={[{ id: "ref", label: "reference cell", color: "var(--ct-ink-3)", dashed: true, points: thin(ref.points, 400).map((p) => ({ x: p.ah, y: p.v })) }, { id: "own", label: "your cell", color: "var(--ct-data)", points: thin(own.points, 400).map((p) => ({ x: p.ah, y: p.v })) }]} />
      <Outs>
        <Out label="Your charge to 3.0 V" value={own.deliveredAh} unit="Ah" d={3} note={`reference ${fmt(ref.deliveredAh, 3)} Ah`} />
        <Out label="Your energy to 3.0 V" value={own.deliveredWh} unit="Wh" d={3} note={`reference ${fmt(ref.deliveredWh, 3)} Wh`} />
        <Out label="Your time to 3.0 V" value={tEnd(own) / 60} unit="min" d={1} note={`reference ${fmt(tEnd(ref) / 60, 1)} min`} />
        <Out label="Ledger residual" text={own.residualWh.toExponential(1)} unit="Wh" note="energy closes for any parameters" />
      </Outs>
      {show && <pre className="bg-pre">{json}</pre>}
    </LabFrame>
  );
}
