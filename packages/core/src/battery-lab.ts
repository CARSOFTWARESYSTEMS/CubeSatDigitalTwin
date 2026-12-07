// Battery laboratory procedures for chapter 6 lessons, built on the L2 cell model (eps/battery-ecm.ts,
// called unchanged): a constant-current discharge to a cut-off voltage with its charge and energy
// ledger, and the conversion between charge-based and energy-based state of charge.
import { cellStep, cellTerminalVoltage, ocvIntegral, type CellEcmParams, type CellEcmState } from "./eps/battery-ecm";

export interface DischargePoint { tS: number; soc: number; v: number; ah: number; wh: number }
export interface DischargeRun {
  points: DischargePoint[];
  /** Charge delivered to the cut-off, Ah. */ deliveredAh: number;
  /** Energy delivered at the terminals, Wh. */ deliveredWh: number;
  /** Heat in R0 and R1, Wh. */ heatWh: number;
  /** Chemical energy released, Wh. */ chemicalWh: number;
  /** Ledger residual: chemical − terminal − heat − ΔE_C1, Wh. */ residualWh: number;
  endSoc: number;
  reachedCutoff: boolean;
}

/** Constant-current discharge from `start` until the terminal voltage reaches the cut-off (exact steps of dt). */
// #region excerpt:cc-discharge
export function constantCurrentDischarge(p: CellEcmParams, iA: number, cutoffV: number, start: CellEcmState = { soc: 1, v1V: 0 }, dt = 5): DischargeRun {
  if (!(iA > 0)) throw new Error("Discharge current must be positive.");
  let s = start, t = 0, ah = 0, terminal = 0, heat = 0, chem = 0, rc = 0;
  const points: DischargePoint[] = [{ tS: 0, soc: s.soc, v: cellTerminalVoltage(p, s, iA), ah: 0, wh: 0 }];
  let reached = false;
  for (let k = 0; k < 1e6; k++) {
    const step = cellStep(p, s, iA, dt);
    if (step.state.soc <= 0 || cellTerminalVoltage(p, step.state, iA) <= cutoffV) { reached = cellTerminalVoltage(p, step.state, iA) <= cutoffV; break; }
    s = step.state; t += dt;
    ah += step.chargeC / 3600; terminal += step.terminalJ; heat += step.heatR0J + step.heatR1J; chem += step.chemicalJ; rc += step.rcStoredJ;
    if (k % 6 === 0) points.push({ tS: t, soc: s.soc, v: cellTerminalVoltage(p, s, iA), ah, wh: terminal / 3600 });
  }
  points.push({ tS: t, soc: s.soc, v: cellTerminalVoltage(p, s, iA), ah, wh: terminal / 3600 });
  return { points, deliveredAh: ah, deliveredWh: terminal / 3600, heatWh: heat / 3600, chemicalWh: chem / 3600, residualWh: (chem - terminal - heat - rc) / 3600, endSoc: s.soc, reachedCutoff: reached };
}
// #endregion excerpt:cc-discharge

/** Fraction of the cell's chemical energy stored at a charge-based SOC: U(soc) / U(1). */
export const energyFraction = (p: CellEcmParams, soc: number) => ocvIntegral(p.ocv, soc) / ocvIntegral(p.ocv, 1);
/** Chemical energy stored at a charge-based SOC, Wh. */
export const storedEnergyWh = (p: CellEcmParams, soc: number) => p.capacityAh * ocvIntegral(p.ocv, soc);
