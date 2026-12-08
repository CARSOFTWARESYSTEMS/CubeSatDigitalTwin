// Canonical battery quantities of the CT-REF-3U pack (B1, decision D28 on BD-02). The repository holds three
// different "full battery" energies; none of them is wrong and none is chosen over the others: each has its own
// meaning, symbol and source, computed here from the existing parameter files (nothing restated by hand).
// Specification: spec/models/battery-quantities.md.
//
// Sign convention (every battery model, every import and export): current and power at the pack terminals are
// POSITIVE IN DISCHARGE. SI units internally (A, V, W, J, s, K); Wh and °C only at the user interface.

import { constantCurrentDischarge, energyFraction } from "../battery-lab";
import { J_PER_WH } from "../constants";
import { ocvIntegral, REFERENCE_CELL_ECM, type CellEcmParams } from "../eps/battery-ecm";
import { EPS_L2_PARAMETERS } from "../eps/parameters";
import { referenceMission } from "../reference";

const P = EPS_L2_PARAMETERS;
export const CELLS_IN_SERIES = P.pack.cellsInSeries.value;

/** Mission nominal energy E_nom (Wh): the L1 engine's budget value, decision D5 ("20 Wh nominal"). An
 *  assumption chosen for the mission, not a property computed from the cells. */
export const missionNominalEnergyWh = () => referenceMission().battery.nominalEnergy;

/** Nameplate energy (Wh) = cells in series × cell nominal voltage × rated capacity: how a data sheet would
 *  quote the pack. 2 × 3.6 V × 2.8 Ah = 20.16 Wh. */
export const nameplateEnergyWh = (cell: CellEcmParams = REFERENCE_CELL_ECM) => CELLS_IN_SERIES * P.batteryCell.nominalVoltage.value * cell.capacityAh;

/** Open-circuit (chemical) energy content between two charge-based SOCs (Wh): ∫OCV dQ, the energy the cells
 *  would deliver at vanishing current. From 0 to 1 with the representative OCV table: 20.84 Wh. An upper bound
 *  of what can be delivered, never reached at a finite current. */
export const openCircuitEnergyWh = (socFrom = 0, socTo = 1, cell: CellEcmParams = REFERENCE_CELL_ECM) =>
  CELLS_IN_SERIES * cell.capacityAh * (ocvIntegral(cell.ocv, socTo) - ocvIntegral(cell.ocv, socFrom));

/** Deliverable energy (Wh) in a constant-current discharge from SOC 1 to a per-cell cut-off voltage, from the
 *  circuit model (identical cells, no spread): rate-dependent, below the open-circuit energy by the I²R and RC
 *  losses and the charge left when the cut-off is reached. */
export function deliverableEnergyWh(currentA: number, cutoffCellV: number, cell: CellEcmParams = REFERENCE_CELL_ECM): number {
  const run = constantCurrentDischarge(cell, currentA, cutoffCellV);
  return CELLS_IN_SERIES * run.deliveredWh;
}

/** Usable mission energy (Wh): E_nom × SOH × (SOC_max − SOC_min) in the L1 window. With the reference values
 *  20 × 1 × (1 − 0.1) = 18 Wh. */
export function usableMissionEnergyWh(): number {
  const m = referenceMission();
  return m.battery.nominalEnergy * m.initial.soh * (m.battery.socMax - m.battery.socMin);
}

/** Charge-based SOC (circuit model): remaining charge over capacity, per cell. Energy-based SOC (mission engine):
 *  stored energy over effective capacity. Conversion for one cell through the OCV table (exact for the model). */
export const energySocFromChargeSoc = (socCharge: number, cell: CellEcmParams = REFERENCE_CELL_ECM) => energyFraction(cell, socCharge);
export function chargeSocFromEnergySoc(socEnergy: number, cell: CellEcmParams = REFERENCE_CELL_ECM): number {
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (energyFraction(cell, mid) < socEnergy) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** Pack SOC (charge-based) of a series string: the lowest cell's, because the weakest cell ends the discharge. */
export const packChargeSoc = (cellSoc: readonly number[]) => Math.min(...cellSoc);

export interface QuantityDefinition {
  id: string;
  name: string;
  symbol: string;
  unit: string;
  definition: string;
  model: string;
  value?: number;
}

/** The table published in spec/models/battery-quantities.md and shown by the Battery Digital Twin. */
export function quantityDefinitions(): QuantityDefinition[] {
  return [
    { id: "ratedCapacity", name: "Rated cell capacity", symbol: "Q", unit: "Ah", definition: "Charge a cell delivers in the circuit model between SOC 1 and 0; decision HD3 (assumption, no part number).", model: "battery.thevenin.l2", value: REFERENCE_CELL_ECM.capacityAh },
    { id: "missionNominalEnergy", name: "Mission nominal energy", symbol: "E_nom", unit: "Wh", definition: "Budget value of the mission engine (decision D5). An assumption, not computed from the cells.", model: "battery.energy.l1", value: missionNominalEnergyWh() },
    { id: "nameplateEnergy", name: "Nameplate energy", symbol: "E_np", unit: "Wh", definition: "Cells in series × nominal cell voltage × rated capacity.", model: "battery.thevenin.l2", value: nameplateEnergyWh() },
    { id: "openCircuitEnergy", name: "Open-circuit energy content", symbol: "E_oc", unit: "Wh", definition: "∫OCV dQ from SOC 0 to 1 over both cells: energy at vanishing current with the representative OCV.", model: "battery.thevenin.l2", value: openCircuitEnergyWh() },
    { id: "deliverableEnergy", name: "Deliverable energy (C/5 to 3.0 V per cell)", symbol: "E_del", unit: "Wh", definition: "Energy at the pack terminals in a constant-current discharge from SOC 1 to a cut-off; depends on rate and cut-off.", model: "battery.thevenin.l2", value: deliverableEnergyWh(REFERENCE_CELL_ECM.capacityAh / 5, 3.0) },
    { id: "usableMissionEnergy", name: "Usable mission energy", symbol: "E_use", unit: "Wh", definition: "E_nom × SOH × (SOC_max − SOC_min): the window the mission engine may use.", model: "battery.energy.l1", value: usableMissionEnergyWh() },
    { id: "socCharge", name: "State of charge (charge-based)", symbol: "SOC_q", unit: "–", definition: "Remaining charge / capacity, per cell; a series pack reports its lowest cell.", model: "battery.thevenin.l2" },
    { id: "socEnergy", name: "State of charge (energy-based)", symbol: "SOC_E", unit: "–", definition: "Stored energy / effective capacity (E_nom × SOH).", model: "battery.energy.l1" },
    { id: "current", name: "Pack current", symbol: "I", unit: "A", definition: "At the pack terminals; positive in discharge.", model: "battery.thevenin.l2" },
    { id: "power", name: "Pack power", symbol: "P", unit: "W", definition: "V × I at the pack terminals; positive in discharge.", model: "battery.thevenin.l2" },
  ];
}

export const WH = (joules: number) => joules / J_PER_WH;
