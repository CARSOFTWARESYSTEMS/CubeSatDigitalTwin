// Current-limited load switches LSW1–LSW6 (spec/models/distribution.md; H0-BEHAVIORAL-MODEL-STRATEGY
// §4.5): on-resistance, current limit, fault timer, latch-off or auto-retry, fault flag, and a
// stated inrush model. Quasi-static between events: the output capacitor's charging is fast (µs)
// against the fault timer (ms) except at turn-on, which the inrush model covers.
import { EPS_L2_PARAMETERS } from "./parameters";

const L = EPS_L2_PARAMETERS.loadSwitches;

export type LswId = "LSW1" | "LSW2" | "LSW3" | "LSW4" | "LSW5" | "LSW6";
export type SupplyRail = "3V3" | "5V" | "VBAT";

export interface LoadSwitchParams {
  id: LswId;
  /** Registry part (eps:U601–U606). */
  registryId: string;
  load: string;
  rail: SupplyRail;
  limitA: number;
  rOnOhm: number;
  faultDelayS: number;
  /** Auto-retry after `retryS` (true) or latch off until the enable is toggled (false). */
  retry: boolean;
  retryS: number;
  softStartS: number;
  loadCapF: number;
}

const common = { rOnOhm: L.onResistance.value, faultDelayS: L.faultDelay.value, retryS: L.retryPeriod.value, softStartS: L.softStartTime.value, loadCapF: L.loadCapacitance.value };

/**
 * Channel table (architecture §5.3). Retry on the OBC and sensor channels, so a transient fault
 * cannot leave the spacecraft without its computer; latch-off on the others, so the OBC decides
 * (H3) whether to re-enable a faulted load.
 */
export const LOAD_SWITCHES: Record<LswId, LoadSwitchParams> = {
  LSW1: { id: "LSW1", registryId: "eps:U601", load: "OBC", rail: "3V3", limitA: L.lsw1Limit.value, retry: true, ...common },
  LSW2: { id: "LSW2", registryId: "eps:U602", load: "ADCS", rail: "5V", limitA: L.lsw2Limit.value, retry: false, ...common },
  LSW3: { id: "LSW3", registryId: "eps:U603", load: "Payload", rail: "5V", limitA: L.lsw3Limit.value, retry: false, ...common },
  LSW4: { id: "LSW4", registryId: "eps:U604", load: "UHF transceiver", rail: "VBAT", limitA: L.lsw4Limit.value, retry: false, ...common },
  LSW5: { id: "LSW5", registryId: "eps:U605", load: "Battery heater", rail: "VBAT", limitA: L.lsw5Limit.value, retry: false, ...common, loadCapF: L.heaterLoadCapacitance.value },
  LSW6: { id: "LSW6", registryId: "eps:U606", load: "Sensors", rail: "3V3", limitA: L.lsw6Limit.value, retry: true, ...common },
};

export const LSW_IDS = Object.keys(LOAD_SWITCHES) as LswId[];

export interface SwitchOperatingPoint {
  limited: boolean;
  iA: number;
  vOutV: number;
}

/** Quasi-static operating point with a resistive load (Infinity: open, 0: dead short). */
export function switchOperatingPoint(p: LoadSwitchParams, railV: number, loadOhm: number): SwitchOperatingPoint {
  if (loadOhm === Infinity) return { limited: false, iA: 0, vOutV: railV };
  const iUnlimited = railV / (p.rOnOhm + loadOhm);
  if (iUnlimited <= p.limitA) return { limited: false, iA: iUnlimited, vOutV: railV - iUnlimited * p.rOnOhm };
  return { limited: true, iA: p.limitA, vOutV: p.limitA * loadOhm };
}

/** Peak inrush at turn-on with a linear soft-start ramp of the output: C·V/t_ss + V/R at t = t_ss. */
export function inrushPeakA(p: LoadSwitchParams, railV: number, loadOhm: number): number {
  return (p.loadCapF * railV) / p.softStartS + (loadOhm === Infinity ? 0 : railV / loadOhm);
}

export type LswMode = "off" | "on" | "limiting" | "tripped" | "retry-wait";

export interface LoadSwitchState {
  mode: LswMode;
  /** Time in the current mode's timer (current limit or retry wait), s. */
  timerS: number;
  /** Fault flag read by the EPS MCU / OBC. */
  fault: boolean;
  trips: number;
}

export const initialLoadSwitch = (): LoadSwitchState => ({ mode: "off", timerS: 0, fault: false, trips: 0 });

export interface SwitchEvent {
  tS: number;
  kind: "on" | "off" | "current-limit" | "limit-cleared" | "trip-latched" | "trip-retry" | "retry" | "fault-cleared";
}

export interface LoadSwitchStep {
  state: LoadSwitchState;
  op: SwitchOperatingPoint;
  chargeC: number;
  railJ: number;
  switchJ: number;
  loadJ: number;
  /** Event times relative to the start of the step. */
  events: SwitchEvent[];
}

/** One step with constant command, rail voltage and load; trips and retries at their exact times. */
// #region excerpt:load-switch-step
export function loadSwitchStep(p: LoadSwitchParams, st: LoadSwitchState, command: boolean, railV: number, loadOhm: number, dt: number): LoadSwitchStep {
  const out: LoadSwitchStep = { state: { ...st }, op: { limited: false, iA: 0, vOutV: 0 }, chargeC: 0, railJ: 0, switchJ: 0, loadJ: 0, events: [] };
  const s = out.state;
  const flow = (op: SwitchOperatingPoint, h: number) => {
    out.chargeC += op.iA * h;
    out.railJ += railV * op.iA * h;
    out.switchJ += (railV - op.vOutV) * op.iA * h;
    out.loadJ += op.vOutV * op.iA * h;
  };
  if (!command) {
    // Disabling clears the latch and the flag (the enable toggle resets a latched channel).
    if (s.mode !== "off") out.events.push({ tS: 0, kind: "off" });
    out.state = { mode: "off", timerS: 0, fault: false, trips: s.trips };
    return out;
  }
  let t = 0;
  if (s.mode === "off") {
    s.mode = "on";
    s.timerS = 0;
    out.events.push({ tS: 0, kind: "on" });
  }
  const op = switchOperatingPoint(p, railV, loadOhm);
  while (dt - t > 1e-15) {
    const rem = dt - t;
    if (s.mode === "tripped") break;
    if (s.mode === "retry-wait") {
      const left = p.retryS - s.timerS;
      if (left > rem) {
        s.timerS += rem;
        break;
      }
      t += left;
      s.mode = "on";
      s.timerS = 0;
      out.events.push({ tS: t, kind: "retry" });
      continue;
    }
    if (!op.limited) {
      if (s.mode === "limiting") out.events.push({ tS: t, kind: "limit-cleared" });
      s.mode = "on";
      s.timerS = 0;
      if (s.fault) {
        s.fault = false;
        out.events.push({ tS: t, kind: "fault-cleared" });
      }
      flow(op, rem);
      break;
    }
    if (s.mode === "on") {
      s.mode = "limiting";
      s.timerS = 0;
      out.events.push({ tS: t, kind: "current-limit" });
    }
    const left = p.faultDelayS - s.timerS;
    if (left > rem) {
      flow(op, rem);
      s.timerS += rem;
      break;
    }
    flow(op, left);
    t += left;
    s.trips += 1;
    s.fault = true;
    s.timerS = 0;
    s.mode = p.retry ? "retry-wait" : "tripped";
    out.events.push({ tS: t, kind: p.retry ? "trip-retry" : "trip-latched" });
  }
  out.op = s.mode === "on" || s.mode === "limiting" ? op : { limited: false, iA: 0, vOutV: 0 };
  return out;
}
// #endregion excerpt:load-switch-step

export interface LoadSwitchRun {
  samples: { tS: number; mode: LswMode; iA: number; vOutV: number; fault: boolean }[];
  events: SwitchEvent[];
  ledger: { chargeC: number; railJ: number; switchJ: number; loadJ: number };
  state: LoadSwitchState;
}

export function runLoadSwitch(
  p: LoadSwitchParams,
  o: { durationS: number; dtS: number; command: (tS: number) => boolean; loadOhm: (tS: number) => number; railV: (tS: number) => number; initial?: LoadSwitchState },
): LoadSwitchRun {
  let st = o.initial ?? initialLoadSwitch();
  const run: LoadSwitchRun = { samples: [], events: [], ledger: { chargeC: 0, railJ: 0, switchJ: 0, loadJ: 0 }, state: st };
  const n = Math.round(o.durationS / o.dtS);
  for (let k = 0; k < n; k++) {
    const t = k * o.dtS;
    const r = loadSwitchStep(p, st, o.command(t), o.railV(t), o.loadOhm(t), o.dtS);
    st = r.state;
    for (const e of r.events) run.events.push({ tS: t + e.tS, kind: e.kind });
    run.ledger.chargeC += r.chargeC;
    run.ledger.railJ += r.railJ;
    run.ledger.switchJ += r.switchJ;
    run.ledger.loadJ += r.loadJ;
    run.samples.push({ tS: (k + 1) * o.dtS, mode: st.mode, iA: r.op.iA, vOutV: r.op.vOutV, fault: st.fault });
  }
  run.state = st;
  return run;
}
