// Lumped thermal networks (lessons 22–24). Nodes carry a heat capacity C and one temperature; links
// carry heat between them by conduction, G (T_a − T_b), or by radiation, σ R (T_a⁴ − T_b⁴), where
// R = (ε F A)_eff in m² is the radiative exchange factor. A node may be a fixed-temperature boundary
// (deep space at 0 K, a test chamber shroud). Each free node obeys
//   C_i dT_i/dt = Q_i(t) − Σ_links flow out of i.
// Integration is classical RK4. The energy ledger is accumulated from the same RK4 stages with the
// same weights, so stored = heat in − heat to the boundaries holds to round-off on every step: the
// ledger checks the bookkeeping; accuracy is checked separately against analytic solutions and by
// halving the step. Kelvin throughout. This is the engine's L2 thermal layer for lessons; the L1
// mission run keeps its one-node model (thermal.ts).
import { STEFAN_BOLTZMANN as SIGMA } from "./constants";

export interface ThermalNode {
  id: string;
  label: string;
  /** Heat capacity, J/K (ignored for a fixed node). */
  capacityJPerK: number;
  /** A boundary held at this temperature, K. */
  fixedK?: number;
}

export type ThermalLink =
  | { kind: "conduction"; a: string; b: string; conductanceWPerK: number; label?: string }
  | { kind: "radiation"; a: string; b: string; /** (ε F A)_eff, m² */ exchangeM2: number; label?: string };

export interface ThermalNetwork { nodes: readonly ThermalNode[]; links: readonly ThermalLink[] }

/** Heat applied to every node at time t, W (fixed nodes ignore theirs). */
export type NodeHeat = (t: number) => ArrayLike<number>;

interface Compiled {
  n: number;
  index: Map<string, number>;
  fixed: boolean[];
  C: Float64Array;
  la: Int32Array; lb: Int32Array; lk: Float64Array; rad: boolean[];
}

export function compile(net: ThermalNetwork): Compiled {
  const n = net.nodes.length;
  const index = new Map(net.nodes.map((x, i) => [x.id, i] as const));
  if (index.size !== n) throw new Error("Node ids must be unique.");
  const fixed = net.nodes.map((x) => x.fixedK !== undefined);
  const C = Float64Array.from(net.nodes, (x) => x.capacityJPerK);
  net.nodes.forEach((x, i) => { if (!fixed[i] && !(x.capacityJPerK > 0)) throw new Error(`Node ${x.id} needs a positive heat capacity.`); });
  const m = net.links.length;
  const la = new Int32Array(m), lb = new Int32Array(m), lk = new Float64Array(m), rad: boolean[] = [];
  net.links.forEach((l, k) => {
    const a = index.get(l.a), b = index.get(l.b);
    if (a === undefined || b === undefined) throw new Error(`Link ${l.a}–${l.b} names an unknown node.`);
    la[k] = a; lb[k] = b;
    lk[k] = l.kind === "conduction" ? l.conductanceWPerK : SIGMA * l.exchangeM2;
    rad[k] = l.kind === "radiation";
    if (!(lk[k]! >= 0)) throw new Error(`Link ${l.a}–${l.b} needs a non-negative conductance.`);
  });
  return { n, index, fixed, C, la, lb, lk, rad };
}

// #region excerpt:network-rates
/** Heat flowing along each link from a to b, W. */
export function linkFlows(c: Compiled, T: ArrayLike<number>, out: Float64Array = new Float64Array(c.la.length)): Float64Array {
  for (let k = 0; k < c.la.length; k++) {
    const ta = T[c.la[k]!]!, tb = T[c.lb[k]!]!;
    out[k] = c.rad[k] ? c.lk[k]! * (ta ** 4 - tb ** 4) : c.lk[k]! * (ta - tb);
  }
  return out;
}

/** Net heat into every node, W: applied heat minus what its links carry away. */
export function netHeat(c: Compiled, T: ArrayLike<number>, q: ArrayLike<number>, out: Float64Array = new Float64Array(c.n)): Float64Array {
  for (let i = 0; i < c.n; i++) out[i] = c.fixed[i] ? 0 : (q[i] ?? 0);
  for (let k = 0; k < c.la.length; k++) {
    const a = c.la[k]!, b = c.lb[k]!, ta = T[a]!, tb = T[b]!;
    const f = c.rad[k] ? c.lk[k]! * (ta ** 4 - tb ** 4) : c.lk[k]! * (ta - tb);
    out[a]! -= f; out[b]! += f;
  }
  return out;
}
// #endregion excerpt:network-rates

export interface NetworkSample { t: number; T: Float64Array }
export interface NetworkLedger {
  /** Heat applied to free nodes, J. */
  inJ: number;
  /** Heat received by the fixed boundary nodes, J. */
  toBoundaryJ: number;
  /** Σ C_i (T_i(end) − T_i(0)) over free nodes, J. */
  storedJ: number;
  /** storedJ − (inJ − toBoundaryJ): round-off only. */
  closureJ: number;
}
export interface NetworkRun { samples: NetworkSample[]; ledger: NetworkLedger; steps: number; dtS: number }

/** TR-BDF2 (γ = 2 − √2) written as a stiffly accurate ESDIRK: c = (0, γ, 1), weights b = (√2/4, √2/4, γ/2). */
const GAMMA = 2 - Math.SQRT2;
const TRB = { c2: GAMMA, a21: GAMMA / 2, a22: GAMMA / 2, a31: Math.SQRT2 / 4, a32: Math.SQRT2 / 4, a33: GAMMA / 2 } as const;

/**
 * Integrates the network from T0 over durationS with steps of dtS, recording every recordEveryS.
 * T0 may be one temperature for every free node. Methods:
 *  · "rk4" (default): classical RK4, fourth order; explicit, so the step must resolve the fastest
 *    node (h ≲ 2.8 C/G). Heat is evaluated at the stage times.
 *  · "trbdf2": TR-BDF2, second order and L-stable, each stage solved by Newton with the exact Jacobian.
 *    For stiff networks: a thin metal plate equalises through its thickness in milliseconds while it
 *    radiates over minutes.
 * breaksS: times where the heat input jumps (eclipse edges, a load switching). With them, steps end
 * exactly on every break and on every recorded time, no step is longer than dtS, and each step's heat
 * is evaluated just inside the step, so a jump is never smeared across a step (that would cost the
 * method its order: halving the step would only halve the error).
 * Both methods advance T by h Σ bᵢ kᵢ and accumulate the ledger with the same weights, so it closes to round-off.
 */
// #region excerpt:network-run
export function runNetwork(net: ThermalNetwork, opts: { T0K: number | readonly number[]; durationS: number; dtS: number; heat: NodeHeat; recordEveryS?: number; method?: "rk4" | "trbdf2"; breaksS?: readonly number[] }): NetworkRun {
  const c = compile(net);
  const T = Float64Array.from(net.nodes, (x, i) => x.fixedK ?? (typeof opts.T0K === "number" ? opts.T0K : opts.T0K[i]!));
  const T0 = T.slice();
  const D = opts.durationS;
  // the step grid: [start, end, record?] for every step
  const grid: [number, number, boolean][] = [];
  if (!opts.breaksS) {
    const steps = Math.max(1, Math.round(D / opts.dtS)), h = D / steps;
    const every = Math.max(1, Math.round((opts.recordEveryS ?? h) / h));
    for (let s = 0; s < steps; s++) grid.push([s * h, s === steps - 1 ? D : (s + 1) * h, (s + 1) % every === 0 || s === steps - 1]);
  } else {
    const rec = opts.recordEveryS ?? D;
    const cuts = new Map<number, boolean>();
    for (let k = 1; k * rec < D * (1 - 1e-12); k++) cuts.set(k * rec, true);
    for (const b of opts.breaksS) if (b > 0 && b < D && !cuts.has(b)) cuts.set(b, false);
    cuts.set(D, true);
    let a = 0;
    for (const b of [...cuts.keys()].sort((x, y) => x - y)) {
      if (b - a <= 1e-12 * Math.max(1, D)) { if (cuts.get(b) && grid.length) grid[grid.length - 1]![2] = true; continue; }
      const n = Math.max(1, Math.ceil((b - a) / opts.dtS - 1e-9)), h = (b - a) / n;
      for (let s = 0; s < n; s++) grid.push([a + s * h, s === n - 1 ? b : a + (s + 1) * h, s === n - 1 && cuts.get(b)!]);
      a = b;
    }
  }
  const k1 = new Float64Array(c.n), k2 = new Float64Array(c.n), k3 = new Float64Array(c.n), k4 = new Float64Array(c.n), y = new Float64Array(c.n), z = new Float64Array(c.n);
  const samples: NetworkSample[] = [{ t: 0, T: T.slice() }];
  let inJ = 0, toBoundaryJ = 0;
  // the current step's window: heat is read strictly inside it when there are breaks
  let lo = 0, hi = D;
  const inside = opts.breaksS ? (tS: number) => Math.min(hi, Math.max(lo, tS)) : (tS: number) => tS;
  const heatAt: NodeHeat = (tS) => opts.heat(inside(tS));
  // dT/dt of every free node into k (0 for fixed ones); returns [heat into free nodes, heat into boundaries], W
  const stage = (tS: number, Ts: Float64Array, k: Float64Array): [number, number] => {
    const q = heatAt(tS);
    netHeat(c, Ts, q, k);
    let qin = 0, qb = 0;
    for (let i = 0; i < c.n; i++) {
      if (c.fixed[i]) { qb += k[i]!; k[i] = 0; } else { qin += q[i] ?? 0; k[i] = k[i]! / c.C[i]!; }
    }
    return [qin, qb];
  };
  const solve = opts.method === "trbdf2" ? implicitStage(c, heatAt) : null;
  for (const [t, tEnd, record] of grid) {
    const h = tEnd - t;
    const eps = Math.min(1e-6, h / 4);
    lo = t + eps; hi = tEnd - eps;
    if (!solve) {
      const [i1, b1] = stage(t, T, k1);
      for (let i = 0; i < c.n; i++) y[i] = T[i]! + (h / 2) * k1[i]!;
      const [i2, b2] = stage(t + h / 2, y, k2);
      for (let i = 0; i < c.n; i++) y[i] = T[i]! + (h / 2) * k2[i]!;
      const [i3, b3] = stage(t + h / 2, y, k3);
      for (let i = 0; i < c.n; i++) y[i] = T[i]! + h * k3[i]!;
      const [i4, b4] = stage(t + h, y, k4);
      for (let i = 0; i < c.n; i++) T[i] = T[i]! + (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!);
      inJ += (h / 6) * (i1 + 2 * i2 + 2 * i3 + i4);
      toBoundaryJ += (h / 6) * (b1 + 2 * b2 + 2 * b3 + b4);
    } else {
      const [i1, b1] = stage(t, T, k1);
      for (let i = 0; i < c.n; i++) z[i] = T[i]! + h * TRB.a21 * k1[i]!;
      solve(t + TRB.c2 * h, z, h * TRB.a22, y);
      const [i2, b2] = stage(t + TRB.c2 * h, y, k2);
      for (let i = 0; i < c.n; i++) z[i] = T[i]! + h * (TRB.a31 * k1[i]! + TRB.a32 * k2[i]!);
      solve(t + h, z, h * TRB.a33, y);
      const [i3, b3] = stage(t + h, y, k3);
      for (let i = 0; i < c.n; i++) T[i] = T[i]! + h * (TRB.a31 * k1[i]! + TRB.a32 * k2[i]! + TRB.a33 * k3[i]!);
      inJ += h * (TRB.a31 * i1 + TRB.a32 * i2 + TRB.a33 * i3);
      toBoundaryJ += h * (TRB.a31 * b1 + TRB.a32 * b2 + TRB.a33 * b3);
    }
    if (record) samples.push({ t: tEnd, T: T.slice() });
  }
  let storedJ = 0;
  for (let i = 0; i < c.n; i++) if (!c.fixed[i]) storedJ += c.C[i]! * (T[i]! - T0[i]!);
  return { samples, ledger: { inJ, toBoundaryJ, storedJ, closureJ: storedJ - (inJ - toBoundaryJ) }, steps: grid.length, dtS: grid.length ? Math.max(...grid.map(([a, b]) => b - a)) : 0 };
}

/** Solves Y = Z + ha · f(t, Y) for the free nodes by Newton (fixed nodes keep their temperature). */
function implicitStage(c: Compiled, heat: NodeHeat) {
  const free = [...Array(c.n).keys()].filter((i) => !c.fixed[i]);
  const pos = new Map(free.map((i, j) => [i, j] as const));
  const m = free.length;
  const r = new Float64Array(c.n);
  const M = Array.from({ length: m }, () => new Float64Array(m + 1));
  return (tS: number, Z: Float64Array, ha: number, Y: Float64Array) => {
    const q = heat(tS);
    Y.set(Z); // fixed nodes: Z already holds their temperature
    for (let it = 0; it < 40; it++) {
      netHeat(c, Y, q, r);
      // residual R = Y − Z − ha·r/C ; Jacobian I + ha·C⁻¹·L, L = −∂(net heat)/∂T
      for (const row of M) row.fill(0);
      free.forEach((i, j) => { M[j]![j] = 1; M[j]![m] = -(Y[i]! - Z[i]! - (ha * r[i]!) / c.C[i]!); });
      for (let k = 0; k < c.la.length; k++) {
        const a = c.la[k]!, b = c.lb[k]!;
        const ga = c.rad[k] ? 4 * c.lk[k]! * Y[a]! ** 3 : c.lk[k]!, gb = c.rad[k] ? 4 * c.lk[k]! * Y[b]! ** 3 : c.lk[k]!;
        const ja = pos.get(a), jb = pos.get(b);
        if (ja !== undefined) { M[ja]![ja]! += (ha * ga) / c.C[a]!; if (jb !== undefined) M[ja]![jb]! -= (ha * gb) / c.C[a]!; }
        if (jb !== undefined) { M[jb]![jb]! += (ha * gb) / c.C[b]!; if (ja !== undefined) M[jb]![ja]! -= (ha * ga) / c.C[b]!; }
      }
      const d = solveDense(M, m);
      let big = 0;
      free.forEach((i, j) => { Y[i] = Y[i]! + d[j]!; big = Math.max(big, Math.abs(d[j]!) / Math.max(1, Math.abs(Y[i]!))); });
      if (big < 1e-13) break;
    }
  };
}
// #endregion excerpt:network-run

// #region excerpt:network-step
/**
 * One TR-BDF2 step at a time, for co-simulation (lesson 24): another model decides the inputs of each
 * step (the engine's electrical sub-step) and reads the temperatures back before the next. The stages,
 * the Newton solve and the ledger weights are runNetwork's own; heat is read just inside the step.
 */
export function networkStepper(net: ThermalNetwork) {
  const c = compile(net);
  let heatOf: NodeHeat = () => new Float64Array(c.n);
  let lo = 0, hi = 0;
  const heatAt: NodeHeat = (tS) => heatOf(Math.min(hi, Math.max(lo, tS)));
  const solve = implicitStage(c, heatAt);
  const k1 = new Float64Array(c.n), k2 = new Float64Array(c.n), k3 = new Float64Array(c.n), y = new Float64Array(c.n), z = new Float64Array(c.n);
  const stage = (tS: number, Ts: Float64Array, k: Float64Array): [number, number] => {
    const q = heatAt(tS);
    netHeat(c, Ts, q, k);
    let qin = 0, qb = 0;
    for (let i = 0; i < c.n; i++) {
      if (c.fixed[i]) { qb += k[i]!; k[i] = 0; } else { qin += q[i] ?? 0; k[i] = k[i]! / c.C[i]!; }
    }
    return [qin, qb];
  };
  return {
    compiled: c,
    /** Advances T (in place) from t to t + h with heat(t); returns the heat in and to the boundaries, J. */
    step(T: Float64Array, t: number, h: number, heat: NodeHeat): { inJ: number; toBoundaryJ: number } {
      heatOf = heat;
      const eps = Math.min(1e-6, h / 4);
      lo = t + eps; hi = t + h - eps;
      const [i1, b1] = stage(t, T, k1);
      for (let i = 0; i < c.n; i++) z[i] = T[i]! + h * TRB.a21 * k1[i]!;
      solve(t + TRB.c2 * h, z, h * TRB.a22, y);
      const [i2, b2] = stage(t + TRB.c2 * h, y, k2);
      for (let i = 0; i < c.n; i++) z[i] = T[i]! + h * (TRB.a31 * k1[i]! + TRB.a32 * k2[i]!);
      solve(t + h, z, h * TRB.a33, y);
      const [i3, b3] = stage(t + h, y, k3);
      for (let i = 0; i < c.n; i++) T[i] = T[i]! + h * (TRB.a31 * k1[i]! + TRB.a32 * k2[i]! + TRB.a33 * k3[i]!);
      return { inJ: h * (TRB.a31 * i1 + TRB.a32 * i2 + TRB.a33 * i3), toBoundaryJ: h * (TRB.a31 * b1 + TRB.a32 * b2 + TRB.a33 * b3) };
    },
  };
}
// #endregion excerpt:network-step

export interface SteadyState { T: Float64Array; iterations: number; residualW: number; flows: Float64Array }

// #region excerpt:steady-state
/**
 * Steady state for constant heat q: solves Σ flows = q at every free node by Newton–Raphson with the
 * exact Jacobian (∂/∂T of G ΔT is G; of σR(T_a⁴ − T_b⁴) it is 4σR T³). Dense solve: networks are small.
 */
export function steadyState(net: ThermalNetwork, q: ArrayLike<number>, guessK: number | readonly number[] = 280, tolW = 1e-10): SteadyState {
  const c = compile(net);
  const T = Float64Array.from(net.nodes, (x, i) => x.fixedK ?? (typeof guessK === "number" ? guessK : guessK[i]!));
  const free = [...Array(c.n).keys()].filter((i) => !c.fixed[i]);
  const pos = new Map(free.map((i, j) => [i, j] as const));
  const m = free.length;
  const r = new Float64Array(c.n);
  let it = 0, res = Infinity;
  for (; it < 200; it++) {
    netHeat(c, T, q, r);
    res = Math.max(...free.map((i) => Math.abs(r[i]!)));
    if (res < tolW) break;
    const J = Array.from({ length: m }, () => new Float64Array(m + 1));
    free.forEach((i, j) => { J[j]![m] = r[i]!; });
    for (let k = 0; k < c.la.length; k++) {
      const a = c.la[k]!, b = c.lb[k]!;
      const ga = c.rad[k] ? 4 * c.lk[k]! * T[a]! ** 3 : c.lk[k]!, gb = c.rad[k] ? 4 * c.lk[k]! * T[b]! ** 3 : c.lk[k]!;
      // r_a = q_a − f, r_b = q_b + f; we solve (−∂r/∂T) ΔT = r
      const ja = pos.get(a), jb = pos.get(b);
      if (ja !== undefined) { J[ja]![ja]! += ga; if (jb !== undefined) J[ja]![jb]! -= gb; }
      if (jb !== undefined) { J[jb]![jb]! += gb; if (ja !== undefined) J[jb]![ja]! -= ga; }
    }
    const d = solveDense(J, m);
    let lim = 1;
    free.forEach((i, j) => { const nt = T[i]! + d[j]!; if (nt < 0.2 * T[i]!) lim = Math.min(lim, (0.8 * T[i]!) / Math.abs(d[j]!)); });
    free.forEach((i, j) => { T[i] = T[i]! + lim * d[j]!; });
  }
  return { T, iterations: it, residualW: res, flows: linkFlows(c, T) };
}
// #endregion excerpt:steady-state

/** Gaussian elimination with partial pivoting on an augmented m × (m+1) matrix. */
function solveDense(A: Float64Array[], m: number): Float64Array {
  for (let col = 0; col < m; col++) {
    let p = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(A[r]![col]!) > Math.abs(A[p]![col]!)) p = r;
    if (A[p]![col] === 0) throw new Error("Singular thermal network: a free node has no path to a boundary.");
    [A[col], A[p]] = [A[p]!, A[col]!];
    for (let r = col + 1; r < m; r++) {
      const f = A[r]![col]! / A[col]![col]!;
      if (f !== 0) for (let k = col; k <= m; k++) A[r]![k]! -= f * A[col]![k]!;
    }
  }
  const x = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) {
    let s = A[r]![m]!;
    for (let k = r + 1; k < m; k++) s -= A[r]![k]! * x[k]!;
    x[r] = s / A[r]![r]!;
  }
  return x;
}

/** Linearised radiative conductance of an exchange factor R at temperature T: 4σR T³, W/K. */
export const radiativeConductance = (exchangeM2: number, tK: number) => 4 * SIGMA * exchangeM2 * tK ** 3;

/* ------------------------------------------------------------------ materials and the plate */

export interface Material { id: string; label: string; conductivity: number; density: number; specificHeat: number; note: string }

// #region excerpt:materials
/** Representative room-temperature properties (handbook values; through-thickness for laminates). */
export const MATERIALS: readonly Material[] = [
  { id: "al6061", label: "Aluminium 6061-T6", conductivity: 167, density: 2700, specificHeat: 896, note: "the structure and panel substrates" },
  { id: "cfrp", label: "CFRP (through thickness)", conductivity: 0.7, density: 1600, specificHeat: 900, note: "carbon-fibre laminate; in-plane it conducts far better" },
  { id: "fr4", label: "FR-4 (through thickness)", conductivity: 0.3, density: 1850, specificHeat: 1100, note: "glass-epoxy circuit board without copper" },
];
// #endregion excerpt:materials
export const materialById = (id: string): Material => {
  const m = MATERIALS.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown material ${id}`);
  return m;
};

export interface PlateSpec {
  areaM2: number;
  thicknessM: number;
  material: Material;
  /** Optical properties of the sunlit front and of the back (both radiate to deep space). */
  front: { alpha: number; epsilon: number };
  back: { alpha: number; epsilon: number };
  /** Cosine of the Sun's incidence on the front (0 = edge-on or eclipse). */
  sunCos: number;
  solarWm2: number;
  /** Heat dissipated in the plate (shared by its two nodes), W. */
  internalW?: number;
}

// #region excerpt:plate
/**
 * A plate as two nodes, its front and back surfaces, each with half the plate's heat capacity,
 * joined by the conductance of the full thickness G = kA/L, each radiating to deep space (0 K).
 */
export function plateNetwork(p: PlateSpec): { net: ThermalNetwork; heat: (sunCos?: number) => Float64Array; G: number; C: number } {
  const C = p.material.density * p.material.specificHeat * p.areaM2 * p.thicknessM;
  const G = (p.material.conductivity * p.areaM2) / p.thicknessM;
  const net: ThermalNetwork = {
    nodes: [
      { id: "front", label: "Front surface", capacityJPerK: C / 2 },
      { id: "back", label: "Back surface", capacityJPerK: C / 2 },
      { id: "space", label: "Deep space", capacityJPerK: 0, fixedK: 0 },
    ],
    links: [
      { kind: "conduction", a: "front", b: "back", conductanceWPerK: G, label: "through the plate" },
      { kind: "radiation", a: "front", b: "space", exchangeM2: p.front.epsilon * p.areaM2, label: "front to space" },
      { kind: "radiation", a: "back", b: "space", exchangeM2: p.back.epsilon * p.areaM2, label: "back to space" },
    ],
  };
  const qi = (p.internalW ?? 0) / 2;
  const heat = (sunCos = p.sunCos) => Float64Array.of(p.front.alpha * p.solarWm2 * p.areaM2 * Math.max(0, sunCos) + qi, qi, 0);
  return { net, heat, G, C };
}
// #endregion excerpt:plate
