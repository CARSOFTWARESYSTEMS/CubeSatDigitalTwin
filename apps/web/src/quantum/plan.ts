// The question of project Q01 in its smallest form: in which of four slots of one orbit may the payload run? The battery
// and the sunlight are the engine's (packages/core); the plan is checked by an ordinary computer, all 16 of them.
import { applyOverrides, batteryCapacity, batteryFlows, eclipseFraction, orbitalPeriod, referenceMission, semiMajorAxis, simulate } from "@cubetwin/core";

/** Assumed for this example: a payload of 4 W, and a battery that is half full when the sunlight begins. */
export const EXAMPLE = { slots: 4, payloadW: 4, startSoc: 0.5 } as const;

const REF = referenceMission();
const A = semiMajorAxis(REF.orbit.altitude);
export const PERIOD_MIN = orbitalPeriod(A) / 60;
export const ECLIPSE_MIN = PERIOD_MIN * eclipseFraction(A, 0);
export const SUN_MIN = PERIOD_MIN - ECLIPSE_MIN;

/** Power on the bus in sunlight, as the engine's reference run gives it, and the spacecraft's own constant loads. */
const run = simulate(applyOverrides(REF, { simulation: { duration: PERIOD_MIN * 60 }, operations: { payloadDuty: 0, passesPerDay: 0 } }));
const lit = run.samples.filter((s) => !s.shadow);
const mean = (f: (s: (typeof lit)[number]) => number) => lit.reduce((x, s) => x + f(s) * s.dt, 0) / lit.reduce((x, s) => x + s.dt, 0);
export const SUN_W = mean((s) => s.busW);
export const BASE_W = mean((s) => s.loadW);
export const BATTERY_WH = REF.battery.nominalEnergy;

export interface Plan {
  /** One bit per slot: bit 0 is slot 1. */
  bits: number;
  on: boolean[];
  count: number;
  /** State of charge at the end of the orbit, 0–1. */
  end: number;
  /** Charge at equal steps through the orbit, for the drawn line. */
  line: number[];
  /** The battery ends the orbit at least as full as it began: the plan can be repeated. */
  works: boolean;
}

const DT = 10, STEPS = Math.round((PERIOD_MIN * 60) / DT), KEEP = 8;

export function runPlan(bits: number): Plan {
  const { capacityJ, ...battery } = { capacityJ: batteryCapacity(REF).effectiveJ, socMin: REF.battery.socMin, socMax: REF.battery.socMax, chargeEfficiency: REF.battery.chargeEfficiency, dischargeEfficiency: REF.battery.dischargeEfficiency, maxChargeW: REF.battery.maxChargePower, maxDischargeW: REF.battery.maxDischargePower };
  const on = Array.from({ length: EXAMPLE.slots }, (_, i) => ((bits >> i) & 1) === 1);
  let energy = EXAMPLE.startSoc * capacityJ;
  const line = [EXAMPLE.startSoc as number];
  for (let k = 0; k < STEPS; k++) {
    const at = (k + 0.5) / STEPS, load = BASE_W + (on[Math.floor(at * EXAMPLE.slots)] ? EXAMPLE.payloadW : 0), array = at * PERIOD_MIN < SUN_MIN ? SUN_W : 0;
    energy += batteryFlows(energy, load - array, DT, { capacityJ, ...battery }).dEdtW * DT;
    if ((k + 1) % KEEP === 0 || k === STEPS - 1) line.push(energy / capacityJ);
  }
  const end = energy / capacityJ;
  return { bits, on, count: on.filter(Boolean).length, end, line, works: end >= EXAMPLE.startSoc };
}

/** Every plan, checked one by one: the method that stops working when the plan grows. */
export const PLANS: readonly Plan[] = Array.from({ length: 2 ** EXAMPLE.slots }, (_, bits) => runPlan(bits));
export const WORKING = PLANS.filter((p) => p.works).length;
/** The plan with the most payload time; among equals, the one that leaves the battery fullest. */
export const BEST: Plan = PLANS.filter((p) => p.works).reduce((a, b) => (b.count > a.count || (b.count === a.count && b.end > a.end) ? b : a));
