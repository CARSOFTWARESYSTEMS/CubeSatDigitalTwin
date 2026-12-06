// Scalar Kalman filter for state of charge (method demonstration for Keynote
// slide 7 and lesson 29). Prediction uses the engine's energy rate (coulomb
// counting); measurements are SYNTHETIC unless a measured dataset is supplied.
import type { SimulationResult } from "./simulate";
import { stateAt } from "./trajectory";

export interface KalmanPoint {
  t: number;
  estimate: number;
  sigma: number;
  measurement: number | null;
  innovation: number | null;
}

export interface KalmanOptions {
  x0: number;
  p0: number;
  /** Process noise variance per second (SOC^2/s). */
  q: number;
  /** Measurement noise standard deviation (SOC). */
  r: number;
}

/**
 * Predict: x_k = x_{k-1} + (E(t_k) - E(t_{k-1})) / E_eff, P_k = P_{k-1} + q * dt.
 * Update:  K = P / (P + r^2),  x = x + K (z - x),  P = (1 - K) P.
 */
// #region excerpt:kalman
export function kalmanSoc(result: SimulationResult, measurements: { t: number; value: number }[], o: KalmanOptions): KalmanPoint[] {
  const capacityJ = result.params.battery.nominalEnergy * 3600 * result.params.initial.soh;
  let x = o.x0, P = o.p0, tPrev = measurements[0]?.t ?? 0;
  let ePrev = stateAt(result, tPrev).energyJ;
  const out: KalmanPoint[] = [];
  for (const m of measurements) {
    const e = stateAt(result, m.t).energyJ;
    x += (e - ePrev) / capacityJ;
    P += o.q * (m.t - tPrev);
    const K = P / (P + o.r * o.r);
    const innovation = m.value - x;
    x += K * innovation;
    P = (1 - K) * P;
    out.push({ t: m.t, estimate: x, sigma: Math.sqrt(P), measurement: m.value, innovation });
    tPrev = m.t;
    ePrev = e;
  }
  return out;
}
// #endregion excerpt:kalman
