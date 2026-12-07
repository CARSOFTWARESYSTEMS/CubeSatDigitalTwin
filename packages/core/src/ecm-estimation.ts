// State-of-charge estimation on the L2 Thevenin cell (eps/battery-ecm.ts, called unchanged) for
// lesson 17. A seeded "truth" cell follows a load profile; a current sensor (noise + bias) and a
// voltage sensor (noise) measure it; three estimators run on the measurements:
//   · coulomb counting: integrate the measured current from an assumed initial SOC;
//   · voltage lookup: invert the OCV curve from the measured terminal voltage (ignores the IR drop);
//   · extended Kalman filter on x = [SOC, v1] with the cell's exact discretisation:
//       SOC⁺ = SOC − I Δt / (3600 Q),   v1⁺ = e^(−Δt/τ) v1 + (1 − e^(−Δt/τ)) R1 I
//       V = OCV(SOC) − R0 I − v1,       H = [dOCV/dSOC, −1]
// Everything is deterministic for a given seed (prng.ts).
import { cellStep, cellTerminalVoltage, ocvAt, ocvSlope, type CellEcmParams, type CellEcmState } from "./eps/battery-ecm";
import { xoshiro128ss } from "./prng";

export interface ProfileSegment { durationS: number; currentA: number; label: string }
export interface SensorModel { currentSigmaA: number; currentBiasA: number; voltageSigmaV: number }
export interface EstimationSample {
  tS: number; trueSoc: number; trueV: number; trueI: number; measV: number; measI: number;
  coulombSoc: number; lookupSoc: number; ekfSoc: number; ekfSigma: number; nees: number; label: string;
}

export function gaussian(rnd: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0, v = 0;
    while (u <= 1e-12) u = rnd();
    v = rnd();
    const m = Math.sqrt(-2 * Math.log(u));
    spare = m * Math.sin(2 * Math.PI * v);
    return m * Math.cos(2 * Math.PI * v);
  };
}

/** SOC whose OCV equals v (bisection on the monotonic table). */
export function socFromOcv(p: CellEcmParams, v: number): number {
  let lo = 0, hi = 1;
  if (v <= ocvAt(p.ocv, 0)) return 0;
  if (v >= ocvAt(p.ocv, 1)) return 1;
  for (let k = 0; k < 60; k++) { const m = 0.5 * (lo + hi); if (ocvAt(p.ocv, m) < v) lo = m; else hi = m; }
  return 0.5 * (lo + hi);
}

export interface EstimationOptions { trueStart: CellEcmState; assumedSoc: number; dt: number; seed: number; sensors: SensorModel; ekfInitialSigma: number }

// #region excerpt:ekf
export function runEstimators(p: CellEcmParams, profile: readonly ProfileSegment[], o: EstimationOptions): EstimationSample[] {
  const n = gaussian(xoshiro128ss(o.seed));
  const tau = p.r1Ohm * p.c1F, a = Math.exp(-o.dt / tau), qC = 3600 * p.capacityAh;
  let truth = o.trueStart, coulomb = o.assumedSoc, t = 0;
  // EKF state and covariance
  let x = [o.assumedSoc, 0], P = [[o.ekfInitialSigma ** 2, 0], [0, 1e-4]];
  const Qp = [[(o.sensors.currentSigmaA * o.dt / qC) ** 2 + 1e-12, 0], [0, ((1 - a) * p.r1Ohm * o.sensors.currentSigmaA) ** 2 + 1e-10]];
  const R = o.sensors.voltageSigmaV ** 2;
  const out: EstimationSample[] = [];
  for (const seg of profile) {
    for (let s = 0; s < seg.durationS - 1e-9; s += o.dt) {
      // truth moves with the true current
      truth = cellStep(p, truth, seg.currentA, o.dt).state;
      t += o.dt;
      const measI = seg.currentA + o.sensors.currentBiasA + o.sensors.currentSigmaA * n();
      const measV = cellTerminalVoltage(p, truth, seg.currentA) + o.sensors.voltageSigmaV * n();
      // coulomb counting
      coulomb -= (measI * o.dt) / qC;
      // voltage lookup (no IR correction)
      const lookup = socFromOcv(p, measV);
      // EKF predict
      x = [x[0]! - (measI * o.dt) / qC, a * x[1]! + (1 - a) * p.r1Ohm * measI];
      P = [[P[0]![0]! + Qp[0]![0]!, a * P[0]![1]!], [a * P[1]![0]!, a * a * P[1]![1]! + Qp[1]![1]!]];
      // EKF update
      const H = [ocvSlope(p.ocv, Math.min(1, Math.max(0, x[0]!))), -1];
      const yRes = measV - (ocvAt(p.ocv, Math.min(1, Math.max(0, x[0]!))) - p.r0Ohm * measI - x[1]!);
      const PHt = [P[0]![0]! * H[0]! + P[0]![1]! * H[1]!, P[1]![0]! * H[0]! + P[1]![1]! * H[1]!];
      const S = H[0]! * PHt[0]! + H[1]! * PHt[1]! + R;
      const K = [PHt[0]! / S, PHt[1]! / S];
      x = [x[0]! + K[0]! * yRes, x[1]! + K[1]! * yRes];
      P = [[P[0]![0]! - K[0]! * PHt[0]!, P[0]![1]! - K[0]! * PHt[1]!], [P[1]![0]! - K[1]! * PHt[0]!, P[1]![1]! - K[1]! * PHt[1]!]];
      // normalised estimation error squared on [SOC, v1] (consistency)
      const e0 = truth.soc - x[0]!, e1 = truth.v1V - x[1]!;
      const det = P[0]![0]! * P[1]![1]! - P[0]![1]! * P[1]![0]!;
      const nees = (P[1]![1]! * e0 * e0 - (P[0]![1]! + P[1]![0]!) * e0 * e1 + P[0]![0]! * e1 * e1) / det;
      out.push({ tS: t, trueSoc: truth.soc, trueV: cellTerminalVoltage(p, truth, seg.currentA), trueI: seg.currentA, measV, measI, coulombSoc: coulomb, lookupSoc: lookup, ekfSoc: x[0]!, ekfSigma: Math.sqrt(Math.max(0, P[0]![0]!)), nees, label: seg.label });
    }
  }
  return out;
}
// #endregion excerpt:ekf

/** Terminal-voltage response to a current step from rest: the R0 jump and the RC relaxation (exact). */
export function stepResponse(p: CellEcmParams, soc: number, i0: number, i1: number, durationS: number, dt = 1): { tS: number; v: number }[] {
  let s: CellEcmState = { soc, v1V: i0 * p.r1Ohm };
  const out = [{ tS: 0, v: cellTerminalVoltage(p, s, i0) }];
  for (let t = dt; t <= durationS + 1e-9; t += dt) { s = cellStep(p, s, i1, dt).state; out.push({ tS: t, v: cellTerminalVoltage(p, s, i1) }); }
  return out;
}

export interface ResponsePoint { tS: number; v: number; i: number; ocv: number; v1: number; label: string }
/** Noise-free response of the cell to a load profile, sampled every dt seconds (exact steps). */
export function profileResponse(p: CellEcmParams, profile: readonly ProfileSegment[], start: CellEcmState, dt = 1): ResponsePoint[] {
  let s = start, t = 0;
  const out: ResponsePoint[] = [{ tS: 0, v: cellTerminalVoltage(p, s, profile[0]?.currentA ?? 0), i: profile[0]?.currentA ?? 0, ocv: ocvAt(p.ocv, s.soc), v1: s.v1V, label: profile[0]?.label ?? "" }];
  for (const seg of profile) for (let k = 0; k < seg.durationS - 1e-9; k += dt) {
    s = cellStep(p, s, seg.currentA, dt).state; t += dt;
    out.push({ tS: t, v: cellTerminalVoltage(p, s, seg.currentA), i: seg.currentA, ocv: ocvAt(p.ocv, s.soc), v1: s.v1V, label: seg.label });
  }
  return out;
}
