// Scientific model registry: one credibility card per model. The cards mirror
// the front matter of spec/models/*.md (a test checks id and version agree), and
// are what the inspector, the Keynote details overlay and the lesson show.

export type VerificationStatus = "specified" | "verified (G2)" | "integrated (G3)";

export interface ModelCard {
  id: string;
  name: string;
  version: string;
  spec: string;
  sourceTs: string;
  sourcePy: string;
  intendedUse: string;
  equations: string[]; // LaTeX
  assumptions: string[];
  limitations: string[];
  verification: VerificationStatus;
  validation: "none";
  references: string[];
}

const V: VerificationStatus = "verified (G2)";

export const MODEL_REGISTRY: readonly ModelCard[] = [
  {
    id: "orbit.circular.l1", name: "Circular two-body orbit", version: "1.0.0",
    spec: "spec/models/orbit.md", sourceTs: "packages/core/src/orbit.ts", sourcePy: "python/cubesat_twin/orbit.py",
    intendedUse: "Geometry for sunlight, eclipse, attitude and albedo of a LEO CubeSat",
    equations: ["T = 2\\pi\\sqrt{a^3/\\mu}", "v = \\sqrt{\\mu/a}", "u(t) = u_0 + n t"],
    assumptions: ["Spherical Earth of radius 6378.137 km (WGS-84 equatorial radius in a spherical model)", "Two-body gravity, circular orbit"],
    limitations: ["No J2: the orbit plane does not precess", "No drag, no eccentricity"],
    verification: V, validation: "none", references: ["WGS84"],
  },
  {
    id: "environment.sun.l1", name: "Sun direction", version: "1.0.0",
    spec: "spec/models/sun.md", sourceTs: "packages/core/src/sun.ts", sourcePy: "python/cubesat_twin/sun.py",
    intendedUse: "Sun direction and irradiance for power, eclipse and thermal loads",
    equations: ["L = q + 1.915^\\circ \\sin g + 0.020^\\circ \\sin 2g", "\\hat{s} = (\\cos L,\\ \\cos\\varepsilon\\sin L,\\ \\sin\\varepsilon\\sin L)", "\\hat{s}_\\beta = \\cos\\beta\\,\\hat{P} + \\sin\\beta\\,\\hat{h}"],
    assumptions: ["USNO approximate solar coordinates (about 1 arcminute)", "Beta mode: Sun fixed in inertial space"],
    limitations: ["No light-time, nutation or parallax"],
    verification: V, validation: "none", references: ["USNO-Sun", "USNO-Seasons", "KoppLean2011"],
  },
  {
    id: "environment.eclipse.cylindrical.l1", name: "Cylindrical Earth shadow", version: "1.0.0",
    spec: "spec/models/eclipse.md", sourceTs: "packages/core/src/eclipse.ts", sourcePy: "python/cubesat_twin/eclipse.py",
    intendedUse: "Sunlight and eclipse state",
    equations: ["\\text{shadow} \\iff \\mathbf{r}\\cdot\\hat{s} < 0 \\ \\wedge\\ |\\mathbf{r} - (\\mathbf{r}\\cdot\\hat{s})\\hat{s}| < R_E", "f = \\frac{1}{\\pi}\\arccos\\frac{\\sqrt{h^2 + 2R_E h}}{a\\cos\\beta}"],
    assumptions: ["Cylindrical umbra, no penumbra, no atmosphere"],
    limitations: ["Penumbra (about 10 s per transition in LEO) ignored"],
    verification: V, validation: "none", references: ["Rickman2023"],
  },
  {
    id: "attitude.kinematic.l1", name: "Kinematic attitude modes", version: "1.0.0",
    spec: "spec/models/attitude.md", sourceTs: "packages/core/src/spacecraft.ts", sourcePy: "python/cubesat_twin/spacecraft.py",
    intendedUse: "Body orientation for solar power, thermal absorption and rendering",
    equations: ["R_{b\\to i} = [\\hat{x}\\ \\hat{y}\\ \\hat{z}]", "\\overline{A_{proj}} = A_{tot}/4 \\ \\text{(tumbling, Cauchy)}"],
    assumptions: ["Attitude prescribed by mode; instantaneous slews"],
    limitations: ["No dynamics, pointing error or wheel saturation", "Tumbling is an orientation average, not a trajectory"],
    verification: V, validation: "none", references: [],
  },
  {
    id: "solar.body-mounted.l1", name: "Body-mounted solar array", version: "1.0.0",
    spec: "spec/models/solar.md", sourceTs: "packages/core/src/solar.ts", sourcePy: "python/cubesat_twin/solar.py",
    intendedUse: "Array power of the four cell-covered faces",
    equations: ["P_{pv,k} = S A_{cell,k} \\eta_{cell} \\max(0, \\hat{n}_k\\cdot\\hat{s})(1-\\text{shadow})", "P_{bus} = \\eta_{conv} \\sum_k P_{pv,k}"],
    assumptions: ["Direct beam only; constant cell efficiency"],
    limitations: ["No temperature coefficient (L2), no I–V curve (L3), no albedo on cells"],
    verification: V, validation: "none", references: ["KoppLean2011", "SST-SoA"],
  },
  {
    id: "battery.energy.l1", name: "Battery energy reservoir", version: "1.0.0",
    spec: "spec/models/battery.md", sourceTs: "packages/core/src/simulate.ts", sourcePy: "python/cubesat_twin/simulate.py",
    intendedUse: "Energy reserve, SOC, curtailed and unmet energy",
    equations: ["\\dot{E} = \\eta_c P_{ch} - P_{dis}/\\eta_d", "SOC = E / (E_{nom}\\,SOH)"],
    assumptions: ["Constant efficiencies; static SOH during a run"],
    limitations: ["No terminal voltage (L2), no temperature or rate effects"],
    verification: V, validation: "none", references: [],
  },
  {
    id: "eps.balance-modes.l1", name: "EPS balance, loads and modes", version: "1.0.0",
    spec: "spec/models/eps.md", sourceTs: "packages/core/src/simulate.ts", sourcePy: "python/cubesat_twin/simulate.py",
    intendedUse: "Bus balance, scheduling and safe-mode behaviour",
    equations: ["P_b = P_{load} - P_{bus}", "P_{bus} = P_{served} + \\text{curtailed} + \\dot{E} + H_{batt}"],
    assumptions: ["Constant load powers per state; scheduled ground contacts"],
    limitations: ["No bus voltage model; contacts not geometric (R3)"],
    verification: V, validation: "none", references: [],
  },
  {
    id: "thermal.one-node.l1", name: "One-node thermal balance", version: "1.0.0",
    spec: "spec/models/thermal.md", sourceTs: "packages/core/src/simulate.ts", sourcePy: "python/cubesat_twin/simulate.py",
    intendedUse: "Indicative mean spacecraft temperature and heater coupling",
    equations: ["C\\,\\dot{T} = Q_{abs} + Q_{alb} + Q_{IR} - \\dot{E} - P_{RF} - \\varepsilon\\sigma A T^4"],
    assumptions: ["Single isothermal node; battery at node temperature; sphere-averaged view factor"],
    limitations: ["Uncalibrated; no internal gradients; not a component temperature or FE result"],
    verification: V, validation: "none", references: ["Rickman2023"],
  },
  {
    id: "runtime.hybrid.l1", name: "Hybrid runtime", version: "1.0.0",
    spec: "spec/models/runtime.md", sourceTs: "packages/core/src/simulate.ts", sourcePy: "python/cubesat_twin/simulate.py",
    intendedUse: "Deterministic coupled simulation with located events",
    equations: ["\\bar{P} = (P_0 + 4P_m + P_1)/6", "T_{n+1} = T_n + \\tfrac{h}{6}(k_1 + 2k_2 + 2k_3 + k_4)"],
    assumptions: ["Fixed base step with event splitting"],
    limitations: ["Threshold events exact only within the averaged-power approximation", "Heater thermostat sampled (delay ≤ Δt)"],
    verification: V, validation: "none", references: ["NASA-STD-7009B"],
  },
];

export const MATURITY_STATEMENT =
  "CubeTwin is a Digital Twin Research Platform at internal maturity M2 (integrated simulation). An operational, asset-specific Digital Twin requires data from an identified physical asset, synchronization and validation for a stated purpose; a physical connection alone does not establish predictive accuracy. Internal maturity levels are not NASA Technology Readiness Levels.";

/** Couplings between models: what flows along each edge of the model graph (Keynote slide 6). */
export const MODEL_COUPLINGS: readonly { from: string; to: string; quantity: string }[] = [
  { from: "orbit.circular.l1", to: "environment.eclipse.cylindrical.l1", quantity: "position r (m)" },
  { from: "environment.sun.l1", to: "environment.eclipse.cylindrical.l1", quantity: "Sun direction ŝ" },
  { from: "orbit.circular.l1", to: "attitude.kinematic.l1", quantity: "r, v" },
  { from: "environment.sun.l1", to: "attitude.kinematic.l1", quantity: "ŝ" },
  { from: "attitude.kinematic.l1", to: "solar.body-mounted.l1", quantity: "face normals n̂ₖ" },
  { from: "environment.eclipse.cylindrical.l1", to: "solar.body-mounted.l1", quantity: "shadow (0/1)" },
  { from: "environment.sun.l1", to: "solar.body-mounted.l1", quantity: "irradiance S (W/m²)" },
  { from: "solar.body-mounted.l1", to: "eps.balance-modes.l1", quantity: "P_bus (W)" },
  { from: "eps.balance-modes.l1", to: "battery.energy.l1", quantity: "request P_b (W)" },
  { from: "battery.energy.l1", to: "eps.balance-modes.l1", quantity: "SOC threshold events" },
  { from: "battery.energy.l1", to: "thermal.one-node.l1", quantity: "Ė (W)" },
  { from: "solar.body-mounted.l1", to: "thermal.one-node.l1", quantity: "absorbed sunlight (W)" },
  { from: "thermal.one-node.l1", to: "eps.balance-modes.l1", quantity: "T (heater, sampled)" },
];
