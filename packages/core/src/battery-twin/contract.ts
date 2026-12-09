// Battery subsystem contract v1 (B1). Every battery model the Digital Twin can run states what it is, where it
// runs, which quantities it provides and what it leaves out. A quantity a model does not provide is reported as
// unavailable, never computed from another model or filled in. Specification: spec/models/battery-subsystem.md.

export const BATTERY_CONTRACT_VERSION = "1.0.0";

/** Telemetry provenance (brief §14). "Live" is reserved for a genuine physical connection (none exists). */
export type TelemetryProvenance = "SIMULATED" | "EMULATED" | "MEASURED" | "ESTIMATED" | "REPLAYED";

/** What a model represents. They stay distinguishable (directive §10). */
export type ModelClass =
  | "cubetwin-reference-hardware"   // the registry: geometry, parts, connectivity (no behaviour)
  | "cubetwin-circuit-bms"          // the circuit and BMS model of the CT-REF-3U pack
  | "cubetwin-mission-energy"       // the mission engine's energy reservoir
  | "pybamm-reference-cell"         // a published electrochemical cell, not the CT-REF-3U cell
  | "calibrated-physical-battery";  // a model calibrated on measurements of a real battery (none exists)

export type QuantityId =
  | "packVoltage" | "packCurrent" | "packPower" | "cellVoltage" | "cellCurrent" | "socCharge" | "socEnergy"
  | "storedEnergy" | "heatGeneration" | "temperature" | "bmsState" | "fetState" | "balancing" | "events" | "ledger"
  | "electrodeConcentration" | "electrolyteConcentration" | "curtailedPower" | "unmetPower";

export interface ModelDescriptor {
  id: string;
  version: string;
  label: string;
  class: ModelClass;
  scope: "pack" | "cell" | "bench";
  runsIn: "browser" | "research-service";
  provides: readonly QuantityId[];
  protocols: readonly string[];
  limitations: readonly string[];
  parameterSet: { id: string; source: string; relationToHardware: string };
}

const ALL: readonly QuantityId[] = ["packVoltage", "packCurrent", "packPower", "cellVoltage", "cellCurrent", "socCharge", "socEnergy", "storedEnergy",
  "heatGeneration", "temperature", "bmsState", "fetState", "balancing", "events", "ledger", "electrodeConcentration", "electrolyteConcentration", "curtailedPower", "unmetPower"];

export const CIRCUIT_BMS_MODEL: ModelDescriptor = {
  id: "battery.thevenin.l2", version: "1.0.0", label: "CubeTwin circuit and BMS model", class: "cubetwin-circuit-bms", scope: "pack", runsIn: "browser",
  provides: ["packVoltage", "packCurrent", "packPower", "cellVoltage", "cellCurrent", "socCharge", "socEnergy", "storedEnergy", "heatGeneration", "bmsState", "fetState", "balancing", "events", "ledger"],
  protocols: ["discharge", "charge", "charge-cccv", "rest", "profile"],
  limitations: [
    "Isothermal: the cell temperature is an input that sets the BMS temperature limits; it is not computed.",
    "One RC pair; R0, R1, C1 constant; no OCV hysteresis, no self-discharge, no entropic heat.",
    "OCV shape of a published cell of another chemistry and format (representative).",
    "Protection FETs are ideal switches; FET ratings and body diodes are not specified.",
    "Thresholds are a research configuration, not data of a BMS IC.",
    "Numerically verified; not experimentally compared.",
  ],
  parameterSet: { id: "ct-ref-3u.battery-cell.v1", source: "spec/parameters/eps-l2.json (batteryCell, pack, bms) and spec/parameters/ocv-lgm50-chen2020.json", relationToHardware: "Reference design assumptions for the CT-REF-3U cells (HD3); no part number, not measured." },
};

export const MISSION_ENERGY_MODEL: ModelDescriptor = {
  id: "battery.energy.l1", version: "1.0.0", label: "Mission energy model", class: "cubetwin-mission-energy", scope: "pack", runsIn: "browser",
  provides: ["socEnergy", "storedEnergy", "heatGeneration", "events", "ledger", "curtailedPower", "unmetPower"],
  protocols: ["power"],
  limitations: ["No terminal voltage or current.", "Constant charge and discharge efficiencies; no rate or temperature effects.", "State of health static within a run."],
  parameterSet: { id: "reference-3u.battery", source: "spec/parameters/reference-3u.json (battery, initial)", relationToHardware: "Mission budget values (decision D5), not computed from the cells." },
};

/** The PyBaMM models the research service can run, each on a disclosed reference cell (decision D28, BD-08). */
export function pybammModel(model: "ecm" | "spm" | "spme" | "dfn", parameterSet: string): ModelDescriptor {
  const electrochemical = model !== "ecm";
  return {
    id: `pybamm.${model}`, version: "26.11.0.1", label: { ecm: "PyBaMM equivalent circuit (Thevenin)", spm: "PyBaMM single particle model", spme: "PyBaMM single particle model with electrolyte", dfn: "PyBaMM Doyle–Fuller–Newman model" }[model],
    class: "pybamm-reference-cell", scope: "cell", runsIn: "research-service",
    provides: ["cellVoltage", "cellCurrent", "events", ...(electrochemical ? (["electrodeConcentration", ...(model === "spm" ? [] : ["electrolyteConcentration"])] as QuantityId[]) : [])],
    protocols: ["discharge", "charge", "charge-cccv", "rest"],
    limitations: ["A published reference cell, not the CT-REF-3U cell; results describe that cell.", "Isothermal (the lumped thermal option assumes convection and is disabled).", "Runs only when the local research service is connected."],
    parameterSet: { id: parameterSet, source: `PyBaMM bundled parameter set "${parameterSet}"`, relationToHardware: "None established. No capacity rescaling, no guessed parameters (decision D28)." },
  };
}

/** Availability of every contract quantity for a model: provided, or explicitly unavailable. */
export function availability(m: ModelDescriptor): Record<QuantityId, boolean> {
  return Object.fromEntries(ALL.map((q) => [q, m.provides.includes(q)])) as Record<QuantityId, boolean>;
}
