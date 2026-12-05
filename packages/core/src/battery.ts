// Battery, L1 energy model (spec/models/battery.md).
// Sign convention: request = P_load - P_array at the bus. Positive = discharge.
// Over a sub-step of length dt with a constant request:
//   charging:    P_in  = min(-request, P_ch,max,  (E_max - E) / (eta_c dt));  E += eta_c P_in dt
//   discharging: P_out = min(request,  P_dis,max, (E - E_min) eta_d / dt);   E -= P_out dt / eta_d
// Surplus that cannot be stored is curtailed. Demand that cannot be met is unmet.
// Nothing is clamped silently: every limit shows up in curtailed or unmet.

import { J_PER_WH } from "./constants";

/**
 * Capacity semantics (13-SCIENTIFIC-CORRECTIONS §13.3): effective capacity is
 * E_eff = E_nom · SOH; stored energy is bounded by the SOC window [socMin, socMax]
 * of E_eff. SOH is constant within one L1 run (no fade model). Used by simulate().
 */
export function batteryCapacity(p: { battery: { nominalEnergy: number; socMin: number; socMax: number }; initial: { soh: number } }) {
  const effectiveJ = p.battery.nominalEnergy * J_PER_WH * p.initial.soh;
  return { effectiveJ, minJ: p.battery.socMin * effectiveJ, maxJ: p.battery.socMax * effectiveJ };
}

export interface BatteryParams {
  /** Usable capacity at this state of health, J (nominal energy x SOH). */
  capacityJ: number;
  socMin: number;
  socMax: number;
  chargeEfficiency: number;
  dischargeEfficiency: number;
  maxChargeW: number;
  maxDischargeW: number;
}

export interface BatteryFlows {
  /** Bus power accepted into the battery, W. */
  chargeW: number;
  /** Bus power delivered by the battery, W. */
  dischargeW: number;
  /** Surplus that could not be stored, W. */
  curtailedW: number;
  /** Demand the battery could not supply, W. */
  unmetW: number;
  /** Conversion loss inside the battery, W. */
  lossW: number;
  /** Rate of change of stored energy, W. */
  dEdtW: number;
}

export function batteryFlows(energyJ: number, requestW: number, dt: number, p: BatteryParams): BatteryFlows {
  if (!(dt > 0)) throw new Error("Step must be positive.");
  const eMax = p.socMax * p.capacityJ;
  const eMin = p.socMin * p.capacityJ;
  if (requestW < 0) {
    const surplus = -requestW;
    const headroom = Math.max(0, eMax - energyJ);
    const accepted = Math.min(surplus, p.maxChargeW, headroom / (p.chargeEfficiency * dt));
    return {
      chargeW: accepted,
      dischargeW: 0,
      curtailedW: surplus - accepted,
      unmetW: 0,
      lossW: (1 - p.chargeEfficiency) * accepted,
      dEdtW: p.chargeEfficiency * accepted,
    };
  }
  if (requestW > 0) {
    const available = Math.max(0, energyJ - eMin);
    const delivered = Math.min(requestW, p.maxDischargeW, (available * p.dischargeEfficiency) / dt);
    return {
      chargeW: 0,
      dischargeW: delivered,
      curtailedW: 0,
      unmetW: requestW - delivered,
      lossW: delivered * (1 / p.dischargeEfficiency - 1),
      dEdtW: -delivered / p.dischargeEfficiency,
    };
  }
  return { chargeW: 0, dischargeW: 0, curtailedW: 0, unmetW: 0, lossW: 0, dEdtW: 0 };
}
