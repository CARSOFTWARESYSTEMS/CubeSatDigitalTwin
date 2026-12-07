// Battery temperature and ageing for lesson 18: stated semi-empirical forms with representative
// coefficients (the structure of e.g. Schmalstieg et al., J. Power Sources 257, 2014: calendar fade
// ∝ √t with Arrhenius and SOC stress, cycle fade ∝ charge throughput). The coefficients are NOT fitted
// to CT-REF-3U's cells; each carries a stated uncertainty, propagated by seeded Monte Carlo.
//
//   Arrhenius:      k(T) = exp(−Eₐ/R · (1/T − 1/T_ref))
//   calendar fade:  q_cal = a · k_cal(T) · s(SOC) · √(t / 1 day),  s(SOC) = 0.6 + 0.8 SOC  (s(0.5) = 1)
//   cycle fade:     q_cyc = b · k_cyc(T) · EFC,  EFC = equivalent full cycles
//   SOH = 1 − q_cal − q_cyc;  R0 = R0_ref · k_R(T) · (1 + g (1 − SOH));  usable Q also falls in the cold.
import type { CellEcmParams } from "./eps/battery-ecm";
import { xoshiro128ss } from "./prng";

export const GAS_R = 8.314462618; // J/(mol K)
export const T_REF_C = 25;

export interface AgeingCoefficients {
  /** Calendar fade per √day at 25 °C, SOC 0.5. */ aCal: number;
  /** Calendar activation energy, J/mol. */ eaCal: number;
  /** Cycle fade per equivalent full cycle at 25 °C. */ bCyc: number;
  /** Cycle activation energy, J/mol. */ eaCyc: number;
  /** Resistance growth per unit of capacity fade. */ gR: number;
  /** Activation energy of the ohmic resistance, J/mol. */ eaR: number;
  /** Fractional loss of accessible capacity per kelvin below 25 °C. */ coldQ: number;
}

/** Representative coefficients: ≈ 3 % calendar fade in a year at 25 °C, 50 % SOC; 20 % fade after 1000 full cycles. */
export const REFERENCE_AGEING: AgeingCoefficients = { aCal: 0.03 / Math.sqrt(365), eaCal: 50e3, bCyc: 2e-4, eaCyc: 30e3, gR: 2.5, eaR: 25e3, coldQ: 0.006 };
/** One-sigma relative uncertainty of each coefficient (stated, for Monte Carlo). */
export const AGEING_UNCERTAINTY = { aCal: 0.3, bCyc: 0.3, temperatureK: 4, initialCapacity: 0.02 } as const;

// #region excerpt:ageing
export const arrhenius = (tC: number, ea: number, tRefC = T_REF_C) => Math.exp((-ea / GAS_R) * (1 / (tC + 273.15) - 1 / (tRefC + 273.15)));

export interface AgeingConditions { tC: number; meanSoc: number; efcPerDay: number }
export interface AgeingResult { calendar: number; cycle: number; soh: number }

export function sohAfter(days: number, c: AgeingConditions, k: AgeingCoefficients = REFERENCE_AGEING): AgeingResult {
  const calendar = k.aCal * arrhenius(c.tC, k.eaCal) * (0.6 + 0.8 * c.meanSoc) * Math.sqrt(Math.max(0, days));
  const cycle = k.bCyc * arrhenius(c.tC, k.eaCyc) * c.efcPerDay * Math.max(0, days);
  return { calendar, cycle, soh: Math.max(0, 1 - calendar - cycle) };
}

/** The ohmic resistance at a temperature and state of health against a new cell at 25 °C (Arrhenius, rising as it gets colder). */
export const resistanceFactor = (tC: number, soh = 1, k: AgeingCoefficients = REFERENCE_AGEING) => arrhenius(tC, -k.eaR) * (1 + k.gR * (1 - soh));

/** The cell at a state of health and temperature: capacity, resistances. */
export function agedCell(base: CellEcmParams, soh: number, tC: number, k: AgeingCoefficients = REFERENCE_AGEING): CellEcmParams {
  const cold = Math.max(0, 1 - k.coldQ * Math.max(0, T_REF_C - tC));
  const rFactor = resistanceFactor(tC, soh, k); // −Eₐ: resistance rises as it gets colder
  return { ...base, capacityAh: base.capacityAh * soh * cold, r0Ohm: base.r0Ohm * rFactor, r1Ohm: base.r1Ohm * rFactor };
}
// #endregion excerpt:ageing

export interface Percentiles { p5: number; p50: number; p95: number }
export const percentiles = (xs: number[]): Percentiles => {
  const s = [...xs].sort((a, b) => a - b), q = (f: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(f * (s.length - 1))))]!;
  return { p5: q(0.05), p50: q(0.5), p95: q(0.95) };
};

/** Monte Carlo of SOH after `days`: lognormal coefficient spread, Gaussian temperature, initial capacity. */
export function monteCarloSoh(days: number, c: AgeingConditions, n = 400, seed = 1806, k: AgeingCoefficients = REFERENCE_AGEING): number[] {
  const rnd = xoshiro128ss(seed);
  const gauss = () => { const u = Math.max(1e-12, rnd()), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const kk = { ...k, aCal: k.aCal * Math.exp(AGEING_UNCERTAINTY.aCal * gauss()), bCyc: k.bCyc * Math.exp(AGEING_UNCERTAINTY.bCyc * gauss()) };
    const r = sohAfter(days, { ...c, tC: c.tC + AGEING_UNCERTAINTY.temperatureK * gauss() }, kk);
    out.push(Math.max(0, r.soh * (1 + AGEING_UNCERTAINTY.initialCapacity * gauss())));
  }
  return out;
}
