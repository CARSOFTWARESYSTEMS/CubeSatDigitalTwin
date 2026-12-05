// Flagship experiment configuration: defaults, validation, import and export.
// Pure functions (no React) so they are unit-tested and shared by the UI.
import {
  applyOverrides, ATTITUDE_MODES, batteryCapacity, FACE_IDS, J_PER_WH, orbitalPeriod, REFERENCE_SCENARIOS, scenarioParameters, semiMajorAxis,
  type AttitudeMode, type MissionParameters, type SimulationResult,
} from "@cubetwin/core";

export type CompareMode = "off" | "attitudes" | "scenarios";

export interface FlagshipConfig {
  scenario: string;
  attitude: AttitudeMode;
  payloadDuty: number;
  soh: number;
  soc0: number;
  capacityWh: number;
  reserve: number;
  /** Duration in orbits (used when `days` is null). */
  orbits: number;
  /** Duration in days; overrides `orbits` when set. */
  days: number | null;
  eclipseOverrideMin: number | null;
  /** true is accepted for "attitudes" (older presets). */
  compare: CompareMode | boolean;
}

export const CONFIG_SCHEMA = "cubetwin.flagship-config/1";
export const RUN_SCHEMA = "cubetwin.flagship-run/1";
/** Longest supported run (the engine's validated limit). */
export const MAX_DAYS = 14;

export const DURATIONS: readonly { id: string; label: string; orbits: number; days: number | null }[] = [
  { id: "1o", label: "1 orbit", orbits: 1, days: null },
  { id: "15o", label: "15 orbits", orbits: 15, days: null },
  { id: "50o", label: "50 orbits", orbits: 50, days: null },
  { id: "7d", label: "7 days", orbits: 0, days: 7 },
  { id: "14d", label: "14 days", orbits: 0, days: 14 },
];

export const COMPARE_ATTITUDES: readonly AttitudeMode[] = ["sun-face", "sun-edge", "nadir", "tumbling"];
export const COMPARE_SCENARIOS: readonly string[] = ["nominal", "degraded-battery", "nadir-science", "reduced-load"];

/** Control ranges (the UI sliders and the import validator use the same table). */
export const RANGES = {
  payloadDuty: [0, 1],
  soh: [0.3, 1],
  soc0: [0.2, 1],
  capacityWh: [5, 60],
  reserve: [0.31, 0.8],
  eclipseOverrideMin: [0, 60],
} as const;

export function compareMode(c: Pick<FlagshipConfig, "compare">): CompareMode {
  return c.compare === true ? "attitudes" : c.compare === false ? "off" : c.compare;
}

export function presetConfig(scenario: string, orbits = 15): FlagshipConfig {
  const p = scenarioParameters(scenario);
  return {
    scenario, attitude: p.operations.attitude, payloadDuty: p.operations.payloadDuty, soh: p.initial.soh, soc0: p.initial.soc,
    capacityWh: p.battery.nominalEnergy, reserve: p.operations.reserveSoc, orbits, days: null, eclipseOverrideMin: null, compare: "off",
  };
}

/** Requested run duration in seconds, from the engine's own orbit functions (uncapped). */
export function requestedDurationS(c: Pick<FlagshipConfig, "orbits" | "days" | "scenario">): number {
  const T = orbitalPeriod(semiMajorAxis(scenarioParameters(c.scenario).orbit.altitude));
  return c.days ? c.days * 86400 : c.orbits * T;
}

/** Run duration in seconds, capped at MAX_DAYS (the engine's limit). */
export function durationS(c: Pick<FlagshipConfig, "orbits" | "days" | "scenario">): number {
  return Math.min(MAX_DAYS * 86400, requestedDurationS(c));
}

/** Mission parameters for a configuration; `variant` swaps the attitude or the scenario for comparisons. */
export function paramsFor(c: FlagshipConfig, variant?: { attitude?: AttitudeMode; scenario?: string }): MissionParameters {
  if (variant?.scenario) {
    // Scenario comparison: each scenario keeps its own published settings; only duration and override follow the controls.
    const base = scenarioParameters(variant.scenario);
    return applyOverrides(base, { simulation: { duration: durationS(c), eclipseOverride: c.eclipseOverrideMin === null ? null : c.eclipseOverrideMin * 60 } });
  }
  const base = scenarioParameters(c.scenario);
  return applyOverrides(base, {
    operations: { attitude: variant?.attitude ?? c.attitude, payloadDuty: c.payloadDuty, reserveSoc: c.reserve },
    initial: { soh: c.soh, soc: Math.max(base.battery.socMin, Math.min(base.battery.socMax, c.soc0)) },
    battery: { nominalEnergy: c.capacityWh },
    simulation: { duration: durationS(c), eclipseOverride: c.eclipseOverrideMin === null ? null : c.eclipseOverrideMin * 60 },
  });
}

export type Validation = { ok: true; config: FlagshipConfig } | { ok: false; errors: string[] };

/**
 * Validates an imported JSON document. Accepts a configuration export
 * ({ schema: CONFIG_SCHEMA, config }) or a run export ({ schema: RUN_SCHEMA, config, ... }).
 * Every field is checked; unknown fields are rejected so typos are not silently ignored.
 */
export function validateImport(doc: unknown): Validation {
  const errors: string[] = [];
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return { ok: false, errors: ["The file is not a JSON object."] };
  const d = doc as Record<string, unknown>;
  if (d.schema !== CONFIG_SCHEMA && d.schema !== RUN_SCHEMA) {
    return { ok: false, errors: [`Unknown schema ${JSON.stringify(d.schema)}; expected "${CONFIG_SCHEMA}" or "${RUN_SCHEMA}".`] };
  }
  const c = d.config;
  if (!c || typeof c !== "object" || Array.isArray(c)) return { ok: false, errors: ["Missing \"config\" object."] };
  const x = c as Record<string, unknown>;
  const known = ["scenario", "attitude", "payloadDuty", "soh", "soc0", "capacityWh", "reserve", "orbits", "days", "eclipseOverrideMin", "compare"];
  for (const k of Object.keys(x)) if (!known.includes(k)) errors.push(`Unknown field config.${k}.`);
  const num = (k: string, [lo, hi]: readonly [number, number]) => {
    const v = x[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) errors.push(`config.${k} must be a number from ${lo} to ${hi}.`);
  };
  if (typeof x.scenario !== "string" || !REFERENCE_SCENARIOS.some((s) => s.id === x.scenario)) {
    errors.push(`config.scenario must be one of ${REFERENCE_SCENARIOS.map((s) => s.id).join(", ")}.`);
  }
  if (typeof x.attitude !== "string" || !ATTITUDE_MODES.includes(x.attitude as AttitudeMode)) errors.push(`config.attitude must be one of ${ATTITUDE_MODES.join(", ")}.`);
  num("payloadDuty", RANGES.payloadDuty);
  num("soh", RANGES.soh);
  num("soc0", RANGES.soc0);
  num("capacityWh", RANGES.capacityWh);
  num("reserve", RANGES.reserve);
  if (x.days === null || x.days === undefined) {
    if (typeof x.orbits !== "number" || !Number.isInteger(x.orbits) || x.orbits < 1) errors.push("config.orbits must be a whole number ≥ 1 when config.days is null.");
  } else if (typeof x.days !== "number" || !Number.isFinite(x.days) || x.days <= 0 || x.days > MAX_DAYS) {
    errors.push(`config.days must be null or a number above 0 and at most ${MAX_DAYS}.`);
  }
  if (x.eclipseOverrideMin !== null && x.eclipseOverrideMin !== undefined) num("eclipseOverrideMin", RANGES.eclipseOverrideMin);
  if (x.compare !== undefined && ![true, false, "off", "attitudes", "scenarios"].includes(x.compare as string | boolean)) errors.push('config.compare must be "off", "attitudes" or "scenarios".');
  if (errors.length) return { ok: false, errors };
  const config: FlagshipConfig = {
    scenario: x.scenario as string, attitude: x.attitude as AttitudeMode, payloadDuty: x.payloadDuty as number, soh: x.soh as number,
    soc0: x.soc0 as number, capacityWh: x.capacityWh as number, reserve: x.reserve as number,
    orbits: typeof x.orbits === "number" ? x.orbits : 1, days: (x.days as number | null | undefined) ?? null,
    eclipseOverrideMin: (x.eclipseOverrideMin as number | null | undefined) ?? null, compare: compareMode({ compare: (x.compare as CompareMode | boolean | undefined) ?? "off" }),
  };
  if (requestedDurationS(config) > MAX_DAYS * 86400 + 1e-6) return { ok: false, errors: [`The run would be longer than ${MAX_DAYS} days; reduce config.orbits.`] };
  return { ok: true, config };
}

/** Configuration export: enough to reproduce the run exactly with the same engine and parameter versions. */
export function configExport(c: FlagshipConfig, r: SimulationResult) {
  return {
    schema: CONFIG_SCHEMA,
    origin: "SIMULATED",
    engine: { name: r.provenance.engine, coreVersion: r.provenance.coreVersion },
    parameters: { mission: r.provenance.missionId, version: r.provenance.parameterVersion },
    config: { ...c, compare: compareMode(c) },
  };
}

/** Run export (JSON): configuration, resolved parameters, metrics, ledger, per-orbit summary and events. Samples go to CSV. */
export function runExport(c: FlagshipConfig, r: SimulationResult) {
  return {
    ...configExport(c, r),
    schema: RUN_SCHEMA,
    note: "Simulated with the CubeTwin L1 engine. Not measured data; not flight software. Samples are in the CSV export.",
    provenance: r.provenance,
    params: r.params,
    metrics: r.metrics,
    ledger: r.ledger,
    orbits: r.orbits,
    events: r.events,
  };
}

type Sample = SimulationResult["samples"][number];
type Column = readonly [string, (s: Sample) => string];
const CSV_COLUMNS: readonly Column[] = [
  ["t_s", (s) => s.t.toFixed(3)],
  ["orbit", (s) => String(s.orbit)],
  ["shadow", (s) => (s.shadow ? "1" : "0")],
  ["mode", (s) => s.mode],
  ["attitude", (s) => s.attitude],
  ["soc", (s) => s.soc.toFixed(6)],
  ["stored_energy_wh", (s) => (s.energyJ / J_PER_WH).toFixed(6)],
  ...FACE_IDS.slice(0, 4).map((f, i): Column => [`cos_theta_${f}`, (s) => (s.faceCos[i] ?? 0).toFixed(6)]),
  ...FACE_IDS.slice(0, 4).map((f, i): Column => [`pv_${f}_w`, (s) => (s.pvPerFaceW[i] ?? 0).toFixed(6)]),
  ["pv_total_w", (s) => s.pvW.toFixed(6)],
  ["conversion_loss_w", (s) => s.converterHeatW.toFixed(6)],
  ["bus_w", (s) => s.busW.toFixed(6)],
  ["load_demand_w", (s) => s.loadW.toFixed(6)],
  ["load_served_w", (s) => s.servedW.toFixed(6)],
  ["unmet_w", (s) => s.unmetW.toFixed(6)],
  ["curtailed_w", (s) => s.curtailedW.toFixed(6)],
  ["battery_charge_w", (s) => s.chargeW.toFixed(6)],
  ["battery_discharge_w", (s) => s.dischargeW.toFixed(6)],
  ["node_temperature_c", (s) => (s.temperatureK - 273.15).toFixed(4)],
];

/** Samples as CSV. Each value is held over the sample's step (dt); the first line states the origin. */
export function samplesCsv(c: FlagshipConfig, r: SimulationResult): string {
  const head = `# origin=SIMULATED engine=${r.provenance.engine} ${r.provenance.coreVersion} parameters=${r.provenance.missionId} v${r.provenance.parameterVersion} scenario=${c.scenario} attitude=${r.params.operations.attitude}; not measured data`;
  const lines = [head, CSV_COLUMNS.map(([k]) => k).join(",")];
  for (const s of r.samples) lines.push(CSV_COLUMNS.map(([, f]) => f(s)).join(","));
  return lines.join("\n") + "\n";
}

/** Capacity quantities for display, from the engine's capacity function (Wh). */
export function capacitySummary(p: MissionParameters) {
  const effWh = batteryCapacity(p).effectiveJ / J_PER_WH;
  return {
    nominalWh: p.battery.nominalEnergy,
    soh: p.initial.soh,
    effectiveWh: effWh,
    usableWh: effWh * (p.battery.socMax - p.battery.socMin),
    aboveReserveAtStartWh: Math.max(0, effWh * (p.initial.soc - p.operations.reserveSoc)),
    socMin: p.battery.socMin,
    socMax: p.battery.socMax,
    reserveSoc: p.operations.reserveSoc,
    safeEntrySoc: p.operations.safeEntrySoc,
  };
}
