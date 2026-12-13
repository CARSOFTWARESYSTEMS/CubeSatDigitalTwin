// Single-pack operation of the Battery Digital Twin (B1): one complete CT-REF-3U pack (two cells in series, one
// BMS) run through an experiment protocol with the existing circuit and BMS model (eps/battery-ecm.ts, called
// unchanged). One run produces the single authoritative state the 3D view, telemetry, charts and export read.
// Current and power are positive in discharge (spec/models/battery-quantities.md).

import { batteryFlows } from "../battery";
import { J_PER_WH } from "../constants";
import { initialBms, REFERENCE_BMS, REFERENCE_CELL_ECM, referencePack, runPack, type BmsThresholds, type PackParams, type PackRun, type PackSample } from "../eps/battery-ecm";
import { EPS_L2_PARAMETERS } from "../eps/parameters";
import { referenceMission } from "../reference";
import { CIRCUIT_BMS_MODEL, MISSION_ENERGY_MODEL, type TelemetryProvenance } from "./contract";
import { energySocFromChargeSoc, packChargeSoc } from "./quantities";

export type ProtocolStep =
  | { kind: "discharge"; currentA: number; durationS: number }
  | { kind: "charge"; currentA: number; durationS: number }
  | { kind: "charge-cccv"; durationS: number }
  | { kind: "rest"; durationS: number }
  | { kind: "profile"; segments: { currentA: number; durationS: number }[] };

export interface PackTwinConfig {
  /** Initial charge-based SOC of each cell (B1, B2). */
  initialSoc: [number, number];
  /** Cell temperature, °C: an input (the model is isothermal); it sets the BMS temperature limits. */
  temperatureC: number;
  /** "reference": the seeded cell-to-cell spread of spec/parameters/eps-l2.json; "identical": none. */
  cells: "reference" | "identical";
  /** Balancing bleed resistance, Ω. Default: the model's legacy value; the hardware record's value is an option. */
  balancingOhm: number;
  steps: ProtocolStep[];
  /** Fixed step of the solver, s (every step duration must be a multiple of it). */
  dtS: number;
}

/** Balancing resistance: two reference values, both assumptions (decision D28, BD-04; discrepancy BP-01). */
export const BALANCING_OHM = { model: EPS_L2_PARAMETERS.pack.balancingResistance.value, hardwareRecord: 39 } as const;

export const DEFAULT_CONFIG: PackTwinConfig = {
  initialSoc: [0.9, 0.9], temperatureC: 20, cells: "reference", balancingOhm: BALANCING_OHM.model, dtS: 5,
  steps: [{ kind: "discharge", currentA: 1.4, durationS: 3600 }, { kind: "rest", durationS: 900 }],
};

export interface TwinSample extends PackSample {
  packPowerW: number;
  socPack: number;
  socEnergy: number[];
}

export interface RunRecord {
  schema: "cubetwin.battery-run/1";
  runId: string;
  provenance: TelemetryProvenance;
  model: { id: string; version: string; class: string; limitations: readonly string[] };
  parameterSet: typeof CIRCUIT_BMS_MODEL.parameterSet;
  parameters: { cells: { capacityAh: number; r0Ohm: number; r1Ohm: number; c1F: number }[]; balancingOhm: number; balancingThresholdV: number; balancingMinimumV: number; bms: BmsThresholds; spread: PackTwinConfig["cells"]; seed: number | null };
  protocol: ProtocolStep[];
  initialConditions: { soc: [number, number]; v1V: [number, number]; bms: "initial" };
  boundaryConditions: { cellTemperatureC: number; thermal: "isothermal input; temperature not computed" };
  solver: { method: string; dtS: number; eventToleranceS: number; cvSubStepS: number };
  termination: string;
  status: "completed" | "invalid";
  runtimeMs: number;
  contractVersion: string;
}

export interface TwinRun {
  record: RunRecord;
  samples: TwinSample[];
  events: PackRun["events"];
  ledger: PackRun["ledger"];
  /** Chemical energy − (terminal + R0 heat + R1 heat + RC stored + balancing), J: closes to rounding. */
  ledgerResidualJ: number;
}

/** Validation before a run: every reason a configuration cannot run, in words. Empty = valid. */
export function validateConfig(c: PackTwinConfig): string[] {
  const errors: string[] = [];
  if (!(c.dtS > 0 && c.dtS <= 60)) errors.push("Solver step must be between 0 and 60 s.");
  c.initialSoc.forEach((s, k) => { if (!(s >= 0 && s <= 1)) errors.push(`Initial SOC of cell B${k + 1} must be between 0 and 1.`); });
  if (!(c.temperatureC >= -40 && c.temperatureC <= 85)) errors.push("Cell temperature must be between −40 and 85 °C.");
  if (!(c.balancingOhm > 0)) errors.push("Balancing resistance must be positive.");
  if (!c.steps.length) errors.push("The protocol has no steps.");
  const durations: number[] = [];
  let total = 0;
  c.steps.forEach((s, i) => {
    const segs = s.kind === "profile" ? s.segments : [s];
    if (s.kind === "profile" && !s.segments.length) errors.push(`Step ${i + 1}: the load profile is empty.`);
    for (const g of segs) {
      durations.push(g.durationS); total += g.durationS;
      if ("currentA" in g && !(Number.isFinite(g.currentA) && Math.abs(g.currentA) <= 10)) errors.push(`Step ${i + 1}: current must be within ±10 A.`);
      if ((s.kind === "discharge" || s.kind === "charge") && !(s.currentA > 0)) errors.push(`Step ${i + 1}: enter a positive current; the direction comes from the step.`);
    }
  });
  for (const d of durations) if (!(d > 0) || Math.abs(d / c.dtS - Math.round(d / c.dtS)) > 1e-9) errors.push(`Step durations must be positive multiples of the ${c.dtS} s solver step.`);
  if (total > 7 * 86400) errors.push("The protocol is longer than 7 days.");
  return [...new Set(errors)];
}

/** Warnings that do not block a run. */
export function configWarnings(c: PackTwinConfig): string[] {
  const b = REFERENCE_BMS;
  const w: string[] = [];
  if (c.steps.some((s) => (s.kind === "discharge" && s.currentA > b.ocDischargeA) || (s.kind === "charge" && s.currentA > b.ocChargeA)))
    w.push(`A step exceeds the over-current limit (${b.ocDischargeA} A discharge, ${b.ocChargeA} A charge): the BMS will trip and latch.`);
  if (c.temperatureC < b.utChargeC && c.steps.some((s) => s.kind === "charge" || s.kind === "charge-cccv")) w.push(`Charging below ${b.utChargeC} °C is blocked by the BMS.`);
  if (c.temperatureC >= b.otC) w.push(`At ${b.otC} °C or more the BMS opens both FETs.`);
  if (c.balancingOhm !== BALANCING_OHM.model) w.push(`Balancing resistance ${c.balancingOhm} Ω differs from the model's legacy value (${BALANCING_OHM.model} Ω); results differ from the lessons.`);
  return w;
}

/** Deterministic identifier of a configuration (FNV-1a over its canonical JSON). */
export function runIdOf(c: PackTwinConfig): string {
  const s = JSON.stringify(c);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `l2-${h.toString(16).padStart(8, "0")}`;
}

/** The pack parameters a configuration selects. */
export function packFor(c: PackTwinConfig): { params: PackParams; seed: number | null } {
  if (c.cells === "identical") {
    const k = EPS_L2_PARAMETERS.pack;
    return { params: { cells: [REFERENCE_CELL_ECM, REFERENCE_CELL_ECM], balanceOhm: c.balancingOhm, balanceThresholdV: k.balancingThreshold.value, balanceMinV: k.balancingMinimumVoltage.value }, seed: null };
  }
  const ref = referencePack();
  return { params: { ...ref.params, balanceOhm: c.balancingOhm }, seed: EPS_L2_PARAMETERS.pack.seed.value };
}

/** Runs one complete pack through the protocol with the circuit and BMS model. */
// #region excerpt:pack-twin
export function runPackTwin(c: PackTwinConfig, now: () => number = () => Date.now()): TwinRun {
  const t0 = now();
  const errors = validateConfig(c);
  const { params, seed } = packFor(c);
  const base: Omit<RunRecord, "termination" | "status" | "runtimeMs"> = {
    schema: "cubetwin.battery-run/1", runId: runIdOf(c), provenance: "SIMULATED",
    model: { id: CIRCUIT_BMS_MODEL.id, version: CIRCUIT_BMS_MODEL.version, class: CIRCUIT_BMS_MODEL.class, limitations: CIRCUIT_BMS_MODEL.limitations },
    parameterSet: CIRCUIT_BMS_MODEL.parameterSet,
    parameters: { cells: params.cells.map((x) => ({ capacityAh: x.capacityAh, r0Ohm: x.r0Ohm, r1Ohm: x.r1Ohm, c1F: x.c1F })), balancingOhm: params.balanceOhm,
      balancingThresholdV: params.balanceThresholdV, balancingMinimumV: params.balanceMinV, bms: REFERENCE_BMS, spread: c.cells, seed },
    protocol: c.steps, initialConditions: { soc: c.initialSoc, v1V: [0, 0], bms: "initial" },
    boundaryConditions: { cellTemperatureC: c.temperatureC, thermal: "isothermal input; temperature not computed" },
    solver: { method: "closed-form linear ECM per step; threshold crossings by bisection; CV current every sub-step", dtS: c.dtS, eventToleranceS: 1e-6, cvSubStepS: 1 },
    contractVersion: "1.0.0",
  };
  if (errors.length) {
    return { record: { ...base, termination: errors.join(" "), status: "invalid", runtimeMs: now() - t0 }, samples: [], events: [], ledger: { chemicalJ: 0, terminalJ: 0, heatR0J: 0, heatR1J: 0, rcStoredJ: 0, balanceJ: 0, chargeC: [0, 0] }, ledgerResidualJ: 0 };
  }
  // Protocol → request at time t (segment boundaries are multiples of the step, validated above).
  const segs: { start: number; end: number; req: () => import("../eps/battery-ecm").PackRequest }[] = [];
  let t = 0;
  for (const s of c.steps) {
    const parts = s.kind === "profile" ? s.segments.map((g) => ({ d: g.durationS, i: g.currentA }))
      : s.kind === "rest" ? [{ d: s.durationS, i: 0 }] : s.kind === "charge-cccv" ? [{ d: s.durationS, i: Number.NaN }]
      : [{ d: s.durationS, i: s.kind === "discharge" ? s.currentA : -s.currentA }];
    for (const p of parts) {
      const i = p.i;
      segs.push({ start: t, end: t + p.d, req: () => (Number.isNaN(i) ? { kind: "cccv" } : i === 0 ? { kind: "rest" } : { kind: "current", iA: i }) });
      t += p.d;
    }
  }
  const request = (tS: number) => (segs.find((g) => tS >= g.start - 1e-9 && tS < g.end - 1e-9) ?? segs[segs.length - 1]!).req();
  const initial = c.initialSoc.map((soc) => ({ soc, v1V: 0 }));
  const run = runPack(params, initial, { durationS: t, dtS: c.dtS, request, temperatureC: () => c.temperatureC, bms: initialBms() });

  // Energies come from the model's exact ledger (∫V·I dt per step), not from integrating the samples.
  const samples: TwinSample[] = run.samples.map((s) => ({ ...s, packPowerW: s.packV * s.iA, socPack: packChargeSoc(s.soc), socEnergy: s.soc.map((x, j) => energySocFromChargeSoc(x, params.cells[j])) }));
  const L = run.ledger;
  const residual = L.chemicalJ - (L.terminalJ + L.heatR0J + L.heatR1J + L.rcStoredJ + L.balanceJ);
  const protection = run.events.find((e) => /fault|trip|over|under/i.test(e.kind));
  return {
    record: { ...base, termination: protection ? `Protocol completed; BMS event "${protection.kind}" at ${protection.tS.toFixed(1)} s` : "Protocol completed", status: "completed", runtimeMs: now() - t0 },
    samples, events: run.events, ledger: L, ledgerResidualJ: residual,
  };
}
// #endregion excerpt:pack-twin

/** The mission energy model (L1) through the same contract: a constant bus power request per step (positive =
 *  discharge). Voltage and current are not provided by this model and are not reported. */
export function runMissionEnergy(steps: { powerW: number; durationS: number }[], dtS = 10) {
  const m = referenceMission();
  const capacityJ = m.battery.nominalEnergy * J_PER_WH * m.initial.soh;
  const p = { capacityJ, socMin: m.battery.socMin, socMax: m.battery.socMax, chargeEfficiency: m.battery.chargeEfficiency, dischargeEfficiency: m.battery.dischargeEfficiency, maxChargeW: m.battery.maxChargePower, maxDischargeW: m.battery.maxDischargePower };
  let e = m.initial.soc * capacityJ, t = 0;
  const out: { tS: number; socEnergy: number; storedWh: number; curtailedW: number; unmetW: number }[] = [{ tS: 0, socEnergy: e / capacityJ, storedWh: e / J_PER_WH, curtailedW: 0, unmetW: 0 }];
  for (const s of steps) for (let k = 0; k < Math.round(s.durationS / dtS); k++) {
    const f = batteryFlows(e, s.powerW, dtS, p);
    e += f.dEdtW * dtS; t += dtS;
    out.push({ tS: t, socEnergy: e / capacityJ, storedWh: e / J_PER_WH, curtailedW: f.curtailedW, unmetW: f.unmetW });
  }
  return { model: MISSION_ENERGY_MODEL, samples: out };
}
