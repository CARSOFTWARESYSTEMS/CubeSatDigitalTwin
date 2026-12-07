// Keynote wording. The ten chapter titles are owner-approved (R1 authorization §11)
// and open each chapter. Every number on a screen is a FUNCTION of engine-computed
// facts (facts.ts): no calculated number is typed into this file.
//
// Screen rules (owner, Dec 2026): at most three text items on a screen, no
// paragraphs, large type. Everything else lives in the speaker notes (Presenter view).
import { MATURITY_STATEMENT } from "@cubetwin/core";
import type { Chapter, Scene, Step, Words } from "./types";

export interface KeynoteFacts {
  altitudeKm: number;
  periodMin: number;
  speedKmS: number;
  eclipseMin: number;
  betaDeg: number;
  faceW: number;
  sunFaceAvgW: number;
  nadirAvgW: number;
  loadAvgW: number;
  eclipseDod: number;
  batteryWh: number;
  irradianceWm2: number;
  dimsCm: [number, number, number];
  /** Electrical energy-closure residual of the nominal run (Wh, signed). */
  residualWh: number;
  runHours: number;
  runOrbits: number;
  componentCount: number;
  subsystemCount: number;
  /** Final ±2σ of the Kalman SOC estimate (percentage points of SOC). */
  kalmanTwoSigmaPct: number;
  kalmanHours: number;
  checksPassed: number;
  checksTotal: number;
}

export const n = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "—");
const SUP: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
/** 9.46e-12 → "9.5 × 10⁻¹²" (magnitude only). */
export const sci = (x: number, d = 1) => {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const [m, e] = Math.abs(x).toExponential(d).split("e");
  return `${m} × 10${String(Number(e)).replace(/./g, (c) => SUP[c] ?? c)}`;
};
export const words = (w: Words, f: KeynoteFacts) => (typeof w === "function" ? w(f) : w);

/* ------------------------------------------------------------------ chapters */

export const CHAPTERS: Chapter[] = [
  {
    id: "understand",
    title: "Can we understand a spacecraft without touching it?",
    notes: "Open on the true-scale view. CT-REF-3U is a fictional teaching spacecraft. Every number is computed by the engine in this browser.",
    models: ["orbit.circular.l1"],
    parameters: ["orbit.altitude", "orbit.inclination"],
    scenes: [
      { id: "opener", kind: "opener", visual: "orbit", dim: "dim", notes: "Let the question land. The answer is built from what we can know from the ground." },
      {
        id: "orbit", kind: "caption", visual: "orbit", text: (f) => `${n(f.altitudeKm, 0)} km above Earth. Out of reach.`,
        notes: (f) => `True-scale view: the Earth limb is at its real distance and size; the spacecraft is enlarged about two million times so it can be seen. Altitude ${n(f.altitudeKm, 0)} km comes from the reference mission specification; the spacecraft moves along the engine's trajectory (one orbit every 45 s of wall time).`,
        docs: [["orbit-and-eclipse", "Orbit and eclipse"]],
      },
      {
        id: "period", kind: "hero", visual: "orbit", dim: "dim", values: [{ value: (f) => n(f.periodMin, 1), unit: "minutes" }],
        line: (f) => `One lap around Earth, at ${n(f.speedKmS, 2)} km/s.`,
        notes: (f) => `Period ${n(f.periodMin, 2)} min and speed ${n(f.speedKmS, 3)} km/s are computed by the engine for a circular orbit at ${n(f.altitudeKm, 0)} km (two-body, spherical Earth, WGS-84 equatorial radius).`,
        docs: [["orbit-and-eclipse", "Orbit and eclipse"]],
      },
      { id: "craft", kind: "caption", visual: "craft", text: "Nobody can open it, measure it or plug in a probe.", notes: "Procedural, engineering-informed geometry of CT-REF-3U, not a manufacturer's design." },
      {
        id: "sources", kind: "points", visual: "xray", points: ["Physical laws.", "Mathematical models.", "The data it sends home."],
        notes: "What we have are physical laws, mathematical models and the data it sends home. X-ray view: power-flow intensity comes from the engine sample at the current time.",
      },
      { id: "twin", kind: "statement", visual: "xray", dim: "dim", text: "That is what a Digital Twin has to work from.", notes: "Bridge to chapter 2: a digital model, a simulator, an emulator, a digital shadow and a digital twin are different things." },
    ],
  },
  {
    id: "definitions",
    title: "A Digital Twin is more than a simulation.",
    notes: "Classification after Kritzinger et al. (2018), IFAC-PapersOnLine 51(11), and the National Academies (2024).",
    models: [],
    parameters: [],
    scenes: [
      { id: "opener", kind: "opener", visual: "model", dim: "dim", notes: "Five words people use interchangeably. They are not the same thing." },
      { id: "model", kind: "term", visual: "model", term: "Digital model", line: "Describes the spacecraft. Nothing flows.", notes: "Geometry and parameters only. Nothing moves; nothing flows between the model and the real asset." },
      {
        id: "simulator", kind: "term", visual: "simulator", term: "Simulator", line: "Moves the model through time, from physical laws.",
        notes: "The engine moves the model through its orbit: sunlight or eclipse, array-to-bus power and battery state of charge follow the engine trajectory. Power flow and the Sun vector are drawn from the engine sample.",
        docs: [["simulation-engine", "Simulation engine"]],
      },
      { id: "emulator", kind: "term", visual: "emulator", term: "Emulator", tag: "Concept illustration", line: "Imitates an interface, so real software can run.", notes: "The on-board computer (outlined) would run its real flight software against an emulated interface. CubeTwin R1 contains no emulator." },
      { id: "shadow", kind: "term", visual: "shadow", term: "Digital shadow", tag: "Illustration", line: "Data flows one way, from one real spacecraft.", notes: "Asset data would flow one way, from one identified spacecraft into the model. No physical asset is connected to CubeTwin today." },
      { id: "twin", kind: "term", visual: "twin", term: "Digital twin", tag: "Illustration", line: "Data flows both ways, validated for a purpose.", notes: "Data in, decisions out, for one identified spacecraft, validated for a stated purpose. No physical asset is connected to CubeTwin today." },
      { id: "today", kind: "statement", visual: "twin", dim: "dim", text: "CubeTwin today is an integrated simulation. Not yet a twin.", notes: MATURITY_STATEMENT, docs: [["verification-and-validation", "Verification and validation"]] },
      {
        id: "needs", kind: "points", visual: "twin", dim: "dim", points: ["A real, identified spacecraft.", "Data synchronized both ways.", "Validation for a stated purpose."],
        notes: "What an operational, asset-specific twin still needs. A physical connection alone does not establish predictive accuracy. AI tools may assist analysis inside physical bounds; they do not replace the physics.",
      },
    ],
  },
  {
    id: "physics-maths-data",
    title: "Physics. Mathematics. Data.",
    notes: "Every value is recomputed by the engine's solar model. The measurement points are SYNTHETIC: engine output plus Gaussian noise with a stated sigma and seed.",
    models: ["solar.body-mounted.l1", "environment.sun.l1"],
    parameters: ["environment.solarIrradiance", "solar.cellAreaPerLongFace", "solar.cellEfficiency", "solar.conversionEfficiency"],
    scenes: [
      { id: "opener", kind: "opener", visual: "none", dim: "dim", notes: "Three ingredients. One sub-slide each." },
      {
        id: "sunlight", kind: "hero", visual: "none", dim: "dim", values: [{ value: (f) => n(f.irradianceWm2, 0), unit: "W/m²" }], line: "Sunlight arriving at the spacecraft.",
        notes: (f) => `Solar irradiance ${n(f.irradianceWm2, 0)} W/m² is a parameter of the reference mission specification (environment.solarIrradiance). It strikes each face at an angle.`,
        docs: [["solar-array", "Solar array"]],
      },
      {
        id: "angle", kind: "caption", visual: "incidence", interactive: true, text: "Physics: tilt the face, and the power follows the cosine.",
        notes: "Drag the angle: the engine's solar model recomputes the power at once. Past 90° the face is in its own shadow and delivers nothing. Interacting pauses autoplay.",
        docs: [["solar-array", "Solar array"]],
      },
      {
        id: "equation", kind: "caption", visual: "equation", text: "Mathematics: one line, computed live.",
        notes: (f) => `P_bus = η_conv · S · A_cell · η_cell · max(0, cos θ). Facing the Sun, ${n(f.faceW, 2)} W reaches the bus. The result follows the angle set on the previous screen; the numeric substitution is in Scientific details (D).`,
      },
      { id: "prediction", kind: "caption", visual: "prediction", text: "The model predicts every minute of the orbit.", notes: "Engine bus power over the first orbit of the nominal run. Shaded bands are eclipse." },
      {
        id: "measured", kind: "caption", visual: "measured", tag: "Synthetic data", text: "Measurements scatter around the prediction.",
        notes: "The points are SYNTHETIC: engine output plus Gaussian noise (σ 0.18 W, fixed seed). No measured data exists yet.",
      },
      {
        id: "learn", kind: "points", visual: "measured", dim: "dim", points: ["Calibrate on one dataset.", "Validate on another.", "Let AI learn what physics leaves out."],
        notes: "Calibration tunes parameters to data. Validation tests them on data that calibration never saw. AI can learn residuals inside physical bounds; it does not replace the physics.",
        docs: [["verification-and-validation", "Verification and validation"]],
      },
    ],
  },
  {
    id: "inside",
    title: "Inside a CubeSat.",
    notes: "Procedural, engineering-informed geometry, not a manufacturer's design. Power-flow intensity comes from the engine sample at the current time.",
    models: ["solar.body-mounted.l1", "battery.energy.l1", "eps.balance-modes.l1"],
    parameters: ["structure.dimensions", "battery.nominalEnergy"],
    scenes: [
      { id: "opener", kind: "opener", visual: "closed", dim: "dim", notes: "Open the box." },
      { id: "size", kind: "caption", visual: "closed", text: (f) => `A 3U CubeSat: ${n(f.dimsCm[0], 0)} × ${n(f.dimsCm[1], 0)} × ${n(f.dimsCm[2], 1)} cm.`, notes: "Dimensions from the reference mission specification (structure.dimensions).", docs: [["cubesat-architecture", "CubeSat architecture"]] },
      {
        id: "parts", kind: "hero", visual: "exploded", dim: "dim", values: [{ value: (f) => String(f.componentCount), unit: "parts" }], line: (f) => `In ${f.subsystemCount} subsystems, each with a purpose.`,
        notes: "Structure, power, computing (avionics), attitude control, radio, payload and thermal, from the CubeTwin component registry.",
        docs: [["cubesat-architecture", "CubeSat architecture"], ["avionics-and-communications", "Avionics and communications"], ["attitude-control", "Attitude control"], ["thermal-control", "Thermal control"]],
      },
      { id: "power", kind: "caption", visual: "power", text: "Power flows from the panels, through the battery, to every load.", notes: "X-ray view. Power-flow intensity comes from the engine sample at the current time.", docs: [["electrical-power-system", "Electrical power system"], ["battery", "Battery"]] },
      {
        id: "select", kind: "caption", visual: "select", interactive: true, text: "Select any part to see what it does.",
        notes: "Each part opens its purpose, physics, models, interfaces and failure modes. Browse parts gives a keyboard-friendly list. Interacting pauses autoplay.",
      },
    ],
  },
  {
    id: "build",
    title: "How do we build it?",
    notes: "Stage names follow the NASA Systems Engineering Handbook (NASA/SP-2016-6105 Rev 2) life-cycle vocabulary in simplified form: mission concept, requirements, architecture, hardware, firmware, flight software, ground software, integration, verification, validation.",
    models: [],
    parameters: [],
    scenes: [
      { id: "opener", kind: "opener", visual: "concept", dim: "dim", notes: "Ten life-cycle stages, told in four steps." },
      { id: "concept", kind: "term", visual: "concept", term: "Concept", line: "Mission concept and requirements come first.", notes: "Life-cycle stages 1–2: mission concept, requirements. The structure is placed first in the guided assembly." },
      { id: "hardware", kind: "term", visual: "hardware", term: "Hardware", line: "Architecture becomes structure, boards and battery.", notes: "Stages 3–4: architecture, hardware." },
      { id: "software", kind: "term", visual: "software", term: "Software", line: "Firmware, flight and ground software bring it to life.", notes: "Stages 5–7: firmware, flight software, ground software. The wiring harness joins the boards." },
      { id: "integration", kind: "term", visual: "integration", term: "Integration", line: "Integration, verification and validation close the loop.", notes: "Stages 8–10: integration, verification, validation.", docs: [["verification-and-validation", "Verification and validation"]] },
    ],
  },
  {
    id: "laws-to-code",
    title: "From physical laws to executable models.",
    notes: "The graph is generated from the model registry and couplings in packages/core. The code panels show the real TypeScript and Python sources with file and line.",
    models: ["orbit.circular.l1", "environment.sun.l1", "environment.eclipse.cylindrical.l1", "attitude.kinematic.l1", "solar.body-mounted.l1", "battery.energy.l1", "eps.balance-modes.l1", "thermal.one-node.l1", "runtime.hybrid.l1"],
    parameters: [],
    scenes: [
      { id: "opener", kind: "opener", visual: "none", dim: "dim", notes: "From equations on paper to code that runs in this browser." },
      { id: "orbit", kind: "caption", visual: "g0", text: "Orbit, Sun and shadow come first.", notes: "Node values: engine state at T+25 min of the nominal run (origin SIMULATED).", docs: [["orbit-and-eclipse", "Orbit and eclipse"]] },
      { id: "power", kind: "caption", visual: "g1", text: "Attitude turns the faces. Light becomes power.", notes: "Attitude gives the face normals; the solar model turns irradiance, incidence and shadow into bus power.", docs: [["attitude-control", "Attitude control"], ["solar-array", "Solar array"]] },
      { id: "balance", kind: "caption", visual: "g2", text: "The power system and battery balance every joule.", notes: "The EPS requests battery power; battery state-of-charge thresholds switch operating modes.", docs: [["electrical-power-system", "Electrical power system"]] },
      {
        id: "residual", kind: "hero", visual: "g2", dim: "dim", values: [{ value: (f) => sci(f.residualWh), unit: "Wh" }], line: (f) => `Energy unaccounted for after ${n(f.runHours, 0)} hours.`,
        notes: (f) => `Electrical energy-closure residual of the nominal ${n(f.runHours, 0)}-hour run (${f.runOrbits} orbits): generation, load, curtailment, battery charge, heat and the change in stored energy balance to ${f.residualWh.toExponential(2)} Wh (signed).`,
        docs: [["simulation-engine", "Simulation engine"]],
      },
      { id: "thermal", kind: "caption", visual: "g3", text: "Temperature and operating modes close the loop.", notes: "One-node thermal model; the heater thermostat is sampled.", docs: [["thermal-control", "Thermal control"]] },
      {
        id: "select", kind: "caption", visual: "g3", interactive: true, text: "Select a model to see its equation and its code.",
        notes: "Selecting a node shows what flows in and out, the model card (equations, limitations) and the TypeScript and Python source with file and line.",
        docs: [["simulation-engine", "Simulation engine"]],
      },
    ],
  },
  {
    id: "reality",
    title: "Connect the model to reality.",
    notes: "Do not present this as a hardware connection. The measurements are SYNTHETIC (engine SOC + Gaussian noise, σ 2 % SOC, seeded). The estimator is a one-state Kalman filter driven by the engine's energy rate.",
    models: ["battery.energy.l1"],
    parameters: ["battery.nominalEnergy"],
    scenes: [
      { id: "opener", kind: "opener", visual: "none", dim: "dim", notes: "How a model would meet measurements." },
      {
        id: "pipeline", kind: "caption", visual: "pipeline", tag: "Concept · No hardware connected", text: "A lab demonstrator would send measurements through ground software.",
        notes: "Concept pipeline: laboratory demonstrator, sensors (V, I, T), microcontroller, serial packets, ground software, time alignment, estimator, model state.",
      },
      { id: "model", kind: "caption", visual: "model", text: "The model predicts the state of charge.", notes: "Engine SOC for the nadir-science scenario (SIMULATED).", docs: [["battery", "Battery"]] },
      { id: "noisy", kind: "caption", visual: "noisy", tag: "Synthetic data", text: "Measurements arrive noisy and late.", notes: "Synthetic: engine SOC + Gaussian noise (σ 2 % SOC) every 240 s, seeded. Real measurements would also need their time stamps aligned." },
      { id: "kalman", kind: "caption", visual: "kalman", text: "An estimator blends both, and states its uncertainty.", notes: "One-state Kalman filter: prediction from the engine's energy rate, update from the synthetic measurements, deliberately wrong initial estimate (60 %). The band is ±2σ." },
      {
        id: "uncertainty", kind: "hero", visual: "kalman", dim: "dim", values: [{ value: (f) => `±${n(f.kalmanTwoSigmaPct, 1)}`, unit: "% SOC" }], line: (f) => `The estimate's uncertainty (2σ) after ${n(f.kalmanHours, 0)} hours.`,
        notes: (f) => `Final ±2σ of the Kalman estimate: ${n(f.kalmanTwoSigmaPct, 2)} percentage points of state of charge, after ${n(f.kalmanHours, 1)} hours of synthetic measurements.`,
        docs: [["verification-and-validation", "Verification and validation"]],
      },
      { id: "honest", kind: "statement", visual: "kalman", dim: "dim", text: "Every point here is synthetic. No hardware is connected yet.", notes: "A method demonstration, not a connection to a spacecraft. The laboratory demonstrator is planned for R4." },
    ],
  },
  {
    id: "survive",
    title: "Will it survive the next eclipse — and the next fifty?",
    notes: "Every chart is recomputed by the engine in a Web Worker. A positive balance in this simplified model does not establish flight readiness.",
    models: ["solar.body-mounted.l1", "attitude.kinematic.l1", "battery.energy.l1", "eps.balance-modes.l1", "thermal.one-node.l1"],
    parameters: ["operations.attitude", "operations.payloadDuty", "initial.soh", "battery.nominalEnergy", "operations.reserveSoc"],
    scenes: [
      { id: "opener", kind: "opener", visual: "none", dim: "dim", notes: "The question every power engineer asks." },
      {
        id: "shadow", kind: "hero", visual: "none", dim: "dim", values: [{ value: (f) => n(f.eclipseMin, 1), unit: "minutes" }], line: "In Earth's shadow, every orbit.",
        notes: (f) => `Eclipse duration of the first orbit at β = ${n(f.betaDeg, 0)}°, from the engine's located shadow events.`,
        docs: [["orbit-and-eclipse", "Orbit and eclipse"]],
      },
      {
        id: "cost", kind: "hero", visual: "none", dim: "dim", values: [{ value: (f) => n(f.eclipseDod * 100, 1), unit: "%" }], line: (f) => `Of a ${n(f.batteryWh, 0)} Wh battery, spent in one eclipse.`,
        notes: "Depth of discharge of the first eclipse: energy drawn from the battery while in shadow, divided by usable energy (nominal energy × state of health).",
        docs: [["battery", "Battery"]],
      },
      { id: "orbit1", kind: "caption", visual: "orbit1", text: "One orbit: charge in sunlight, spend in shadow.", notes: "Battery state of charge over one orbit of the nominal (Sun-pointing) scenario. Shaded bands are eclipse." },
      {
        id: "pointing", kind: "hero", visual: "none", dim: "dim",
        values: [{ label: "Sun-pointing", value: (f) => n(f.sunFaceAvgW, 2), unit: "W" }, { label: "Earth-pointing", value: (f) => n(f.nadirAvgW, 2), unit: "W" }],
        line: "Where the cells point decides the power.",
        notes: (f) => `Orbit-average generation in the first orbit: Sun-pointing (nominal scenario) ${n(f.sunFaceAvgW, 3)} W; Earth-pointing (nadir-science scenario) ${n(f.nadirAvgW, 3)} W. Mean load served in the nominal run: ${n(f.loadAvgW, 2)} W.`,
        docs: [["attitude-control", "Attitude control"], ["solar-array", "Solar array"]],
      },
      { id: "attitudes", kind: "caption", visual: "attitudes15", text: "Fifteen orbits. Four ways to point.", notes: "The four attitudes compared over fifteen orbits, each recomputed by the engine." },
      { id: "fifty", kind: "caption", visual: "fifty", text: "Over fifty orbits, a small deficit decides the mission.", notes: "Nadir-science scenario over fifty orbits, compared across attitudes. Reserve and safe-mode entry thresholds are drawn on the chart.", docs: [["electrical-power-system", "Electrical power system"]] },
      { id: "degraded", kind: "caption", visual: "degraded", text: "An aged battery reaches its reserve sooner.", notes: "Degraded-battery scenario over fifty orbits.", docs: [["fault-scenarios", "Fault scenarios"], ["battery", "Battery"]] },
      {
        id: "try", kind: "caption", visual: "try", interactive: true, text: "Change the plan. The engine recomputes every orbit.",
        notes: "Change the attitude or the battery state of health: autoplay pauses and the chart is recomputed. The full experiment (all controls, comparison tables, export) is at /experiment/eclipse-survival.",
      },
      {
        id: "lessons", kind: "points", visual: "try", dim: "dim", points: ["Fifty orbits show what one orbit hides.", "A reduced-power plan can restore the balance.", "A positive balance is not flight readiness."],
        notes: "Over fifty orbits, a small deficit per orbit decides the mission. Degraded batteries reach their reserve sooner; a reduced-power plan can restore the balance. A positive balance in this simplified model does not establish flight readiness.",
      },
    ],
  },
  {
    id: "credible",
    title: "How do we know the model is credible?",
    notes: "Verification follows NASA-STD-7009B definitions (verified 4 Dec 2026). No compliance is claimed. M0–M5 are CubeTwin's internal maturity levels, not NASA TRLs.",
    models: ["runtime.hybrid.l1"],
    parameters: [],
    scenes: [
      { id: "opener", kind: "opener", visual: "none", dim: "dim", notes: "Two different questions." },
      { id: "verification", kind: "term", visual: "none", term: "Verification", line: "Does the code solve the equations?", notes: "Verification: the code solves the equations as written.", docs: [["verification-and-validation", "Verification and validation"]] },
      {
        id: "checks", kind: "hero", visual: "checks", interactive: true, values: [{ value: (f) => `${f.checksPassed}/${f.checksTotal}`, unit: "checks pass" }], line: "Live in this browser, against independent values.",
        notes: "Computed in this browser now, against values from spec/fixtures that were derived independently of the engine: orbital period at 500 km, eclipse fraction at β = 0°, eclipse time in orbit 1, orbit-average Sun-pointing power, energy closure, deterministic replay. Show the checks opens the table.",
      },
      { id: "validation", kind: "term", visual: "none", term: "Validation", line: "Do the equations represent reality? That needs measurements.", notes: "Validation needs measurements from an identified physical asset. None exist yet." },
      {
        id: "residuals", kind: "caption", visual: "residuals", tag: "Synthetic data", text: "Synthetic observations expose a hidden model error.",
        notes: "The observations come from a hidden truth model with lower cell and conversion efficiency, plus noise. A drift in the residuals reveals the model error. No measured data exists yet.",
      },
      { id: "maturity", kind: "caption", visual: "maturity", text: "CubeTwin is at M2. M3 needs data from a real asset.", notes: `M0 geometry, M1 physics model, M2 integrated simulation, M3 data-connected, M4 validated twin, M5 predictive twin. ${MATURITY_STATEMENT}` },
      { id: "evidence", kind: "statement", visual: "maturity", dim: "dim", text: "Higher fidelity is not higher accuracy. Evidence decides.", notes: "Close the argument: more detail in a model is not evidence that it is right." },
    ],
  },
  {
    id: "reproduce",
    title: "Build. Experiment. Reproduce.",
    notes: "Show only targets that exist. The research laboratory (sweeps, sensitivity, uncertainty) is planned for R5 and the hardware demonstrator for R4: say so, they are not buttons. On the hosted site the lab package download is planned with the public release.",
    models: [],
    parameters: [],
    scenes: [
      { id: "opener", kind: "opener", visual: "none", dim: "dim", notes: "What you can do next." },
      {
        id: "offer", kind: "points", visual: "none", points: ["A research framework from first principles.", "Experiments you can run and change.", "The same equations in TypeScript and Python."],
        notes: "Experiments can be run, changed and downloaded. The TypeScript and Python implementations are checked against each other.",
      },
      { id: "close", kind: "closing", visual: "none", text: "From First Principles to Digital Twins.", notes: "End here. Leave the closing screen up for questions." },
    ],
  },
];

/** Every sub-slide of a chapter, in order: a points scene contributes one step per point. */
export function stepsOf(ch: Chapter): Step[] {
  return ch.scenes.flatMap((s, i) => (s.kind === "points" ? s.points.map((_, r) => ({ scene: i, reveal: r + 1 })) : [{ scene: i, reveal: 1 }]));
}
export const STEPS: Step[][] = CHAPTERS.map(stepsOf);

/** The words of one sub-slide, as spoken (captions, narration, screen readers). */
export function sayFor(ch: Chapter, step: Step, f: KeynoteFacts): string {
  const s: Scene = ch.scenes[step.scene]!;
  switch (s.kind) {
    case "opener": return ch.title;
    case "caption": return words(s.text, f);
    case "hero": return `${s.values.map((v) => `${v.label ? `${v.label}: ` : ""}${v.value(f)}${v.unit ? ` ${v.unit}` : ""}`).join(". ")}. ${words(s.line, f)}`;
    case "points": return words(s.points[step.reveal - 1]!, f);
    case "term": return `${s.term}. ${words(s.line, f)}`;
    case "statement": case "closing": return words(s.text, f);
  }
}

/** Title, notes, models and parameters per chapter (also used by the documentation summary). */
export const SLIDES = CHAPTERS.map(({ id, title, notes, models, parameters }) => ({ id, title, notes, models, parameters }));
