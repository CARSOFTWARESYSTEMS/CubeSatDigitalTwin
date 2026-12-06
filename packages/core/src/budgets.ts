// System budgets (lesson 06 and later): margins, the data budget and mass with growth allowances.
// Arithmetic only; the energy budget comes from the engine run itself (metrics and ledger).
//
//   margin            = (available − required) / required
//   data generated    = R_payload · duty · 86400 + R_housekeeping · 86400            [bit/day]
//   data downlinked   = R_downlink · η_protocol · passes/day · pass duration          [bit/day]
//   mass with growth  = Σ m_i · (1 + g(basis_i))

/** Relative margin of an available quantity over a required one (positive = margin, negative = shortfall). */
export function margin(available: number, required: number): number {
  if (!(required > 0)) throw new Error("The required quantity must be positive.");
  return (available - required) / required;
}

export interface DataBudgetInput {
  /** Payload data rate while on, bit/s. */
  payloadRateBps: number;
  /** Fraction of time the payload is on. */
  payloadDuty: number;
  /** Housekeeping telemetry rate, continuous, bit/s. */
  housekeepingRateBps: number;
  /** Downlink rate on the air, bit/s. */
  downlinkRateBps: number;
  /** Fraction of the air rate that is user data (framing, coding, retransmission overhead removed). */
  protocolEfficiency: number;
  passesPerDay: number;
  passDurationS: number;
}

export interface DataBudget { generatedBitsPerDay: number; downlinkBitsPerDay: number; margin: number; backlogBitsPerDay: number }

export function dataBudget(i: DataBudgetInput): DataBudget {
  for (const [k, v] of Object.entries(i)) if (!(Number.isFinite(v) && v >= 0)) throw new Error(`${k} must be a non-negative number.`);
  if (i.payloadDuty > 1 || i.protocolEfficiency > 1) throw new Error("Duty and protocol efficiency are fractions.");
  const generated = (i.payloadRateBps * i.payloadDuty + i.housekeepingRateBps) * 86400;
  const downlink = i.downlinkRateBps * i.protocolEfficiency * i.passesPerDay * i.passDurationS;
  return { generatedBitsPerDay: generated, downlinkBitsPerDay: downlink, margin: generated > 0 ? margin(downlink, generated) : Infinity, backlogBitsPerDay: Math.max(0, generated - downlink) };
}

export type MassBasis = "published" | "computed" | "estimate" | "rollup";

/** Total mass with a growth allowance per maturity basis (fractions, e.g. 0.05 / 0.10 / 0.20). */
export function massWithGrowth(items: readonly { massG: number; basis: MassBasis }[], growth: Partial<Record<MassBasis, number>>): { baseG: number; withGrowthG: number } {
  let base = 0, grown = 0;
  for (const it of items) {
    if (!(it.massG >= 0)) throw new Error("Masses must be non-negative.");
    base += it.massG;
    grown += it.massG * (1 + (growth[it.basis] ?? 0));
  }
  return { baseG: base, withGrowthG: grown };
}

/** Mass and centre of mass after adding a point mass m (kg) at r (mm), body frame:
 *  M' = M + m,  r'_cm = (M r_cm + m r) / M'. */
export function addPointMass(base: { massKg: number; comMm: readonly [number, number, number] }, mKg: number, rMm: readonly [number, number, number]) {
  if (!(base.massKg > 0) || !(mKg >= 0)) throw new Error("Masses must be positive (base) and non-negative (added).");
  const M = base.massKg + mKg;
  return { massKg: M, comMm: [0, 1, 2].map((k) => (base.massKg * base.comMm[k]! + mKg * rMm[k]!) / M) as [number, number, number] };
}
