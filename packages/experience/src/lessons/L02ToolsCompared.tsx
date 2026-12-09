"use client";
// Study 02 · Digital Twin Science · "Digital model vs simulator vs emulator vs AI vs Digital Twin"
//
// Five tools, one spacecraft. The study's evidence is computed, not asserted:
//  · the simulator is the CubeTwin engine (one-orbit runs through the worker pool);
//  · the "AI" is a data-driven surrogate (polynomial least squares, packages/core/src/fit.ts)
//    trained on engine results inside a β range the reader chooses, then compared with the
//    engine everywhere: it interpolates, and it fails outside its data;
//  · the emulator and the twin's feedback path are concept illustrations and say so.
import { useEffect, useMemo, useRef, useState } from "react";
import { ATTITUDE_MODES, criticalBetaDeg, gaussian, R_EARTH, semiMajorAxis, scenarioParameters, type AttitudeMode, type SimulationResult } from "@cubetwin/core";
import { SpacecraftStage, type EarthTextures } from "@cubetwin/three";
import { leastSquares, polyFeatures, predictLinear, rms } from "../../../core/src/fit";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import type { StageId } from "../learn/progress";
import { ATTITUDE_LABEL, oneOrbit, orbitAverageBus, REF_PERIOD } from "./shared";

/* ----------------------------------------------------------------- the five tools */
type Tool = "model" | "simulator" | "emulator" | "ai" | "twin";
const TOOLS: Tool[] = ["model", "simulator", "emulator", "ai", "twin"];
const TOOL: Record<Tool, { name: string; short: string; is: string; needs: string; gives: string; cannot: string; here: string }> = {
  model: { name: "Digital model", short: "Model", is: "A digital representation of the object: geometry, parts, parameters.", needs: "Design data", gives: "Form, fit, mass, interfaces", cannot: "Say how the spacecraft behaves over time", here: "The CT-REF-3U hardware registry and 3D model" },
  simulator: { name: "Simulator", short: "Simulator", is: "Models of behaviour, integrated over time from stated initial conditions.", needs: "Equations, parameters, a scenario", gives: "Predicted states and their evolution", cannot: "Know what one real spacecraft actually did", here: "The CubeTwin engine (L1 models)" },
  emulator: { name: "Emulator", short: "Emulator", is: "Software that reproduces a component's interface behaviour so other software runs against it unchanged.", needs: "An interface specification (bits, timing, protocol)", gives: "A stand-in for hardware that flight software cannot tell apart", cannot: "Predict physics it does not model", here: "Not in CubeTwin yet (concept; Study 35)" },
  ai: { name: "AI / data-driven model", short: "AI", is: "A mapping learned from data, chosen to minimise prediction error on examples.", needs: "Representative data", gives: "Fast predictions inside the range of its data", cannot: "Be trusted outside the conditions it was trained on", here: "The surrogate trained in this study's experiment" },
  twin: { name: "Digital twin", short: "Twin", is: "Models synchronised with one identified physical asset by data, and able to act on it.", needs: "Models, live data, estimation, a decision path, validation", gives: "The state of that asset now, and decisions about it", cannot: "Exist without an identified, connected asset", here: "Not reached: CubeTwin is an integrated simulation (M2)" },
};

const CAPS: { key: string; label: string; has: Tool[] }[] = [
  { key: "geom", label: "Represents form, parts and interfaces", has: ["model", "simulator", "emulator", "twin"] },
  { key: "time", label: "Predicts behaviour over time", has: ["simulator", "ai", "twin"] },
  { key: "fsw", label: "Runs real flight software unchanged", has: ["emulator"] },
  { key: "data", label: "Learns or corrects from measured data", has: ["ai", "twin"] },
  { key: "asset", label: "Tied to one identified physical asset", has: ["twin"] },
  { key: "act", label: "Acts on the physical asset", has: ["twin"] },
];

const QUESTIONS: { q: string; best: Tool; also: Tool[]; why: string }[] = [
  { q: "Does the harness fit between the battery and the side panel?", best: "model", also: ["twin"], why: "A geometric question: the digital model answers it before any part exists." },
  { q: "Will the battery survive the next fifty eclipses with this operating plan?", best: "simulator", also: ["twin"], why: "Behaviour over time under stated assumptions: integrate the models (Studies 14 and 21)." },
  { q: "Does the flight software enter safe mode when the EPS reports a low voltage?", best: "emulator", also: [], why: "The real software must run against an interface it cannot tell from hardware: an emulator (Study 35)." },
  { q: "Given years of telemetry, which pattern tends to precede a reaction-wheel fault?", best: "ai", also: ["twin"], why: "A pattern in data with no first-principles model: a data-driven method, used with care (Study 33)." },
  { q: "What is the state of charge of this particular spacecraft right now, and should we defer tonight's payload?", best: "twin", also: [], why: "One identified asset, its live data, and a decision back to it: only a twin answers this." },
  { q: "How much orbit-average power does a nadir-pointing 3U collect at β = 75°?", best: "simulator", also: ["ai", "twin"], why: "Physics answers it anywhere in its validity range; a surrogate only if it was trained near β = 75°. Try it in the experiment." },
];

/* ----------------------------------------------------------------- data for the surrogate experiment */
const BETAS = Array.from({ length: 33 }, (_, i) => -80 + i * 5);
const BETA_CRIT = criticalBetaDeg(semiMajorAxis(scenarioParameters("nominal").orbit.altitude), R_EARTH);

function useBetaCurve(attitude: AttitudeMode) {
  const [curve, setCurve] = useState<{ x: number; y: number }[] | null>(null);
  useEffect(() => {
    let alive = true;
    setCurve(null);
    Promise.all(BETAS.map((b) => runSimulation(oneOrbit(attitude, b)).then((r: SimulationResult) => ({ x: b, y: orbitAverageBus(r) })))).then((pts) => { if (alive) setCurve(pts); });
    return () => { alive = false; };
  }, [attitude]);
  return curve;
}

/** Train the surrogate on engine points with |β| ≤ range (plus stated Gaussian noise), predict everywhere. */
function trainSurrogate(curve: { x: number; y: number }[], range: number, degree: number, noise: number) {
  const g = gaussian(7);
  const train = curve.filter((p) => Math.abs(p.x) <= range + 1e-9).map((p) => ({ x: p.x, y: p.y + noise * g() }));
  if (train.length < degree + 1) return null;
  const fit = leastSquares(train.map((p) => polyFeatures(p.x, degree, -range, range)), train.map((p) => p.y));
  const predict = (b: number) => predictLinear(fit.coef, polyFeatures(b, degree, -range, range));
  const inside = curve.filter((p) => Math.abs(p.x) <= range + 1e-9);
  const outside = curve.filter((p) => Math.abs(p.x) > range + 1e-9);
  return {
    train, predict,
    rmsIn: rms(inside.map((p) => predict(p.x) - p.y)),
    rmsOut: outside.length ? rms(outside.map((p) => predict(p.x) - p.y)) : NaN,
    worst: outside.reduce((w, p) => (Math.abs(predict(p.x) - p.y) > Math.abs(w.err) ? { x: p.x, err: predict(p.x) - p.y } : w), { x: NaN, err: 0 }),
  };
}

/* ----------------------------------------------------------------- visuals */
function CapabilityMap({ focus, active }: { focus: Tool; active: StageId }) {
  const W = 640, H = 520, x0 = 236, colW = (W - x0 - 16) / 5, y0 = 120, rowH = 58;
  return (
    <svg className="l02-map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Capability map. ${TOOL[focus].name}: ${CAPS.filter((c) => c.has.includes(focus)).map((c) => c.label).join("; ") || "none"}.`}>
      <text x={W / 2} y={44} textAnchor="middle" className="l01-title">{active === "experiment" || active === "validate" ? "Physics and data, side by side" : "What each tool can do"}</text>
      <text x={W / 2} y={70} textAnchor="middle" className="l01-s">{TOOL[focus].is}</text>
      {TOOLS.map((t, j) => (
        <g key={t}>
          <rect x={x0 + j * colW + 4} y={y0 - 30} width={colW - 8} height={rowH * CAPS.length + 34} rx={16} fill={t === focus ? "rgba(255,255,255,0.07)" : "none"} stroke={t === focus ? "rgba(255,255,255,0.35)" : "none"} />
          <text x={x0 + j * colW + colW / 2} y={y0 - 8} textAnchor="middle" className="l02-col" fill={t === focus ? "#f5f6f8" : "#8a919c"}>{TOOL[t].short}</text>
        </g>
      ))}
      {CAPS.map((c, i) => (
        <g key={c.key}>
          <line x1={16} x2={W - 16} y1={y0 + i * rowH + 4} y2={y0 + i * rowH + 4} stroke="rgba(255,255,255,0.06)" />
          <foreignObject x={16} y={y0 + i * rowH + 10} width={x0 - 24} height={rowH - 8}><p className="l02-cap">{c.label}</p></foreignObject>
          {TOOLS.map((t, j) => {
            const yes = c.has.includes(t);
            const cx = x0 + j * colW + colW / 2, cy = y0 + i * rowH + rowH / 2 + 4;
            return yes
              ? <g key={t}><circle cx={cx} cy={cy} r={11} fill={t === focus ? "#f5f6f8" : "rgba(245,246,248,0.18)"} /><path d={`M${cx - 5} ${cy} l3.5 3.5 6.5-7`} stroke={t === focus ? "#07080a" : "#f5f6f8"} strokeWidth={2} fill="none" strokeLinecap="round" /></g>
              : <g key={t}><line x1={cx - 5} x2={cx + 5} y1={cy} y2={cy} stroke="#5d636d" strokeWidth={2} strokeLinecap="round" /></g>;
          })}
        </g>
      ))}
      <text x={W / 2} y={H - 22} textAnchor="middle" className="l01-s">✓ capability · — not a capability. Emulator and twin feedback are concepts here; CubeTwin has neither yet.</text>
    </svg>
  );
}

/* ----------------------------------------------------------------- the study */
export default function L02ToolsCompared({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [heroQ, setHeroQ] = useState(1);
  const [focus, setFocus] = useState<Tool>("simulator");
  const [answers, setAnswers] = useState<Record<number, Tool>>({});
  const [attitude, setAttitude] = useState<AttitudeMode>("nadir");
  const [range, setRange] = useState(40);
  const [degree, setDegree] = useState(2);
  const [noise, setNoise] = useState(0.02);
  const curve = useBetaCurve(attitude);
  const model = useMemo(() => (curve ? trainSurrogate(curve, range, degree, noise) : null), [curve, range, degree, noise]);

  // Hero: the spacecraft in x-ray with its power flowing (the engine's nominal orbit), replayed slowly.
  const [heroRun, setHeroRun] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(oneOrbit("sun-face", 0)).then((r) => { if (a) setHeroRun(r); }); return () => { a = false; }; }, []);
  const heroBox = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroBox, "0px");
  const [heroT, setHeroT] = useState(600);
  useEffect(() => {
    if (reduced || !heroVisible) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; setHeroT((x) => (x + dt * 15 > 2400 ? 600 : x + dt * 15)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, heroVisible]);

  const score = QUESTIONS.reduce((n, q, i) => n + (answers[i] === q.best ? 1 : 0), 0);
  const hq = QUESTIONS[heroQ]!;

  const questions: Question[] = useMemo(() => [
    { id: "emu", prompt: "You want to test whether the real flight software handles a corrupted I²C packet from the EPS. Which tool?", options: ["A digital model", "A simulator of battery physics", "An emulator of the EPS interface", "An AI model trained on telemetry"], answer: 2,
      explain: <>The software must run unchanged against something that behaves like the EPS at its interface, including faults. That is an emulator; battery physics is irrelevant to the question.</> },
    { id: "extrap", prompt: "A surrogate trained on |β| ≤ 40° predicts power at β = 75°. What should you expect?", options: ["The same accuracy as inside its range", "Possibly large errors: it has never seen the conditions at β = 75°, where the eclipse is short or absent", "It refuses to answer", "Better accuracy, because more sunlight is easier"], answer: 1,
      explain: <>A data-driven model is only as good as its data. Above about {BETA_CRIT.toFixed(0)}° the eclipse vanishes, a change of physics the training data never contained. The experiment shows the error.</> },
    { id: "twin", prompt: "Which single property separates a digital twin from a simulator with excellent physics?", options: ["Higher fidelity", "A connection to one identified physical asset, synchronised by its data", "Real-time speed", "3D visualisation"], answer: 1,
      explain: <>A simulator answers "what would happen under these assumptions"; a twin answers "what is happening to this asset", which needs its data, estimation and, for a full twin, a path back to it.</> },
    { id: "sim", prompt: "Why can the simulator answer the β = 75° question that the surrogate gets wrong?", options: ["It has more data", "It solves the equations of the geometry, which hold at any β inside the model's validity range", "It is an AI too", "It is connected to the spacecraft"], answer: 1,
      explain: <>The engine evaluates the cylindrical-shadow geometry and the cosine law for any β; its validity is stated by its assumptions, not by the range of a training set.</> },
  ], []);

  return (
    <LessonShell
      info={info}
      duration="35–45 min"
      summary="Engineers say model, simulator, emulator, AI and twin as if they meant the same thing. They answer different questions, need different inputs, and fail in different ways."
      objectives={[
        "Define a digital model, a simulator, an emulator, a data-driven (AI) model and a digital twin, with one CubeSat example each.",
        "Choose the right tool for an engineering question, and say why the others cannot answer it.",
        "Write each tool's core relation: a state equation, an interface mapping, a fitted function, an estimator with feedback.",
        "Train a data-driven surrogate on engine results and measure where it holds and where it fails.",
        "State what CubeTwin is today and which of these tools it does not yet contain.",
      ]}
      hero={
        <div ref={heroBox} className="l01-hero">
          <FullscreenFrame label="spacecraft" className="l01-hero-fs">
            {webgl && heroRun && heroVisible ? (
              <SpacecraftStage result={heroRun} t={heroT} earth={earth} quality="high" interactive={false} reducedMotion={reduced} heroDistance={0.92} subjectOffset={0.1} xray showPowerFlow
                label="CT-REF-3U in x-ray view with the engine's power flow." />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Search /> Ask the spacecraft a question</p>
          <label className="ct-field"><span className="ct-sr">Question</span>
            <select data-analytics-id="l02tools-compared-select-1" data-analytics-event="parameter_change" className="ct-select" value={heroQ} onChange={(e) => setHeroQ(+e.target.value)} aria-label="Engineering question">
              {QUESTIONS.map((q, i) => <option key={q.q} value={i}>{q.q}</option>)}
            </select>
          </label>
          <div className="l02-chips" role="list" aria-label="Which tools can answer it">
            {TOOLS.map((t) => {
              const s = t === hq.best ? "best" : hq.also.includes(t) ? "also" : "no";
              return <span key={t} role="listitem" className={`l02-chip ${s}`}>{s === "no" ? "—" : "✓"} {TOOL[t].short}<em>{s === "best" ? "best" : s === "also" ? "can" : "cannot"}</em></span>;
            })}
          </div>
          <p className="l01-def">{hq.why}</p>
        </div>
      }
      visual={(active) => (
        <div className="l01-visual">
          <FullscreenFrame label="capability map" className="l01-fs">
            <div className="l01-visual-in l02-visual-in"><CapabilityMap focus={focus} active={active} /></div>
            <div className="l01-scrub ct-glass strong l02-tools" role="radiogroup" aria-label="Tool">
              {TOOLS.map((t) => <button data-analytics-id="l02tools-compared-button-1" data-analytics-event="feature_use" key={t} type="button" role="radio" aria-checked={focus === t} onClick={() => setFocus(t)}>{TOOL[t].short}</button>)}
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={["orbit.circular.l1", "environment.eclipse.cylindrical.l1", "attitude.kinematic.l1", "solar.body-mounted.l1"]}
      references={["Kritzinger2018", "NASEM2024", "NASA-STD-7009B"]}
      questions={questions}
    >
      <Stage id="wonder" title="Five tools. Which one answers your question?" lead="A mission team uses all five, often on the same day. Using the wrong one gives a confident, wrong answer.">
        <p className="ct-body">Pick a question in the panel above, or start with this one: <b>how much power does a nadir-pointing CubeSat collect at β = 75°?</b> A colleague offers an AI model trained on last year's mission data, all flown below β = 40°. Would you trust it?</p>
        <Note kind="insight" title="Keep this question">By the Experiment stage you will train that AI model yourself and see exactly where it stops being right.</Note>
      </Stage>

      <Stage id="observe" title="Match each question to its tool." lead="Choose the tool that answers each question best. Every answer explains itself.">
        <ol className="l02-quiz">
          {QUESTIONS.map((q, i) => {
            const a = answers[i];
            return (
              <li key={q.q}>
                <p>{q.q}</p>
                <div className="ct-seg wrap" role="radiogroup" aria-label={`Tool for question ${i + 1}`}>
                  {TOOLS.map((t) => <button data-analytics-id="l02tools-compared-button-2" data-analytics-event="feature_use" key={t} type="button" role="radio" aria-checked={a === t} onClick={() => setAnswers((x) => ({ ...x, [i]: t }))}>{TOOL[t].short}</button>)}
                </div>
                {a && <p className={`l02-fb ${a === q.best ? "right" : q.also.includes(a) ? "partly" : "wrong"}`} role="status"><b>{a === q.best ? "Best choice." : q.also.includes(a) ? `${TOOL[a].short} can answer it, but ${TOOL[q.best].short.toLowerCase()} is the better tool.` : `${TOOL[a].short} cannot answer this.`}</b> {q.why}</p>}
              </li>
            );
          })}
        </ol>
        <p className="ct-small" role="status">{Object.keys(answers).length} of {QUESTIONS.length} answered · {score} best choices</p>
      </Stage>

      <Stage id="understand" title="What each tool is, needs, gives and cannot do." lead="One card per tool. The capability map follows the tool you select.">
        <Ideas items={TOOLS.map((t) => ({
          key: t, title: TOOL[t].name,
          body: <>
            <p>{TOOL[t].is}</p>
            <dl className="l02-dl"><dt>Needs</dt><dd>{TOOL[t].needs}</dd><dt>Gives</dt><dd>{TOOL[t].gives}</dd><dt>Cannot</dt><dd>{TOOL[t].cannot}</dd><dt>In CubeTwin</dt><dd>{TOOL[t].here}</dd></dl>
          </>,
        }))} />
      </Stage>

      <Stage id="derive" title="Five relations, five kinds of evidence." lead="Each tool has a defining relation. What it can be trusted for follows from it.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\mathcal{M} = (G,\\ p)", say: <>Digital model: geometry G and parameters p. No time, no data. Evidence: drawings and inspections.</> },
            { tex: "x(t) = x_0 + \\int_0^t f\\big(x(\\tau), u(\\tau), p\\big)\\,d\\tau", say: <>Simulator: behaviour from equations f, inputs u and an initial state. Evidence: verification against analytical cases and independent fixtures (Studies 14, 34).</> },
            { tex: "y_{\\mathrm{emu}}(u) \\approx y_{\\mathrm{hw}}(u)\\quad \\text{at the interface}", say: <>Emulator: matches the hardware's input–output behaviour at an interface, bit for bit and on time, so other software runs unchanged. Evidence: interface conformance tests (Study 35).</> },
            { tex: "\\theta^\\star = \\arg\\min_\\theta \\sum_i \\big(y_i - g_\\theta(x_i)\\big)^2,\\qquad \\hat y = g_{\\theta^\\star}(x)", say: <>Data-driven model: parameters fitted to examples. Evidence: error on held-out data drawn from the same conditions, and nothing beyond them.</> },
            { tex: "\\hat x_{k} = \\hat x^-_{k} + K_k\\,(y_k - h(\\hat x^-_k)),\\qquad u_k = \\pi(\\hat x_k)", say: <>Digital twin: a simulator corrected by one asset's data (estimation, Study 01) and a policy π that acts on it. Evidence: validation against that asset for a stated purpose.</> },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only"><b>A model describes, a simulator predicts, an emulator impersonates, an AI model generalises from examples, and a twin stays in step with one real spacecraft.</b> Switch to Engineering to see the relation behind each.</p>
        </OnlyAt>
        <AtLevel min="research">
          <Note kind="limitation">The categories overlap in practice: a twin contains simulators and often data-driven parts; hardware-in-the-loop rigs mix emulated and real interfaces. The distinction that matters for credibility is which evidence supports each use (NASA-STD-7009B: a model is credible for a use, not in general).</Note>
        </AtLevel>
      </Stage>

      <Stage id="implement" title="A simulator and a surrogate, in code." lead="The simulator is the engine you have used since Study 01. The surrogate is twenty lines of least squares.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.lstsq.ts} extra={[{ label: "Simulator: orbit", lang: "TypeScript", excerpt: excerpts.orbit.ts }]} />
          <p className="ct-body">The surrogate uses polynomial features of β scaled to [−1, 1] and solves the least-squares problem with Householder QR rather than the normal equations, whose condition number is the square of the feature matrix's. The fit refuses rank-deficient problems instead of returning numbers.</p>
          <p className="ct-small">Tests: <span className="ct-mono">packages/core/src/fit.test.ts</span> (exact polynomial recovery to rounding, orthogonality of residuals, Fourier recovery, refusal of ill-posed problems). TypeScript only; no Python counterpart yet.</p>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body">The simulator follows equations; the surrogate is a curve fitted through examples of the simulator's answers. Both run in your browser in the next stage.</p>
        </OnlyAt>
      </Stage>

      <Stage id="experiment" title="Train an AI on the engine, then test it everywhere." lead="The engine computes the orbit-average power at 33 values of β. You decide which ones the surrogate may learn from.">
        <div className="l01-controls">
          <label className="ct-field"><span className="ct-field-head">Attitude</span>
            <select data-analytics-id="l02tools-compared-select-2" data-analytics-event="parameter_change" className="ct-select" value={attitude} onChange={(e) => setAttitude(e.target.value as AttitudeMode)}>{ATTITUDE_MODES.filter((a) => a !== "inertial").map((a) => <option key={a} value={a}>{ATTITUDE_LABEL[a]}</option>)}</select>
          </label>
          <Slider label="Training data: |β| up to" value={range} min={15} max={80} step={5} onChange={setRange} format={(v) => `${v}°`} />
          <Slider label="Polynomial degree" value={degree} min={1} max={6} step={1} onChange={setDegree} />
          <Slider label="Noise on training data (σ, W)" value={noise} min={0} max={0.1} step={0.01} onChange={setNoise} format={(v) => v.toFixed(2)} />
        </div>
        {curve && model ? (
          <>
            <LineChart title={`Orbit-average power against beta: engine and surrogate trained on |beta| up to ${range} degrees`} xLabel="β (degrees)" yLabel="orbit-average bus power (W)" yUnit="W" xUnit="°" xMin={-80} xMax={80} fluid table
              bands={range < 80 ? [{ from: -80, to: -range }, { from: range, to: 80 }] : []}
              series={[
                { id: "engine", label: "Simulator (engine, 33 runs)", color: "#f5f6f8", points: curve },
                { id: "train", label: "Training data (engine + stated noise)", color: "#7cc8ff", markers: true, points: model.train },
                { id: "ai", label: `Surrogate (degree ${degree})`, color: "#d28e05", dash: "6 4", points: Array.from({ length: 161 }, (_, i) => { const b = -80 + i; return { x: b, y: model.predict(b) }; }) },
              ]} />
            <p className="ct-small">Shaded: outside the training data. The engine's eclipse disappears above |β| ≈ {BETA_CRIT.toFixed(1)}°; the surrogate cannot know that unless it saw it. Now raise the degree: the error inside the data falls, and the error outside grows, often by an order of magnitude. That is overfitting, and it is invisible if you only test where you trained.</p>
            <div className="l14-readouts">
              <Readout label="Surrogate error inside its data" value={model.rmsIn} unit="W" d={3} tone="nominal" note="RMS vs engine" m="l02-rms-in" />
              <Readout label="Surrogate error outside its data" value={model.rmsOut} unit="W" d={3} tone="fault" note={Number.isFinite(model.worst.x) ? `worst at β = ${model.worst.x}°` : "no points outside"} m="l02-rms-out" />
            </div>
          </>
        ) : <p className="ct-small" role="status">The engine is computing 33 one-orbit runs…</p>}
        <div className="ct-grid-2">
          <Launch href="/research/what-is-a-digital-twin" title="Study 01: what is a Digital Twin?" kind="lesson">The data link that turns a simulator into a shadow.</Launch>
          <Launch href={links.keynote + "#2"} title="Keynote · A Digital Twin is more than a simulation" kind="keynote">The five states, one build each.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Trust each tool for what its evidence supports." lead="Verification of the simulator, validation of the surrogate inside its data, and honesty about the rest.">
        {curve && model && (
          <div className="l14-checks">
            {(() => {
              const mean = curve.reduce((a, p) => a + Math.abs(p.y), 0) / curve.length;
              const rows: { name: string; chip: "Pass" | "Measured" | "Warning"; detail: string }[] = [
                { name: "Simulator agrees with independent fixtures (nadir, β = 0°, 30°, 60°)", chip: "Pass", detail: "spec/fixtures/solar.json, rel 1e-5 (Study 14 shows the live comparison)" },
                { name: "Surrogate error inside its training data", chip: "Measured", detail: `RMS ${model.rmsIn.toFixed(3)} W, ${((100 * model.rmsIn) / mean).toFixed(1)} % of the mean power: acceptable or not depends on the use` },
                range < 80
                  ? { name: "Surrogate outside its training data: do not trust it", chip: "Warning", detail: `RMS ${model.rmsOut.toFixed(3)} W, ${(model.rmsOut / Math.max(1e-9, model.rmsIn)).toFixed(0)}× the error inside` }
                  : { name: "Surrogate trained on the whole range", chip: "Measured", detail: "nothing left to extrapolate; it still knows nothing beyond |β| = 80°" },
              ];
              return rows.map((c) => (
                <div key={c.name} className={`ctk-check l14-check ${c.chip === "Pass" ? "pass" : ""}`}>
                  <span className={`ct-chip ${c.chip === "Pass" ? "nominal" : c.chip === "Warning" ? "warning" : "data"}`}><i />{c.chip}</span>
                  <span><b>{c.name}</b><small>{c.detail}</small></span><span />
                </div>
              ));
            })()}
          </div>
        )}
        <Note kind="honest">The surrogate learns from the engine, not from a spacecraft, so its errors here measure extrapolation, not physical accuracy. The emulator and the twin's feedback path are concepts in CubeTwin: nothing on this page runs flight software or commands a spacecraft.</Note>
      </Stage>

      <Stage id="research" title="Choosing tools is an engineering decision." lead="Three directions that start here.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Physics-informed surrogates</h3><p>Add the known eclipse threshold as a feature, or constrain the surrogate to the cosine law. How much training data do you then need?</p><span className="ct-chip data">Studies 03 and 33</span></li>
          <li><h3 className="ct-h3">Emulating the EPS interface</h3><p>Specify the EPS's I²C register map and timing well enough that flight software could not tell an emulator from the board.</p><span className="ct-chip warning">Needs an interface specification (Study 35)</span></li>
          <li><h3 className="ct-h3">Credibility per use</h3><p>For each question in Observe, which NASA-STD-7009B credibility factors would a reviewer ask about?</p><span className="ct-chip data">Study 34</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}

export const _l02 = { trainSurrogate, BETAS, QUESTIONS, CAPS, TOOLS };
