// Sensor measurement chain (lesson 08): NTC thermistor → voltage divider → ADC → firmware conversion.
// The thermistor uses the beta model of the hardware registry's thermistor class:
//   R(T) = R25 · exp(B · (1/T − 1/T25)),  T25 = 298.15 K
// divider (NTC on the low side):  V = Vref · R / (R + Rfix)
// ADC (N bits, ideal, mid-tread): code = clamp(round(V / Vref · (2^N − 1)), 0, 2^N − 1)
// The firmware inverts each step. Parameter values in the lesson are stated assumptions.
import { KELVIN } from "./constants";

export const T25_K = 298.15;

export interface NtcParams { r25Ohm: number; betaK: number }
export interface ChainParams extends NtcParams { rFixedOhm: number; vRefV: number; adcBits: number }

export const ntcResistance = (tK: number, p: NtcParams) => {
  if (!(tK > 0)) throw new Error("Temperature must be positive kelvin.");
  return p.r25Ohm * Math.exp(p.betaK * (1 / tK - 1 / T25_K));
};
export const ntcTemperature = (rOhm: number, p: NtcParams) => {
  if (!(rOhm > 0)) throw new Error("Resistance must be positive.");
  return 1 / (1 / T25_K + Math.log(rOhm / p.r25Ohm) / p.betaK);
};

export const dividerVoltage = (rNtc: number, p: ChainParams) => (p.vRefV * rNtc) / (rNtc + p.rFixedOhm);
export const dividerResistance = (v: number, p: ChainParams) => (p.rFixedOhm * v) / (p.vRefV - v);

export function adcCode(v: number, p: ChainParams): number {
  const full = 2 ** p.adcBits - 1;
  return Math.min(full, Math.max(0, Math.round((v / p.vRefV) * full)));
}
export const codeVoltage = (code: number, p: ChainParams) => (code / (2 ** p.adcBits - 1)) * p.vRefV;

export interface ChainResult { tK: number; rOhm: number; v: number; code: number; vq: number; rq: number; tqK: number; errorK: number; lsbK: number }

/** One measurement through the whole chain, and the temperature step of one ADC code at that point. */
// #region excerpt:sensor
export function measureTemperature(tK: number, p: ChainParams): ChainResult {
  const rOhm = ntcResistance(tK, p);
  const v = dividerVoltage(rOhm, p);
  const code = adcCode(v, p);
  const safe = Math.min(2 ** p.adcBits - 2, Math.max(1, code)); // codes 0 and full scale cannot be inverted
  const vq = codeVoltage(safe, p);
  const rq = dividerResistance(vq, p);
  const tqK = ntcTemperature(rq, p);
  const tUp = ntcTemperature(dividerResistance(codeVoltage(safe + 1, p), p), p);
  return { tK, rOhm, v, code, vq, rq, tqK, errorK: tqK - tK, lsbK: Math.abs(tUp - tqK) };
}
// #endregion excerpt:sensor

/** I²C transaction time: 9 clocks per byte (8 data + ACK) plus start, repeated start and stop. */
export function i2cTransactionTime(bytes: number, fSclHz: number): number {
  if (!(bytes > 0) || !(fSclHz > 0)) throw new Error("Bytes and clock must be positive.");
  return (bytes * 9 + 3) / fSclHz;
}

/** Apparent frequency of a sampled sinusoid (aliasing), Hz: |f − round(f/fs)·fs|. */
export const aliasFrequency = (f: number, fs: number) => Math.abs(f - Math.round(f / fs) * fs);

export const toC = (k: number) => k - KELVIN;
