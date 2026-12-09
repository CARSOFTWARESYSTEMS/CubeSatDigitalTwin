// Result export of the Battery Digital Twin (B1): CSV and JSON of a single-pack run, each carrying the run
// record (model, parameters with sources, protocol, initial and boundary conditions, solver, termination),
// units and the sign convention, so a run can be reproduced. Schema: spec/datasets/battery-run.schema.json.

import { BATTERY_CONTRACT_VERSION } from "./contract";
import type { TwinRun } from "./pack-twin";

export const SIGN_CONVENTION = "Current and power at the pack terminals are positive in discharge.";

export const CSV_COLUMNS = [
  ["time_s", "s"], ["pack_current_A", "A"], ["pack_voltage_V", "V"], ["pack_power_W", "W"], ["cell1_voltage_V", "V"], ["cell2_voltage_V", "V"],
  ["cell1_soc_charge", "1"], ["cell2_soc_charge", "1"], ["cell1_rc_V", "V"], ["cell2_rc_V", "V"], ["bms_mode", "-"], ["charge_fet_on", "-"], ["discharge_fet_on", "-"],
  ["balancing_cell1", "-"], ["balancing_cell2", "-"],
] as const;

/** CSV: comment lines (# key: value) with the run record, then one header row and one row per sample. */
export function runToCsv(run: TwinRun): string {
  const r = run.record;
  const meta = [
    `# schema: ${r.schema}`, `# run_id: ${r.runId}`, `# provenance: ${r.provenance} (not a measurement)`, `# model: ${r.model.id} ${r.model.version} (${r.model.class})`,
    `# parameter_set: ${r.parameterSet.id}`, `# contract: ${BATTERY_CONTRACT_VERSION}`, `# sign_convention: ${SIGN_CONVENTION}`,
    `# cell_temperature_C: ${r.boundaryConditions.cellTemperatureC} (input; the model is isothermal)`, `# solver_step_s: ${r.solver.dtS}`, `# termination: ${r.termination}`,
    `# units: ${CSV_COLUMNS.map(([c, u]) => `${c}=${u}`).join(", ")}`,
  ];
  const rows = run.samples.map((s) => [s.tS, s.iA, s.packV, s.packPowerW, s.cellV[0], s.cellV[1], s.soc[0], s.soc[1], s.v1V[0], s.v1V[1], s.mode,
    s.chargeFet ? 1 : 0, s.dischargeFet ? 1 : 0, s.balancing[0] ? 1 : 0, s.balancing[1] ? 1 : 0].map((v) => (typeof v === "number" ? String(v) : v)).join(","));
  return [...meta, CSV_COLUMNS.map(([c]) => c).join(","), ...rows].join("\n") + "\n";
}

/** JSON: the run record, units, sign convention, samples, events, ledger and ledger residual. */
export function runToJson(run: TwinRun): string {
  return JSON.stringify({
    schema: run.record.schema, contract: BATTERY_CONTRACT_VERSION, signConvention: SIGN_CONVENTION,
    units: { time: "s", current: "A", voltage: "V", power: "W", energy: "J", charge: "C", soc: "1", temperature: "degC" },
    record: run.record, samples: run.samples, events: run.events, ledger: run.ledger, ledgerResidualJ: run.ledgerResidualJ,
  }, null, 1) + "\n";
}

/** Reads a CSV written by runToCsv: metadata and numeric columns (for round-trip verification and replay). */
export function parseRunCsv(text: string): { meta: Record<string, string>; columns: string[]; rows: (number | string)[][] } {
  const lines = text.trimEnd().split("\n");
  const meta: Record<string, string> = {};
  let i = 0;
  for (; i < lines.length && lines[i]!.startsWith("#"); i++) { const m = /^# ([a-z0-9_]+): (.*)$/.exec(lines[i]!); if (m) meta[m[1]!] = m[2]!; }
  const columns = lines[i]!.split(",");
  const rows = lines.slice(i + 1).map((l) => l.split(",").map((v) => (v !== "" && Number.isFinite(Number(v)) ? Number(v) : v)));
  return { meta, columns, rows };
}
