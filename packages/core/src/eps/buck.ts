// Synchronous buck MPPT converter, L2 (spec/models/buck-mppt.md; H0-BEHAVIORAL-MODEL-STRATEGY §4.2).
//
// States: input capacitor voltage v_in, inductor current i_L, output capacitor voltage v_C.
//   HS on:   v_sw = v_in − i_L R_hs            LS on:  v_sw = −i_L R_ls
//   dead:    v_sw = −V_bd (i_L ≥ 0) or v_in + V_bd (i_L < 0)   (body diodes)
//   L di_L/dt = v_sw − i_L R_dcr − v_o,   C_out dv_C/dt = i_L − i_load,   C_in dv_in/dt = i_src − i_hs
//   v_o = v_C + ESR (i_L − i_load);  i_load = (v_o − V_L)/(R_out + R_L) or a constant current.
// Switching model: RK4 sub-steps inside each sub-interval, energies integrated as extra states,
// high-side edge losses ½·v_in·i_L·t_r,f drawn from the input at each edge.
// Averaged model: ⟨v_sw⟩ over the period; ripple and edge losses added explicitly and drawn from
// the input so the ledger closes.
import { EPS_L2_PARAMETERS } from "./parameters";
import { type PvString, stringCurrent, stringVoc } from "./pv";

const M = EPS_L2_PARAMETERS.mppt;

export interface BuckParams {
  fswHz: number;
  lH: number;
  rDcrOhm: number;
  coutF: number;
  esrOhm: number;
  cinF: number;
  rHsOhm: number;
  rLsOhm: number;
  trS: number;
  tfS: number;
  /** Gate charge per MOSFET, C. */
  qgC: number;
  vgV: number;
  deadTimeS: number;
  vBodyV: number;
  /** Shunt and ORing switch between the converter output and the load terminal, Ω. */
  rOutOhm: number;
}

export const REFERENCE_BUCK: BuckParams = {
  fswHz: M.switchingFrequency.value,
  lH: M.inductance.value,
  rDcrOhm: M.inductorResistance.value,
  coutF: M.outputCapacitance.value,
  esrOhm: M.outputCapacitorEsr.value,
  cinF: M.inputCapacitance.value,
  rHsOhm: M.highSideOnResistance.value,
  rLsOhm: M.lowSideOnResistance.value,
  trS: M.riseTime.value,
  tfS: M.fallTime.value,
  qgC: M.gateCharge.value,
  vgV: M.gateDriveVoltage.value,
  deadTimeS: M.deadTime.value,
  vBodyV: M.bodyDiodeForwardVoltage.value,
  rOutOhm: M.outputPathResistance.value,
};

/** The same converter with only conduction losses (no edges, gate drive or dead time): the ngspice reference case. */
export const conductionOnly = (p: BuckParams): BuckParams => ({ ...p, trS: 0, tfS: 0, qgC: 0, deadTimeS: 0 });

export type BuckSource =
  | { kind: "voltage"; vV: number; rOhm: number }
  | { kind: "pv"; string: PvString };

/**
 * Load at the converter's output terminal (after the output path resistance): a Thevenin
 * source, i.e. a battery (EMF, internal resistance) or a resistor (EMF 0).
 */
export interface BuckLoad {
  vV: number;
  rOhm: number;
}

export const batteryLoad = (vV: number, rOhm = 0): BuckLoad => ({ vV, rOhm });
export const resistorLoad = (rOhm: number): BuckLoad => ({ vV: 0, rOhm });

export interface BuckState {
  vInV: number;
  iLA: number;
  vCV: number;
}

export interface LossBreakdown {
  highSideConductionJ: number;
  lowSideConductionJ: number;
  bodyDiodeJ: number;
  inductorJ: number;
  capacitorEsrJ: number;
  outputPathJ: number;
  switchingEdgeJ: number;
  /** From the auxiliary rail, not the power path. */
  gateDriveJ: number;
}

const ZERO_LOSSES = (): LossBreakdown => ({ highSideConductionJ: 0, lowSideConductionJ: 0, bodyDiodeJ: 0, inductorJ: 0, capacitorEsrJ: 0, outputPathJ: 0, switchingEdgeJ: 0, gateDriveJ: 0 });

export const totalLoss = (l: LossBreakdown) => Object.values(l).reduce((s, x) => s + x, 0);

type Mode = 0 | 1 | 2; // 0 = high side on, 1 = dead time, 2 = low side on

/** Output node voltage and load current for an output capacitor voltage and inductor current. */
function outputNode(p: BuckParams, load: BuckLoad, vC: number, iL: number): [number, number] {
  const r = p.rOutOhm + load.rOhm;
  const vo = (vC + p.esrOhm * iL + (p.esrOhm * load.vV) / r) / (1 + p.esrOhm / r);
  return [vo, (vo - load.vV) / r];
}

/** Power accepted by the load (beyond the output path resistance), W. */
function loadPower(p: BuckParams, load: BuckLoad, vo: number, i: number): number {
  return (vo - p.rOutOhm * i) * i;
}

const idealSource = (src: BuckSource) => src.kind === "voltage" && src.rOhm === 0;

// Extended state: [v_in, i_L, v_C, E_src, E_load, E_hs, E_ls, E_body, E_dcr, E_esr, E_out]
const NX = 11;

function rates(p: BuckParams, src: BuckSource, load: BuckLoad, mode: Mode, x: Float64Array, d: Float64Array, guess: { i: number }) {
  const vIn = x[0]!;
  const iL = x[1]!;
  const vC = x[2]!;
  const [vo, iLoad] = outputNode(p, load, vC, iL);
  let vSw: number;
  let iHs: number;
  if (mode === 0) {
    vSw = vIn - iL * p.rHsOhm;
    iHs = iL;
  } else if (mode === 2) {
    vSw = -iL * p.rLsOhm;
    iHs = 0;
  } else if (iL >= 0) {
    vSw = -p.vBodyV;
    iHs = 0;
  } else {
    vSw = vIn + p.vBodyV;
    iHs = iL;
  }
  const iC = iL - iLoad;
  let iSrc: number;
  if (idealSource(src)) iSrc = iHs;
  else if (src.kind === "voltage") iSrc = (src.vV - vIn) / src.rOhm;
  else {
    iSrc = stringCurrent(src.string, Math.max(vIn, 0), guess.i);
    guess.i = iSrc;
  }
  d[0] = idealSource(src) ? 0 : (iSrc - iHs) / p.cinF;
  d[1] = (vSw - iL * p.rDcrOhm - vo) / p.lH;
  d[2] = iC / p.coutF;
  d[3] = vIn * iSrc;
  d[4] = loadPower(p, load, vo, iLoad);
  d[5] = mode === 0 ? iL * iL * p.rHsOhm : 0;
  d[6] = mode === 2 ? iL * iL * p.rLsOhm : 0;
  d[7] = mode === 1 ? p.vBodyV * Math.abs(iL) : 0;
  d[8] = iL * iL * p.rDcrOhm;
  d[9] = iC * iC * p.esrOhm;
  d[10] = iLoad * iLoad * p.rOutOhm;
}

export interface Waveform {
  tS: number[];
  iLA: number[];
  vOutV: number[];
  vSwV: number[];
  vInV: number[];
  mode: Mode[];
}

export interface PeriodResult {
  start: BuckState;
  end: BuckState;
  /** Energy delivered by the source at the converter input, J. */
  sourceJ: number;
  /** Energy accepted by the load, J. */
  loadJ: number;
  losses: LossBreakdown;
  /** Change of energy stored in C_in, L and C_out, J. */
  storedJ: number;
  /** sourceJ − loadJ − (losses except gate drive) − storedJ, J. */
  residualJ: number;
  iLMinA: number;
  iLMaxA: number;
  vOutMinV: number;
  vOutMaxV: number;
  meanILA: number;
  meanVOutV: number;
  meanVInV: number;
  waveform?: Waveform;
}

const stored = (p: BuckParams, s: BuckState) => 0.5 * p.cinF * s.vInV ** 2 + 0.5 * p.lH * s.iLA ** 2 + 0.5 * p.coutF * s.vCV ** 2;

/**
 * One switching period from state x0 at duty D (high-side on-time fraction). Sub-intervals:
 * high side D·T, dead time, low side (1 − D)·T − 2 t_d, dead time.
 */
// #region excerpt:buck-period
export function buckPeriod(p: BuckParams, src: BuckSource, load: BuckLoad, duty: number, x0: BuckState, opts: { substeps?: number; record?: boolean } = {}): PeriodResult {
  const T = 1 / p.fswHz;
  const td = p.deadTimeS;
  if (!(duty > 0 && duty < 1 - (2 * td) / T)) throw new Error("Duty cycle outside (0, 1 − 2·t_d·f_sw).");
  const n = opts.substeps ?? 32;
  const plan: [Mode, number, number][] = [[0, duty * T, n], [1, td, 4], [2, (1 - duty) * T - 2 * td, n], [1, td, 4]];
  const x = new Float64Array(NX);
  x[0] = idealSource(src) ? (src as { vV: number }).vV : x0.vInV;
  x[1] = x0.iLA;
  x[2] = x0.vCV;
  const start = { vInV: x[0], iLA: x[1], vCV: x[2] };
  const k1 = new Float64Array(NX), k2 = new Float64Array(NX), k3 = new Float64Array(NX), k4 = new Float64Array(NX), y = new Float64Array(NX);
  const guess = { i: src.kind === "pv" ? stringCurrent(src.string, Math.max(x[0], 0)) : 0 };
  let edge = 0;
  let iMin = Infinity, iMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  let sumI = 0, sumVo = 0, sumVin = 0;
  const wf: Waveform | undefined = opts.record ? { tS: [], iLA: [], vOutV: [], vSwV: [], vInV: [], mode: [] } : undefined;
  let t = 0;
  const sample = (mode: Mode) => {
    const [vo] = outputNode(p, load, x[2]!, x[1]!);
    iMin = Math.min(iMin, x[1]!);
    iMax = Math.max(iMax, x[1]!);
    vMin = Math.min(vMin, vo);
    vMax = Math.max(vMax, vo);
    if (wf) {
      const iL = x[1]!;
      wf.tS.push(t);
      wf.iLA.push(iL);
      wf.vOutV.push(vo);
      wf.vSwV.push(mode === 0 ? x[0]! - iL * p.rHsOhm : mode === 2 ? -iL * p.rLsOhm : iL >= 0 ? -p.vBodyV : x[0]! + p.vBodyV);
      wf.vInV.push(x[0]!);
      wf.mode.push(mode);
    }
  };
  for (const [mode, span, steps] of plan) {
    if (span <= 0) continue;
    // High-side edges: turn-on at the start of its interval, turn-off at its end.
    if (mode === 0) edge += edgeLoss(p, src, x, p.trS);
    const h = span / steps;
    sample(mode);
    for (let k = 0; k < steps; k++) {
      // Trapezoidal means of i_L, v_o, v_in over the step (for the period averages).
      const [vo0] = outputNode(p, load, x[2]!, x[1]!);
      const i0 = x[1]!, vin0 = x[0]!;
      rates(p, src, load, mode, x, k1, guess);
      for (let j = 0; j < NX; j++) y[j] = x[j]! + 0.5 * h * k1[j]!;
      rates(p, src, load, mode, y, k2, guess);
      for (let j = 0; j < NX; j++) y[j] = x[j]! + 0.5 * h * k2[j]!;
      rates(p, src, load, mode, y, k3, guess);
      for (let j = 0; j < NX; j++) y[j] = x[j]! + h * k3[j]!;
      rates(p, src, load, mode, y, k4, guess);
      for (let j = 0; j < NX; j++) x[j] = x[j]! + (h / 6) * (k1[j]! + 2 * k2[j]! + 2 * k3[j]! + k4[j]!);
      t += h;
      const [vo1] = outputNode(p, load, x[2]!, x[1]!);
      sumI += 0.5 * h * (i0 + x[1]!);
      sumVo += 0.5 * h * (vo0 + vo1);
      sumVin += 0.5 * h * (vin0 + x[0]!);
      sample(mode);
    }
    if (mode === 0) edge += edgeLoss(p, src, x, p.tfS);
  }
  const end = { vInV: x[0]!, iLA: x[1]!, vCV: x[2]! };
  const gate = 2 * p.qgC * p.vgV;
  const losses: LossBreakdown = {
    highSideConductionJ: x[5]!, lowSideConductionJ: x[6]!, bodyDiodeJ: x[7]!, inductorJ: x[8]!, capacitorEsrJ: x[9]!, outputPathJ: x[10]!,
    switchingEdgeJ: edge, gateDriveJ: gate,
  };
  // With an ideal source the edge energy comes from the source; otherwise from C_in (already in v_in).
  const sourceJ = x[3]! + (idealSource(src) ? edge : 0);
  const storedJ = stored(p, end) - stored(p, start);
  return {
    start, end, sourceJ, loadJ: x[4]!, losses, storedJ,
    residualJ: sourceJ - x[4]! - (totalLoss(losses) - gate) - storedJ,
    iLMinA: iMin, iLMaxA: iMax, vOutMinV: vMin, vOutMaxV: vMax,
    meanILA: sumI / T, meanVOutV: sumVo / T, meanVInV: sumVin / T, waveform: wf,
  };
}
// #endregion excerpt:buck-period

/** ½·v_in·i_L·t at a high-side edge (hard switching only when i_L > 0); drawn from C_in unless the source is ideal. */
function edgeLoss(p: BuckParams, src: BuckSource, x: Float64Array, tEdge: number): number {
  const e = 0.5 * x[0]! * Math.max(x[1]!, 0) * tEdge;
  if (e > 0 && !idealSource(src)) x[0] = Math.sqrt(Math.max(x[0]! ** 2 - (2 * e) / p.cinF, 0));
  return e;
}

/**
 * Periodic steady state at a fixed duty by shooting: Newton on x0 − Φ(x0) = 0 with a
 * finite-difference Jacobian of the one-period map Φ, falling back to plain iteration.
 */
// #region excerpt:buck-shooting
export function buckSteadyStatePeriod(p: BuckParams, src: BuckSource, load: BuckLoad, duty: number, guess?: BuckState, opts: { substeps?: number } = {}): PeriodResult {
  const ideal = idealSource(src);
  let x0 = guess ?? averagedSteadyState(p, src, load, duty).state;
  const vec = (s: BuckState) => (ideal ? [s.iLA, s.vCV] : [s.vInV, s.iLA, s.vCV]);
  const st = (v: number[]): BuckState => (ideal ? { vInV: (src as { vV: number }).vV, iLA: v[0]!, vCV: v[1]! } : { vInV: v[0]!, iLA: v[1]!, vCV: v[2]! });
  const phi = (s: BuckState) => buckPeriod(p, src, load, duty, s, opts);
  let r = phi(x0);
  for (let it = 0; it < 30; it++) {
    const a = vec(x0);
    const g = vec(r.end).map((v, k) => a[k]! - v);
    const scale = [Math.max(Math.abs(x0.vInV), 1), Math.max(Math.abs(x0.iLA), 0.1), Math.max(Math.abs(x0.vCV), 1)];
    const sc = ideal ? scale.slice(1) : scale;
    if (Math.max(...g.map((v, k) => Math.abs(v) / sc[k]!)) < 1e-12) break;
    const m = a.length;
    const J: number[][] = Array.from({ length: m }, () => new Array(m).fill(0));
    for (let j = 0; j < m; j++) {
      const h = 1e-7 * sc[j]!;
      const ap = [...a];
      ap[j]! += h;
      const gp = vec(phi(st(ap)).end).map((v, k) => ap[k]! - v);
      for (let k = 0; k < m; k++) J[k]![j] = (gp[k]! - g[k]!) / h;
    }
    const dx = solveLinear(J, g);
    const next = st(a.map((v, k) => v - dx[k]!));
    const rn = phi(next);
    const gn = vec(rn.end).map((v, k) => vec(next)[k]! - v);
    const norm = (v: number[]) => Math.max(...v.map((y, k) => Math.abs(y) / sc[k]!));
    if (norm(gn) < norm(g)) {
      x0 = next;
      r = rn;
    } else {
      x0 = r.end; // plain iteration step
      r = phi(x0);
    }
  }
  return r;
}
// #endregion excerpt:buck-shooting

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    for (let r = c + 1; r < n; r++) {
      const f = M[r]![c]! / M[c]![c]!;
      for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r]![n]!;
    for (let k = r + 1; k < n; k++) s -= M[r]![k]! * x[k];
    x[r] = s / M[r]![r]!;
  }
  return x;
}

// ---------------------------------------------------------------------------------------------
// Averaged model.

export interface AveragedPoint {
  state: BuckState;
  duty: number;
  vOutV: number;
  iInA: number;
  iOutA: number;
  pInW: number;
  pOutW: number;
  /** Peak-to-peak inductor ripple (analytic), A. */
  rippleA: number;
  /** Peak-to-peak output ripple, capacitive part plus ESR, V. */
  rippleV: number;
  /** Loss powers, W (the LossBreakdown fields as power). */
  losses: LossBreakdown;
  /** P_out / (P_in + P_gate). */
  efficiency: number;
}

/**
 * Averaged quantities at state (v_in, i_L, v_C) and duty D: ⟨v_sw⟩, ripple from the on-interval
 * slope, conduction losses with I_rms² = I² + ΔI²/12, edge losses at the valley and peak current.
 */
function averaged(p: BuckParams, load: BuckLoad, duty: number, s: BuckState) {
  const T = 1 / p.fswHz;
  const dd = (2 * p.deadTimeS) / T;
  const dLs = 1 - duty - dd;
  const iL = s.iLA;
  const [vo, iLoad] = outputNode(p, load, s.vCV, iL);
  const ripple = Math.max(0, ((s.vInV - iL * (p.rHsOhm + p.rDcrOhm) - vo) * duty * T) / p.lH);
  const rms2 = iL * iL + (ripple * ripple) / 12;
  const vBody = iL >= 0 ? -p.vBodyV : s.vInV + p.vBodyV;
  const vSw = duty * s.vInV - iL * (duty * p.rHsOhm + dLs * p.rLsOhm) + dd * vBody;
  const losses: LossBreakdown = {
    highSideConductionJ: duty * rms2 * p.rHsOhm,
    lowSideConductionJ: dLs * rms2 * p.rLsOhm,
    bodyDiodeJ: dd * p.vBodyV * Math.abs(iL),
    inductorJ: rms2 * p.rDcrOhm,
    capacitorEsrJ: ((ripple * ripple) / 12) * p.esrOhm,
    outputPathJ: iLoad * iLoad * p.rOutOhm,
    switchingEdgeJ: 0.5 * s.vInV * (Math.max(iL - ripple / 2, 0) * p.trS + Math.max(iL + ripple / 2, 0) * p.tfS) * p.fswHz,
    gateDriveJ: 2 * p.qgC * p.vgV * p.fswHz,
  };
  // Input current: the high side's mean current plus the losses the averaged state equations do
  // not carry (ripple parts of conduction, ESR, edges), so that P_in = P_out + losses at steady state.
  const ripplePart = ((ripple * ripple) / 12) * (duty * p.rHsOhm + dLs * p.rLsOhm + p.rDcrOhm) + losses.capacitorEsrJ + losses.switchingEdgeJ;
  const iHs = duty * iL + (iL < 0 ? dd * iL : 0) + (s.vInV > 0 ? ripplePart / s.vInV : 0);
  return { vo, iLoad, vSw, iHs, ripple, losses };
}

/** Averaged-model derivatives (for transients). */
export function averagedRates(p: BuckParams, src: BuckSource, load: BuckLoad, duty: number, s: BuckState): BuckState {
  const a = averaged(p, load, duty, s);
  const iSrc = idealSource(src) ? a.iHs : src.kind === "voltage" ? (src.vV - s.vInV) / src.rOhm : stringCurrent(src.string, Math.max(s.vInV, 0));
  return {
    vInV: idealSource(src) ? 0 : (iSrc - a.iHs) / p.cinF,
    iLA: (a.vSw - s.iLA * p.rDcrOhm - a.vo) / p.lH,
    vCV: (s.iLA - a.iLoad) / p.coutF,
  };
}

function pointFrom(p: BuckParams, load: BuckLoad, duty: number, s: BuckState): AveragedPoint {
  const a = averaged(p, load, duty, s);
  const pIn = s.vInV * a.iHs;
  const pOut = loadPower(p, load, a.vo, a.iLoad);
  return {
    state: s, duty, vOutV: a.vo, iInA: a.iHs, iOutA: a.iLoad, pInW: pIn, pOutW: pOut, rippleA: a.ripple,
    rippleV: a.ripple / (8 * p.fswHz * p.coutF) + a.ripple * p.esrOhm, losses: a.losses,
    efficiency: pIn > 0 ? pOut / (pIn + a.losses.gateDriveJ) : 0,
  };
}

/** Averaged steady state at a fixed duty (Newton on the two or three averaged equations). */
// #region excerpt:buck-averaged
export function averagedSteadyState(p: BuckParams, src: BuckSource, load: BuckLoad, duty: number): AveragedPoint {
  const ideal = idealSource(src);
  // Unknowns: i_L (and v_in unless the source is ideal). At steady state i_C = 0, so
  // i_load = i_L and v_C = v_o = V_L + i_L (R_out + R_L).
  const vcFor = (iL: number) => load.vV + iL * (p.rOutOhm + load.rOhm);
  const residual = (vIn: number, iL: number): [number, number] => {
    const a = averaged(p, load, duty, { vInV: vIn, iLA: iL, vCV: vcFor(iL) });
    const iSrc = ideal ? a.iHs : src.kind === "voltage" ? (src.vV - vIn) / src.rOhm : stringCurrent(src.string, Math.max(vIn, 0));
    return [a.vSw - iL * p.rDcrOhm - a.vo, iSrc - a.iHs];
  };
  let vIn = src.kind === "voltage" ? src.vV : 0.8 * stringVoc(src.string);
  let iL = 0.5;
  for (let it = 0; it < 100; it++) {
    const [f1, f2] = residual(vIn, iL);
    if (Math.abs(f1) < 1e-13 && (ideal || Math.abs(f2) < 1e-14)) break;
    const h2 = 1e-7 * Math.max(0.1, Math.abs(iL));
    const [a1, a2] = residual(vIn, iL + h2);
    if (ideal) {
      iL -= f1 / ((a1 - f1) / h2);
      continue;
    }
    const h1 = 1e-7 * Math.max(1, Math.abs(vIn));
    const [b1, b2] = residual(vIn + h1, iL);
    const [dv, di] = solveLinear([[(b1 - f1) / h1, (a1 - f1) / h2], [(b2 - f2) / h1, (a2 - f2) / h2]], [f1, f2]);
    let lam = 1;
    const n0 = Math.max(Math.abs(f1), Math.abs(f2));
    while (lam > 1e-4) {
      const [g1, g2] = residual(vIn - lam * dv!, iL - lam * di!);
      if (Math.max(Math.abs(g1), Math.abs(g2)) < n0 && vIn - lam * dv! > 0) break;
      lam /= 2;
    }
    vIn -= lam * dv!;
    iL -= lam * di!;
  }
  return pointFrom(p, load, duty, { vInV: vIn, iLA: iL, vCV: vcFor(iL) });
}
// #endregion excerpt:buck-averaged

/** Duty at which the averaged inductor balance ⟨v_sw⟩ = v_o + i_L R_dcr holds for state s
 * (⟨v_sw⟩ is affine in D for a fixed ripple; iterate on the ripple). */
function dutyForState(p: BuckParams, load: BuckLoad, s: BuckState): number {
  let duty = Math.min(0.95, Math.max(0.02, (s.vCV + s.iLA * (p.rDcrOhm + p.rLsOhm)) / Math.max(s.vInV, 1e-9)));
  for (let k = 0; k < 50; k++) {
    const a = averaged(p, load, duty, s);
    const target = a.vo + s.iLA * p.rDcrOhm;
    const slope = s.vInV - s.iLA * (p.rHsOhm - p.rLsOhm);
    const next = duty + (target - a.vSw) / slope;
    if (Math.abs(next - duty) < 1e-15) return next;
    duty = next;
  }
  return duty;
}

/**
 * Averaged steady state with the input voltage held at v_in by the MPPT voltage loop: the duty
 * cycle and inductor current that draw exactly the source current at v_in.
 */
// #region excerpt:buck-at-input
export function averagedAtInputVoltage(p: BuckParams, iSourceA: number, vInV: number, load: BuckLoad): AveragedPoint {
  const r = p.rOutOhm + load.rOhm;
  // For a candidate i_L: output fixed by the load, duty from the inductor balance, then the input current.
  const at = (iL: number) => {
    const vC = load.vV + iL * r;
    const s: BuckState = { vInV: vInV, iLA: iL, vCV: vC };
    const duty = dutyForState(p, load, s);
    return { duty, s, iIn: averaged(p, load, duty, s).iHs };
  };
  // i_in(i_L) is increasing; bisect for i_in = i_source.
  let lo = 0;
  let hi = Math.max(iSourceA * vInV, 1e-6) / Math.max(load.vV, 0.1) * 2 + 0.1;
  if (iSourceA <= at(0).iIn) return pointFrom(p, load, at(0).duty, at(0).s);
  for (let k = 0; k < 200 && hi - lo > 1e-14; k++) {
    const mid = 0.5 * (lo + hi);
    if (at(mid).iIn < iSourceA) lo = mid;
    else hi = mid;
  }
  const best = at(0.5 * (lo + hi));
  return pointFrom(p, load, best.duty, best.s);
}
// #endregion excerpt:buck-at-input

/**
 * Averaged steady state of a regulator: ideal input v_in, the voltage loop holds the load terminal
 * at v_out, and the load draws i_out (a resistor v_out/i_out). At steady state i_L = i_out and
 * v_C = v_out + i_out R_out; the duty follows from the inductor balance.
 */
// #region excerpt:buck-at-output
export function averagedAtOutputVoltage(p: BuckParams, vInV: number, vOutV: number, iOutA: number): AveragedPoint {
  if (!(iOutA > 0)) throw new RangeError("averagedAtOutputVoltage: the output current must be positive");
  const load = resistorLoad(vOutV / iOutA);
  const s: BuckState = { vInV, iLA: iOutA, vCV: vOutV + iOutA * p.rOutOhm };
  return pointFrom(p, load, dutyForState(p, load, s), s);
}
// #endregion excerpt:buck-at-output

// ---------------------------------------------------------------------------------------------
// Perturb and observe.

export interface PerturbObserveOptions {
  stepV?: number;
  periodS?: number;
  durationS: number;
  vStartV: number;
}

export interface TrackingTrace {
  tS: number[];
  vRefV: number[];
  pPvW: number[];
  pMppW: number[];
  /** ∫P_pv dt / ∫P_mpp dt over the run. */
  trackingEfficiency: number;
}

/**
 * Perturb and observe on the string voltage: every period the voltage loop settles the input at
 * v_ref (quasi-static, stated assumption), the controller compares P with the previous sample and
 * keeps or reverses the perturbation direction. `stringAt(t)` supplies the string at each time.
 */
// #region excerpt:pando
export function perturbAndObserve(stringAt: (tS: number) => PvString, mppAt: (tS: number) => number, o: PerturbObserveOptions): TrackingTrace {
  const step = o.stepV ?? M.perturbStep.value;
  const period = o.periodS ?? M.perturbPeriod.value;
  const n = Math.round(o.durationS / period);
  const trace: TrackingTrace = { tS: [], vRefV: [], pPvW: [], pMppW: [], trackingEfficiency: 0 };
  let v = o.vStartV;
  let dir = -1;
  let pPrev = -Infinity;
  let guess: number | undefined;
  let sumP = 0;
  let sumMpp = 0;
  for (let k = 0; k <= n; k++) {
    const t = k * period;
    const s = stringAt(t);
    const i = stringCurrent(s, v, guess);
    guess = i;
    const pw = v * i;
    const mpp = mppAt(t);
    trace.tS.push(t);
    trace.vRefV.push(v);
    trace.pPvW.push(pw);
    trace.pMppW.push(mpp);
    if (k > 0) {
      sumP += pw;
      sumMpp += mpp;
    }
    if (pw < pPrev) dir = -dir;
    pPrev = pw;
    v = Math.max(0, v + dir * step);
  }
  trace.trackingEfficiency = sumMpp > 0 ? sumP / sumMpp : 0;
  return trace;
}
// #endregion excerpt:pando

/** Analytic CCM checks (architecture §5.2): ripple, output ripple and the CCM/DCM boundary. */
export function analyticRipple(p: BuckParams, vInV: number, duty: number) {
  const di = (vInV * duty * (1 - duty)) / (p.lH * p.fswHz);
  return { rippleA: di, rippleV: di / (8 * p.fswHz * p.coutF), ccmBoundaryA: di / 2 };
}
