// Keynote wording. Approved slide titles are fixed (R1 authorization §11).
// Captions are FUNCTIONS of engine-computed values: no calculated number is
// typed into this file. `facts` is built from the engine in Keynote.tsx.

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
}

export interface SlideContent {
  id: string;
  title: string;
  /** One caption per build; also the narration text. */
  builds: ((f: KeynoteFacts) => string)[];
  notes: string;
  /** Model IDs whose cards appear in the Scientific Details overlay. */
  models: string[];
  /** Parameter keys (section.key) shown with provenance in the details overlay. */
  parameters: string[];
}

const n = (x: number, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "—");

export const SLIDES: SlideContent[] = [
  {
    id: "understand",
    title: "Can we understand a spacecraft without touching it?",
    builds: [
      (f) => `${n(f.altitudeKm, 0)} km up, the spacecraft completes an orbit every ${n(f.periodMin)} minutes at ${n(f.speedKmS, 2)} km/s.`,
      () => "Nobody can open it, measure it or plug in a probe.",
      () => "What we have are physical laws, mathematical models and the data it sends home.",
      () => "This is what a Digital Twin has to work from.",
    ],
    notes: "Open on the true-scale view: the Earth limb is at its real distance and size. Period and speed are computed by the engine for 500 km (spherical Earth, WGS-84 equatorial radius). CT-REF-3U is a fictional teaching spacecraft.",
    models: ["orbit.circular.l1"],
    parameters: ["orbit.altitude", "orbit.inclination"],
  },
  {
    id: "definitions",
    title: "A Digital Twin is more than a simulation.",
    builds: [
      () => "A digital model describes the spacecraft. Nothing flows between the model and the real asset.",
      () => "A simulator moves the model forward in time from physical laws.",
      () => "An emulator reproduces an interface, so real software can run against it.",
      () => "A digital shadow receives data from one identified asset, in one direction.",
      () => "A digital twin exchanges data both ways with an identified asset, within a validated range.",
      () => "CubeTwin today is an integrated simulation. An operational twin needs a real asset, synchronization and validation.",
    ],
    notes: "Classification after Kritzinger et al. (2018), IFAC-PapersOnLine 51(11), and the National Academies (2024). AI tools can assist analysis inside physical bounds; they do not replace the physics.",
    models: [],
    parameters: [],
  },
  {
    id: "physics-maths-data",
    title: "Physics. Mathematics. Data.",
    builds: [
      (f) => `Physics: sunlight arrives at ${n(f.irradianceWm2, 0)} watts per square metre and strikes a face at an angle.`,
      (f) => `Mathematics: the face delivers S A η cos θ. Facing the Sun, ${n(f.faceW, 2)} W reaches the bus.`,
      () => "Data: measurements scatter around the prediction. The points shown here are synthetic.",
      () => "Calibration tunes parameters to data. Validation tests them on data that calibration never saw.",
      () => "AI can learn what the physics leaves out, inside physical bounds.",
    ],
    notes: "Drag the angle: every value is recomputed by the engine's solar model. The measurement points are SYNTHETIC: engine output plus Gaussian noise with a stated sigma and seed.",
    models: ["solar.body-mounted.l1", "environment.sun.l1"],
    parameters: ["environment.solarIrradiance", "solar.cellAreaPerLongFace", "solar.cellEfficiency", "solar.conversionEfficiency"],
  },
  {
    id: "inside",
    title: "Inside a CubeSat.",
    builds: [
      (f) => `A 3U CubeSat: ${n(f.dimsCm[0], 0)} × ${n(f.dimsCm[1], 0)} × ${n(f.dimsCm[2], 1)} cm.`,
      () => "Structure, power, computing, attitude control, radio and payload.",
      () => "Power flows from the panels to the power board, into the battery and out to every load.",
      () => "Select any part to see its purpose, its model and its interfaces.",
    ],
    notes: "Procedural, engineering-informed geometry, not a manufacturer's design. Power-flow intensity comes from the engine sample at the current time.",
    models: ["solar.body-mounted.l1", "battery.energy.l1", "eps.balance-modes.l1"],
    parameters: ["structure.dimensions", "battery.nominalEnergy"],
  },
  {
    id: "build",
    title: "How do we build it?",
    builds: [
      () => "Mission concept and requirements come first.",
      () => "Architecture becomes hardware: structure, boards, battery.",
      () => "Firmware, flight software and ground software bring it to life.",
      () => "Integration, verification and validation close the loop.",
    ],
    notes: "Stage names follow the NASA Systems Engineering Handbook (NASA/SP-2016-6105 Rev 2) life-cycle vocabulary in simplified form.",
    models: [],
    parameters: [],
  },
  {
    id: "laws-to-code",
    title: "From physical laws to executable models.",
    builds: [
      () => "Orbit, Sun and shadow come first.",
      () => "Attitude turns the faces; the solar model turns light into power.",
      () => "The power system and battery balance every joule.",
      () => "Temperature and operating modes close the loops. Select a model to see its equation and its code.",
    ],
    notes: "The graph is generated from the model registry and couplings in packages/core. The code panels show the real TypeScript and Python sources with file and line.",
    models: ["orbit.circular.l1", "environment.sun.l1", "environment.eclipse.cylindrical.l1", "attitude.kinematic.l1", "solar.body-mounted.l1", "battery.energy.l1", "eps.balance-modes.l1", "thermal.one-node.l1", "runtime.hybrid.l1"],
    parameters: [],
  },
  {
    id: "reality",
    title: "Connect the model to reality.",
    builds: [
      () => "A laboratory demonstrator would send measurements through ground software.",
      () => "Measurements arrive noisy and late, with time stamps that must be aligned.",
      () => "An estimator combines prediction and measurement, and states its uncertainty.",
      () => "Every point here is synthetic. No physical demonstrator is connected yet.",
    ],
    notes: "Do not present this as a hardware connection. The measurements are SYNTHETIC (engine SOC + Gaussian noise, sigma 0.02, seeded). The estimator is a one-state Kalman filter driven by the engine's energy rate.",
    models: ["battery.energy.l1"],
    parameters: ["battery.nominalEnergy"],
  },
  {
    id: "survive",
    title: "Will it survive the next eclipse — and the next fifty?",
    builds: [
      (f) => `One eclipse: ${n(f.eclipseMin)} minutes in shadow costs ${n(f.eclipseDod * 100)} % of a ${n(f.batteryWh, 0)} Wh battery.`,
      (f) => `Pointing the cells at the Sun yields ${n(f.sunFaceAvgW, 2)} W on average. Pointing at Earth yields ${n(f.nadirAvgW, 2)} W.`,
      () => "Over fifty orbits, a small deficit per orbit decides the mission.",
      () => "Degraded batteries reach their reserve sooner; a reduced-power plan can restore the balance.",
    ],
    notes: "Change any parameter: autoplay pauses and every chart is recomputed by the engine in a Web Worker. A positive balance in this simplified model does not establish flight readiness.",
    models: ["solar.body-mounted.l1", "attitude.kinematic.l1", "battery.energy.l1", "eps.balance-modes.l1", "thermal.one-node.l1"],
    parameters: ["operations.attitude", "operations.payloadDuty", "initial.soh", "battery.nominalEnergy", "operations.reserveSoc"],
  },
  {
    id: "credible",
    title: "How do we know the model is credible?",
    builds: [
      () => "Verification: does the code solve the equations? These checks run live, against independently derived values.",
      () => "Validation: do the equations represent reality? That needs measurements. The observations here are synthetic.",
      () => "CubeTwin is at M2, integrated simulation. M3 needs data from an identified physical asset.",
      () => "Higher fidelity is not the same as higher accuracy. Evidence decides.",
    ],
    notes: "Verification follows NASA-STD-7009B definitions (verified 4 Dec 2026). No compliance is claimed. M0–M5 are CubeTwin's internal maturity levels, not NASA TRLs.",
    models: ["runtime.hybrid.l1"],
    parameters: [],
  },
  {
    id: "reproduce",
    title: "Build. Experiment. Reproduce.",
    builds: [
      () => "A tutorial from first principles.",
      () => "Experiments you can run, change and download.",
      () => "The same equations in TypeScript and Python, checked against each other.",
      () => "From First Principles to Digital Twins.",
    ],
    notes: "Show only targets that exist. The research laboratory is planned for R5 and appears as text, not as a button.",
    models: [],
    parameters: [],
  },
];
