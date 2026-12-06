// Photovoltaic cell and string, L2 (spec/models/pv.md; H0-BEHAVIORAL-MODEL-STRATEGY §4.1).
//
// Cell (single diode):  I = Iph − I0 [exp((V + I Rs)/a) − 1] − (V + I Rs)/Rsh,  a = n k T / q
// Fit:                  Rs, Rsh, Iph, I0 at the reference condition from Voc, Isc, (Vmp, Imp)
//                       and dP/dV = 0 at the MPP, for a stated n (after Villalva et al. 2009).
// Temperature:          Iph(T) = (Iph,ref + KI ΔT) G/Gref;  I0(T) from Villalva's form
//                       (Isc + KI ΔT)/(exp((Voc + KV ΔT)/a) − 1), normalised so T = Tref
//                       reproduces the fitted I0 exactly.
// String:               cells in series share the current; each cell has an antiparallel
//                       bypass diode (Shockley, no series resistance).
import { KELVIN } from "../constants";
import { EPS_L2_PARAMETERS } from "./parameters";

/** Elementary charge, C (exact, SI 2019). */
export const ELEMENTARY_CHARGE = 1.602176634e-19;
/** Boltzmann constant, J/K (exact, SI 2019). */
export const BOLTZMANN = 1.380649e-23;

export const thermalVoltage = (tK: number) => (BOLTZMANN * tK) / ELEMENTARY_CHARGE;

export interface CellDatasheet {
  vocV: number;
  iscA: number;
  vmpV: number;
  impA: number;
  tRefC: number;
  gRefWm2: number;
  /** ΔIsc/ΔT, A/K. */
  kIAperK: number;
  /** ΔVoc/ΔT, V/K. */
  kVVperK: number;
}

const P = EPS_L2_PARAMETERS;

/** AZUR SPACE 3G30-Advanced 4x8, BOL, AM0, 28 °C [AZUR-3G30-4x8]. */
export const AZUR_3G30_BOL: CellDatasheet = {
  vocV: P.pvCell.openCircuitVoltage.value,
  iscA: P.pvCell.shortCircuitCurrent.value,
  vmpV: P.pvCell.maxPowerVoltage.value,
  impA: P.pvCell.maxPowerCurrent.value,
  tRefC: P.pvCell.referenceTemperature.value,
  gRefWm2: P.pvCell.referenceIrradiance.value,
  kIAperK: P.pvCell.iscTemperatureCoefficient.value,
  kVVperK: P.pvCell.vocTemperatureCoefficient.value,
};

export interface CellParams {
  datasheet: CellDatasheet;
  /** Ideality factor of the single-diode equivalent. */
  n: number;
  rsOhm: number;
  rshOhm: number;
  /** Photocurrent at the reference condition, A. */
  iphRefA: number;
  /** Saturation current at the reference condition, A. */
  i0RefA: number;
}

/** Single-diode parameters at one operating condition (irradiance, temperature). */
export interface CellState {
  iphA: number;
  i0A: number;
  /** Modified ideality voltage a = n k T / q, V. */
  aV: number;
  rsOhm: number;
  rshOhm: number;
}

export interface BypassDiode {
  vfV: number;
  ifA: number;
  n: number;
  /** Temperature at which the diode is evaluated, °C (fixed; no temperature dependence). */
  tC: number;
}

export const DEFAULT_BYPASS: BypassDiode = {
  vfV: P.bypassDiode.forwardVoltage.value,
  ifA: P.bypassDiode.forwardCurrent.value,
  n: P.bypassDiode.idealityFactor.value,
  tC: P.pvCell.referenceTemperature.value,
};

// ---------------------------------------------------------------------------------------------
// Wright omega: the solution w > 0 of w + ln w = x, i.e. w = W0(exp x) without forming exp x.

// #region excerpt:pv-omega
export function wrightOmega(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x === Infinity) return Infinity;
  if (x < -700) return Math.exp(x); // w = e^x (1 − e^x + …); the correction is below 1e-300
  let w = x > 1 ? x - Math.log(x) : x < -2 ? Math.exp(x) : Math.log1p(Math.exp(x));
  for (let k = 0; k < 16; k++) {
    // Fritsch–Shafer–Crowley step (fourth order) on w + ln w = x.
    const z = x - w - Math.log(w);
    const q = 2 * (1 + w) * (1 + w + (2 / 3) * z);
    const e = (z / (1 + w)) * ((q - z) / (q - 2 * z));
    w *= 1 + e;
    if (Math.abs(e) < 1e-9) break;
  }
  return w;
}
// #endregion excerpt:pv-omega

// ---------------------------------------------------------------------------------------------
// Fit at the reference condition.

/** Iph and I0 from the exact short-circuit and open-circuit equations for given Rs, Rsh. */
function iphI0(ds: CellDatasheet, a: number, rs: number, rsh: number) {
  const { iscA: isc, vocV: voc } = ds;
  // I0 [(e^{Voc/a} − 1) − (e^{Isc Rs/a} − 1)] = Isc + Isc Rs/Rsh − Voc/Rsh
  const i0 = (isc + (isc * rs) / rsh - voc / rsh) / (Math.exp(voc / a) - Math.exp((isc * rs) / a));
  const iph = i0 * (Math.exp(voc / a) - 1) + voc / rsh;
  return { iph, i0 };
}

function fitResidual(ds: CellDatasheet, a: number, rs: number, lnRsh: number): [number, number] {
  const rsh = Math.exp(Math.min(lnRsh, 60));
  const { iph, i0 } = iphI0(ds, a, rs, rsh);
  const { vmpV: vmp, impA: imp } = ds;
  const e = Math.exp((vmp + imp * rs) / a);
  const f1 = iph - i0 * (e - 1) - (vmp + imp * rs) / rsh - imp;
  const g = (i0 / a) * e + 1 / rsh;
  // dP/dV = I + V dI/dV = 0 at the MPP, with dI/dV = −g/(1 + g Rs)
  const f2 = g / (1 + g * rs) - imp / vmp;
  return [f1, f2];
}

/**
 * Five-parameter single-diode fit for a stated ideality factor: Isc and Voc exact by
 * construction; the MPP lies on the curve and dP/dV = 0 there. Damped Newton in (Rs, ln Rsh).
 */
// #region excerpt:pv-fit
export function fitSingleDiode(ds: CellDatasheet, n: number): CellParams {
  const a = n * thermalVoltage(ds.tRefC + KELVIN);
  const norm = (f: [number, number]) => Math.max(Math.abs(f[0]), Math.abs(f[1]));
  const starts: [number, number][] = [[0.05, 7], [0.1, 7], [0.02, 9], [0.2, 5], [0.05, 11], [0.01, 13]];
  for (const [rs0, lg0] of starts) {
    let x: [number, number] = [rs0, lg0];
    let f = fitResidual(ds, a, x[0], x[1]);
    for (let it = 0; it < 200 && norm(f) > 1e-14; it++) {
      // Central-difference Jacobian.
      const J: number[][] = [[0, 0], [0, 0]];
      for (let j = 0; j < 2; j++) {
        const h = 1e-7 * (1 + Math.abs(x[j]!));
        const xp: [number, number] = j === 0 ? [x[0] + h, x[1]] : [x[0], x[1] + h];
        const xm: [number, number] = j === 0 ? [x[0] - h, x[1]] : [x[0], x[1] - h];
        const fp = fitResidual(ds, a, xp[0], xp[1]);
        const fm = fitResidual(ds, a, xm[0], xm[1]);
        J[0]![j] = (fp[0] - fm[0]) / (2 * h);
        J[1]![j] = (fp[1] - fm[1]) / (2 * h);
      }
      const det = J[0]![0]! * J[1]![1]! - J[0]![1]! * J[1]![0]!;
      if (!Number.isFinite(det) || det === 0) break;
      const dx0 = (J[1]![1]! * f[0] - J[0]![1]! * f[1]) / det;
      const dx1 = (-J[1]![0]! * f[0] + J[0]![0]! * f[1]) / det;
      let lambda = 1;
      let next: [number, number] = [x[0] - dx0, x[1] - dx1];
      let fn = fitResidual(ds, a, next[0], next[1]);
      while ((!(norm(fn) < norm(f)) || next[0] < 0) && lambda > 1e-6) {
        lambda /= 2;
        next = [x[0] - lambda * dx0, x[1] - lambda * dx1];
        fn = fitResidual(ds, a, next[0], next[1]);
      }
      if (!(norm(fn) < norm(f)) && norm(f) > 1e-12) break;
      x = next;
      f = fn;
    }
    if (norm(f) <= 1e-12 && x[0] > 0 && x[1] < 60) {
      const rsh = Math.exp(x[1]);
      const { iph, i0 } = iphI0(ds, a, x[0], rsh);
      return { datasheet: ds, n, rsOhm: x[0], rshOhm: rsh, iphRefA: iph, i0RefA: i0 };
    }
  }
  throw new Error(`No single-diode fit with positive Rs and finite Rsh for n = ${n}.`);
}
// #endregion excerpt:pv-fit

/** The reference cell: the AZUR 3G30 BOL points fitted at the parameter file's ideality factor. */
export const referenceCell = (): CellParams => fitSingleDiode(AZUR_3G30_BOL, P.pvCell.idealityFactor.value);

// ---------------------------------------------------------------------------------------------
// Operating condition.

/**
 * Single-diode parameters at effective irradiance g (W/m², already including cos θ and any
 * shading) and cell temperature tC (°C).
 */
// #region excerpt:pv-condition
export function cellAt(p: CellParams, gWm2: number, tC: number): CellState {
  if (!(gWm2 >= 0)) throw new Error("Irradiance must be non-negative.");
  const ds = p.datasheet;
  const tRef = ds.tRefC + KELVIN;
  const t = tC + KELVIN;
  if (!(t > 0)) throw new Error("Temperature must be above absolute zero.");
  const dT = t - tRef;
  const a = p.n * thermalVoltage(t);
  const aRef = p.n * thermalVoltage(tRef);
  const vocT = ds.vocV + ds.kVVperK * dT;
  const iscT = ds.iscA + ds.kIAperK * dT;
  // I0(T)/I0(Tref) from Villalva's form, written without forming exp(Voc/a) alone.
  const ratio = (iscT / ds.iscA) * Math.exp(ds.vocV / aRef - vocT / a) * (-Math.expm1(-ds.vocV / aRef)) / (-Math.expm1(-vocT / a));
  return {
    iphA: (p.iphRefA + ds.kIAperK * dT) * (gWm2 / ds.gRefWm2),
    i0A: p.i0RefA * ratio,
    aV: a,
    rsOhm: p.rsOhm,
    rshOhm: p.rshOhm,
  };
}
// #endregion excerpt:pv-condition

// ---------------------------------------------------------------------------------------------
// Cell I–V.

/** Cell current at terminal voltage v (explicit Lambert-W form). */
// #region excerpt:pv-current
export function cellCurrent(c: CellState, v: number): number {
  const { iphA: iph, i0A: i0, aV: a, rsOhm: rs, rshOhm: rsh } = c;
  if (rs === 0) return iph - i0 * Math.expm1(v / a) - v / rsh;
  const s = rs + rsh;
  const x = Math.log((rs * rsh * i0) / (a * s)) + (rsh * (rs * (iph + i0) + v)) / (a * s);
  return (rsh * (iph + i0) - v) / s - (a / rs) * wrightOmega(x);
}
// #endregion excerpt:pv-current

/** Cell terminal voltage at current i (explicit Lambert-W form; no bypass diode). */
export function cellVoltage(c: CellState, i: number): number {
  const { iphA: iph, i0A: i0, aV: a, rsOhm: rs, rshOhm: rsh } = c;
  const x = Math.log((i0 * rsh) / a) + (rsh * (iph + i0 - i)) / a;
  return (iph + i0 - i) * rsh - i * rs - a * wrightOmega(x);
}

/** dI/dV of the cell at the point (v, i) on its curve. */
export function cellSlope(c: CellState, v: number, i: number): number {
  const { iphA: iph, i0A: i0, aV: a, rsOhm: rs, rshOhm: rsh } = c;
  const vd = v + i * rs;
  // I0 exp(vd/a) from the cell equation itself (no overflow).
  const diode = iph + i0 - i - vd / rsh;
  const g = Math.max(diode, 0) / a + 1 / rsh;
  return -g / (1 + g * rs);
}

/** Current through the bypass diode when the cell terminal voltage is v (conducts for v < 0). */
export function bypassCurrent(b: BypassDiode, v: number): number {
  const nvt = b.n * thermalVoltage(b.tC + KELVIN);
  const is = b.ifA / Math.expm1(b.vfV / nvt);
  return is * Math.expm1(-v / nvt);
}

function bypassSlope(b: BypassDiode, v: number): number {
  const nvt = b.n * thermalVoltage(b.tC + KELVIN);
  const is = b.ifA / Math.expm1(b.vfV / nvt);
  return (-is / nvt) * Math.exp(-v / nvt);
}

/**
 * Safeguarded Newton for a strictly decreasing f on a bracket with f(lo) > 0 > f(hi) (the caller
 * guarantees the signs; the endpoints are not evaluated). Newton steps that leave the shrinking
 * bracket are replaced by bisection.
 */
function decreasingRoot(f: (x: number) => [number, number], lo: number, hi: number, tol: number, guess?: number): number {
  let x = guess !== undefined && guess > lo && guess < hi ? guess : 0.5 * (lo + hi);
  for (let k = 0; k < 200; k++) {
    const [fx, dfx] = f(x);
    if (fx === 0) return x;
    if (fx > 0) lo = x;
    else hi = x;
    let next = dfx < 0 ? x - fx / dfx : NaN;
    if (!(next > lo && next < hi)) next = 0.5 * (lo + hi);
    if (Math.abs(next - x) <= tol || hi - lo <= tol) return next;
    x = next;
  }
  return x;
}

export interface CellPoint {
  /** Cell terminal voltage, V (negative when reverse biased). */
  vV: number;
  /** Current through the cell's diode model, A. */
  cellA: number;
  /** Current through the bypass diode, A. */
  bypassA: number;
  /** dV/dI of the cell with its bypass diode at this point, Ω (negative). */
  dVdI: number;
}

/**
 * Terminal voltage of a cell with its antiparallel bypass diode when the string current is i ≥ 0:
 * the root of I_cell(V) + I_bypass(V) = i, which is strictly decreasing in V.
 * `voc` and `isc` of the cell alone may be passed when already known.
 */
// #region excerpt:pv-cell-with-bypass
export function cellWithBypass(c: CellState, b: BypassDiode | null, i: number, voc = cellVoltage(c, 0), isc = cellCurrent(c, 0)): CellPoint {
  if (!b) {
    const v = cellVoltage(c, i);
    return { vV: v, cellA: i, bypassA: 0, dVdI: 1 / cellSlope(c, v, i) };
  }
  const nvt = b.n * thermalVoltage(b.tC + KELVIN);
  const is = b.ifA / Math.expm1(b.vfV / nvt);
  // Bracket: at hi the cell delivers ≤ 0 and the bypass leaks backwards; at lo the bypass alone
  // carries i + 1 A while the reverse-biased cell still conducts forwards.
  const hi = Math.max(voc, 0) + 1e-6;
  const lo = -nvt * Math.log1p((Math.max(i, 0) + 1) / is);
  // Start: the cell alone when it is forward biased (the bypass leaks only ~Is), otherwise the
  // bypass diode carrying the excess over the cell's short-circuit current.
  const alone = i <= isc ? cellVoltage(c, i) : -1;
  const guess = alone >= 0 ? alone : -nvt * Math.log1p(Math.max(i - isc, 0) / is);
  const v = decreasingRoot((x) => {
    const ic = cellCurrent(c, x);
    return [ic + is * Math.expm1(-x / nvt) - i, cellSlope(c, x, ic) - (is / nvt) * Math.exp(-x / nvt)];
  }, lo, hi, 1e-13, guess);
  const cellA = cellCurrent(c, v);
  return { vV: v, cellA, bypassA: bypassCurrent(b, v), dVdI: 1 / (cellSlope(c, v, cellA) + bypassSlope(b, v)) };
}
// #endregion excerpt:pv-cell-with-bypass

/** Golden-section maximum of a unimodal function on [a, b]. */
function goldenMax(f: (x: number) => number, a: number, b: number, tol: number): number {
  const r = (Math.sqrt(5) - 1) / 2;
  let c = b - r * (b - a);
  let d = a + r * (b - a);
  let fc = f(c);
  let fd = f(d);
  while (b - a > tol) {
    if (fc >= fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - r * (b - a);
      fc = f(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + r * (b - a);
      fd = f(d);
    }
  }
  return 0.5 * (a + b);
}

export interface OperatingPoint {
  vV: number;
  iA: number;
  pW: number;
}

/** Maximum power point of one cell (no bypass): golden section on P(V) over [0, Voc]. */
export function cellMpp(c: CellState): OperatingPoint {
  const voc = Math.max(cellVoltage(c, 0), 0);
  if (voc === 0) return { vV: 0, iA: cellCurrent(c, 0), pW: 0 };
  const v = goldenMax((x) => x * cellCurrent(c, x), 0, voc, 1e-12);
  const i = cellCurrent(c, v);
  return { vV: v, iA: i, pW: v * i };
}

// ---------------------------------------------------------------------------------------------
// String.

export interface StringCellInput {
  /** Effective irradiance on the cell, W/m² (cos θ, shading mask and any loss already applied). */
  gWm2: number;
  /** Cell temperature, °C. */
  tC: number;
}

export interface PvString {
  cells: CellState[];
  bypass: BypassDiode | null;
  /** Open-circuit voltage of each cell alone, V. */
  cellVoc: number[];
  /** Short-circuit current of each cell alone, A. */
  cellIsc: number[];
}

export function pvString(p: CellParams, inputs: readonly StringCellInput[], bypass: BypassDiode | null = DEFAULT_BYPASS): PvString {
  if (inputs.length === 0) throw new Error("A string needs at least one cell.");
  const cells = inputs.map((s) => cellAt(p, s.gWm2, s.tC));
  return { cells, bypass, cellVoc: cells.map((c) => cellVoltage(c, 0)), cellIsc: cells.map((c) => cellCurrent(c, 0)) };
}

export interface StringCellPoint extends CellPoint {
  /** Power delivered by the cell, W (negative: absorbed). */
  pW: number;
  /** Power dissipated in its bypass diode, W. */
  bypassLossW: number;
}

export interface StringPoint {
  vV: number;
  iA: number;
  pW: number;
  /** dV/dI of the string, Ω. */
  dVdI: number;
  cells: StringCellPoint[];
}

/** String voltage and per-cell state at string current i ≥ 0. */
// #region excerpt:pv-string
export function stringAtCurrent(s: PvString, i: number): StringPoint {
  if (!(i >= 0)) throw new Error("String current must be non-negative.");
  let v = 0;
  let d = 0;
  const cells = s.cells.map((c, k) => {
    const pt = cellWithBypass(c, s.bypass, i, s.cellVoc[k], s.cellIsc[k]);
    v += pt.vV;
    d += pt.dVdI;
    return { ...pt, pW: pt.vV * i, bypassLossW: Math.max(0, -pt.vV * pt.bypassA) };
  });
  return { vV: v, iA: i, pW: v * i, dVdI: d, cells };
}
// #endregion excerpt:pv-string

/** String voltage and dV/dI at string current i ≥ 0 (no per-cell detail). */
export function stringVoltage(s: PvString, i: number): [number, number] {
  let v = 0;
  let d = 0;
  for (let k = 0; k < s.cells.length; k++) {
    const pt = cellWithBypass(s.cells[k]!, s.bypass, i, s.cellVoc[k], s.cellIsc[k]);
    v += pt.vV;
    d += pt.dVdI;
  }
  return [v, d];
}

/** Open-circuit voltage of the string (I = 0). */
export const stringVoc = (s: PvString) => stringVoltage(s, 0)[0];

/** Largest current the string can carry with a non-negative terminal voltage is below this. */
const currentCeiling = (s: PvString) => Math.max(...s.cells.map((c) => c.iphA)) + 1e-3;

/**
 * String current at terminal voltage v (0 for v ≥ Voc): safeguarded Newton on the monotone V(I).
 * `guess` (for example the previous step's current) speeds up tracking.
 */
export function stringCurrent(s: PvString, v: number, guess?: number): number {
  if (v >= stringVoc(s)) return 0;
  return decreasingRoot((i) => {
    const [vs, d] = stringVoltage(s, i);
    return [vs - v, d];
  }, 0, currentCeiling(s), 1e-14, guess);
}

export interface StringCurve {
  /** Ascending voltage from 0 to Voc, V. */
  vV: number[];
  /** Descending current from Isc to 0, A. */
  iA: number[];
  pW: number[];
}

/**
 * I–V and P–V curves from 0 V to Voc. Sampled by current, which needs one string evaluation per
 * point: a uniform start grid is refined by splitting the longest segment (lengths normalised by
 * Voc and Isc) until `points` samples exist, so knees, plateaus and bypass steps are all covered.
 */
// #region excerpt:pv-curve
export function stringCurve(s: PvString, points = 161): StringCurve {
  const voc = stringVoc(s);
  const isc = stringCurrent(s, 0);
  if (!(voc > 0) || !(isc > 0)) return { vV: [0], iA: [Math.max(isc, 0)], pW: [0] };
  const n = Math.max(points, 8);
  const start = Math.max(4, Math.ceil(n / 4));
  const samples: { i: number; v: number }[] = [];
  for (let k = 0; k <= start; k++) {
    const i = k === start ? isc : (isc * k) / start;
    samples.push({ i, v: k === 0 ? voc : k === start ? 0 : stringVoltage(s, i)[0] });
  }
  const len = (a: { i: number; v: number }, b: { i: number; v: number }) => Math.hypot((a.v - b.v) / voc, (a.i - b.i) / isc);
  while (samples.length < n) {
    let best = 0;
    let bestLen = -1;
    for (let k = 0; k < samples.length - 1; k++) {
      const l = len(samples[k]!, samples[k + 1]!);
      if (l > bestLen) {
        bestLen = l;
        best = k;
      }
    }
    const i = 0.5 * (samples[best]!.i + samples[best + 1]!.i);
    samples.splice(best + 1, 0, { i, v: stringVoltage(s, i)[0] });
  }
  samples.reverse(); // ascending voltage
  return { vV: samples.map((p) => p.v), iA: samples.map((p) => p.i), pW: samples.map((p) => p.v * p.i) };
}
// #endregion excerpt:pv-curve

/**
 * Local maxima of P on the curve, each refined by golden section on P(I) = I·V(I) between its
 * neighbouring samples, in descending power: [0] is the global maximum power point.
 */
// #region excerpt:pv-maxima
export function stringMaxima(s: PvString, curve: StringCurve = stringCurve(s)): OperatingPoint[] {
  const { iA, pW } = curve;
  const found: OperatingPoint[] = [];
  for (let k = 1; k < iA.length - 1; k++) {
    if (pW[k]! >= pW[k - 1]! && pW[k]! > pW[k + 1]!) {
      const i = goldenMax((x) => x * stringVoltage(s, x)[0], iA[k + 1]!, iA[k - 1]!, 1e-13);
      const v = stringVoltage(s, i)[0];
      if (!found.some((m) => Math.abs(m.iA - i) < 1e-7)) found.push({ vV: v, iA: i, pW: v * i });
    }
  }
  return found.sort((a, b) => b.pW - a.pW);
}
// #endregion excerpt:pv-maxima
