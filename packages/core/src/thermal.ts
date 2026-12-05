// Thermal, L1: one lumped node for the whole spacecraft (spec/models/thermal.md).
//   C dT/dt = Q_sun + Q_albedo + Q_IR - dE_batt/dt - P_RF - eps sigma A T^4
// Everything absorbed becomes heat except the energy stored in the battery and
// the RF power radiated by the antenna, so electrical loads, conversion losses
// and curtailed power need no separate terms and nothing is counted twice.
import { KELVIN, STEFAN_BOLTZMANN } from "./constants";

export interface ThermalParams {
  absorptivity: number;
  emissivity: number;
  heatCapacityJPerK: number;
  totalAreaM2: number;
}

export interface ThermalInputs {
  /** Absorbed direct sunlight, W (already includes absorptivity). */
  solarAbsorbedW: number;
  /** Absorbed Earth albedo, W. */
  albedoAbsorbedW: number;
  /** Absorbed Earth infrared, W. */
  infraredAbsorbedW: number;
  /** Rate of energy stored in the battery, W (negative when discharging). */
  batteryStoredW: number;
  /** RF power leaving through the antenna, W. */
  rfRadiatedW: number;
}

// #region excerpt:thermal
export function thermalRate(tempK: number, q: ThermalInputs, p: ThermalParams): number {
  if (!(tempK > 0)) throw new Error("Temperature must be positive kelvin.");
  const emitted = p.emissivity * STEFAN_BOLTZMANN * p.totalAreaM2 * tempK ** 4;
  const net = q.solarAbsorbedW + q.albedoAbsorbedW + q.infraredAbsorbedW - q.batteryStoredW - q.rfRadiatedW - emitted;
  return net / p.heatCapacityJPerK;
}
// #endregion excerpt:thermal

/** Classical RK4 step; `inputsAt(s)` gives the heat inputs at s seconds into the step. */
export function thermalStep(tempK: number, h: number, inputsAt: (s: number) => ThermalInputs, p: ThermalParams): number {
  const k1 = thermalRate(tempK, inputsAt(0), p);
  const k2 = thermalRate(tempK + (h / 2) * k1, inputsAt(h / 2), p);
  const k3 = thermalRate(tempK + (h / 2) * k2, inputsAt(h / 2), p);
  const k4 = thermalRate(tempK + h * k3, inputsAt(h), p);
  return tempK + (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
}

/** Equilibrium temperature for constant inputs, K. */
export function equilibriumTemperatureK(q: ThermalInputs, p: ThermalParams): number {
  const net = q.solarAbsorbedW + q.albedoAbsorbedW + q.infraredAbsorbedW - q.batteryStoredW - q.rfRadiatedW;
  if (!(net > 0)) throw new Error("No positive equilibrium without net heat input.");
  return (net / (p.emissivity * STEFAN_BOLTZMANN * p.totalAreaM2)) ** 0.25;
}

export const toKelvin = (c: number) => c + KELVIN;
export const toCelsius = (k: number) => k - KELVIN;
