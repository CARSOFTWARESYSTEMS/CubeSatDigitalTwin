// Eclipse survival, load scheduling and fault propagation (lesson 21): analysis of L1 mission runs.
//
// Nothing here changes the engine. A fault is expressed as a change of the parameters the L1 run
// already models (array area, battery state of health, heater thermostat, payload duty, always-on
// load, attitude), each with a statement of what it stands for and what the L1 model leaves out.
// The engine then flies 50 orbits with its own mode logic (payload deferral below the reserve, safe
// mode with hysteresis); this module reads the run: one ledger line per eclipse, a verdict, the
// safe-mode survival bound derived from the parameters alone, and the fault's propagation from the
// device to the mission.
import { applyOverrides, type MissionOverrides, type MissionParameters } from "./mission";
import { batteryCapacity } from "./battery";
import { orbitalPeriod, semiMajorAxis } from "./orbit";
import type { Metrics, SimulationResult } from "./simulate";

const WH = 3600;

/* ------------------------------------------------------------------ faults */

export type FaultId = "none" | "array-string" | "battery-capacity" | "heater-stuck" | "payload-stuck" | "transmitter-stuck" | "adcs-nadir";

export interface FaultDef {
  id: FaultId;
  label: string;
  /** Registry part the fault sits in (3D focus). */
  part: string;
  /** First physical effect. */
  layer: "generation" | "storage" | "load" | "attitude" | "none";
  /** What the parameter change stands for, and what the L1 model leaves out. */
  modelled: string;
  /** The protection that could stop the fault from propagating, if any. */
  barrier: string;
  overrides: (p: MissionParameters) => MissionOverrides;
}

// #region excerpt:faults
export const FAULTS: readonly FaultDef[] = [
  { id: "none", label: "No fault", part: "", layer: "none", modelled: "The plan as flown.", barrier: "—", overrides: () => ({}) },
  {
    id: "array-string", label: "One array string open", part: "solar-px", layer: "generation",
    modelled: "One of four cell strings open: 25 % less cell area on every long face (the L1 array model has no per-string geometry, so the loss is spread evenly).",
    barrier: "None on board: the energy is simply not generated. Margin is the only defence.",
    overrides: (p) => ({ solar: { cellAreaPerLongFace: p.solar.cellAreaPerLongFace * 0.75 } }),
  },
  {
    id: "battery-capacity", label: "Battery at half capacity", part: "battery", layer: "storage",
    modelled: "Usable capacity falls to 50 % (state of health 0.5: severe fade or a lost cell group, lesson 18). Same thresholds in % of a smaller pack.",
    barrier: "None: every eclipse now takes twice the share of the battery.",
    overrides: () => ({ initial: { soh: 0.5 } }),
  },
  {
    id: "heater-stuck", label: "Heater thermostat stuck closed", part: "battery:HTR1", layer: "load",
    modelled: "The battery heater runs continuously (thermostat failed closed). The L1 safe mode does not open the heater switch LSW5; flight FDIR would (lesson 32).",
    barrier: "LSW5 could be opened by the OBC: not modelled in the L1 safe mode.",
    overrides: () => ({ thermal: { heaterEnabled: true, heaterOnBelow: 150, heaterOffAbove: 151 } }),
  },
  {
    id: "payload-stuck", label: "Payload will not switch off", part: "payload-hm", layer: "load",
    modelled: "Payload software hang keeps it on every orbit (duty 100 %). LSW3 still obeys the OBC, so safe mode switches it off.",
    barrier: "Safe mode opens LSW3: the fault is contained once the battery falls to the safe threshold.",
    overrides: () => ({ operations: { payloadDuty: 1 } }),
  },
  {
    id: "transmitter-stuck", label: "Transmitter stuck on", part: "radio-uhf", layer: "load",
    modelled: "The UHF transmitter keys continuously and LSW4 has failed closed, so neither passes nor safe mode can stop it: its power joins the always-on load (and planned passes add nothing).",
    barrier: "None left: LSW4 was the barrier and it has failed. Only isolating the radio (lesson 32) would help.",
    overrides: (p) => ({ loads: { radioReceive: p.loads.radioReceive + p.loads.radioTransmit }, operations: { passesPerDay: 0 } }),
  },
  {
    id: "adcs-nadir", label: "ADCS stuck in nadir", part: "adcs", layer: "attitude",
    modelled: "Attitude control holds nadir and cannot return to Sun-pointing, in any mode (safe mode included). A tumble would not do: with cells on the four long faces its orientation average equals one face in full Sun (Cauchy).",
    barrier: "Safe mode still sheds loads, but its Sun-pointing recovery is lost.",
    overrides: () => ({ operations: { attitude: "nadir", safeAttitude: "nadir" } }),
  },
];
// #endregion excerpt:faults

export const faultById = (id: FaultId): FaultDef => FAULTS.find((f) => f.id === id)!;

/* ------------------------------------------------------------------ plans */

export type PlanId = "reference" | "nadir-science" | "nadir-early-safe";
export interface PlanDef { id: PlanId; label: string; note: string; overrides: MissionOverrides }

export const PLANS: readonly PlanDef[] = [
  { id: "reference", label: "Reference", note: "Sun-pointing face, payload 30 % of every orbit, safe below 30 %, recovery above 50 %.", overrides: {} },
  { id: "nadir-science", label: "Nadir science", note: "Nadir pointing for the payload, payload 60 %, same thresholds.", overrides: { operations: { attitude: "nadir", payloadDuty: 0.6 } } },
  { id: "nadir-early-safe", label: "Nadir, early safe", note: "Nadir science with earlier protection: payload deferred below 60 %, safe below 50 %, recovery above 70 %.", overrides: { operations: { attitude: "nadir", payloadDuty: 0.6, reserveSoc: 0.6, safeEntrySoc: 0.5, recoverySoc: 0.7 } } },
];

export const planById = (id: PlanId): PlanDef => PLANS.find((p) => p.id === id)!;

export const periodOf = (p: MissionParameters): number => orbitalPeriod(semiMajorAxis(p.orbit.altitude));

/** Plan, then fault, then a run of `orbits` orbits. */
export function survivalParameters(base: MissionParameters, plan: PlanId, fault: FaultId, orbits = 50): MissionParameters {
  const planned = applyOverrides(base, planById(plan).overrides);
  const faulted = applyOverrides(planned, faultById(fault).overrides(planned));
  return applyOverrides(faulted, { simulation: { duration: orbits * periodOf(faulted) } });
}

/* ------------------------------------------------------------------ per-eclipse ledger */

export interface EclipseRecord {
  k: number;
  startS: number;
  endS: number;
  socIn: number;
  socOut: number;
  /** Depth of discharge of this eclipse, as a fraction of usable capacity. */
  dod: number;
  servedWh: number;
  busWh: number;
  dischargeWh: number;
  /** Battery energy change (negative in eclipse), Wh. */
  storedWh: number;
  batteryHeatWh: number;
  unmetWh: number;
  /** Safe mode at any time in this eclipse. */
  safe: boolean;
  /** Started after t = 0 and ended before the run's end. */
  complete: boolean;
}

// #region excerpt:eclipse-ledger
/** One line per eclipse, read from the run's samples (each sample is one engine sub-step). */
export function eclipseLedger(run: SimulationResult): EclipseRecord[] {
  const capJ = batteryCapacity(run.params).effectiveJ;
  const end = run.samples.at(-1)!.t + run.samples.at(-1)!.dt;
  const out: EclipseRecord[] = [];
  let cur: EclipseRecord | null = null;
  for (const s of run.samples) {
    if (s.dt <= 0) continue;
    if (s.shadow) {
      if (!cur) cur = { k: out.length + 1, startS: s.t, endS: s.t, socIn: s.energyJ / capJ, socOut: 0, dod: 0, servedWh: 0, busWh: 0, dischargeWh: 0, storedWh: 0, batteryHeatWh: 0, unmetWh: 0, safe: false, complete: s.t > 0 };
      cur.endS = s.t + s.dt;
      cur.servedWh += (s.servedW * s.dt) / WH;
      cur.busWh += (s.busW * s.dt) / WH;
      cur.dischargeWh += (s.dischargeW * s.dt) / WH;
      cur.storedWh += (s.storedW * s.dt) / WH;
      cur.batteryHeatWh += (s.batteryHeatW * s.dt) / WH;
      cur.unmetWh += (s.unmetW * s.dt) / WH;
      cur.safe ||= s.mode === "safe";
      cur.socOut = (s.energyJ + s.storedW * s.dt) / capJ;
    } else if (cur) {
      cur.dod = cur.socIn - cur.socOut;
      out.push(cur);
      cur = null;
    }
  }
  if (cur) { cur.dod = cur.socIn - cur.socOut; cur.complete = cur.endS < end - 1e-6 && cur.complete; out.push(cur); }
  return out;
}
// #endregion excerpt:eclipse-ledger

/* ------------------------------------------------------------------ the safe-mode survival bound */

// #region excerpt:survival-bound
/** Power drawn in safe mode: computer, EPS, receiver, safe attitude control, the beacon, and the heater if it is enabled. */
export function safeModeLoadW(p: MissionParameters): number {
  const L = p.loads;
  return L.obc + L.epsOverhead + L.radioReceive + L.adcsSafe + L.safeBeaconDuty * L.radioTransmit + (p.thermal.heaterEnabled ? p.thermal.heaterPower : 0);
}

/** Depth of discharge of one whole eclipse spent in safe mode (fraction of usable capacity). */
export function safeEclipseDod(p: MissionParameters, eclipseS: number): number {
  return (safeModeLoadW(p) * eclipseS) / (p.battery.dischargeEfficiency * batteryCapacity(p).effectiveJ);
}

/**
 * The lowest SOC safe mode can protect: safe mode starts at the entry threshold, and at worst the
 * whole eclipse is still ahead, so the battery can fall one safe-mode eclipse further. It holds when
 * the safe-mode orbit is energy-positive; if it is not, no threshold helps (the battery runs down).
 */
export function survivalBound(p: MissionParameters, eclipseS: number): number {
  return p.operations.safeEntrySoc - safeEclipseDod(p, eclipseS);
}
// #endregion excerpt:survival-bound

/** Orbits until the safe threshold if every orbit loses `lossWhPerOrbit` from the battery (Infinity if it does not lose). */
export function orbitsToSafe(p: MissionParameters, soc0: number, lossWhPerOrbit: number): number {
  if (lossWhPerOrbit <= 0) return Infinity;
  return ((soc0 - p.operations.safeEntrySoc) * batteryCapacity(p).effectiveJ) / WH / lossWhPerOrbit;
}

/* ------------------------------------------------------------------ verdict */

export type Verdict = "survives" | "safe-recovers" | "safe-holds" | "brownout";

/** The verdict from the engine's run metrics alone (they are computed from the full run, so decimated samples do not change it). */
export function verdictOf(m: Metrics): Verdict {
  return m.unmetWh > 1e-9 ? "brownout" : m.safeEntries === 0 ? "survives" : m.safeExits > 0 ? "safe-recovers" : "safe-holds";
}

export interface Survival {
  verdict: Verdict;
  eclipses: EclipseRecord[];
  /** Complete eclipses only. */
  worstDod: number;
  meanEclipseS: number;
  minSoc: number;
  finalSoc: number;
  safeEntries: number;
  safeExits: number;
  firstSafeS: number | null;
  firstUnmetS: number | null;
  timeInSafeFrac: number;
  unmetWh: number;
  payloadH: number;
  downlinkMin: number;
  /** Mean bus energy and load energy per orbit, Wh. */
  busWhPerOrbit: number;
  loadWhPerOrbit: number;
  /** Mean battery energy change per orbit over orbits flown entirely outside safe mode (NaN if none). */
  batteryWhPerNominalOrbit: number;
  /** Mean battery energy change per orbit over orbits flown entirely in safe mode (NaN if none). */
  batteryWhPerSafeOrbit: number;
}

export function survival(run: SimulationResult): Survival {
  const m = run.metrics, T = m.periodS;
  const end = run.samples.at(-1)!.t + run.samples.at(-1)!.dt;
  const eclipses = eclipseLedger(run);
  const full = eclipses.filter((e) => e.complete);
  let payload = 0, downlink = 0, bus = 0, load = 0;
  let firstUnmet: number | null = null;
  for (const s of run.samples) {
    if (s.payloadActive) payload += s.dt;
    if (s.mode === "downlink") downlink += s.dt;
    bus += s.busW * s.dt; load += s.loadW * s.dt;
    if (firstUnmet === null && s.unmetW > 1e-9) firstUnmet = s.t;
  }
  const orbits = end / T;
  const firstSafe = run.events.find((e) => e.kind === "safe-entry");
  const allSafe = (o: number) => run.samples.every((s) => s.t < o * T || s.t >= (o + 1) * T || s.mode === "safe");
  const noneSafe = (o: number) => run.samples.every((s) => s.t < o * T || s.t >= (o + 1) * T || s.mode !== "safe");
  const nominalOrbits = run.orbits.filter((o, i) => o.endS - o.startS > 0.999 * T && noneSafe(i));
  const safeOrbits = run.orbits.filter((o, i) => o.endS - o.startS > 0.999 * T && allSafe(i));
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const verdict = verdictOf(m);
  return {
    verdict, eclipses,
    worstDod: full.reduce((a, e) => Math.max(a, e.dod), 0),
    meanEclipseS: mean(full.map((e) => e.endS - e.startS)),
    minSoc: m.minSoc, finalSoc: m.finalSoc, safeEntries: m.safeEntries, safeExits: m.safeExits,
    firstSafeS: firstSafe ? firstSafe.t : null, firstUnmetS: firstUnmet,
    timeInSafeFrac: m.timeInSafeS / end, unmetWh: m.unmetWh,
    payloadH: payload / 3600, downlinkMin: downlink / 60,
    busWhPerOrbit: bus / WH / orbits, loadWhPerOrbit: load / WH / orbits,
    batteryWhPerNominalOrbit: mean(nominalOrbits.map((o) => o.batteryChangeWh)),
    batteryWhPerSafeOrbit: mean(safeOrbits.map((o) => o.batteryChangeWh)),
  };
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  survives: "Survives, no safe mode",
  "safe-recovers": "Survives through safe mode",
  "safe-holds": "Held in safe mode",
  brownout: "Brownout: loads lose power",
};

/* ------------------------------------------------------------------ propagation */

export interface PropagationStep { layer: string; value: string; delta: string; state: "ok" | "degraded" | "lost" | "contained" }

/**
 * The fault's path from the device to the mission, each step measured from the faulted run against
 * the same plan without the fault.
 */
export function propagation(fault: FaultDef, f: Survival, n: Survival): PropagationStep[] {
  const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
  const sgn = (x: number, d = 2) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(d)}`;
  const net = f.busWhPerOrbit - f.loadWhPerOrbit, netN = n.busWhPerOrbit - n.loadWhPerOrbit;
  const genState = f.busWhPerOrbit < n.busWhPerOrbit - 0.01 ? "degraded" : "ok";
  const loadState = f.loadWhPerOrbit > n.loadWhPerOrbit + 0.01 ? "degraded" : "ok";
  return [
    { layer: "Fault", value: fault.label, delta: fault.layer === "none" ? "—" : fault.layer, state: fault.id === "none" ? "ok" : "degraded" },
    { layer: "Generation", value: `${f.busWhPerOrbit.toFixed(2)} Wh/orbit`, delta: `${sgn(f.busWhPerOrbit - n.busWhPerOrbit)} Wh`, state: genState },
    { layer: "Loads", value: `${f.loadWhPerOrbit.toFixed(2)} Wh/orbit`, delta: `${sgn(f.loadWhPerOrbit - n.loadWhPerOrbit)} Wh`, state: loadState },
    { layer: "Orbit balance", value: `${sgn(net)} Wh/orbit`, delta: `${sgn(net - netN)} Wh`, state: net < 0 ? "lost" : net < netN - 0.05 ? "degraded" : "ok" },
    { layer: "Battery", value: `worst eclipse ${pct(f.worstDod)}, min ${pct(f.minSoc)}`, delta: `min ${sgn((f.minSoc - n.minSoc) * 100, 1)} pts`, state: f.unmetWh > 1e-9 ? "lost" : f.minSoc < n.minSoc - 0.005 ? "degraded" : "ok" },
    { layer: "Modes", value: `${f.safeEntries} safe entries, ${pct(f.timeInSafeFrac)} in safe`, delta: `${sgn(f.safeEntries - n.safeEntries, 0)} entries`, state: f.unmetWh > 1e-9 ? "lost" : f.safeEntries > n.safeEntries ? "contained" : "ok" },
    { layer: "Mission", value: f.unmetWh > 1e-9 ? `brownout, ${f.unmetWh.toFixed(1)} Wh unmet` : `payload ${f.payloadH.toFixed(1)} h, downlink ${f.downlinkMin.toFixed(0)} min`, delta: f.unmetWh > 1e-9 ? "loss of mission risk" : `payload ${sgn(f.payloadH - n.payloadH, 1)} h, downlink ${sgn(f.downlinkMin - n.downlinkMin, 0)} min`, state: f.unmetWh > 1e-9 ? "lost" : f.payloadH < n.payloadH - 0.05 || f.downlinkMin < n.downlinkMin - 0.5 ? "degraded" : "ok" },
  ];
}
