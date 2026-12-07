// The CT-REF-3U as a thermal network (lesson 23). The engine's mission run keeps ONE node for the
// whole spacecraft (thermal.ts); this module splits that node into the six outer faces, the frame
// that joins them (rails, side frames, ribs) and the inside (boards, battery, wheels, payload), and
// drives the network with the engine's own orbit, shadow, attitude and electrical run:
//   · each face absorbs sunlight, albedo and Earth infrared through its own attitude and its own
//     flat-plate view factor to Earth (or, as an option, the sphere factor the one-node engine uses);
//   · the cells' electrical output leaves the face as electricity and is dissipated inside, apart
//     from what is stored in the battery or radiated by the antenna (the engine's heat ledger);
//   · faces are bolted to the frame, the board stack is mounted on the frame, and the inside
//     exchanges radiation with the inner surfaces of the faces.
// The heat capacities split the engine's 3600 J/K in proportion to the hardware registry's masses.
// Conductances and the interior emittance are stated assumptions with ranges, not measurements.
import { R_EARTH, STEFAN_BOLTZMANN as SIGMA } from "./constants";
import { sphereViewFactorToEarth } from "./eclipse";
import { geometryAt, geometryContext, powerAt } from "./geometry";
import { HARDWARE, massProperties } from "./hardware/registry";
import { PC104, STRUCTURE } from "./hardware/layout";
import type { MissionParameters } from "./mission";
import type { SimulationResult } from "./simulate";
import { FACE_IDS, type FaceId } from "./spacecraft";
import { runNetwork, type NetworkLedger, type ThermalLink, type ThermalNetwork, type ThermalNode } from "./thermal-network";
import { dot, norm, scale, type Vec3 } from "./vec";

// #region excerpt:plate-view-factor
/**
 * View factor from one side of a small flat plate to a sphere (Earth): the plate at distance r from
 * the centre of a sphere of radius R, its normal at angle λ from the direction to the centre (nadir).
 * With H = r/R:
 *   λ ≤ acos(1/H)          the whole visible cap is in front of the plate:  F = cos λ / H²
 *   λ ≥ π − acos(1/H)      the sphere is entirely behind the plate:        F = 0
 *   otherwise              the plate's plane cuts the cap:
 *     F = ½ − asin(√(H²−1) / (H sin λ))/π + [cos λ · acos(−√(H²−1) cot λ) − √(H²−1) √(1 − H² cos² λ)] / (π H²)
 * The three pieces join continuously; averaged over all orientations they give the sphere's own
 * factor (1 − √(1 − 1/H²))/2, which is what a one-node model applies to every square metre.
 */
export function plateViewFactorToSphere(rM: number, lambdaRad: number, radius = R_EARTH): number {
  const H = rM / radius;
  if (!(H > 1)) throw new Error("The plate must be outside the sphere.");
  const lam = Math.min(Math.PI, Math.max(0, lambdaRad));
  const lim = Math.acos(1 / H);
  const c = Math.cos(lam);
  if (lam <= lim) return c / (H * H);
  if (lam >= Math.PI - lim) return 0;
  const s = Math.sin(lam), h1 = Math.sqrt(H * H - 1);
  const x = Math.sqrt(Math.max(0, 1 - H * H * c * c));
  const clamp = (v: number) => Math.min(1, Math.max(-1, v));
  return 0.5 - Math.asin(clamp(h1 / (H * s))) / Math.PI + (c * Math.acos(clamp((-h1 * c) / s)) - h1 * x) / (Math.PI * H * H);
}
// #endregion excerpt:plate-view-factor

export type BodyNodeId = FaceId | "frame" | "inside";
export const BODY_NODES: readonly BodyNodeId[] = [...FACE_IDS, "frame", "inside"];

// #region excerpt:capacity-shares
/**
 * Shares of the heat capacity per node, from the hardware registry's part masses: the four long-face
 * panels (solar-px … my), the two end plates, the frame (rails, side frames, ribs) and everything
 * else (boards and their laminates, battery, wheels, magnetorquers, radio, payload, stack rods).
 * Mass shares stand in for heat-capacity shares (one specific heat for all materials, stated).
 */
export function capacityShares(): { share: Record<BodyNodeId, number>; massG: Record<BodyNodeId, number>; totalG: number } {
  const massG = Object.fromEntries(BODY_NODES.map((n) => [n, 0])) as Record<BodyNodeId, number>;
  const PANEL: Record<string, FaceId> = { "solar-px": "+X", "solar-mx": "-X", "solar-py": "+Y", "solar-my": "-Y" };
  const totalG = massProperties().massKg * 1000; // L3 parts and the board laminates
  for (const r of HARDWARE.records) {
    if (r.level !== 3 || !r.mass || !r.geometry.positionMm) continue;
    const root = r.id.split(/[/:#]/)[0]!;
    const face = PANEL[root];
    if (face) massG[face] += r.mass.valueG;
    else if (r.id === "structure/end-plate-pz") massG["+Z"] += r.mass.valueG;
    else if (r.id === "structure/end-plate-mz") massG["-Z"] += r.mass.valueG;
    else if (/^structure\/(rail|side-frame|rib)-/.test(r.id)) massG.frame += r.mass.valueG;
  }
  massG.inside = totalG - BODY_NODES.filter((n) => n !== "inside").reduce((s, n) => s + massG[n], 0);
  const share = Object.fromEntries(BODY_NODES.map((n) => [n, massG[n] / totalG])) as Record<BodyNodeId, number>;
  return { share, massG, totalG };
}
// #endregion excerpt:capacity-shares

/** Envelope of the board stack: the PC/104 outline over the length between the end plates, m². */
export const INSIDE_AREA_M2 = (() => {
  const a = PC104.lengthMm / 1000, b = PC104.widthMm / 1000, L = (2 * STRUCTURE.endPlateInnerZ) / 1000;
  return 2 * a * b + 2 * (a + b) * L;
})();

export interface FaceOptics { alpha: number; epsilon: number }

export interface BodySpec {
  /** Conductance of the bolted joint between each face and the frame, W/K. */
  jointWPerK: number;
  /** Conductance between the frame and the inside (stack rods, spacers, mounting), W/K. */
  stackWPerK: number;
  /** Emittance of the inner surfaces (the shell's inner side and the stack). */
  interiorEpsilon: number;
  /** Earth as each face sees it (flat-plate factor) or as the one-node engine sees it (sphere). */
  earth: "faces" | "sphere";
  /** Optical properties per face; default the engine's α and ε on every face. */
  optics?: Partial<Record<FaceId, FaceOptics>>;
}

export const DEFAULT_BODY: BodySpec = { jointWPerK: 1, stackWPerK: 0.3, interiorEpsilon: 0.8, earth: "faces" };

export interface BodyModel {
  net: ThermalNetwork;
  /** Node order of the network (space last). */
  ids: readonly (BodyNodeId | "space")[];
  areaM2: Record<FaceId, number>;
  optics: Record<FaceId, FaceOptics>;
  capacity: Record<BodyNodeId, number>;
  /** Interior radiative exchange factor, shell ↔ stack, m² (split over the faces by area). */
  interiorExchangeM2: number;
}

// #region excerpt:body-network
/**
 * The network: six faces, frame, inside, and deep space at 0 K (the engine's one node also radiates
 * to 0 K). Links: each face radiates to space (ε A); each face is bolted to the frame (G_joint); the
 * frame carries the stack (G_stack); the stack and the inner side of the shell exchange radiation as
 * a two-surface enclosure, R = A_in / (1/ε + (A_in/A_shell)(1/ε − 1)), shared over the faces by area.
 */
export function bodyNetwork(params: MissionParameters, spec: BodySpec): BodyModel {
  const [x, y, z] = params.structure.dimensions;
  const areaM2: Record<FaceId, number> = { "+X": y * z, "-X": y * z, "+Y": x * z, "-Y": x * z, "+Z": x * y, "-Z": x * y };
  const optics = Object.fromEntries(FACE_IDS.map((f) => [f, spec.optics?.[f] ?? { alpha: params.thermal.absorptivity, epsilon: params.thermal.emissivity }])) as Record<FaceId, FaceOptics>;
  const { share } = capacityShares();
  const capacity = Object.fromEntries(BODY_NODES.map((n) => [n, params.thermal.heatCapacity * share[n]])) as Record<BodyNodeId, number>;
  const shell = FACE_IDS.reduce((s, f) => s + areaM2[f], 0);
  const e = spec.interiorEpsilon;
  const interiorExchangeM2 = e > 0 ? INSIDE_AREA_M2 / (1 / e + (INSIDE_AREA_M2 / shell) * (1 / e - 1)) : 0;
  const nodes: ThermalNode[] = [
    ...BODY_NODES.map((n) => ({ id: n, label: n, capacityJPerK: capacity[n] })),
    { id: "space", label: "deep space", capacityJPerK: 0, fixedK: 0 },
  ];
  const links: ThermalLink[] = [];
  for (const f of FACE_IDS) {
    links.push({ kind: "radiation", a: f, b: "space", exchangeM2: optics[f].epsilon * areaM2[f], label: `${f} to space` });
    links.push({ kind: "conduction", a: f, b: "frame", conductanceWPerK: spec.jointWPerK, label: `${f} joint` });
    if (interiorExchangeM2 > 0) links.push({ kind: "radiation", a: "inside", b: f, exchangeM2: (interiorExchangeM2 * areaM2[f]) / shell, label: `inside to ${f}` });
  }
  links.push({ kind: "conduction", a: "frame", b: "inside", conductanceWPerK: spec.stackWPerK, label: "stack mounting" });
  return { net: { nodes, links }, ids: [...BODY_NODES, "space"], areaM2, optics, capacity, interiorExchangeM2 };
}
// #endregion excerpt:body-network

export interface FaceFlux { solarW: number; albedoW: number; infraredW: number; electricalW: number; viewFactor: number; nadirDeg: number }
export interface BodyHeatAt { faces: Record<FaceId, FaceFlux>; insideW: number; shadow: boolean; u: number; totalW: number }

/** Index of the engine sample whose sub-step contains t (samples are in time order). */
function sampleIndex(samples: SimulationResult["samples"], t: number, hint: number): number {
  let i = Math.min(Math.max(0, hint), samples.length - 1);
  if (samples[i]!.t <= t && (i === samples.length - 1 || samples[i + 1]!.t > t)) return i;
  let lo = 0, hi = samples.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (samples[m]!.t <= t) lo = m; else hi = m - 1; }
  i = lo;
  return i;
}

// #region excerpt:face-environment
/**
 * Heat into every node at time t inside the engine sub-step `smp` (see bodyEnvironment). pvFactor: the
 * factor per face the engine applied to the cells' output in that sub-step (lesson 24), default none.
 */
export function sampleHeat(ctx: ReturnType<typeof geometryContext>, model: BodyModel, spec: BodySpec, smp: SimulationResult["samples"][number], t: number, pvFactor?: readonly number[]): BodyHeatAt {
  const S0 = ctx.params.environment;
  const g = geometryAt(ctx, t, smp.attitude);
  // the engine's own shadow state for this sub-step (it located the edges; recomputing the
  // cylinder test here could put an edge a millisecond away from the engine's and smear it)
  const shadow = smp.shadow;
  const pw = powerAt(ctx, g, shadow, pvFactor);
  const lit = shadow ? 0 : 1;
  const rMag = norm(g.r), rHat = scale(g.r, 1 / rMag);
  const Fs = sphereViewFactorToEarth(rMag, R_EARTH);
  const sunNadir = Math.max(0, dot(rHat, g.sunDir));
  const curtail = smp.busW > 1e-12 ? Math.min(1, Math.max(0, smp.curtailedW / smp.busW)) : 0;
  const faces = {} as Record<FaceId, FaceFlux>;
  let totalW = 0;
  ctx.faces.forEach((f, k) => {
    const id = f.id;
    const A = model.areaM2[id], o = model.optics[id];
    const m = g.attitude;
    const n: Vec3 = [
      m[0][0] * f.normalBody[0] + m[0][1] * f.normalBody[1] + m[0][2] * f.normalBody[2],
      m[1][0] * f.normalBody[0] + m[1][1] * f.normalBody[1] + m[1][2] * f.normalBody[2],
      m[2][0] * f.normalBody[0] + m[2][1] * f.normalBody[1] + m[2][2] * f.normalBody[2],
    ];
    const lam = Math.acos(Math.max(-1, Math.min(1, -dot(n, rHat))));
    // tumbling: the engine's statistical attitude; the orientation average of F is the sphere factor
    const F = spec.earth === "sphere" || g.statistical ? Fs : plateViewFactorToSphere(rMag, lam, R_EARTH);
    const solarW = o.alpha * g.irradiance * A * (g.faceCos[k] ?? 0) * lit;
    const albedoW = o.alpha * S0.albedo * g.irradiance * A * F * sunNadir * lit;
    const infraredW = o.epsilon * S0.earthInfrared * A * F;
    const electricalW = (pw.pvPerFaceW[k] ?? 0) * (1 - curtail);
    faces[id] = { solarW, albedoW, infraredW, electricalW, viewFactor: F, nadirDeg: (lam * 180) / Math.PI };
    totalW += solarW + albedoW + infraredW - electricalW;
  });
  const insideW = (smp.pvW - smp.busW) * (1 - curtail) + smp.batteryHeatW + smp.servedW - smp.rfW;
  totalW += insideW;
  return { faces, insideW, shadow, u: g.u, totalW };
}

/**
 * Heat into every node at time t from the engine's run. Per face k (normal n_k from the run's
 * attitude, angle λ_k from nadir):
 *   solar    α_k S A_k max(0, n_k·s)                       (sunlit only)
 *   albedo   α_k a S A_k F_k max(0, r̂·s)                  (sunlit only; the engine's approximation)
 *   infrared ε_k q_IR A_k F_k
 *   minus the electrical power its cells deliver (the run's per-face PV, less what the bus curtailed).
 * Inside: what the electronics dissipate, (PV − bus)(1 − c) + battery loss + (served − RF), from the
 * run's sub-step means. Summed over all nodes this is the engine's own heat ledger term by term
 * (with F_k = the sphere factor it is exactly the one-node input).
 */
export function bodyEnvironment(params: MissionParameters, spec: BodySpec, run: SimulationResult, model: BodyModel = bodyNetwork(params, spec)) {
  const ctx = geometryContext(params);
  let hint = 0;
  const at = (t: number): BodyHeatAt => {
    const i = sampleIndex(run.samples, t, hint);
    hint = i;
    return sampleHeat(ctx, model, spec, run.samples[i]!, t);
  };
  const ids = model.ids;
  let lastT = Number.NaN, last = new Float64Array(ids.length);
  /** Heat per network node (space last, unused), W. */
  const heat = (t: number): Float64Array => {
    if (t === lastT) return last;
    const h = at(t);
    const q = new Float64Array(ids.length);
    ids.forEach((id, j) => {
      if (id === "inside") q[j] = h.insideW;
      else if (id !== "frame" && id !== "space") { const f = h.faces[id]; q[j] = f.solarW + f.albedoW + f.infraredW - f.electricalW; }
    });
    lastT = t; last = q;
    return q;
  };
  return { at, heat };
}
// #endregion excerpt:face-environment

export interface BodyRun {
  t: number[];
  /** Temperature per node at each recorded time, K. */
  T: Record<BodyNodeId, number[]>;
  /** Capacity-weighted mean temperature, K: what a one-node model would call "the" temperature. */
  meanK: number[];
  ledger: NetworkLedger;
  dtS: number;
  model: BodyModel;
}

/**
 * Engine sub-step boundaries where a piecewise input jumps: the eclipse edges, an attitude change,
 * and any step of more than 0.05 W in the inside heat or in the cells' curtailed output (a mode
 * switch, a pass, the battery filling). Between them the inputs are smooth, so the network can take
 * longer steps there; smaller steps in the sub-step means (the slow drift of a smooth input) are
 * left to the integrator.
 */
export function inputJumps(run: SimulationResult, tolW = 0.05): number[] {
  const out: number[] = [];
  const inside = (x: SimulationResult["samples"][number]) => { const c = x.busW > 1e-12 ? Math.min(1, Math.max(0, x.curtailedW / x.busW)) : 0; return [(x.pvW - x.busW) * (1 - c) + x.batteryHeatW + x.servedW - x.rfW, x.pvW * c]; };
  for (let i = 1; i < run.samples.length; i++) {
    const a = run.samples[i - 1]!, b = run.samples[i]!;
    const [qa, ca] = inside(a), [qb, cb] = inside(b);
    if (a.shadow !== b.shadow || a.attitude !== b.attitude || Math.abs(qa! - qb!) > tolW || Math.abs(ca! - cb!) > tolW) out.push(b.t);
  }
  return out;
}

// #region excerpt:body-run
/**
 * Runs the body network over the engine run, every node starting at the engine's initial
 * temperature. The electrical heat is the engine's sub-step means (it switches when the battery
 * fills and curtailment starts, when a pass begins) and sunlight switches at the eclipse edges the
 * engine located: the network therefore steps on the engine's own sub-step boundaries (and at most
 * dtS), so no jump is smeared across a step. TR-BDF2: the thin panels are stiff next to the body.
 */
export function runBody(params: MissionParameters, spec: BodySpec, run: SimulationResult, opts: { dtS?: number; recordEveryS?: number; durationS?: number; breaks?: "jumps" | "every-substep" } = {}): BodyRun {
  const model = bodyNetwork(params, spec);
  const env = bodyEnvironment(params, spec, run, model);
  const durationS = opts.durationS ?? run.params.simulation.duration;
  const out = runNetwork(model.net, {
    T0K: params.thermal.initialTemperature + 273.15, durationS, dtS: opts.dtS ?? 10, heat: env.heat,
    recordEveryS: opts.recordEveryS ?? 60, method: "trbdf2", breaksS: opts.breaks === "every-substep" ? run.samples.map((x) => x.t) : inputJumps(run),
  });
  const T = Object.fromEntries(BODY_NODES.map((n) => [n, [] as number[]])) as Record<BodyNodeId, number[]>;
  const Ctot = BODY_NODES.reduce((s, n) => s + model.capacity[n], 0);
  const meanK: number[] = [];
  for (const smp of out.samples) {
    let m = 0;
    BODY_NODES.forEach((n, j) => { T[n].push(smp.T[j]!); m += model.capacity[n] * smp.T[j]!; });
    meanK.push(m / Ctot);
  }
  return { t: out.samples.map((x) => x.t), T, meanK, ledger: out.ledger, dtS: out.dtS, model };
}
// #endregion excerpt:body-run

// #region excerpt:thermal-modes
/**
 * Natural modes of the network linearised about operating temperatures T (one per free node):
 * C dδT/dt = −L δT, with L the conductance matrix (radiation as 4σR T̄³, T̄ the mean of the two
 * ends; to space 4σR T³). Generalised symmetric eigenproblem L v = λ C v, solved as
 * C^−½ L C^−½ u = λ u by Jacobi rotations. Time constants τ = 1/λ, slowest first. The slowest mode
 * is the whole body warming and cooling together: the one-node model's own time constant.
 */
export function thermalModes(model: BodyModel, TK: Record<BodyNodeId, number> | number): { tauS: number[]; shapes: Record<BodyNodeId, number>[] } {
  const n = BODY_NODES.length;
  const idx = new Map(BODY_NODES.map((id, i) => [id, i] as const));
  const Tof = (id: BodyNodeId) => (typeof TK === "number" ? TK : TK[id]);
  const L = Array.from({ length: n }, () => new Float64Array(n));
  for (const l of model.net.links) {
    const a = idx.get(l.a as BodyNodeId), b = idx.get(l.b as BodyNodeId);
    if (a === undefined && b === undefined) continue;
    let g: number;
    if (l.kind === "conduction") g = l.conductanceWPerK;
    else {
      const Ta = a !== undefined ? Tof(l.a as BodyNodeId) : 0, Tb = b !== undefined ? Tof(l.b as BodyNodeId) : 0;
      const Tm = a !== undefined && b !== undefined ? (Ta + Tb) / 2 : (a !== undefined ? Ta : Tb);
      g = 4 * SIGMA * l.exchangeM2 * Tm ** 3;
    }
    if (a !== undefined) L[a]![a]! += g;
    if (b !== undefined) L[b]![b]! += g;
    if (a !== undefined && b !== undefined) { L[a]![b]! -= g; L[b]![a]! -= g; }
  }
  const s = BODY_NODES.map((id) => 1 / Math.sqrt(model.capacity[id]));
  const M = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => s[i]! * L[i]![j]! * s[j]!));
  const V = Array.from({ length: n }, (_, i) => Float64Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += M[p]![q]! ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const apq = M[p]![q]!;
      if (Math.abs(apq) < 1e-300) continue;
      const theta = (M[q]![q]! - M[p]![p]!) / (2 * apq);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), sn = t * c;
      for (let k = 0; k < n; k++) { const mkp = M[k]![p]!, mkq = M[k]![q]!; M[k]![p] = c * mkp - sn * mkq; M[k]![q] = sn * mkp + c * mkq; }
      for (let k = 0; k < n; k++) { const mpk = M[p]![k]!, mqk = M[q]![k]!; M[p]![k] = c * mpk - sn * mqk; M[q]![k] = sn * mpk + c * mqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k]![p]!, vkq = V[k]![q]!; V[k]![p] = c * vkp - sn * vkq; V[k]![q] = sn * vkp + c * vkq; }
    }
  }
  const order = [...Array(n).keys()].sort((i, j) => M[i]![i]! - M[j]![j]!);
  return {
    tauS: order.map((i) => 1 / M[i]![i]!),
    shapes: order.map((i) => {
      const v = BODY_NODES.map((_, k) => s[k]! * V[k]![i]!);
      const big = v.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0) || 1;
      return Object.fromEntries(BODY_NODES.map((id, k) => [id, v[k]! / big])) as Record<BodyNodeId, number>;
    }),
  };
}
// #endregion excerpt:thermal-modes

/** Biot-like ratio per face: its radiative conductance to space over its joint conductance. */
export function faceBiot(model: BodyModel, spec: BodySpec, TK: number): Record<FaceId, number> {
  return Object.fromEntries(FACE_IDS.map((f) => [f, (4 * SIGMA * model.optics[f].epsilon * model.areaM2[f] * TK ** 3) / spec.jointWPerK])) as Record<FaceId, number>;
}

/** Heat along every link at one moment, W: each face to space, face → frame, face → inside, frame → inside. */
export function bodyFlows(model: BodyModel, T: Record<BodyNodeId, number>) {
  const toSpace = {} as Record<FaceId, number>, joint = {} as Record<FaceId, number>, toInside = {} as Record<FaceId, number>;
  let stack = 0;
  for (const l of model.net.links) {
    const Ta = l.a === "space" ? 0 : T[l.a as BodyNodeId], Tb = l.b === "space" ? 0 : T[l.b as BodyNodeId];
    const f = l.kind === "conduction" ? l.conductanceWPerK * (Ta - Tb) : SIGMA * l.exchangeM2 * (Ta ** 4 - Tb ** 4);
    if (l.b === "space") toSpace[l.a as FaceId] = f;
    else if (l.b === "frame") joint[l.a as FaceId] = f;
    else if (l.a === "inside") toInside[l.b as FaceId] = -f;
    else if (l.a === "frame" && l.b === "inside") stack = f;
  }
  for (const f of FACE_IDS) toInside[f] ??= 0;
  return { toSpace, joint, toInside, stack };
}

/** The Sun and nadir in the body frame at time t of the engine run (for drawings), and the shadow state. */
export function bodyView(params: MissionParameters, run: SimulationResult, t: number) {
  const ctx = geometryContext(params);
  const smp = run.samples[sampleIndex(run.samples, t, 0)]!;
  const g = geometryAt(ctx, t, smp.attitude);
  const m = g.attitude; // body → ECI; its transpose takes ECI to body
  const toBody = (v: Vec3): Vec3 => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]];
  const rMag = norm(g.r);
  return { sun: toBody(g.sunDir), nadir: toBody(scale(g.r, -1 / rMag)), shadow: smp.shadow, statistical: g.statistical, dayBelow: dot(scale(g.r, 1 / rMag), g.sunDir) > 0, attitude: smp.attitude };
}
