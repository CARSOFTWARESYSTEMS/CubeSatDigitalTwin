// "How to build a Battery Digital Twin for a satellite": the engineering guide's curriculum as data.
// Six stages, 39 lessons (the target curriculum of the brief, numbered as there). Lessons share a small set of
// interactive labs (labs/*), so related lessons reuse one engine-backed experiment with a different preset instead of
// a separate simulator. Every lesson states its evidence labels; nothing here is presented as measured or validated.
// Pure data: no React, so the curriculum can be checked in Node (battery-guide.test.ts).

export type StageId = "understand" | "explore" | "model" | "build" | "experiment" | "validate";

/** Evidence labels (scientific integrity, brief §20). EXPERIMENTALLY VALIDATED is never used: no evidence exists. */
export type Evidence =
  | "SIMULATED" | "CONCEPTUAL MODEL" | "REFERENCE-CELL MODEL" | "PHYSICAL BATTERY NOT CONNECTED" | "NUMERICALLY VERIFIED"
  | "SYNTHETIC" | "EDUCATIONAL CALCULATION" | "REPRESENTATIVE PARAMETERS" | "FUTURE CONTRACT" | "REGISTRY GEOMETRY";

/** The interactive experiment a lesson embeds (labs/index.tsx maps each id to a component). */
export type LabId =
  | "twin-maturity" | "orbit-energy" | "fundamentals" | "cell-section" | "sizing"
  | "hardware" | "circuit" | "bench"
  | "characterization" | "coulomb" | "ecm" | "estimation" | "heat" | "pybamm" | "ageing"
  | "architecture" | "engine-walk" | "bms-logic" | "adc" | "telemetry" | "replay" | "app-map"
  | "experiment" | "eclipse" | "orbit-cycling" | "assessment"
  | "verification" | "validation" | "calibration" | "qualification" | "extend";

export interface StageInfo { id: StageId; n: number; title: string; question: string }

export const STAGES: readonly StageInfo[] = [
  { id: "understand", n: 1, title: "Understand", question: "What is a battery digital twin, and why does a satellite need a battery at all?" },
  { id: "explore", n: 2, title: "Explore", question: "What is physically inside the CT-REF-3U battery pack, and how is it wired?" },
  { id: "model", n: 3, title: "Model", question: "Which equations describe the cell, the pack and the network, and where do their parameters come from?" },
  { id: "build", n: 4, title: "Build", question: "How is the software of a battery digital twin put together, from sensor to screen?" },
  { id: "experiment", n: 5, title: "Experiment", question: "What does the model predict for the experiments a battery engineer actually runs?" },
  { id: "validate", n: 6, title: "Validate", question: "How do we know the numbers are right, and what would it take to trust them for a mission?" },
];

export interface LessonInfo {
  n: number;
  slug: string;
  stage: StageId;
  title: string;
  /** One sentence: what we are learning. */
  objective: string;
  /** Why it matters for a satellite. */
  why: string;
  lab: LabId;
  /** Preset of the shared lab, when the lab serves several lessons. */
  preset?: string;
  evidence: readonly Evidence[];
  /** Repository files that implement what the lesson teaches (checked to exist by the tests). */
  sources: readonly string[];
  /** Keys of guide references (references.ts). */
  refs?: readonly string[];
  /** Registry IDs the lesson is about (hardware lessons select them in 3D, schematic and inspector). */
  parts?: readonly string[];
}

const ECM = "packages/core/src/eps/battery-ecm.ts";
const PACK = "packages/core/src/battery-twin/pack-twin.ts";
const NET = "packages/core/src/battery-twin/network.ts";
const CIRCUIT = "packages/core/src/battery-twin/circuit.ts";
const REG = "packages/core/src/hardware/registry.ts";
const PARAMS = "packages/core/src/eps/parameters.ts";
const SIM = "packages/core/src/simulate.ts";
const BMS_PARTS = ["battery:U1", "battery:Q1", "battery:Q2", "battery:F1", "battery:R1", "battery:R2", "battery:R3", "battery:Q3", "battery:Q4", "battery:RT1", "battery:RT2", "battery:HTR1", "battery:C1", "battery:C2"] as const;

export const LESSONS: readonly LessonInfo[] = [
  // ---------------------------------------------------------------- 01 Understand
  { n: 1, slug: "what-is-a-battery-digital-twin", stage: "understand", title: "What is a Battery Digital Twin?", lab: "twin-maturity",
    objective: "Tell a model, a simulation, an emulation, a digital shadow and a physically synchronised digital twin apart, and place CubeTwin's battery on that scale.",
    why: "A spacecraft team decides from the twin's numbers. Knowing whether those numbers come from equations alone or from the flying battery decides how much they can be trusted.",
    evidence: ["CONCEPTUAL MODEL", "PHYSICAL BATTERY NOT CONNECTED"], sources: ["packages/core/src/battery-twin/contract.ts", PACK], refs: ["Kritzinger2018", "NASEM2024", "NASA-STD-7009B"] },
  { n: 2, slug: "why-satellites-need-batteries", stage: "understand", title: "Why satellites need batteries", lab: "orbit-energy",
    objective: "Follow energy from the solar array through the power system into the battery and out to the loads, through one orbit of sunlight and eclipse.",
    why: "In low Earth orbit the Sun disappears for a large part of every orbit; the battery alone keeps the computer, radio and attitude control alive until sunrise.",
    evidence: ["SIMULATED"], sources: [SIM, "packages/core/src/battery.ts", "packages/core/src/eclipse.ts"], refs: ["SST-SoA", "Rickman2023"] },
  { n: 3, slug: "battery-fundamentals", stage: "understand", title: "Battery fundamentals", lab: "fundamentals",
    objective: "Use voltage, current, charge, capacity, energy, power, internal resistance, C-rate, SOC, SOH, depth of discharge and efficiency with their units.",
    why: "Every later lesson, and every power budget review, is written in these quantities. A unit slip between Ah and Wh is a classic budget error.",
    evidence: ["EDUCATIONAL CALCULATION", "SIMULATED"], sources: ["packages/core/src/battery-twin/quantities.ts", "packages/core/src/battery-lab.ts"] },
  { n: 4, slug: "lithium-ion-operation", stage: "understand", title: "How a lithium-ion cell works", lab: "cell-section",
    objective: "Describe what the anode, cathode, electrolyte, separator and current collectors do, and which way ions and electrons move in charge and discharge.",
    why: "The limits a BMS enforces (voltage window, cold-charge blocking, current limits) exist because of what happens inside the cell.",
    evidence: ["CONCEPTUAL MODEL"], sources: [REG, "packages/three/src/hardware/Assemblies.tsx"], refs: ["Doyle1993", "Chen2020"], parts: ["battery:B1", "battery:B1#jelly-roll", "battery:B1#can", "battery:B1#cap"] },
  { n: 5, slug: "satellite-battery-requirements", stage: "understand", title: "Satellite battery requirements", lab: "sizing",
    objective: "Turn a mission (orbit, loads, eclipse, lifetime) into battery requirements, and check them against the CT-REF-3U reference pack's stated assumptions.",
    why: "A battery that is too small browns out in eclipse; one that is too large wastes mass and volume a CubeSat does not have.",
    evidence: ["EDUCATIONAL CALCULATION", "SIMULATED"], sources: ["packages/core/src/eclipse.ts", "packages/core/src/orbit.ts", "spec/parameters/reference-3u.json"], refs: ["SST-SoA", "CDS 14.1"] },

  // ---------------------------------------------------------------- 02 Explore
  { n: 6, slug: "battery-cell-anatomy", stage: "explore", title: "Battery cell anatomy", lab: "hardware", preset: "cell",
    objective: "Inspect the 18650 cell of the reference pack: can, cap, jelly roll, terminals and what each does electrically.",
    why: "Cell format sets the pack's mass, volume, heat paths and how it is held against launch vibration.",
    evidence: ["REGISTRY GEOMETRY", "CONCEPTUAL MODEL"], sources: [REG, "packages/three/src/hardware/Assemblies.tsx"], refs: ["SST-SoA"], parts: ["battery:B1", "battery:B1#jelly-roll", "battery:B1#can", "battery:B1#cap", "battery:B2"] },
  { n: 7, slug: "cubesat-battery-pack-architecture", stage: "explore", title: "CubeSat battery pack architecture", lab: "hardware", preset: "pack",
    objective: "Explore the two-cell series pack: cells, interconnect strips, cradles, the board, connectors and the stack headers.",
    why: "The pack is where cells become a spacecraft subsystem: series voltage, mechanical retention and the connection to the power bus.",
    evidence: ["REGISTRY GEOMETRY"], sources: [REG, "packages/core/src/hardware/layout.ts", CIRCUIT], parts: ["battery", "battery:B1", "battery:B2", "battery/strip-1", "battery/strip-2", "battery/strip-3", "battery/holder-1", "battery/holder-2", "battery:J1", "battery:J901", "battery:J902"] },
  { n: 8, slug: "battery-management-system", stage: "explore", title: "Battery management system", lab: "hardware", preset: "bms",
    objective: "Explore each BMS part of the reference design: controller, protection MOSFETs, fuse, shunt, balancing resistors and switches, thermistors and heater.",
    why: "The BMS is the last line of protection between a cell fault and the loss of the spacecraft's power.",
    evidence: ["REGISTRY GEOMETRY", "SIMULATED"], sources: [REG, ECM, CIRCUIT], parts: [...BMS_PARTS] },
  { n: 9, slug: "electrical-connections-and-current-flow", stage: "explore", title: "Electrical connections and current flow", lab: "circuit",
    objective: "Trace the pack's current path through cells, strips, shunt, FETs and fuse, and see it follow the modelled connectivity in each BMS state.",
    why: "Knowing which element carries which current is how protection, sensing and heat are reasoned about, and how a single open FET removes the whole pack.",
    evidence: ["SIMULATED", "REGISTRY GEOMETRY"], sources: [CIRCUIT, "packages/experience/src/battery-twin/CircuitView.tsx", PACK], parts: ["battery:Q1", "battery:Q2", "battery:R1", "battery:F1", "battery:B1", "battery:B2", "battery/strip-1"] },
  { n: 10, slug: "multi-pack-architecture", stage: "explore", title: "Multi-pack architecture", lab: "bench", preset: "sharing",
    objective: "Run one to four packs in parallel on the virtual laboratory bench and read branch currents, imbalance, isolation and energy accounting.",
    why: "Parallel strings add capacity and redundancy, but they also share current unequally and can charge each other: effects a single-pack model never shows.",
    evidence: ["SIMULATED", "NUMERICALLY VERIFIED"], sources: [NET, "packages/core/src/battery-twin/network-export.ts", "spec/models/battery-network.md"] },

  // ---------------------------------------------------------------- 03 Model
  { n: 11, slug: "battery-characterization", stage: "model", title: "Battery characterization", lab: "characterization",
    objective: "See how capacity, the OCV–SOC curve and the resistances of a cell are measured, and recover them from a pulse test.",
    why: "A model is only as good as its parameters. Every parameter of a twin must trace to a measurement, a datasheet or a stated assumption.",
    evidence: ["SIMULATED", "REPRESENTATIVE PARAMETERS"], sources: ["packages/core/src/battery-lab.ts", "packages/core/src/ecm-estimation.ts", "spec/parameters/ocv-lgm50-chen2020.json", PARAMS], refs: ["Chen2020"] },
  { n: 12, slug: "battery-mathematical-fundamentals", stage: "model", title: "Battery mathematical fundamentals", lab: "coulomb",
    objective: "Write Ohm's law, power, energy, Coulomb counting, charge and energy conservation and the sign convention, with units, and check them against the engine.",
    why: "Sign and unit errors are the most frequent defects in battery software; conservation laws are how they are caught.",
    evidence: ["SIMULATED", "NUMERICALLY VERIFIED"], sources: [ECM, PACK, "packages/core/src/battery-twin/export.ts"] },
  { n: 13, slug: "equivalent-circuit-model", stage: "model", title: "Equivalent circuit model", lab: "ecm",
    objective: "Build the Thévenin cell (OCV, R0, one RC pair), change its parameters and watch terminal voltage, overpotential and heat respond.",
    why: "The equivalent circuit is fast enough for on-board estimation and for months of simulated orbits, which is why most BMS software uses it.",
    evidence: ["SIMULATED", "REPRESENTATIVE PARAMETERS"], sources: [ECM, "packages/core/src/ecm-estimation.ts"], refs: ["Chen2020"] },
  { n: 14, slug: "state-of-charge-and-health", stage: "model", title: "State of charge and state of health", lab: "estimation",
    objective: "Compare Coulomb counting, OCV look-up and an extended Kalman filter on noisy, biased measurements of a simulated cell.",
    why: "No sensor measures SOC. The spacecraft's operators see an estimate, and its error decides how much reserve must be held back.",
    evidence: ["SYNTHETIC", "SIMULATED"], sources: ["packages/core/src/ecm-estimation.ts", "packages/core/src/estimation.ts"] },
  { n: 15, slug: "electrical-network-solver", stage: "model", title: "Electrical network solver", lab: "bench", preset: "solver",
    objective: "See how Kirchhoff's laws are solved for parallel packs by Newton iteration, with event handling and residuals you can read.",
    why: "When packs differ, current never splits equally. A solver that assumes it would hide the pack that is about to trip.",
    evidence: ["SIMULATED", "NUMERICALLY VERIFIED"], sources: [NET, "spec/models/battery-network.md"] },
  { n: 16, slug: "thermal-modelling", stage: "model", title: "Thermal modelling", lab: "heat",
    objective: "Compute the heat a cell generates in R0 and R1, bound its temperature rise, and see why the twin treats temperature as an input.",
    why: "In vacuum there is no air to carry heat away; a battery's temperature is set by conduction to the structure and by radiation, and it limits both charging and life.",
    evidence: ["SIMULATED", "EDUCATIONAL CALCULATION", "REPRESENTATIVE PARAMETERS"], sources: [ECM, "packages/core/src/battery-ageing.ts"], refs: ["Bernardi1985", "Rickman2023"] },
  { n: 17, slug: "electrochemical-modelling-with-pybamm", stage: "model", title: "Electrochemical modelling with PyBaMM", lab: "pybamm",
    objective: "Compare the equivalent circuit, single particle, single particle with electrolyte and Doyle–Fuller–Newman models, and run them through the optional local service.",
    why: "Physics-based models predict what an equivalent circuit cannot (lithium plating risk, concentration limits), at a cost in parameters and computing time.",
    evidence: ["REFERENCE-CELL MODEL"], sources: ["python/battery_service/engine.py", "python/battery_service/server.py", "packages/core/src/battery-twin/research-client.ts"], refs: ["Sulzer2021", "Doyle1993", "Marquis2019", "Chen2020", "PyBaMM-docs"] },
  { n: 18, slug: "model-fidelity-and-degradation", stage: "model", title: "Model fidelity and degradation", lab: "ageing",
    objective: "See capacity fade and resistance growth from a stated semi-empirical ageing model, with its uncertainty, and what they do to deliverable energy.",
    why: "A battery sized for launch must still carry the spacecraft through its last eclipse at end of life.",
    evidence: ["REPRESENTATIVE PARAMETERS", "SIMULATED"], sources: ["packages/core/src/battery-ageing.ts", "packages/core/src/battery-lab.ts"], refs: ["Schmalstieg2014"] },

  // ---------------------------------------------------------------- 04 Build
  { n: 19, slug: "complete-digital-twin-architecture", stage: "build", title: "Complete digital twin architecture", lab: "architecture",
    objective: "Walk the chain from the physical battery to the twin's screen, block by block, with each block's inputs, outputs, status and source code.",
    why: "A twin is a system. Its weakest block (often data validation or synchronisation, not the physics) sets how far its numbers can be trusted.",
    evidence: ["CONCEPTUAL MODEL", "PHYSICAL BATTERY NOT CONNECTED"], sources: ["packages/core/src/battery-twin/contract.ts", PACK, NET, "packages/core/src/battery-twin/research-client.ts"] },
  { n: 20, slug: "build-the-battery-simulation-engine", stage: "build", title: "Build the battery simulation engine", lab: "engine-walk",
    objective: "Implement a cell model from scratch: parameters, state, an exact time step, voltage, charge and energy, then run it.",
    why: "Owning the time step is owning the accuracy: the engine's closed-form step is why its energy ledger closes to rounding.",
    evidence: ["SIMULATED", "NUMERICALLY VERIFIED"], sources: [ECM, "packages/core/src/battery-lab.ts", PACK] },
  { n: 21, slug: "build-the-battery-pack-and-bms", stage: "build", title: "Build the battery pack and BMS", lab: "bms-logic",
    objective: "Compose cells into a pack and drive the BMS state machine with voltages, currents and temperatures you choose.",
    why: "Protection logic with hysteresis and latching is where a twin and the flight BMS most often disagree.",
    evidence: ["SIMULATED", "NUMERICALLY VERIFIED"], sources: [ECM, PACK, NET, "packages/core/src/eps/battery-ecm.test.ts"] },
  { n: 22, slug: "embedded-firmware-and-sensors", stage: "build", title: "Embedded firmware and sensors", lab: "adc",
    objective: "See how voltage, current and temperature become numbers: shunt, amplifier, ADC resolution, sampling and calibration.",
    why: "Measurement resolution and offset set a floor on every estimate the ground sees.",
    evidence: ["EDUCATIONAL CALCULATION", "SIMULATED", "PHYSICAL BATTERY NOT CONNECTED"], sources: [REG, PACK] },
  { n: 23, slug: "mqtt-and-telemetry", stage: "build", title: "MQTT and telemetry", lab: "telemetry",
    objective: "Design a read-only telemetry contract and see how duplicate, missing, stale and out-of-order messages are classified.",
    why: "A twin fed by bad data is worse than no twin; the data contract is where trust is engineered.",
    evidence: ["FUTURE CONTRACT", "SIMULATED", "PHYSICAL BATTERY NOT CONNECTED"], sources: ["packages/experience/src/battery-guide/telemetry.ts", "packages/core/src/battery-twin/contract.ts"] },
  { n: 24, slug: "physical-to-digital-synchronization", stage: "build", title: "Physical-to-digital synchronisation", lab: "replay",
    objective: "Replay a recorded current profile through the model, compare voltages and compute residuals.",
    why: "Residuals between measurement and model are the twin's main output in operation: they reveal drift, ageing and faults.",
    evidence: ["SIMULATED", "SYNTHETIC", "PHYSICAL BATTERY NOT CONNECTED"], sources: ["packages/experience/src/battery-guide/metrics.ts", "packages/core/src/battery-twin/export.ts", ECM] },
  { n: 25, slug: "build-the-complete-application", stage: "build", title: "Build the complete application", lab: "app-map",
    objective: "See how the downloadable application is organised: engine, rendering, user interface, optional PyBaMM service, tests and packaging.",
    why: "Separating the scientific engine from the interface is what lets the same equations run in a browser, a test and a ground system.",
    evidence: ["SIMULATED"], sources: [PACK, "packages/experience/src/battery-twin/BatteryTwin.tsx", "packages/three/src/HardwareStage.tsx", "scripts/build-battery-release.mjs"] },

  // ---------------------------------------------------------------- 05 Experiment
  { n: 26, slug: "constant-current-discharge", stage: "experiment", title: "Constant-current discharge", lab: "experiment", preset: "discharge",
    objective: "Discharge the pack at constant current and read voltage, current, SOC, energy, heat and BMS events on one time axis.",
    why: "The constant-current discharge is the reference test of every battery: capacity, energy and the voltage knee all come from it.",
    evidence: ["SIMULATED"], sources: [PACK, ECM] },
  { n: 27, slug: "cc-cv-charging", stage: "experiment", title: "CC/CV charging", lab: "experiment", preset: "cccv",
    objective: "Charge at constant current to 4.2 V per cell, hold the voltage and watch the current taper to termination.",
    why: "In orbit the battery must be refilled in the sunlit part of every orbit; the CV phase decides how full it gets.",
    evidence: ["SIMULATED"], sources: [ECM, PACK] },
  { n: 28, slug: "pulse-load-experiment", stage: "experiment", title: "Pulse-load experiment", lab: "experiment", preset: "pulse",
    objective: "Apply current pulses, measure the instantaneous drop, the polarisation build-up and the recovery.",
    why: "Spacecraft loads are bursts (radio, actuators); the transient sag, not the average, can trip under-voltage.",
    evidence: ["SIMULATED"], sources: [ECM, PACK] },
  { n: 29, slug: "satellite-eclipse-survival", stage: "experiment", title: "Satellite eclipse survival", lab: "eclipse",
    objective: "Compute the energy an eclipse removes for any orbit and load, compare it with what the battery holds, and read the reserve margin.",
    why: "Eclipse length depends on altitude and the Sun's angle to the orbit; a single fixed value is wrong for most orbits.",
    evidence: ["SIMULATED", "EDUCATIONAL CALCULATION"], sources: ["packages/core/src/eclipse.ts", PACK, "packages/core/src/battery.ts"], refs: ["Rickman2023"] },
  { n: 30, slug: "orbital-charge-discharge-cycling", stage: "experiment", title: "Orbital charge/discharge cycling", lab: "orbit-cycling",
    objective: "Run the mission engine over many orbits and watch the battery cycle between sunlight charging and eclipse discharge.",
    why: "Thousands of shallow cycles per year, not one deep discharge, decide a LEO battery's life.",
    evidence: ["SIMULATED"], sources: [SIM, "packages/core/src/battery.ts", "spec/parameters/reference-3u.scenarios.json"] },
  { n: 31, slug: "payload-peak-load-operation", stage: "experiment", title: "Payload peak-load operation", lab: "experiment", preset: "peak",
    objective: "Drive the pack with a load profile built from the reference mission's loads, including a radio burst, and read voltage sag and protection margins.",
    why: "Peak loads stack: a downlink during a payload run can draw several times the average.",
    evidence: ["SIMULATED", "EDUCATIONAL CALCULATION"], sources: [PACK, "spec/parameters/reference-3u.json"] },
  { n: 32, slug: "cell-imbalance-and-pack-isolation", stage: "experiment", title: "Cell imbalance and pack isolation", lab: "bench", preset: "isolation",
    objective: "Give one cell a lower SOC and watch its pack's BMS trip, isolate the pack and shift its current to the others.",
    why: "One weak cell can remove a whole string; redundancy works only if the remaining packs can carry the load.",
    evidence: ["SIMULATED", "NUMERICALLY VERIFIED"], sources: [NET, ECM] },
  { n: 33, slug: "thermal-and-ageing-scenarios", stage: "experiment", title: "Thermal and ageing scenarios", lab: "experiment", preset: "aged",
    objective: "Run the pack with aged, cold cells (capacity and resistance from the ageing model) and see the effect on delivered energy and protection.",
    why: "Cold and old is the worst case: less capacity and more sag at the same time, usually at end of life.",
    evidence: ["SIMULATED", "REPRESENTATIVE PARAMETERS"], sources: ["packages/core/src/battery-ageing.ts", NET, ECM] },
  { n: 34, slug: "satellite-mission-energy-assessment", stage: "experiment", title: "Satellite mission energy assessment", lab: "assessment",
    objective: "Combine the orbit engine, the circuit model and the ageing model into one energy assessment with explicit assumptions.",
    why: "This is the question a mission review asks. Answering it honestly includes stating what was not modelled.",
    evidence: ["SIMULATED", "REPRESENTATIVE PARAMETERS"], sources: [SIM, PACK, "packages/core/src/battery-ageing.ts"] },

  // ---------------------------------------------------------------- 06 Validate
  { n: 35, slug: "scientific-software-verification", stage: "validate", title: "Scientific software verification", lab: "verification",
    objective: "Run conservation, residual and convergence checks on the engine in your browser, and see the automated tests behind them.",
    why: "Verification answers 'are the equations solved correctly?' and must come before any comparison with hardware.",
    evidence: ["NUMERICALLY VERIFIED", "SIMULATED"], sources: ["packages/core/src/battery-twin/battery-twin.test.ts", "packages/core/src/battery-twin/network.test.ts", "packages/core/src/eps/battery-ecm.test.ts"], refs: ["NASA-STD-7009B"] },
  { n: 36, slug: "experimental-validation", stage: "validate", title: "Experimental validation", lab: "validation",
    objective: "Compare predicted and 'measured' voltage with RMSE, mean and maximum absolute error, and learn what a real validation dataset needs.",
    why: "Validation answers 'are these the right equations for this battery?'. Without measured data from the physical pack, it has not been done.",
    evidence: ["SYNTHETIC", "SIMULATED", "PHYSICAL BATTERY NOT CONNECTED"], sources: ["packages/experience/src/battery-guide/metrics.ts", "packages/core/src/ecm-estimation.ts"], refs: ["NASA-STD-7009B"] },
  { n: 37, slug: "model-calibration-and-uncertainty", stage: "validate", title: "Model calibration and uncertainty", lab: "calibration",
    objective: "Fit R0 and R1 to noisy pulse data by least squares, repeat with new noise, and see the parameter uncertainty.",
    why: "A fitted parameter without its uncertainty cannot support a margin; acceptance thresholds must come from mission requirements and evidence.",
    evidence: ["SYNTHETIC", "SIMULATED"], sources: ["packages/core/src/fit.ts", "packages/core/src/ecm-estimation.ts"] },
  { n: 38, slug: "spacecraft-qualification-considerations", stage: "validate", title: "Spacecraft qualification considerations", lab: "qualification",
    objective: "Distinguish numerical verification, laboratory validation, engineering-model tests, environmental tests, qualification and flight acceptance.",
    why: "A battery flies only after environmental and safety testing; no simulation replaces it.",
    evidence: ["CONCEPTUAL MODEL"], sources: ["documentation/B0-ASSUMPTIONS-AND-LIMITATIONS.md"], refs: ["GEVS", "NASA-STD-7009B", "CDS 14.1", "SST-SoA"] },
  { n: 39, slug: "extend-your-own-battery-digital-twin", stage: "validate", title: "Extend your own Battery Digital Twin", lab: "extend",
    objective: "Download the standalone application, run it, give it your own battery's parameters and data, and package a reproducible research release.",
    why: "A twin becomes useful when it describes your battery: that starts with your parameters and your measurements.",
    evidence: ["SIMULATED"], sources: [PARAMS, "standalone/battery/README.md", "scripts/build-battery-release.mjs"] },
];

export const GUIDE_PATH = "/subsystems/battery/build";
export const TWIN_PATH = "/subsystems/battery";

export const lessonBySlug = (slug: string) => LESSONS.find((l) => l.slug === slug) ?? null;
export const lessonsOf = (stage: StageId) => LESSONS.filter((l) => l.stage === stage);
export const stageOf = (id: StageId) => STAGES.find((s) => s.id === id)!;
export const lessonHref = (l: LessonInfo, query = "") => `${GUIDE_PATH}/${l.slug}${query}`;
export function neighbours(slug: string): { prev: LessonInfo | null; next: LessonInfo | null } {
  const i = LESSONS.findIndex((l) => l.slug === slug);
  return { prev: i > 0 ? LESSONS[i - 1]! : null, next: i >= 0 && i < LESSONS.length - 1 ? LESSONS[i + 1]! : null };
}
/** The lesson a guide path names, "overview" for the guide's root, null for an unknown lesson. */
export function routeOf(pathname: string): { kind: "overview" } | { kind: "lesson"; lesson: LessonInfo } | { kind: "missing"; slug: string } {
  const p = pathname.replace(/\/+$/, "");
  if (p === GUIDE_PATH || p === "") return { kind: "overview" };
  const slug = p.startsWith(`${GUIDE_PATH}/`) ? decodeURIComponent(p.slice(GUIDE_PATH.length + 1)) : p;
  const l = lessonBySlug(slug);
  return l ? { kind: "lesson", lesson: l } : { kind: "missing", slug };
}
/** The twin's address for a workspace, keeping the bench size the reader came with (?packs=). */
export function twinHref(ws: "hardware" | "operate", packs: number | null, part?: string): string {
  const q = `?ws=${ws}${packs && packs > 1 ? `&packs=${packs}` : ""}`;
  return `${TWIN_PATH}${q}${part ? `#${encodeURIComponent(part)}` : ""}`;
}
