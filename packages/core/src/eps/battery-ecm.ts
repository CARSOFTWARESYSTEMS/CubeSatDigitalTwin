// Battery cell (Thevenin, one RC), 2S pack with spread and passive balancing, and BMS, L2
// (spec/models/battery-ecm.md; H0-BEHAVIORAL-MODEL-STRATEGY §4.4). Current positive = discharge.
//
//   dSOC/dt = −I/(3600 Q),   C1 dv1/dt = I − v1/R1,   V = OCV(SOC) − I R0 − v1
// For a constant current over a step every quantity is integrated in closed form, so the ledger
//   U(SOC0) − U(SOC1) = ∫V I dt + ∫I² R0 dt + ∫v1²/R1 dt + ½ C1 (v1₁² − v1₀²),   U(s) = 3600 Q ∫₀ˢ OCV
// closes to rounding. OCV is piecewise linear in SOC (HD11 table), so U is exact too.
import ocvFile from "../../../../spec/parameters/ocv-lgm50-chen2020.json";
import { xoshiro128ss } from "../prng";
import { EPS_L2_PARAMETERS } from "./parameters";

const B = EPS_L2_PARAMETERS.batteryCell;
const K = EPS_L2_PARAMETERS.pack;
const S = EPS_L2_PARAMETERS.bms;

export interface OcvTable {
  soc: readonly number[];
  ocvV: readonly number[];
  /** Cumulative ∫₀^soc_k OCV ds at the nodes, V. */
  integral: readonly number[];
}

export function ocvTable(soc: readonly number[], ocvV: readonly number[]): OcvTable {
  const integral = [0];
  for (let k = 1; k < soc.length; k++) integral.push(integral[k - 1]! + 0.5 * (soc[k]! - soc[k - 1]!) * (ocvV[k]! + ocvV[k - 1]!));
  return { soc, ocvV, integral };
}

export const REFERENCE_OCV = ocvTable(ocvFile.soc, ocvFile.ocvV);

/** Segment index for s (end segments extended linearly outside the table). */
function segment(t: OcvTable, s: number): number {
  const n = t.soc.length;
  if (s <= t.soc[0]!) return 0;
  if (s >= t.soc[n - 1]!) return n - 2;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t.soc[mid]! <= s) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function ocvAt(t: OcvTable, s: number): number {
  const k = segment(t, s);
  const f = (s - t.soc[k]!) / (t.soc[k + 1]! - t.soc[k]!);
  return t.ocvV[k]! + f * (t.ocvV[k + 1]! - t.ocvV[k]!);
}

/** ∫₀ˢ OCV ds, exact for the piecewise-linear OCV (linear extension outside the table). */
export function ocvIntegral(t: OcvTable, s: number): number {
  const k = segment(t, s);
  return t.integral[k]! + 0.5 * (s - t.soc[k]!) * (t.ocvV[k]! + ocvAt(t, s));
}

/** dOCV/dSOC on the segment containing s, V. */
export function ocvSlope(t: OcvTable, s: number): number {
  const k = segment(t, s);
  return (t.ocvV[k + 1]! - t.ocvV[k]!) / (t.soc[k + 1]! - t.soc[k]!);
}

export interface CellEcmParams {
  capacityAh: number;
  r0Ohm: number;
  r1Ohm: number;
  c1F: number;
  ocv: OcvTable;
}

export const REFERENCE_CELL_ECM: CellEcmParams = { capacityAh: B.capacity.value, r0Ohm: B.seriesResistance.value, r1Ohm: B.rcResistance.value, c1F: B.rcCapacitance.value, ocv: REFERENCE_OCV };

export interface CellEcmState {
  soc: number;
  /** RC overpotential, V (positive during discharge). */
  v1V: number;
}

export const cellTerminalVoltage = (p: CellEcmParams, s: CellEcmState, iA: number) => ocvAt(p.ocv, s.soc) - iA * p.r0Ohm - s.v1V;

export interface CellStep {
  state: CellEcmState;
  /** ∫V dt, V·s. */
  vIntegralVs: number;
  /** ∫V I dt: energy delivered at the terminals, J (negative while charging). */
  terminalJ: number;
  /** U(SOC0) − U(SOC1): chemical energy released, J. */
  chemicalJ: number;
  heatR0J: number;
  heatR1J: number;
  /** Change of the energy stored in C1, J. */
  rcStoredJ: number;
  /** ∫I dt, C. */
  chargeC: number;
}

/** Exact step at constant current i for dt seconds. */
// #region excerpt:ecm-step
export function cellStep(p: CellEcmParams, s: CellEcmState, iA: number, dt: number): CellStep {
  const qC = 3600 * p.capacityAh;
  const tau = p.r1Ohm * p.c1F;
  const soc1 = s.soc - (iA * dt) / qC;
  const e = Math.exp(-dt / tau);
  const em1 = -Math.expm1(-dt / tau); // 1 − e, accurate for small dt
  const A = iA * p.r1Ohm;
  const Bv = s.v1V - A;
  const v1 = A + Bv * e;
  const intV1 = A * dt + Bv * tau * em1;
  const intV1sq = A * A * dt + 2 * A * Bv * tau * em1 + 0.5 * Bv * Bv * tau * em1 * (1 + e);
  const chemicalJ = qC * (ocvIntegral(p.ocv, s.soc) - ocvIntegral(p.ocv, soc1));
  const intOcv = iA !== 0 ? chemicalJ / iA : ocvAt(p.ocv, s.soc) * dt;
  const vIntegralVs = intOcv - iA * p.r0Ohm * dt - intV1;
  return {
    state: { soc: soc1, v1V: v1 },
    vIntegralVs,
    terminalJ: iA * vIntegralVs,
    chemicalJ,
    heatR0J: iA * iA * p.r0Ohm * dt,
    heatR1J: intV1sq / p.r1Ohm,
    rcStoredJ: 0.5 * p.c1F * (v1 * v1 - s.v1V * s.v1V),
    chargeC: iA * dt,
  };
}
// #endregion excerpt:ecm-step

// ---------------------------------------------------------------------------------------------
// Pack.

export interface PackParams {
  cells: CellEcmParams[];
  balanceOhm: number;
  balanceThresholdV: number;
  balanceMinV: number;
}

/** Initial SOC offsets drawn with the cells (same seeded stream). */
export interface ReferencePack {
  params: PackParams;
  socOffsets: number[];
}

/** The 2S reference pack: each cell's Q, R0 and initial SOC spread by seeded uniform draws. */
// #region excerpt:ecm-pack
export function referencePack(seed: number = K.seed.value, base: CellEcmParams = REFERENCE_CELL_ECM): ReferencePack {
  const rnd = xoshiro128ss(seed);
  const u = () => 2 * rnd() - 1;
  const cells: CellEcmParams[] = [];
  const socOffsets: number[] = [];
  for (let k = 0; k < K.cellsInSeries.value; k++) {
    cells.push({ ...base, capacityAh: base.capacityAh * (1 + K.capacitySpread.value * u()), r0Ohm: base.r0Ohm * (1 + K.resistanceSpread.value * u()) });
    socOffsets.push(K.socSpread.value * u());
  }
  return { params: { cells, balanceOhm: K.balancingResistance.value, balanceThresholdV: K.balancingThreshold.value, balanceMinV: K.balancingMinimumVoltage.value }, socOffsets };
}
// #endregion excerpt:ecm-pack

// ---------------------------------------------------------------------------------------------
// BMS.

export interface BmsThresholds {
  ovV: number;
  ovReleaseV: number;
  uvV: number;
  uvReleaseV: number;
  ocDischargeA: number;
  ocChargeA: number;
  otC: number;
  otReleaseC: number;
  utChargeC: number;
  utChargeReleaseC: number;
  chargeVoltageV: number;
  chargeCurrentA: number;
  terminationCurrentA: number;
}

export const REFERENCE_BMS: BmsThresholds = {
  ovV: S.overVoltage.value, ovReleaseV: S.overVoltageRelease.value, uvV: S.underVoltage.value, uvReleaseV: S.underVoltageRelease.value,
  ocDischargeA: S.overCurrentDischarge.value, ocChargeA: S.overCurrentCharge.value, otC: S.overTemperature.value, otReleaseC: S.overTemperatureRelease.value,
  utChargeC: S.underTemperatureCharge.value, utChargeReleaseC: S.underTemperatureChargeRelease.value,
  chargeVoltageV: S.chargeVoltage.value, chargeCurrentA: S.chargeCurrent.value, terminationCurrentA: S.terminationCurrent.value,
};

export interface BmsFaults {
  overVoltage: boolean;
  underVoltage: boolean;
  overCurrentDischarge: boolean;
  overCurrentCharge: boolean;
  overTemperature: boolean;
  underTemperatureCharge: boolean;
}

export type BmsMode = "idle" | "charging-cc" | "charging-cv" | "discharging" | "fault";

export interface BmsState {
  mode: BmsMode;
  chargeFet: boolean;
  dischargeFet: boolean;
  faults: BmsFaults;
  /** Phase of a requested CC/CV charge, or null when no charge is in progress. */
  chargePhase: "cc" | "cv" | null;
}

export const initialBms = (): BmsState => ({
  mode: "idle", chargeFet: true, dischargeFet: true, chargePhase: null,
  faults: { overVoltage: false, underVoltage: false, overCurrentDischarge: false, overCurrentCharge: false, overTemperature: false, underTemperatureCharge: false },
});

/**
 * Faults with hysteresis and the protection FETs. Over-current faults latch until `bmsReset`; the
 * under-voltage fault releases only while a charge current flows (the discharge FET stays open
 * until the pack is being recharged), so a deeply discharged pack does not oscillate.
 */
// #region excerpt:bms
export function bmsEvaluate(b: BmsThresholds, st: BmsState, cellV: readonly number[], iA: number, tC: number): BmsState {
  const f = { ...st.faults };
  const vMax = Math.max(...cellV);
  const vMin = Math.min(...cellV);
  if (vMax >= b.ovV) f.overVoltage = true;
  else if (f.overVoltage && vMax <= b.ovReleaseV) f.overVoltage = false;
  if (vMin <= b.uvV) f.underVoltage = true;
  else if (f.underVoltage && vMin >= b.uvReleaseV && iA < 0) f.underVoltage = false;
  if (iA > b.ocDischargeA) f.overCurrentDischarge = true;
  if (-iA > b.ocChargeA) f.overCurrentCharge = true;
  if (tC >= b.otC) f.overTemperature = true;
  else if (f.overTemperature && tC <= b.otReleaseC) f.overTemperature = false;
  if (tC <= b.utChargeC) f.underTemperatureCharge = true;
  else if (f.underTemperatureCharge && tC >= b.utChargeReleaseC) f.underTemperatureCharge = false;
  const chargeFet = !(f.overVoltage || f.overCurrentCharge || f.overTemperature || f.underTemperatureCharge);
  const dischargeFet = !(f.underVoltage || f.overCurrentDischarge || f.overTemperature);
  const anyFault = Object.values(f).some(Boolean);
  const mode: BmsMode = anyFault ? "fault" : st.chargePhase === "cc" ? "charging-cc" : st.chargePhase === "cv" ? "charging-cv" : iA > 0 ? "discharging" : "idle";
  return { ...st, faults: f, chargeFet, dischargeFet, mode };
}
// #endregion excerpt:bms

/** Clears latched over-current faults (a ground command or a deployment-switch reset). */
export const bmsReset = (st: BmsState): BmsState => ({ ...st, faults: { ...st.faults, overCurrentDischarge: false, overCurrentCharge: false } });

// ---------------------------------------------------------------------------------------------
// Pack simulation with event location.

export type PackRequest = { kind: "current"; iA: number } | { kind: "cccv" } | { kind: "rest" };

export interface PackSample {
  tS: number;
  /** Pack (terminal) current, A. */
  iA: number;
  packV: number;
  cellV: number[];
  soc: number[];
  v1V: number[];
  balancing: boolean[];
  mode: BmsMode;
  chargeFet: boolean;
  dischargeFet: boolean;
}

export interface PackLedger {
  chemicalJ: number;
  terminalJ: number;
  heatR0J: number;
  heatR1J: number;
  rcStoredJ: number;
  balanceJ: number;
  /** Per cell ∫I dt, C. */
  chargeC: number[];
}

export interface PackEvent {
  tS: number;
  kind: string;
}

export interface PackRun {
  samples: PackSample[];
  events: PackEvent[];
  ledger: PackLedger;
  state: CellEcmState[];
  bms: BmsState;
}

export interface PackRunOptions {
  durationS: number;
  dtS?: number;
  /** Requested pack current or charge profile at time t (held for a step). */
  request: (tS: number) => PackRequest;
  temperatureC?: (tS: number) => number;
  thresholds?: BmsThresholds;
  /** Event location tolerance, s. */
  eventTolS?: number;
  /** Sub-step of the CV phase, s. */
  cvStepS?: number;
  /** BMS state at the start (defaults to `initialBms()`). */
  bms?: BmsState;
}

const cellVoltages = (pp: PackParams, st: readonly CellEcmState[], cellI: readonly number[]) => st.map((s, k) => cellTerminalVoltage(pp.cells[k]!, s, cellI[k]!));

/**
 * Pack simulation: per step the BMS sets the FETs, the charger (CC/CV) or the request sets the
 * pack current, balancing bleeds selected cells (bleed current held for the step), and every cell
 * is stepped exactly. Crossings of the CV voltage and of the over/under-voltage thresholds are
 * located by bisection inside the step to `eventTolS`.
 */
// #region excerpt:pack-run
export function runPack(pp: PackParams, initial: readonly CellEcmState[], o: PackRunOptions): PackRun {
  const b = o.thresholds ?? REFERENCE_BMS;
  const dt = o.dtS ?? 10;
  const tol = o.eventTolS ?? 1e-6;
  const cvStep = o.cvStepS ?? 1;
  const temp = o.temperatureC ?? (() => 25);
  let st = initial.map((s) => ({ ...s }));
  let bms = o.bms ?? initialBms();
  const ledger: PackLedger = { chemicalJ: 0, terminalJ: 0, heatR0J: 0, heatR1J: 0, rcStoredJ: 0, balanceJ: 0, chargeC: st.map(() => 0) };
  const samples: PackSample[] = [];
  const events: PackEvent[] = [];
  let t = 0;
  let chargeDone = false;
  const push = (iA: number, cellI: readonly number[], bal: boolean[]) => {
    const v = cellVoltages(pp, st, cellI);
    samples.push({ tS: t, iA, packV: v.reduce((a, x) => a + x, 0), cellV: v, soc: st.map((s) => s.soc), v1V: st.map((s) => s.v1V), balancing: bal, mode: bms.mode, chargeFet: bms.chargeFet, dischargeFet: bms.dischargeFet });
  };
  while (t < o.durationS - 1e-12) {
    const req = o.request(t);
    const tc = temp(t);
    // A charge starts when CC/CV is requested and stays done after termination until the request
    // changes (the charger does not restart on the relaxation of a full pack).
    if (req.kind !== "cccv") chargeDone = false;
    if (req.kind === "cccv" && bms.chargePhase === null && !chargeDone) {
      bms = { ...bms, chargePhase: "cc" };
      events.push({ tS: t, kind: "charge-start" });
    }
    if (req.kind !== "cccv" && bms.chargePhase !== null) bms = { ...bms, chargePhase: null };
    // Balancing compares the cells without their ohmic drop (OCV − v1, the voltage at rest), so the
    // decision depends on the state only; never while discharging; cells above the lowest by more
    // than the threshold. The bleed resistor's current is set at the start of the step and held.
    const u = st.map((s, k) => ocvAt(pp.cells[k]!.ocv, s.soc) - s.v1V);
    const uMin = Math.min(...u);
    const balancing = (discharging: boolean) => u.map((x) => !discharging && x > pp.balanceMinV && x - uMin > pp.balanceThresholdV);
    const currents = (iPack: number, on: readonly boolean[]) =>
      on.map((x, k) => iPack + (x ? (u[k]! - iPack * pp.cells[k]!.r0Ohm) / (pp.balanceOhm + pp.cells[k]!.r0Ohm) : 0));
    // Pack current from the request or the charger phase.
    let iA: number;
    let bal = balancing(bms.chargePhase === null && req.kind === "current" && req.iA > 0);
    if (bms.chargePhase === "cv") {
      // The pack current that holds the highest cell at the CV voltage under its own current
      // (pack current plus its bleed, V_cv/R_bal at that voltage); recomputed every CV sub-step.
      iA = Math.min(0, Math.max(...st.map((s, k) => (u[k]! - b.chargeVoltageV) / pp.cells[k]!.r0Ohm - (bal[k] ? b.chargeVoltageV / pp.balanceOhm : 0))));
      if (-iA < b.terminationCurrentA) {
        bms = { ...bms, chargePhase: null };
        chargeDone = true;
        events.push({ tS: t, kind: "charge-terminated" });
        iA = 0;
      }
    } else if (bms.chargePhase === "cc") iA = -b.chargeCurrentA;
    else iA = req.kind === "current" ? req.iA : 0;
    let cellI = currents(iA, bal);
    // The BMS sees the cell voltages under the cell currents; its FETs then gate the pack current.
    const before = bms;
    bms = bmsEvaluate(b, bms, cellVoltages(pp, st, cellI), iA, tc);
    for (const [key, on] of Object.entries(bms.faults)) if (on && !before.faults[key as keyof BmsFaults]) events.push({ tS: t, kind: key });
    if ((iA < 0 && !bms.chargeFet) || (iA > 0 && !bms.dischargeFet)) {
      iA = 0;
      bal = balancing(false);
      cellI = currents(0, bal);
    }
    if (samples.length === 0) push(iA, cellI, bal);
    let h = Math.min(bms.chargePhase === "cv" ? cvStep : dt, o.durationS - t);
    const crosses = (hh: number): string | null => {
      const next = st.map((s, k) => cellStep(pp.cells[k]!, s, cellI[k]!, hh).state);
      const v = cellVoltages(pp, next, cellI);
      if (iA < 0 && bms.chargePhase === "cc" && Math.max(...v) >= b.chargeVoltageV) return "cv-reached";
      if (iA < 0 && Math.max(...v) >= b.ovV) return "overVoltage";
      if (iA > 0 && Math.min(...v) <= b.uvV) return "underVoltage";
      return null;
    };
    const kind = crosses(h);
    if (kind) {
      let lo = 0;
      let hi = h;
      while (hi - lo > tol) {
        const mid = 0.5 * (lo + hi);
        if (crosses(mid)) hi = mid;
        else lo = mid;
      }
      h = hi;
    }
    const next: CellEcmState[] = [];
    st.forEach((s, k) => {
      const r = cellStep(pp.cells[k]!, s, cellI[k]!, h);
      next.push(r.state);
      ledger.chemicalJ += r.chemicalJ;
      ledger.heatR0J += r.heatR0J;
      ledger.heatR1J += r.heatR1J;
      ledger.rcStoredJ += r.rcStoredJ;
      ledger.terminalJ += iA * r.vIntegralVs;
      ledger.balanceJ += (cellI[k]! - iA) * r.vIntegralVs;
      ledger.chargeC[k]! += r.chargeC;
    });
    st = next;
    t += h;
    if (kind === "cv-reached") {
      bms = { ...bms, chargePhase: "cv" };
      events.push({ tS: t, kind });
    } else if (kind) {
      const prev = bms;
      bms = bmsEvaluate(b, bms, cellVoltages(pp, st, cellI), iA, tc);
      for (const [key, on] of Object.entries(bms.faults)) if (on && !prev.faults[key as keyof BmsFaults]) events.push({ tS: t, kind: key });
    }
    push(iA, cellI, bal);
  }
  return { samples, events, ledger, state: st, bms };
}
// #endregion excerpt:pack-run
