// Result export of the multi-pack bench (B2): CSV and JSON carrying the run record (topology, pack identities, seeds,
// research overrides, model and versions, assumptions, solver tolerances), the measured residuals, per-pack and
// aggregate results, events and ledgers. Schema: spec/datasets/battery-network-run.schema.json. A one-pack run of the
// interface keeps exporting the single-pack format (cubetwin.battery-run/1, export.ts), unchanged.

import { BATTERY_CONTRACT_VERSION } from "./contract";
import { SIGN_CONVENTION } from "./export";
import { NETWORK_QUANTITIES, NETWORK_SOLVER, type NetworkRun } from "./network";

export const NETWORK_SIGN_CONVENTION = `${SIGN_CONVENTION} Branch current is positive out of a pack into the bus; bus current and power are positive into the external load.`;

export const NETWORK_BUS_COLUMNS = [
  ["time_s", "s"], ["bus_voltage_V", "V"], ["bus_current_A", "A"], ["request_current_A", "A"], ["unserved_current_A", "A"], ["bus_power_W", "W"],
  ["active_packs", "-"], ["soc_bench", "1"], ["soc_lowest", "1"], ["energy_soc_bench", "1"], ["stored_Wh", "Wh"], ["state", "-"],
] as const;

export const NETWORK_PACK_COLUMNS = [
  ["connected", "-"], ["current_A", "A"], ["terminal_V", "V"], ["power_W", "W"], ["cell1_voltage_V", "V"], ["cell2_voltage_V", "V"],
  ["cell1_soc_charge", "1"], ["cell2_soc_charge", "1"], ["cell1_rc_V", "V"], ["cell2_rc_V", "V"], ["soc_limiting", "1"], ["heat_W", "W"], ["stored_Wh", "Wh"],
  ["bms_mode", "-"], ["charge_fet_on", "-"], ["discharge_fet_on", "-"], ["balancing_cell1", "-"], ["balancing_cell2", "-"],
] as const;

export function networkCsvColumns(packIds: readonly string[]): [string, string][] {
  return [...NETWORK_BUS_COLUMNS.map(([c, u]) => [c, u] as [string, string]), ...packIds.flatMap((id) => NETWORK_PACK_COLUMNS.map(([c, u]) => [`${id}_${c}`, u] as [string, string]))];
}

const num = (v: number | null) => (v === null ? "" : String(v));
const bit = (b: boolean) => (b ? "1" : "0");

/** CSV: comment lines (# key: value) with the run record, then one header row and one row per sample. */
export function networkToCsv(run: NetworkRun): string {
  const r = run.record;
  const ids = run.packs.map((p) => p.id);
  const cols = networkCsvColumns(ids);
  const meta = [
    `# schema: ${r.schema}`, `# run_id: ${r.runId}`, `# provenance: ${r.provenance} (not a measurement)`,
    `# model: ${r.model.id} ${r.model.version} (${r.model.class})`, `# cell_model: ${r.cellModel.id} ${r.cellModel.version}`, `# parameter_set: ${r.parameterSet.id}`,
    `# contract: ${r.contractVersion}`, `# sign_convention: ${NETWORK_SIGN_CONVENTION}`,
    `# topology: ${r.topology.kind}, ${r.topology.bus}, packs ${ids.join(" ")} (P1 = spacecraft pack; the others are bench instances)`,
    `# packs: ${r.packs.map((p) => `${p.id} seed=${p.seed ?? "none"} spread=${p.spread} balancing_ohm=${p.balancingOhm}${p.overridden.length ? ` research_overrides=${p.overridden.join("+")}` : ""}`).join("; ")}`,
    `# cells: ${r.packs.flatMap((p) => p.cells.map((c) => `${c.id} Q=${c.capacityAh}Ah R0=${c.r0Ohm}ohm SOC0=${c.initialSoc} T=${c.temperatureC}C`)).join("; ")}`,
    `# solver: ${r.solver.method}; step ${r.solver.dtS} s; KVL tolerance ${NETWORK_SOLVER.kvlToleranceV} V (accept ${NETWORK_SOLVER.kvlAcceptV} V); event tolerance ${NETWORK_SOLVER.eventToleranceS} s; CV sub-step ${NETWORK_SOLVER.cvSubStepS} s`,
    `# residuals: max_kcl_A=${run.residuals.maxKclA} max_kvl_V=${run.residuals.maxKvlV} max_newton_iterations=${run.residuals.maxNewtonIterations} aggregate_closure_J=${run.residuals.aggregateClosureJ} bus_closure_J=${run.residuals.busClosureJ}`,
    `# status: ${r.status}`, `# termination: ${r.termination}`,
    ...r.assumptions.map((a, i) => `# assumption_${i + 1}: ${a}`),
    `# units: ${cols.map(([c, u]) => `${c}=${u}`).join(", ")}`,
  ];
  const rows = run.samples.map((s) => [
    String(s.tS), num(s.busV), String(s.busA), String(s.requestA), String(s.unservedA), String(s.busPowerW), String(s.activePacks),
    String(s.socBench), String(s.socLowest), String(s.energySocBench), String(s.storedWh), s.state,
    ...s.packs.flatMap((p) => [bit(p.connected), String(p.iA), String(p.terminalV), String(p.powerW), String(p.cellV[0]), String(p.cellV[1]), String(p.soc[0]), String(p.soc[1]),
      String(p.v1V[0]), String(p.v1V[1]), String(p.socLimiting), String(p.heatW), String(p.storedWh), p.mode, bit(p.chargeFet), bit(p.dischargeFet), bit(p.balancing[0]!), bit(p.balancing[1]!)]),
  ].join(","));
  return [...meta, cols.map(([c]) => c).join(","), ...rows].join("\n") + "\n";
}

/** JSON: record, the configuration as run (re-running it reproduces the samples), units, sign convention, quantity
 *  definitions, samples, events, per-pack, aggregate and bus ledgers, residuals with their tolerances. */
export function networkToJson(run: NetworkRun): string {
  return JSON.stringify({
    schema: run.record.schema, contract: BATTERY_CONTRACT_VERSION, signConvention: NETWORK_SIGN_CONVENTION,
    units: { time: "s", current: "A", voltage: "V", power: "W", energy: "J", charge: "C", soc: "1", temperature: "degC", storedEnergy: "Wh" },
    quantities: NETWORK_QUANTITIES,
    record: run.record,
    config: run.config,
    initialConditions: run.packs.map((p) => ({ pack: p.id, cells: p.cells.map((c, i) => ({ id: `${p.id}.B${i + 1}`, soc: c.initialSoc, v1V: 0, temperatureC: c.temperatureC })), bms: "initial" })),
    samples: run.samples, events: run.events,
    ledgers: run.ledgers, aggregate: run.aggregate, bus: run.bus,
    residuals: run.residuals, tolerances: { kclA: 1e-9, kvlV: 1e-9, solverKvlV: NETWORK_SOLVER.kvlToleranceV, eventS: NETWORK_SOLVER.eventToleranceS },
    messages: run.messages,
  }, null, 1) + "\n";
}
