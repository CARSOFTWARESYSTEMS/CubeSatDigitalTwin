"use client";
// Study 03 · Digital Twin Science · "Physics-based, model-based, data-driven and hybrid twins"
//
// One forecasting problem, four approaches, all computed:
//   stand-in asset: an engine run with battery health and initial charge the approaches do not know,
//   observed for two orbits through SYNTHETIC measurements; forecast the next four orbits.
//   · physics-based: the engine with design parameters, no data;
//   · model-based: the engine's structure SOC(t) = SOC₀ + ΔE(t)/(E_nom·SOH) with SOC₀ and 1/SOH
//     identified from the data by least squares (exactly linear in those parameters);
//   · data-driven: a Fourier series at the orbital frequency plus a trend, fitted to the data;
//   · hybrid: the physics prediction plus a learned residual (offset and drift).
// An operations change at the forecast start (payload switched off) is known to the physics-based
// approaches as a command; the data-driven fit cannot know it. The asset's second segment restarts
// the engine at the end state of the first, an integer number of orbits later (same orbit geometry).
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, scenarioParameters, simulate, stateAt, syntheticSoc, type MissionParameters, type SimulationResult } from "@cubetwin/core";
import { OrbitStage, type EarthTextures } from "@cubetwin/three";
import { fourierFeatures, leastSquares, predictLinear, rms } from "../../../core/src/fit";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import excerpts from "../generated/excerpts.json";
import type { LessonModuleProps } from "../learn/loaders";
import type { StageId } from "../learn/progress";
import { REF_PERIOD } from "./shared";

type Approach = "physics" | "model" | "data" | "hybrid";
const APPROACHES: Approach[] = ["physics", "model", "data", "hybrid"];
const A: Record<Approach, { name: string; color: string; dash?: string; physics: number; data: number; uses: string; knows: string }> = {
  physics: { name: "Physics-based", color: "#338ced", physics: 1, data: 0, uses: "The engine with design parameters", knows: "Equations and the operating plan; no data" },
  model: { name: "Model-based (calibrated)", color: "#00a888", dash: "7 4", physics: 0.85, data: 0.55, uses: "The engine, with two parameters identified from data, flown forward", knows: "Equations, the plan, and the data" },
  data: { name: "Data-driven", color: "#d28e05", dash: "2 4", physics: 0.12, data: 1, uses: "A Fourier series at the orbital period plus a trend", knows: "Only the data (and the orbital period)" },
  hybrid: { name: "Hybrid (physics + residual)", color: "#e24d8b", dash: "12 4 2 4", physics: 0.7, data: 0.8, uses: "Physics prediction plus a learned residual (offset and one orbital harmonic)", knows: "Equations, the plan, and the data" },
};

const TRAIN_ORBITS = 2, FORECAST_ORBITS = 4;
const base = () => scenarioParameters("nadir-science");
const planB = { operations: { payloadDuty: 0 }, loads: { adcsPointing: 0.5 } }; // the "reduced-load" plan's changes

function params(soh: number, soc: number, duration: number, plan: "A" | "B"): MissionParameters {
  return applyOverrides(applyOverrides(base(), plan === "B" ? planB : {}), { initial: { soh, soc }, simulation: { duration } });
}

interface Runs { truthA: SimulationResult; truthB: SimulationResult; modelA: SimulationResult; modelB: SimulationResult; calibB: SimulationResult; ident: Ident }
interface Ident { meas: { t: number; y: number }[]; c0: number; c1: number; socAtSplit: number }

const E_NOM = () => base().battery.nominalEnergy * 3600;
const dE = (r: SimulationResult, t: number) => stateAt(r, t).energyJ - stateAt(r, 0).energyJ;

/**
 * Model-based identification on the observed window: SOC(t) = c0 + c1·ΔE_model(t)/E_nom with c0 = SOC₀
 * and c1 = 1/SOH, exact while the battery stays inside its window. The calibrated model is then flown
 * forward by the engine with SOH = 1/c1 from the identified state of charge at the split, so its
 * forecast includes everything the engine knows (operating plan, safe-mode logic, battery limits).
 */
function identify(truthA: SimulationResult, modelA: SimulationResult, sigma: number, seed = 31): Ident {
  const meas = syntheticSoc(truthA, { periodS: 60, sigma, seed }).map((m) => ({ t: m.t, y: m.value }));
  const fit = leastSquares(meas.map((m) => [1, dE(modelA, m.t) / E_NOM()]), meas.map((m) => m.y));
  const [c0, c1] = fit.coef as [number, number];
  const tA = truthA.samples.at(-1)!.t;
  return { meas, c0, c1, socAtSplit: c0 + c1 * dE(modelA, tA) / E_NOM() };
}

// SOH is at most 1 by definition (and the engine rejects more); a noisy fit can exceed 1, so the calibrated run is clamped.
const clampSoh = (x: number) => Math.min(1, Math.max(0.3, x));

function useRuns(soh: number, soc0: number, change: boolean, sigma: number) {
  const [runs, setRuns] = useState<Runs | null>(null);
  useEffect(() => {
    let alive = true;
    setRuns(null);
    const T1 = TRAIN_ORBITS * REF_PERIOD, T2 = FORECAST_ORBITS * REF_PERIOD;
    (async () => {
      const [truthA, modelA] = await Promise.all([runSimulation(params(soh, soc0, T1, "A")), runSimulation(params(1, base().initial.soc, T1, "A"))]);
      const ident = identify(truthA, modelA, sigma);
      const plan = change ? "B" : "A";
      const [truthB, modelB, calibB] = await Promise.all([
        runSimulation(params(soh, truthA.samples.at(-1)!.soc, T2, plan)),
        runSimulation(params(1, modelA.samples.at(-1)!.soc, T2, plan)),
        runSimulation(params(clampSoh(1 / ident.c1), Math.min(0.99, Math.max(0.01, ident.socAtSplit)), T2, plan)),
      ]);
      if (alive) setRuns({ truthA, truthB, modelA, modelB, calibB, ident });
    })();
    return () => { alive = false; };
  }, [soh, soc0, change, sigma]);
  return runs;
}

/** A two-segment trajectory as one function of time (segment B starts where A ends). */
function joined(a: SimulationResult, b: SimulationResult) {
  const tA = a.samples.at(-1)!.t;
  return { soc: (t: number) => (t <= tA ? stateAt(a, t).soc : stateAt(b, t - tA).soc), end: tA + b.samples.at(-1)!.t, tA };
}

export function study(runs: Runs) {
  const truth = joined(runs.truthA, runs.truthB);
  const model = joined(runs.modelA, runs.modelB);
  const { meas, c0, c1 } = runs.ident;
  const w = (2 * Math.PI) / REF_PERIOD;
  // Data-driven: three orbital harmonics and a linear trend (eight coefficients), no physics.
  const dd = leastSquares(meas.map((m) => fourierFeatures(m.t, w, 3, REF_PERIOD)), meas.map((m) => m.y));
  // Hybrid: the uncalibrated physics plus a learned residual (offset and one orbital harmonic, three coefficients).
  const hf = (t: number) => [1, Math.cos(w * t), Math.sin(w * t)];
  const hy = leastSquares(meas.map((m) => hf(m.t)), meas.map((m) => m.y - model.soc(m.t)));
  const predict: Record<Approach, (t: number) => number> = {
    physics: (t) => model.soc(t),
    model: (t) => (t <= truth.tA ? c0 + c1 * dE(runs.modelA, t) / E_NOM() : stateAt(runs.calibB, t - truth.tA).soc),
    data: (t) => predictLinear(dd.coef, fourierFeatures(t, w, 3, REF_PERIOD)),
    hybrid: (t) => model.soc(t) + predictLinear(hy.coef, hf(t)),
  };
  const grid = Array.from({ length: 361 }, (_, i) => (i / 360) * truth.end);
  const fc = grid.filter((t) => t > truth.tA);
  const err = Object.fromEntries(APPROACHES.map((a) => [a, rms(fc.map((t) => predict[a](t) - truth.soc(t)))])) as Record<Approach, number>;
  const fitErr = Object.fromEntries(APPROACHES.map((a) => [a, rms(meas.map((m) => predict[a](m.t) - m.y))])) as Record<Approach, number>;
  const safe = (r: SimulationResult) => r.events.filter((e) => e.kind === "safe-entry").length;
  return { truth, model, meas, predict, grid, err, fitErr, identified: { soc0: c0, soh: 1 / c1 }, safeEntries: { truth: safe(runs.truthA) + safe(runs.truthB), calibrated: safe(runs.calibB), physics: safe(runs.modelA) + safe(runs.modelB) } };
}

/* ----------------------------------------------------------------- visuals */
function Spectrum({ focus, err, active }: { focus: Approach; err: Record<Approach, number> | null; active: StageId }) {
  const W = 640, H = 520, L = 100, R = 30, T = 120, B = 110;
  // Keep every circle (radius up to 54) and its labels inside the plot.
  const px = (d: number) => L + (0.12 + 0.76 * d) * (W - L - R), py = (p: number) => H - B - (0.1 + 0.78 * p) * (H - B - T);
  const maxErr = err ? Math.max(...APPROACHES.map((a) => err[a])) : 1;
  return (
    <svg className="l02-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Modelling approaches by physics knowledge and data used. ${A[focus].name}: ${A[focus].knows}.`}>
      <text x={W / 2} y={44} textAnchor="middle" className="l01-title">{active === "experiment" || active === "validate" ? "Forecast error, four orbits ahead" : "Knowledge versus data"}</text>
      <text x={W / 2} y={70} textAnchor="middle" className="l01-s">{A[focus].uses}</text>
      <line x1={L} x2={W - R} y1={H - B} y2={H - B} stroke="rgba(255,255,255,0.25)" />
      <line x1={L} x2={L} y1={T - 10} y2={H - B} stroke="rgba(255,255,255,0.25)" />
      <text x={(L + W - R) / 2} y={H - B + 40} textAnchor="middle" className="l01-s">data used →</text>
      <text x={L - 46} y={(T + H - B) / 2} textAnchor="middle" className="l01-s" transform={`rotate(-90 ${L - 46} ${(T + H - B) / 2})`}>physics knowledge →</text>
      {APPROACHES.map((a) => {
        const r = err ? 10 + 40 * (err[a] / (maxErr || 1)) : 16;
        const on = a === focus;
        return (
          <g key={a}>
            <circle cx={px(A[a].data)} cy={py(A[a].physics)} r={r} fill={A[a].color} fillOpacity={on ? 0.35 : 0.14} stroke={A[a].color} strokeWidth={on ? 2.5 : 1.2} />
            <text x={px(A[a].data)} y={py(A[a].physics) - r - 10} textAnchor="middle" className="l02-col" fill={on ? "#f5f6f8" : "#b9bfc9"}>{A[a].name.replace(" (calibrated)", "").replace(" (physics + residual)", "")}</text>
            {err && <text x={px(A[a].data)} y={py(A[a].physics) + r + 18} textAnchor="middle" className="l02-col" fill="#f5f6f8">{(err[a] * 100).toFixed(1)} pp</text>}
          </g>
        );
      })}
      <text x={W / 2} y={H - 30} textAnchor="middle" className="l01-s">{err ? "Circle size: forecast RMS error (percentage points of state of charge)." : "Positions are qualitative; the experiment measures each approach."}</text>
    </svg>
  );
}

/* ----------------------------------------------------------------- the study */
export default function L03ModellingApproaches({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [soh, setSoh] = useState(0.8);
  const [soc0, setSoc0] = useState(0.7);
  const [sigma, setSigma] = useState(0.01);
  const [change, setChange] = useState(false);
  const [focus, setFocus] = useState<Approach>("model");
  const [show, setShow] = useState<Record<Approach, boolean>>({ physics: true, model: true, data: true, hybrid: true });
  const [heroMode, setHeroMode] = useState<"data" | "both">("data");
  const runs = useRuns(soh, soc0, change, sigma);
  const S = useMemo(() => (runs ? study(runs) : null), [runs]);

  // Hero: the spacecraft on its orbit (training-window asset run), and a two-orbit history with a forecast.
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [heroT, setHeroT] = useState(0);
  useEffect(() => {
    if (reduced || !heroVisible || !runs) return;
    let raf = 0, last = performance.now();
    const end = runs.truthA.samples.at(-1)!.t;
    const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; setHeroT((x) => (x + dt * 180 > end ? 0 : x + dt * 180)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, heroVisible, runs]);

  const questions: Question[] = useMemo(() => [
    { id: "why", prompt: "The payload is switched off at the start of the forecast. Which approach cannot know that from its training data?", options: ["Physics-based", "Model-based", "Data-driven", "Hybrid"], answer: 2,
      explain: <>A data-driven fit only knows the patterns in its history. The others run the engine with the new operating plan, which is a command the twin knows about.</> },
    { id: "mb", prompt: "Why can the model-based approach identify the hidden battery health with ordinary least squares?", options: ["Because it uses a neural network", "Because SOC(t) = SOC₀ + ΔE(t)/(E_nom·SOH) is linear in SOC₀ and 1/SOH", "Because the measurements have no noise", "Because battery health is measured directly"], answer: 1,
      explain: <>With the energy change ΔE(t) from the engine, the measured state of charge is a straight-line function of the two unknowns (SOC₀ and 1/SOH), so a two-column least-squares problem identifies them.</> },
    { id: "fit", prompt: "The data-driven model fits its two training orbits best of all. What does that tell you about its forecast?", options: ["It will forecast best too", "Little: fitting the past well does not guarantee forecasting the future, especially if conditions change", "It is overfitted and useless", "It is physically validated"], answer: 1,
      explain: <>The training error measures interpolation. The forecast error, four orbits ahead and possibly under new operations, is a different question; compare the two columns in the experiment.</> },
    { id: "hybrid", prompt: "What does the hybrid approach learn from the data?", options: ["The whole battery behaviour", "Only what the physics leaves out: here an offset and a drift of the residual", "The orbital period", "Nothing"], answer: 1,
      explain: <>The physics model carries the structure (eclipses, loads, operations); the data correct the systematic error the physics leaves, which keeps the learned part small and its extrapolation tame.</> },
  ], []);

  const heroChart = S && (
    <LineChart title="Two orbits of measured history and a four-orbit forecast" xLabel="orbits" yLabel="SOC" xUnit="orbits" yDigits={3} height={180} hover={false} fluid
      bands={[{ from: 0, to: TRAIN_ORBITS }]}
      series={[
        { id: "m", label: "Measured (SYNTHETIC)", color: "#7cc8ff", markers: true, points: S.meas.filter((_, i) => i % 3 === 0).map((m) => ({ x: m.t / REF_PERIOD, y: m.y })) },
        { id: "d", label: "Data only", color: A.data.color, dash: A.data.dash, points: S.grid.filter((t) => t >= S.truth.tA).map((t) => ({ x: t / REF_PERIOD, y: S.predict.data(t) })) },
        ...(heroMode === "both" ? [{ id: "p", label: "Physics + data", color: A.model.color, dash: A.model.dash, points: S.grid.filter((t) => t >= S.truth.tA).map((t) => ({ x: t / REF_PERIOD, y: S.predict.model(t) })) }] : []),
      ]} />
  );

  return (
    <LessonShell
      info={info}
      duration="40–50 min"
      summary="Measurements tell you what happened; models tell you what will happen, including after you change something. A twin needs both, in proportions you can defend."
      objectives={[
        "Distinguish physics-based, model-based, data-driven and hybrid modelling, with what each needs and assumes.",
        "Identify hidden battery parameters from data by linear least squares on a physics structure.",
        "Forecast a spacecraft's state of charge with all four approaches and compare their errors honestly.",
        "Explain why data-driven forecasts fail when operations change, and how hybrids limit that.",
        "Choose an approach for a purpose and state the evidence it needs.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="orbit view" className="l01-hero-fs">
            {webgl && runs && heroVisible ? (
              <OrbitStage result={runs.truthA} t={heroT} earth={earth} framing="terminator" subjectOffset={0.08} reducedMotion={reduced} hideNote
                label="CT-REF-3U on its orbit while its battery is observed for two orbits." />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Battery /> Two orbits of data. What comes next?</p>
          <div className="ct-seg" role="radiogroup" aria-label="Forecast with">
            <button data-analytics-id="l03modelling-approaches-button-1" data-analytics-event="feature_use" type="button" role="radio" aria-checked={heroMode === "data"} onClick={() => setHeroMode("data")}>Data only</button>
            <button data-analytics-id="l03modelling-approaches-button-2" data-analytics-event="feature_use" type="button" role="radio" aria-checked={heroMode === "both"} onClick={() => setHeroMode("both")}>Physics + data</button>
          </div>
          <div className="l03-hero-chart">{heroChart ?? <p className="ct-small" role="status">Running the engine…</p>}</div>
          <p className="l01-def">Shaded: the observed history. Both forecasts agree with the past; only one of them knows why the battery behaves as it does.</p>
        </div>
      }
      visual={(active) => (
        <div className="l01-visual">
          <FullscreenFrame label="approach map" className="l01-fs">
            <div className="l01-visual-in l02-visual-in"><Spectrum focus={focus} err={active === "experiment" || active === "validate" || active === "research" ? S?.err ?? null : null} active={active} /></div>
            <div className="l01-scrub ct-glass strong l02-tools" role="radiogroup" aria-label="Approach">
              {APPROACHES.map((a) => <button data-analytics-id="l03modelling-approaches-button-3" data-analytics-event="feature_use" key={a} type="button" role="radio" aria-checked={focus === a} onClick={() => setFocus(a)}>{A[a].name.split(" ")[0]}</button>)}
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={["battery.energy.l1", "eps.balance-modes.l1", "solar.body-mounted.l1", "runtime.hybrid.l1"]}
      references={["NASEM2024", "NASA-STD-7009B", "Kritzinger2018"]}
      questions={questions}
    >
      <Stage id="wonder" title="If you can measure the battery, why model it at all?" lead="Telemetry tells you the state of charge every minute. Why would a twin need equations?">
        <p className="ct-body">Look at the panel above: two orbits of measured state of charge, and two forecasts of the next four. Both match the past. Tomorrow the operations team switches the payload off. Which forecast would you still believe?</p>
        <Note kind="insight" title="The question behind this study">A model is how a twin answers <em>what if</em>. Data alone can only answer <em>what was</em>, and <em>what next if nothing changes</em>.</Note>
      </Stage>

      <Stage id="observe" title="Four forecasts of the same spacecraft." lead="The stand-in asset is observed for two orbits; each approach forecasts the next four. Toggle them and compare with what really happened.">
        <div className="ct-row l03-toggles" role="group" aria-label="Approaches shown">
          {APPROACHES.map((a) => (
            <label key={a} className="ct-check"><input data-analytics-id="l03modelling-approaches-input-1" data-analytics-event="parameter_change" type="checkbox" checked={show[a]} onChange={(e) => setShow((x) => ({ ...x, [a]: e.target.checked }))} /> <svg width="18" height="6" aria-hidden="true"><line x1="1" x2="17" y1="3" y2="3" stroke={A[a].color} strokeWidth="2.4" strokeDasharray={A[a].dash} /></svg> {A[a].name}</label>
          ))}
        </div>
        <label className="ct-check"><input data-analytics-id="l03modelling-approaches-input-2" data-analytics-event="parameter_change" type="checkbox" checked={change} onChange={(e) => setChange(e.target.checked)} /> Operations change at the forecast start: payload off, reduced pointing power</label>
        {S ? (
          <LineChart title="State of charge: stand-in asset, measurements and four forecasts" xLabel="orbits" yLabel="state of charge" xUnit="orbits" yDigits={3} fluid table
            bands={[{ from: 0, to: TRAIN_ORBITS }]}
            series={[
              { id: "truth", label: "Stand-in asset (hidden)", color: "#f5f6f8", points: S.grid.map((t) => ({ x: t / REF_PERIOD, y: S.truth.soc(t) })) },
              { id: "meas", label: "Measurements (SYNTHETIC)", color: "#7cc8ff", markers: true, points: S.meas.filter((_, i) => i % 2 === 0).map((m) => ({ x: m.t / REF_PERIOD, y: m.y })) },
              ...APPROACHES.filter((a) => show[a]).map((a) => ({ id: a, label: A[a].name, color: A[a].color, dash: A[a].dash, points: S.grid.map((t) => ({ x: t / REF_PERIOD, y: S.predict[a](t) })) })),
            ]} />
        ) : <p className="ct-small" role="status">Running the asset and the model…</p>}
        <p className="ct-small">Shaded: the two orbits of measurements every approach may use. Everything after it is a forecast.</p>
      </Stage>

      <Stage id="understand" title="Four ways to combine knowledge and data." lead="They differ in what they assume, what they need, and what they can extrapolate to.">
        <Ideas items={APPROACHES.map((a) => ({
          key: a, title: A[a].name,
          body: <>
            <p><b>Uses:</b> {A[a].uses}. <b>Knows:</b> {A[a].knows}.</p>
            <p>{a === "physics" ? "Strong where its equations hold and its parameters are right. Here two parameters are wrong (battery health, initial charge), so it is biased from the first minute, and it never learns." :
              a === "model" ? "Keeps the physics structure and lets the data choose the parameters that are uncertain. It extrapolates as far as the structure holds, including to new operating plans." :
              a === "data" ? "Needs no equations and can capture effects nobody modelled. It cannot extrapolate beyond the conditions in its data, and it cannot answer what-if questions." :
              "Lets physics carry the structure and learns only the residual: what the physics leaves out. A small learned part extrapolates more safely than a large one."}</p>
          </>,
        }))} />
      </Stage>

      <Stage id="derive" title="From structure to identified parameters." lead="The model-based approach turns calibration into a linear least-squares problem.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "E(t) = E(0) + \\int_0^t \\dot E\\,d\\tau,\\qquad \\mathrm{SOC}(t) = \\frac{E(t)}{E_{\\mathrm{nom}}\\,\\mathrm{SOH}}", say: <>The battery as an energy reservoir (Study 16): state of charge is stored energy over the effective capacity E_nom·SOH.</> },
            { tex: "\\mathrm{SOC}(t) = \\mathrm{SOC}_0 + \\frac{1}{\\mathrm{SOH}}\\cdot\\frac{\\Delta E(t)}{E_{\\mathrm{nom}}}", say: <>While no battery limit is reached, the energy change ΔE(t) depends on generation and loads, not on the battery's health; the engine computes it.</> },
            { tex: "\\begin{bmatrix}1 & \\Delta E(t_1)/E_{\\mathrm{nom}}\\\\ \\vdots & \\vdots\\\\ 1 & \\Delta E(t_n)/E_{\\mathrm{nom}}\\end{bmatrix}\\begin{bmatrix}c_0\\\\ c_1\\end{bmatrix} \\approx \\begin{bmatrix}y_1\\\\ \\vdots\\\\ y_n\\end{bmatrix}", say: <>Linear in the unknowns c₀ = SOC₀ and c₁ = 1/SOH: ordinary least squares identifies them from the measurements y.</> },
            { tex: "\\hat y_{\\mathrm{data}}(t) = a_0 + \\sum_{h=1}^{3}\\big(a_h\\cos h\\omega t + b_h \\sin h\\omega t\\big) + d\\,\\frac{t}{T}", say: <>Data-driven: harmonics of the orbital frequency ω = 2π/T and a trend. No battery, no loads, no operations: only the shape of the past.</> },
            { tex: "\\hat y_{\\mathrm{hyb}}(t) = \\mathrm{SOC}_{\\mathrm{phys}}(t) + r_0 + r_1\\cos\\omega t + r_2 \\sin\\omega t", say: <>Hybrid: the uncalibrated physics plus a learned residual at the orbital frequency. Three numbers learned instead of eight, and none of them grows with time, so the correction cannot run away in the forecast.</> },
            { tex: "\\widehat{\\mathrm{SOH}} = 1/c_1,\\quad \\widehat{\\mathrm{SOC}}(t_s) = c_0 + c_1\\,\\Delta E(t_s)/E_{\\mathrm{nom}}\\ \\Rightarrow\\ \\text{fly the engine forward}", say: <>Model-based forecast: the identified parameters go back into the engine, which then predicts everything it knows about, including safe mode if the calibrated battery would reach its threshold.</> },
          ]} />
          {S && (
            <VarTable caption="Identified and hidden parameters" rows={[
              { sym: "\\mathrm{SOH}", meaning: "battery state of health", unit: "–", value: <>identified {S.identified.soh.toFixed(3)} · hidden {soh.toFixed(2)}</>, source: "least squares on 2 orbits of SYNTHETIC data" },
              { sym: "\\mathrm{SOC}_0", meaning: "initial state of charge", unit: "–", value: <>identified {S.identified.soc0.toFixed(3)} · hidden {soc0.toFixed(2)}</>, source: "least squares" },
              { sym: "E_{\\mathrm{nom}}", meaning: "nominal battery energy", unit: "Wh", value: base().battery.nominalEnergy, source: "spec/parameters (decision D5)" },
              { sym: "\\sigma", meaning: "sensor noise", unit: "–", value: sigma.toFixed(3), source: "stated sensor model" },
            ]} />
          )}
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">The physics says <b>how</b> charge rises and falls with sunlight and loads; the data say <b>how much</b>, for this particular battery. Combining them identifies what you could not measure directly: the battery's health.</p>
        </OnlyAt>
        <AtLevel min="research">
          <Note kind="limitation">The linear identification uses only the observed window, where the battery stayed inside its state-of-charge window. If the asset had reached a limit or changed mode while observed, ΔE would depend on the capacity and the problem would be nonlinear: an iterative method (Gauss–Newton) or a filter that estimates the parameter (Study 29) is then needed. The forecast avoids the issue by re-running the engine with the identified parameters.</Note>
        </AtLevel>
      </Stage>

      <Stage id="implement" title="Three fits, one solver." lead="Every learned part in this study is a call to the same least-squares routine with different features.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.lstsq.ts} extra={[{ label: "Synthetic sensor", lang: "TypeScript", excerpt: excerpts.synthetic.ts }]} />
          <pre className="l03-snippet"><code>{`// model-based: columns [1, ΔE(t)/E_nom]           → SOC₀, 1/SOH
leastSquares(meas.map(m => [1, dE(m.t) / E_nom]), y)
// data-driven: Fourier(3 harmonics) + trend          → 8 coefficients
leastSquares(meas.map(m => fourierFeatures(m.t, 2π/T, 3, T)), y)
// hybrid: residual of the physics, offset + harmonic → 3 coefficients
leastSquares(meas.map(m => [1, cos(ωt), sin(ωt)]), y - SOC_phys)
// model-based forecast: the engine flown on with SOH = 1/c1 from the identified state`}</code></pre>
          <p className="ct-small">The calls above are the study's own code (packages/experience/src/lessons/L03ModellingApproaches.tsx, function <span className="ct-mono">study</span>), tested in <span className="ct-mono">learn.test.ts</span>.</p>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body">All three learned parts use one routine that finds the numbers making a formula match the measurements as closely as possible. What changes is the formula: physics-shaped, free-form, or a small correction.</p>
        </OnlyAt>
      </Stage>

      <Stage id="experiment" title="Make the problem harder." lead="Change how wrong the design parameters are, how noisy the sensor is, and whether operations change.">
        <div className="l01-controls">
          <Slider label="Hidden battery health" value={soh} min={0.6} max={1} step={0.05} onChange={setSoh} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Hidden initial charge" value={soc0} min={0.5} max={0.9} step={0.05} onChange={setSoc0} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Sensor noise σ" value={sigma} min={0.002} max={0.04} step={0.002} onChange={setSigma} format={(v) => v.toFixed(3)} />
          <label className="ct-check"><input data-analytics-id="l03modelling-approaches-input-3" data-analytics-event="parameter_change" type="checkbox" checked={change} onChange={(e) => setChange(e.target.checked)} /> Payload off at the forecast start</label>
        </div>
        {S ? (
          <div className="ct-table-wrap">
            <table className="ct-table" aria-label="Error of each approach on the training data and on the four-orbit forecast">
              <thead><tr><th scope="col">Approach</th><th scope="col">Fit to the past</th><th scope="col">Forecast, 4 orbits</th><th scope="col">Learned numbers</th></tr></thead>
              <tbody>
                {APPROACHES.map((a) => (
                  <tr key={a}><td><svg width="18" height="6" aria-hidden="true"><line x1="1" x2="17" y1="3" y2="3" stroke={A[a].color} strokeWidth="2.4" strokeDasharray={A[a].dash} /></svg> {A[a].name}</td>
                    <td className="num">{(S.fitErr[a] * 100).toFixed(2)} pp</td><td className="num" data-metric={`l03-${a}`} data-value={String(S.err[a])}><b>{(S.err[a] * 100).toFixed(2)} pp</b></td><td className="num">{a === "physics" ? 0 : a === "model" ? 2 : a === "data" ? 8 : 3}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="ct-small" role="status">Running…</p>}
        <p className="ct-small">Errors are root-mean-square, in percentage points of state of charge, against the hidden asset (not against the noisy measurements). Try the operations change: the data-driven forecast keeps repeating the old pattern.</p>
        <div className="ct-grid-2">
          <Launch href="/research/model-simulator-emulator-twin" title="Study 02: extrapolation" kind="lesson">The same study about data, seen through β.</Launch>
          <Launch href={links.experiment} title="Eclipse-survival experiment">The physics-based model over 14 days and four plans.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="What the comparison proves, and what it does not." lead="Check the identification, then the claim.">
        {S && (
          <div className="l14-checks">
            {[
              (() => { const n = runs!.truthA.events.filter((e) => e.kind === "safe-entry").length + (runs!.truthA.metrics.curtailedWh + runs!.truthA.metrics.unmetWh > 0 ? 1 : 0); return { name: n ? "Identification assumption violated: the asset changed mode while observed" : "Identification assumption holds: no battery limit or mode change while observed", chip: n ? "Warning" : "Pass", detail: n ? "Safe mode or a battery limit in the first two orbits makes ΔE depend on the capacity; the linear fit is then biased. Lower the battery health less, or start fuller." : `minimum observed state of charge ${(runs!.truthA.metrics.minSoc * 100).toFixed(1)} %` }; })(),
              { name: "Model-based identification recovers the hidden battery health", chip: Math.abs(S.identified.soh - soh) < 0.03 ? "Pass" : "Check", detail: `identified ${S.identified.soh.toFixed(3)}, hidden ${soh.toFixed(2)} (|Δ| ${Math.abs(S.identified.soh - soh).toFixed(3)})` },
              { name: "Calibrated physics forecasts better than uncalibrated physics", chip: S.err.model <= S.err.physics ? "Pass" : "Check", detail: `${(S.err.model * 100).toFixed(2)} vs ${(S.err.physics * 100).toFixed(2)} pp` },
              { name: change ? "After the operations change, the data-driven forecast degrades" : "Data-driven forecast without an operations change", chip: "Measured", detail: `data-driven ${(S.err.data * 100).toFixed(2)} pp, model-based ${(S.err.model * 100).toFixed(2)} pp` },
              { name: "Safe-mode entries in the forecast window", chip: "Measured", detail: `asset ${S.safeEntries.truth}, calibrated model ${S.safeEntries.calibrated}, uncalibrated physics ${S.safeEntries.physics}: an approach that misses a mode change misses everything after it` },
            ].map((c) => (
              <div key={c.name} className={`ctk-check l14-check ${c.chip === "Pass" ? "pass" : ""}`}>
                <span className={`ct-chip ${c.chip === "Pass" ? "nominal" : c.chip === "Check" || c.chip === "Warning" ? "warning" : "data"}`}><i />{c.chip}</span>
                <span><b>{c.name}</b><small>{c.detail}</small></span><span />
              </div>
            ))}
          </div>
        )}
        <Note kind="honest">The stand-in asset is the engine with hidden parameters, and its measurements are SYNTHETIC, so the physics-based approaches have an unfair advantage: their structure is exactly right. With a real battery the structure is also approximate, and the hybrid's learned residual earns its place. Studies 30 and 33 return to this with model-form error.</Note>
      </Stage>

      <Stage id="research" title="Where the approaches meet." lead="Open questions for the rest of the Research Framework.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Model-form error</h3><p>Give the asset a behaviour the engine does not have (a voltage-dependent load, a cell temperature effect) and repeat the comparison. Which approach degrades least?</p><span className="ct-chip data">Studies 17, 24, 30</span></li>
          <li><h3 className="ct-h3">How much data is enough?</h3><p>Shorten the training window to one orbit, then half an orbit. When does identification become unreliable, and how would you show it with confidence intervals?</p><span className="ct-chip data">Study 29</span></li>
          <li><h3 className="ct-h3">Physics-constrained learning</h3><p>Constrain the data-driven model so its predictions conserve energy. Does it extrapolate better after an operations change?</p><span className="ct-chip data">Study 33</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}

/** The same runs computed synchronously (tests and reports). */
export function runsSync(soh: number, soc0: number, change: boolean, sigma = 0.01): Runs {
  const T1 = TRAIN_ORBITS * REF_PERIOD, T2 = FORECAST_ORBITS * REF_PERIOD, plan = change ? "B" : "A";
  const truthA = simulate(params(soh, soc0, T1, "A")), modelA = simulate(params(1, base().initial.soc, T1, "A"));
  const ident = identify(truthA, modelA, sigma);
  return {
    truthA, modelA, ident,
    truthB: simulate(params(soh, truthA.samples.at(-1)!.soc, T2, plan)),
    modelB: simulate(params(1, modelA.samples.at(-1)!.soc, T2, plan)),
    calibB: simulate(params(clampSoh(1 / ident.c1), Math.min(0.99, Math.max(0.01, ident.socAtSplit)), T2, plan)),
  };
}

export const _l03 = { params, joined, APPROACHES, base };
