"use client";
// Study 01 · Digital Twin Science · "What is a Digital Twin?"
//
// The study demonstrates the distinction between a digital model, a digital shadow and a digital
// twin (Kritzinger et al. 2018; NASEM 2024) with the engine, honestly labelled:
//  · the "stand-in asset" is an engine run whose battery health and initial charge the model does
//    not know (CubeTwin has no physical spacecraft; nothing here is measured);
//  · its measurements are SYNTHETIC: engine output through a stated Gaussian sensor model (syntheticSoc);
//  · the digital model is an open-loop engine prediction with the assumed parameters;
//  · the digital shadow assimilates the measurements with the engine's scalar Kalman filter (kalmanSoc);
//  · the digital twin adds the decision path back to the asset, shown as an illustration.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyOverrides, kalmanSoc, orbitalPeriod, sampleIndexAt, scenarioParameters, semiMajorAxis, stateAt, syntheticSoc,
  type MissionParameters, type SimulationResult,
} from "@cubetwin/core";
import { SpacecraftStage, type EarthTextures } from "@cubetwin/three";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart, Tex } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import type { StageId } from "../learn/progress";

/* ----------------------------------------------------------------- the twin experiment (engine only) */
type Link = "model" | "shadow" | "twin";
const LINK_LABEL: Record<Link, string> = { model: "Digital model", shadow: "Digital shadow", twin: "Digital twin" };
const LINK_DEF: Record<Link, string> = {
  model: "A digital representation with no automatic data exchange with the physical object.",
  shadow: "Data flows automatically from the physical object to the digital one, but not back.",
  twin: "Data flows automatically in both directions: the digital object can act on the physical one.",
};

const ORBITS = 3;
const base = () => scenarioParameters("nadir-science");
const T_ORBIT = orbitalPeriod(semiMajorAxis(base().orbit.altitude));

/** The stand-in asset: what the spacecraft "really" is (unknown to the model). */
function assetParams(soh: number, soc0: number): MissionParameters {
  return applyOverrides(base(), { initial: { soh, soc: soc0 }, simulation: { duration: ORBITS * T_ORBIT } });
}
/** The digital model: the reference mission's assumed parameters. */
function modelParams(): MissionParameters {
  const b = base();
  return applyOverrides(b, { initial: { soh: 1, soc: b.initial.soc }, simulation: { duration: ORBITS * T_ORBIT } });
}

interface Study { asset: SimulationResult; model: SimulationResult; meas: { t: number; value: number; sigma: number }[]; kf: ReturnType<typeof kalmanSoc> }

function useStudy(soh: number, soc0: number, sigma: number, period: number, gap: boolean, q: number) {
  const [runs, setRuns] = useState<{ asset: SimulationResult; model: SimulationResult } | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([runSimulation(assetParams(soh, soc0)), runSimulation(modelParams())]).then(([asset, model]) => { if (alive) setRuns({ asset, model }); });
    return () => { alive = false; };
  }, [soh, soc0]);
  return useMemo<Study | null>(() => {
    if (!runs) return null;
    // A data-link outage in the middle orbit (when enabled): no measurements arrive.
    const meas = syntheticSoc(runs.asset, { periodS: period, sigma, seed: 2026 })
      .filter((p) => !gap || p.t < T_ORBIT * 1.1 || p.t > T_ORBIT * 1.9)
      .map((p) => ({ t: p.t, value: p.value, sigma: p.sigma }));
    const kf = kalmanSoc(runs.model, meas, { x0: runs.model.params.initial.soc, p0: 0.15 ** 2, q, r: sigma });
    return { ...runs, meas, kf };
  }, [runs, sigma, period, gap, q]);
}

/* ----------------------------------------------------------------- visuals */

/** The twin loop: asset ↔ data link ↔ digital object ↔ decisions, with live values. */
function TwinLoop({ link, study, t, active }: { link: Link; study: Study | null; t: number; active: StageId }) {
  const truth = study ? stateAt(study.asset, t).soc : NaN;
  const pred = study ? stateAt(study.model, t).soc : NaN;
  const k = study ? study.kf.reduce((b, p) => (p.t <= t ? p : b), study.kf[0]!) : null;
  const meas = study ? study.meas.reduce((b, p) => (p.t <= t ? p : b), study.meas[0]!) : null;
  const flowIn = link !== "model", flowOut = link === "twin";
  const reduced = useReducedMotion();
  return (
    <svg className="l01-loop" viewBox="0 0 640 520" role="img"
      aria-label={`${LINK_LABEL[link]}: stand-in asset state of charge ${(truth * 100).toFixed(1)} percent; digital ${link === "model" ? "prediction" : "estimate"} ${((link === "model" ? pred : k?.estimate ?? pred) * 100).toFixed(1)} percent.`}>
      <defs>
        <linearGradient id="l01-g" x1="0" x2="1"><stop offset="0" stopColor="#7cc8ff" stopOpacity="0" /><stop offset="0.5" stopColor="#7cc8ff" /><stop offset="1" stopColor="#7cc8ff" stopOpacity="0" /></linearGradient>
        <marker id="l01-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" fill="#7cc8ff" /></marker>
        <marker id="l01-aw" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10z" fill="#f5f6f8" /></marker>
      </defs>
      {/* physical side */}
      <g className={active === "understand" ? "l01-focus" : ""}>
        <rect x="24" y="150" width="210" height="220" rx="26" className="l01-box" />
        <text x="44" y="186" className="l01-k">PHYSICAL SIDE</text>
        <text x="44" y="214" className="l01-t">Stand-in asset</text>
        <text x="44" y="236" className="l01-s">engine run, parameters hidden</text>
        <text x="44" y="292" className="l01-v">{Number.isFinite(truth) ? (truth * 100).toFixed(1) : "—"}<tspan className="l01-u"> % SOC</tspan></text>
        <text x="44" y="320" className="l01-s">sensor σ {study ? (study.meas[0]?.sigma ?? 0).toFixed(3) : "—"}</text>
        <text x="44" y="346" className="l01-s">last reading {meas ? (meas.value * 100).toFixed(1) : "—"} %</text>
      </g>
      {/* digital side */}
      <g>
        <rect x="406" y="150" width="210" height="220" rx="26" className="l01-box" />
        <text x="426" y="186" className="l01-k">DIGITAL SIDE</text>
        <text x="426" y="214" className="l01-t">{LINK_LABEL[link]}</text>
        <text x="426" y="236" className="l01-s">{link === "model" ? "open-loop prediction" : "prediction + data (Kalman)"}</text>
        <text x="426" y="292" className="l01-v">{study ? ((link === "model" ? pred : k?.estimate ?? pred) * 100).toFixed(1) : "—"}<tspan className="l01-u"> % SOC</tspan></text>
        <text x="426" y="320" className="l01-s">{link === "model" ? "uncertainty: not tracked" : `±${(((k?.sigma ?? 0) * 2) * 100).toFixed(2)} % (2σ)`}</text>
        <text x="426" y="346" className="l01-s">error vs asset {study ? (((link === "model" ? pred : k?.estimate ?? pred) - truth) * 100).toFixed(2) : "—"} pp</text>
      </g>
      {/* data link: physical → digital */}
      <path d="M244 220 C 320 170, 330 170, 396 220" fill="none" stroke={flowIn ? "#7cc8ff" : "#3a404b"} strokeWidth="2" strokeDasharray={flowIn ? "0" : "4 6"} markerEnd={flowIn ? "url(#l01-ar)" : undefined} />
      <text x="320" y="158" textAnchor="middle" className="l01-s">{flowIn ? "telemetry (automatic)" : "no automatic data"}</text>
      {flowIn && !reduced && <circle r="5" fill="#7cc8ff"><animateMotion dur="1.6s" repeatCount="indefinite" path="M244 220 C 320 170, 330 170, 396 220" /></circle>}
      {/* decision link: digital → physical */}
      <path d="M396 310 C 330 360, 310 360, 244 310" fill="none" stroke={flowOut ? "#f5f6f8" : "#3a404b"} strokeWidth="2" strokeDasharray={flowOut ? "0" : "4 6"} markerEnd={flowOut ? "url(#l01-aw)" : undefined} />
      <text x="320" y="392" textAnchor="middle" className="l01-s">{flowOut ? "decisions and commands (automatic)" : "no automatic action"}</text>
      {flowOut && !reduced && <circle r="5" fill="#f5f6f8"><animateMotion dur="1.6s" repeatCount="indefinite" path="M396 310 C 330 360, 310 360, 244 310" /></circle>}
      <text x="320" y="64" textAnchor="middle" className="l01-title">{LINK_LABEL[link]}</text>
      <text x="320" y="92" textAnchor="middle" className="l01-s">{LINK_DEF[link]}</text>
      <text x="320" y="470" textAnchor="middle" className="l01-s">After Kritzinger et al. (2018). Simulated and SYNTHETIC values only; no physical spacecraft is connected.</text>
    </svg>
  );
}

/* ----------------------------------------------------------------- the study */
export default function L01WhatIsADigitalTwin({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [heroLink, setHeroLink] = useState<Link>("model");
  const [link, setLink] = useState<Link>("shadow");
  const [soh, setSoh] = useState(0.8);
  const [soc0, setSoc0] = useState(0.7);
  const [sigma, setSigma] = useState(0.02);
  const [period, setPeriod] = useState(120);
  const [gap, setGap] = useState(false);
  // Process noise per second. 1e-7 keeps the filter consistent (≈ 95 % inside ±2σ) at the default
  // mismatch; a worse model needs more (measured sweep in documentation/PREMIUM-LESSON-REPORT.md, L01).
  const [qExp, setQExp] = useState(-7);
  const [t, setT] = useState(T_ORBIT * 1.5);
  const [guess, setGuess] = useState<number | null>(null);
  const study = useStudy(soh, soc0, sigma, period, gap, 10 ** qExp);

  // The opening scene: CT-REF-3U on its orbit (nominal, one orbit), drawn as geometry only (model) or as the full spacecraft.
  const [heroRun, setHeroRun] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: T_ORBIT } })).then((r) => { if (a) setHeroRun(r); }); return () => { a = false; }; }, []);
  const [heroT, setHeroT] = useState(1200);
  const heroBox = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroBox, "0px");
  useEffect(() => {
    if (reduced || !heroVisible) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; setHeroT((x) => (x + dt * 20 > 2800 ? 1200 : x + dt * 20)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, heroVisible]);

  const end = study?.asset.params.simulation.duration ?? ORBITS * T_ORBIT;
  const stats = useMemo(() => {
    if (!study) return null;
    const err = (f: (t: number) => number) => {
      let se = 0, n = 0, max = 0;
      for (const p of study.kf) { const e = f(p.t) - stateAt(study.asset, p.t).soc; se += e * e; n++; max = Math.max(max, Math.abs(e)); }
      return { rms: Math.sqrt(se / Math.max(1, n)), max };
    };
    const model = err((tt) => stateAt(study.model, tt).soc);
    const shadow = err((tt) => study.kf.reduce((b, p) => (p.t <= tt ? p : b), study.kf[0]!).estimate);
    const inside = study.kf.filter((p) => Math.abs(p.estimate - stateAt(study.asset, p.t).soc) <= 2 * p.sigma).length / Math.max(1, study.kf.length);
    return { model, shadow, inside };
  }, [study]);

  const questions: Question[] = useMemo(() => [
    { id: "model", prompt: "A detailed 3D CAD model of a CubeSat, with every part and its mass, but with no data from the real spacecraft. What is it?",
      options: ["A digital twin, because it is detailed", "A digital model", "A digital shadow", "A simulator"], answer: 1,
      explain: <>Detail does not make a twin. Without any automatic data exchange with the physical object it is a digital model, however faithful (Kritzinger et al. 2018).</> },
    { id: "shadow", prompt: "Telemetry from an identified spacecraft updates a model automatically, but nothing flows back. What is it?",
      options: ["A digital model", "A digital shadow", "A digital twin", "An emulator"], answer: 1,
      explain: <>One-way automatic data from the physical to the digital object defines a digital shadow. A twin also acts back on the physical object.</> },
    { id: "kf", prompt: "In the experiment, why does the digital shadow track the asset while the open-loop model drifts?",
      options: ["The shadow uses a more detailed physics model", "The shadow corrects its prediction with measurements, weighted by their uncertainty", "The model has a bug", "The shadow knows the true battery health"], answer: 1,
      explain: <>Both use the same engine prediction with the same wrong battery health. The shadow's Kalman update pulls the estimate toward each measurement by the gain K = P / (P + σ²), so the unknown parameters are compensated by data.</> },
    { id: "maturity", prompt: "CubeTwin calls itself an integrated simulation at maturity M2. What is missing for an operational, asset-specific digital twin?",
      options: ["A better 3D model", "More equations", "Data from an identified physical asset, synchronisation and validation for a stated purpose", "A faster computer"], answer: 2,
      explain: <>A twin is tied to one identified physical asset, exchanges data with it, and is validated for a purpose (NASEM 2024). CubeTwin's spacecraft is fictional and its data are simulated, so it claims M2 only.</> },
  ], []);

  return (
    <LessonShell
      info={info}
      duration="35–45 min"
      summary="A model becomes a twin not by being detailed, but by being connected: to one identified physical object, automatically, in both directions, and validated for a purpose."
      objectives={[
        "Define a digital twin precisely, and distinguish it from a digital model and a digital shadow.",
        "Name the parts of a twin: physical entity, virtual model, data connection, synchronisation and feedback.",
        "Explain how data correct a model's prediction, with the state-space form and a Kalman update.",
        "Run a model-versus-shadow experiment and measure how much the data help.",
        "State honestly what CubeTwin is (M2, integrated simulation) and what an operational twin would need.",
      ]}
      hero={
        <div ref={heroBox} className="l01-hero">
          <FullscreenFrame label="spacecraft" className="l01-hero-fs">
            {webgl && heroRun && heroVisible ? (
              <SpacecraftStage result={heroRun} t={heroT} earth={earth} quality="high" interactive={false} reducedMotion={reduced} heroDistance={0.95} subjectOffset={0.1}
                uniformColor={heroLink === "model" ? "#8d95a3" : null} showPowerFlow={heroLink !== "model"} showSunVector={heroLink !== "model"}
                label={`CT-REF-3U shown as a ${LINK_LABEL[heroLink].toLowerCase()}.`} />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Signal /> Same spacecraft, three relationships</p>
          <div className="ct-seg" role="radiogroup" aria-label="Relationship">
            {(["model", "shadow", "twin"] as Link[]).map((l) => <button data-analytics-id="l01what-is-adigital-twin-button-1" data-analytics-event="feature_use" key={l} type="button" role="radio" aria-checked={heroLink === l} onClick={() => setHeroLink(l)}>{LINK_LABEL[l].replace("Digital ", "")}</button>)}
          </div>
          <svg viewBox="0 0 320 96" className="l01-mini" role="img" aria-label={LINK_DEF[heroLink]}>
            <rect x="6" y="22" width="92" height="52" rx="14" className="l01-box" /><text x="52" y="53" textAnchor="middle" className="l01-s">Physical</text>
            <rect x="222" y="22" width="92" height="52" rx="14" className="l01-box" /><text x="268" y="53" textAnchor="middle" className="l01-s">Digital</text>
            <path d="M104 38 H216" stroke={heroLink !== "model" ? "#7cc8ff" : "#3a404b"} strokeWidth="2" strokeDasharray={heroLink !== "model" ? "0" : "4 5"} />
            <path d="M216 60 H104" stroke={heroLink === "twin" ? "#f5f6f8" : "#3a404b"} strokeWidth="2" strokeDasharray={heroLink === "twin" ? "0" : "4 5"} />
            {heroLink !== "model" && !reduced && <circle r="4" fill="#7cc8ff"><animateMotion dur="1.4s" repeatCount="indefinite" path="M104 38 H216" /></circle>}
            {heroLink === "twin" && !reduced && <circle r="4" fill="#f5f6f8"><animateMotion dur="1.4s" repeatCount="indefinite" path="M216 60 H104" /></circle>}
          </svg>
          <p className="l01-def"><b>{LINK_LABEL[heroLink]}.</b> {LINK_DEF[heroLink]}</p>
        </div>
      }
      visual={(active) => (
        <div className="l01-visual">
          <FullscreenFrame label="twin loop" className="l01-fs">
            <div className="l01-visual-in"><TwinLoop link={link} study={study} t={t} active={active} /></div>
            <div className="l01-scrub ct-glass strong">
              <Slider label="Mission time" value={Math.round(t)} min={0} max={Math.round(end)} step={30} onChange={setT} format={(v) => `T+${(v / 60).toFixed(0)} min`} />
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={["battery.energy.l1", "eps.balance-modes.l1", "runtime.hybrid.l1"]}
      references={["Kritzinger2018", "NASEM2024", "NASA-STD-7009B"]}
      questions={questions}
    >
      <Stage id="wonder" title="Is a perfect 3D model of a spacecraft its twin?" lead="Engineers use the words model, simulation, shadow and twin loosely. A reviewer will not.">
        <p className="ct-body">Imagine the most detailed digital copy of CT-REF-3U you could build: every bolt, every board, every equation. It runs on your laptop while the spacecraft flies 500 km overhead. Is that a digital twin?</p>
        <div className="l14-predict" role="radiogroup" aria-label="Your answer">
          {["Yes: it is complete", "Not yet: it is not connected to the spacecraft", "Only if it uses AI", "Only if it runs in real time"].map((o, i) => (
            <button data-analytics-id="l01what-is-adigital-twin-button-2" data-analytics-event="feature_use" key={o} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : ""} onClick={() => setGuess(i)}>{o}</button>
          ))}
        </div>
        {guess !== null && (
          <div className="l14-reveal ct-fade-in" role="status">
            <p className="ct-body">{guess === 1 ? "Exactly." : "Not quite."} Fidelity and speed matter, but they do not define a twin. What defines it is the <b>connection</b>: automatic data from one identified physical object, and, for a true twin, decisions that flow back to it. The rest of this study makes that distinction measurable.</p>
          </div>
        )}
      </Stage>

      <Stage id="observe" title="Switch the data link and watch the digital side." lead="Same spacecraft, same model. Change only the relationship between them.">
        <div className="ct-seg wrap" role="radiogroup" aria-label="Relationship">
          {(["model", "shadow", "twin"] as Link[]).map((l) => <button data-analytics-id="l01what-is-adigital-twin-button-3" data-analytics-event="feature_use" key={l} type="button" role="radio" aria-checked={link === l} onClick={() => setLink(l)}>{LINK_LABEL[l]}</button>)}
        </div>
        <p className="ct-body">The stand-in asset's battery is older than the model believes ({(soh * 100).toFixed(0)} % health) and started at {(soc0 * 100).toFixed(0)} % charge. The diagram shows both sides at the time you choose; the chart shows three orbits.</p>
        {study && stats ? (
          <>
            <LineChart title="State of charge: stand-in asset, digital model and digital shadow" xLabel="minutes" yLabel="state of charge" yUnit="" xUnit="min" yDigits={3} fluid table cursor={t / 60}
              series={[
                { id: "asset", label: "Stand-in asset (engine, hidden parameters)", color: "#f5f6f8", points: study.asset.samples.map((s) => ({ x: s.t / 60, y: s.soc })) },
                { id: "model", label: "Digital model (open loop)", color: "#d28e05", dash: "6 4", points: study.model.samples.map((s) => ({ x: s.t / 60, y: s.soc })) },
                ...(link !== "model" ? [
                  { id: "meas", label: "Measurements (SYNTHETIC)", color: "#7cc8ff", markers: true, points: study.meas.map((m) => ({ x: m.t / 60, y: m.value })) },
                  { id: "kf", label: "Digital shadow estimate", color: "#45e0a8", band: study.kf.map((p) => ({ x: p.t / 60, lo: p.estimate - 2 * p.sigma, hi: p.estimate + 2 * p.sigma })), points: study.kf.map((p) => ({ x: p.t / 60, y: p.estimate })) },
                ] : []),
              ]} />
            <div className="l14-readouts">
              <Readout label="Model error, RMS" value={stats.model.rms * 100} unit="pp" tone="fault" note="percentage points" />
              <Readout label={link === "model" ? "Shadow error (link off)" : "Shadow error, RMS"} value={link === "model" ? NaN : stats.shadow.rms * 100} unit="pp" tone="nominal" note="percentage points" />
            </div>
            {link === "twin" && <Note kind="honest" title="The feedback path is an illustration">A twin would now act: for example, defer the payload when the estimated charge would fall below the reserve in the next eclipse. CubeTwin is not connected to any spacecraft, so no command is ever sent; the decision logic itself is taught in Studies 26 and 32.</Note>}
          </>
        ) : <p className="ct-small" role="status">Running the stand-in asset and the model…</p>}
      </Stage>

      <Stage id="understand" title="Five parts, one loop." lead="A digital twin is not a single program. It is a relationship with parts you can name and test.">
        <Ideas items={[
          { key: "phys", title: "Physical entity", body: <p>One <b>identified</b> object: a serial-numbered spacecraft, not a design. Its twin is about that unit, with its own wear, its own battery, its own history.</p> },
          { key: "model", title: "Virtual model", body: <p>Models of its behaviour: physics (orbit, power, heat), data-driven parts, or both. Each has a stated purpose and validity range. CubeTwin's models are listed with their credibility cards at the end of this study.</p> },
          { key: "data", title: "Data connection", body: <p>Telemetry from the asset reaches the model automatically, with timestamps and provenance. Without it, the model can only predict; it cannot know what really happened.</p> },
          { key: "sync", title: "Synchronisation", body: <p>The model's state is pulled toward the measured state (state estimation), and its parameters toward the real ones (calibration). Here: a Kalman filter corrects the state of charge.</p> },
          { key: "fb", title: "Feedback", body: <p>Decisions flow back: commands, schedules, maintenance. Only with this path is it a twin rather than a shadow, and only after validation should anyone act on it.</p> },
          { key: "life", title: "Fidelity and life cycle", body: <p>A twin is as faithful as its purpose requires, and it changes with the life cycle: a design-phase model, an integration test twin, an operations twin. CubeTwin today is a design-phase integrated simulation (internal maturity M2).</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Prediction, measurement, correction." lead="The connection has a mathematical form. Every twin, however complex, does these three things.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "x_{k+1} = f(x_k, u_k, p) + w_k", say: <>The model predicts the next state x from the current state, the inputs u and the parameters p. w is process noise: everything the model leaves out.</> },
            { tex: "y_k = h(x_k) + v_k", say: <>A sensor observes a function of the state, with measurement noise v. Here y is a state-of-charge reading and h(x) = x.</> },
            { tex: "\\mathrm{SOC}^-_k = \\mathrm{SOC}_{k-1} + \\frac{E(t_k) - E(t_{k-1})}{E_{\\mathrm{eff}}},\\quad P^-_k = P_{k-1} + q\\,\\Delta t", say: <>Predict: the engine's energy change moves the estimate; its uncertainty P grows with the process noise q.</> },
            { tex: "K_k = \\frac{P^-_k}{P^-_k + \\sigma^2},\\quad \\mathrm{SOC}_k = \\mathrm{SOC}^-_k + K_k\\,(y_k - \\mathrm{SOC}^-_k),\\quad P_k = (1-K_k)P^-_k", say: <>Correct: the gain K weighs the model against the measurement. A noisy sensor (large σ) moves the estimate little; an uncertain model (large P) moves it a lot.</> },
            { tex: "e_k = y_k - h(\\hat x^-_k)", say: <>The innovation e is the twin's most important signal: when the model and the asset disagree persistently, the model, or the asset, has changed.</> },
          ]} />
          <VarTable caption="Symbols in the state-of-charge estimator" rows={[
            { sym: "\\mathrm{SOC}", meaning: "state of charge, fraction of effective capacity", unit: "–", value: "0–1", source: "battery.energy.l1" },
            { sym: "E_{\\mathrm{eff}}", meaning: "effective capacity assumed by the model", unit: "Wh", value: modelParams().battery.nominalEnergy, source: "spec/parameters (model assumes SOH = 1)" },
            { sym: "\\sigma", meaning: "sensor noise, standard deviation", unit: "–", value: sigma.toFixed(3), source: "stated sensor model (SYNTHETIC)" },
            { sym: "q", meaning: "process noise per second", unit: "1/s", value: `10^${qExp}`, source: "tuning choice, stated (Research level: slider)" },
            { sym: "P", meaning: "estimate variance", unit: "–", value: "computed", source: "kalmanSoc()" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">In one sentence: <b>the model guesses, the sensor reports, and the twin blends the two</b>, trusting whichever is more certain. Switch to Engineering to see the equations.</p>
        </OnlyAt>
        <AtLevel min="research">
          <Note kind="limitation">This is a scalar filter on one state with a known energy input. A real battery twin estimates state of charge from voltage and current through a nonlinear equivalent-circuit model (Study 17), with an extended or unscented filter, and identifies capacity and resistance as they age (Study 18). The tuning values q and σ here are stated choices, not identified from data.</Note>
        </AtLevel>
      </Stage>

      <Stage id="implement" title="The estimator in the engine." lead="Two short functions make the shadow: a stated sensor model that produces synthetic readings, and the Kalman update.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.kalman.ts} extra={[{ label: "Synthetic sensor", lang: "TypeScript", excerpt: excerpts.synthetic.ts }]} />
          <p className="ct-small">The estimator and the sensor model exist in TypeScript only; the Python reference implementation does not include them yet. Readings are generated with the engine's seeded xoshiro128** stream, so every run of this study shows the same noise (seed 2026).</p>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body">The engine contains a short function that blends prediction and measurement, and another that adds a stated amount of noise to simulated values to imitate a sensor. Both are labelled SYNTHETIC wherever their output appears.</p>
        </OnlyAt>
      </Stage>

      <Stage id="experiment" title="How much does the connection buy you?" lead="Make the model more wrong, the sensor noisier or the link intermittent, and measure the error of each side.">
        <div className="l01-controls">
          <Slider label="Asset battery health (hidden)" value={soh} min={0.6} max={1} step={0.05} onChange={setSoh} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Asset initial charge (hidden)" value={soc0} min={0.5} max={1} step={0.05} onChange={setSoc0} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Sensor noise σ" value={sigma} min={0.005} max={0.06} step={0.005} onChange={setSigma} format={(v) => v.toFixed(3)} />
          <Slider label="Sample period" value={period} min={30} max={600} step={30} onChange={setPeriod} format={(v) => `${v} s`} />
          <label className="ct-check"><input data-analytics-id="l01what-is-adigital-twin-input-1" data-analytics-event="parameter_change" type="checkbox" checked={gap} onChange={(e) => setGap(e.target.checked)} /> Data-link outage during the second orbit</label>
          <AtLevel min="research"><Slider label="Process noise q (filter tuning)" value={qExp} min={-8} max={-6} step={0.25} onChange={setQExp} format={(v) => `10^${v}`} /></AtLevel>
        </div>
        {stats && (
          <div className="ct-table-wrap">
            <table className="ct-table" aria-label="Error against the stand-in asset (percentage points of state of charge)">
              <thead><tr><th scope="col">Digital side</th><th scope="col">RMS error</th><th scope="col">Largest error</th><th scope="col"><span className="ct-nocase">Inside ±2σ</span></th></tr></thead>
              <tbody>
                <tr><td>Digital model (open loop)</td><td className="num">{(stats.model.rms * 100).toFixed(2)} pp</td><td className="num">{(stats.model.max * 100).toFixed(2)} pp</td><td className="num">no band</td></tr>
                <tr><td>Digital shadow (Kalman)</td><td className="num" data-metric="l01-shadow-rms" data-value={String(stats.shadow.rms)}>{(stats.shadow.rms * 100).toFixed(2)} pp</td><td className="num">{(stats.shadow.max * 100).toFixed(2)} pp</td><td className="num">{(stats.inside * 100).toFixed(0)} %</td></tr>
              </tbody>
            </table>
          </div>
        )}
        <p className="ct-small">Try: health 100 % and initial charge at the reference value. The model is then right, and the shadow can only add noise; data help when the model is wrong. With the outage on, watch the shadow's band widen while no readings arrive.</p>
        <div className="ct-grid-2">
          <Launch href={links.keynote + "#2"} title="Keynote · A Digital Twin is more than a simulation" kind="keynote">Model, simulator, emulator, shadow and twin in five builds.</Launch>
          <Launch href={links.platform} title="The integrated simulation" kind="platform">What CubeTwin is today: the engine and the 3D model, M2.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="What this experiment does and does not prove." lead="Check the estimator, then check the claim.">
        {stats && (
          <div className="l14-checks">
            {[
              { name: "Shadow beats the open-loop model when the model is wrong", pass: soh < 0.999 || Math.abs(soc0 - modelParams().initial.soc) > 1e-9 ? stats.shadow.rms < stats.model.rms : true, detail: `RMS ${(stats.shadow.rms * 100).toFixed(2)} vs ${(stats.model.rms * 100).toFixed(2)} pp` },
              { name: stats.inside >= 0.9 ? "Filter consistent: the estimate stays inside its ±2σ band" : "Filter over-confident: the estimate leaves its ±2σ band too often", pass: stats.inside >= 0.9, detail: `${(stats.inside * 100).toFixed(0)} % of updates inside ±2σ (≈ 95 % expected). ${stats.inside >= 0.9 ? "" : "Raise q (Research level) or make the model less wrong."}` },
              { name: "Measurements are labelled SYNTHETIC and reproducible (fixed seed)", pass: true, detail: "seed 2026, xoshiro128**" },
            ].map((c) => (
              <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}>
                <span className={`ct-chip ${c.pass ? "nominal" : "warning"}`}><i />{c.pass ? "Pass" : "Check"}</span>
                <span><b>{c.name}</b><small>{c.detail}</small></span>
                <span />
              </div>
            ))}
          </div>
        )}
        <Note kind="honest">The "asset" is the engine itself with hidden parameters, so this verifies the estimation method against a known truth. It says nothing about a real spacecraft. Validation would compare the shadow with measured telemetry from an identified CubeSat; CubeTwin has none, and therefore remains an integrated simulation (M2).</Note>
        <AtLevel min="research">
          <Note kind="limitation">The ±2σ coverage depends on the tuning: the model's battery-health error is not white process noise, so a filter tuned with small q is over-confident when the model is badly wrong. Consistency tests (normalised estimation error squared, innovation whiteness) are the tools for this and are covered in Study 29.</Note>
        </AtLevel>
      </Stage>

      <Stage id="research" title="Open questions about twins." lead="Definitions are still being argued; these are good places to start.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">When does a twin need two-way automation?</h3><p>For which spacecraft decisions is an automatic feedback path safe, and which must keep a human in the loop?</p><span className="ct-chip data">Studies 26 and 32</span></li>
          <li><h3 className="ct-h3">How faithful is faithful enough?</h3><p>How do you choose model fidelity for a purpose, and show it is sufficient? NASA-STD-7009B's credibility factors are one framework.</p><span className="ct-chip data">Study 34</span></li>
          <li><h3 className="ct-h3">From M2 to M3</h3><p>What would CubeTwin need to connect to a laboratory CubeSat: telemetry format, time synchronisation, provenance, and which first validation experiment?</p><span className="ct-chip warning">Needs a physical demonstrator (planned R4)</span></li>
        </ol>
        <div className="ct-grid-2">
          <Launch href="/research/orientation-energy-autonomy" title="Study 14: orientation and energy" kind="lesson">The reference study: a full model from photons to watts.</Launch>
          <Launch href={links.experiment} title="Eclipse-survival experiment">The integrated simulation over 14 days.</Launch>
        </div>
      </Stage>
    </LessonShell>
  );
}

/** Formula used in the knowledge check and the derivation, exported for tests. */
export const kalmanGain = (P: number, sigma: number) => P / (P + sigma * sigma);
export const _l01 = { assetParams, modelParams, ORBITS, T_ORBIT, sampleIndexAt };
