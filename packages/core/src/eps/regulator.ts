// 5 V and 3.3 V rail regulators (spec/models/distribution.md; H0-BEHAVIORAL-MODEL-STRATEGY §4.5):
// synchronous bucks from VBAT, evaluated with the averaged model of buck.ts at a regulated output.
// Forced PWM: at light load the gate drive, the ripple conduction loss and the quiescent current
// dominate, so the efficiency falls towards zero load.
import { type AveragedPoint, type BuckParams, type LossBreakdown, averagedAtOutputVoltage } from "./buck";
import { EPS_L2_PARAMETERS } from "./parameters";

const R = EPS_L2_PARAMETERS.regulators;

export type RailId = "5V" | "3V3";

export interface RegulatorParams {
  id: RailId;
  vOutV: number;
  ratedA: number;
  quiescentA: number;
  converter: BuckParams;
}

const REGULATOR_CONVERTER: BuckParams = {
  fswHz: R.switchingFrequency.value, lH: R.inductance.value, rDcrOhm: R.inductorResistance.value, coutF: R.outputCapacitance.value,
  esrOhm: R.outputEsr.value, cinF: R.inputCapacitance.value, rHsOhm: R.highSideResistance.value, rLsOhm: R.lowSideResistance.value,
  trS: R.riseTime.value, tfS: R.fallTime.value, qgC: R.gateCharge.value, vgV: R.gateDriveVoltage.value, deadTimeS: R.deadTime.value,
  vBodyV: R.bodyDiodeDrop.value, rOutOhm: 0,
};

export const REFERENCE_REGULATORS: Record<RailId, RegulatorParams> = {
  "5V": { id: "5V", vOutV: R.rail5VOutput.value, ratedA: R.ratedCurrent.value, quiescentA: R.quiescentCurrent.value, converter: REGULATOR_CONVERTER },
  "3V3": { id: "3V3", vOutV: R.rail3V3Output.value, ratedA: R.ratedCurrent.value, quiescentA: R.quiescentCurrent.value, converter: REGULATOR_CONVERTER },
};

/** Smallest output current evaluated; a disabled-load rail is evaluated here (forced PWM keeps switching). */
export const REGULATOR_MIN_CURRENT_A = 1e-6;

export interface RegulatorPoint {
  vInV: number;
  iOutA: number;
  duty: number;
  pOutW: number;
  /** Total power drawn from VBAT: power stage, gate drive and quiescent, W. */
  pInW: number;
  iInA: number;
  /** Loss powers, W. */
  losses: LossBreakdown;
  quiescentW: number;
  efficiency: number;
  converter: AveragedPoint;
}

// #region excerpt:regulator-point
export function regulatorPoint(r: RegulatorParams, vInV: number, iOutA: number): RegulatorPoint {
  const i = Math.max(iOutA, REGULATOR_MIN_CURRENT_A);
  const a = averagedAtOutputVoltage(r.converter, vInV, r.vOutV, i);
  const quiescentW = vInV * r.quiescentA;
  const pInW = a.pInW + a.losses.gateDriveJ + quiescentW;
  return { vInV, iOutA: i, duty: a.duty, pOutW: a.pOutW, pInW, iInA: pInW / vInV, losses: a.losses, quiescentW, efficiency: a.pOutW / pInW, converter: a };
}
// #endregion excerpt:regulator-point

export interface RegulatorMap {
  id: RailId;
  vInV: number[];
  iOutA: number[];
  /** efficiency[k][j] at vInV[k], iOutA[j]. */
  efficiency: number[][];
  pInW: number[][];
}

/** Efficiency map over input voltage and load (computed, not interpolated). */
export function regulatorMap(r: RegulatorParams, vInV: readonly number[], iOutA: readonly number[]): RegulatorMap {
  const pts = vInV.map((v) => iOutA.map((i) => regulatorPoint(r, v, i)));
  return { id: r.id, vInV: [...vInV], iOutA: [...iOutA], efficiency: pts.map((row) => row.map((p) => p.efficiency)), pInW: pts.map((row) => row.map((p) => p.pInW)) };
}

export const MAP_INPUT_VOLTAGES = [6.0, 6.6, 7.2, 7.8, 8.4];
export const MAP_LOAD_CURRENTS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1.0, 1.25, 1.5];
