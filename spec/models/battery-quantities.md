---
id: battery.quantities
name: Canonical battery quantities of the CT-REF-3U pack
version: 1.0.0
intended_use: One meaning per battery quantity across the mission engine (battery.energy.l1), the circuit and BMS model (battery.thevenin.l2), PyBaMM reference cells and every import and export
implementation: packages/core/src/battery-twin/quantities.ts (computed from the parameter files; nothing restated by hand)
verification: {status: tested 2026-12-08, cases: [the three full-battery energies from their sources, deliverable below open-circuit energy and falling with rate, charge/energy SOC round trip, series pack SOC = lowest cell], tests: packages/core/src/battery-twin/battery-twin.test.ts}
decision: D28 (BD-02)
---

# Canonical battery quantities

## Sign convention and units

**Current and power at the pack terminals are positive in discharge.** This holds in both CubeTwin models, in PyBaMM (whose current is positive in discharge), in the Battery Digital Twin and in every CSV or JSON it writes or will read. Internally SI units (A, V, W, J, C, s, K); Wh, % and °C only for display.

## Why there are three "full battery" energies

The repository holds 20 Wh, 20.16 Wh and 20.84 Wh. They are different quantities, not competing values, and none is chosen over the others (decision D28):

| Quantity | Symbol | Value | Definition | Source / model |
| --- | --- | --- | --- | --- |
| Rated cell capacity | Q | 2.800 Ah | Charge a cell delivers in the circuit model between SOC 1 and 0 | `eps-l2.json` `batteryCell.capacity` (HD3, assumption) |
| Mission nominal energy | E_nom | 20.000 Wh | The mission engine's budget value; an assumption, not computed from the cells | `reference-3u.json` `battery.nominalEnergy` (D5) · `battery.energy.l1` |
| Nameplate energy | E_np | 20.160 Wh | Cells in series × nominal cell voltage × rated capacity (2 × 3.6 V × 2.8 Ah): how a data sheet quotes a pack | derived · `battery.thevenin.l2` |
| Open-circuit energy content | E_oc | 20.844 Wh | ∫OCV dQ from SOC 0 to 1 over both cells with the representative OCV table: energy at vanishing current; an upper bound never reached | derived · `battery.thevenin.l2` |
| Deliverable energy, C/5 to 3.0 V per cell | E_del | 20.066 Wh | Energy at the pack terminals in a constant-current discharge from SOC 1 to the cut-off; falls with rate and with a higher cut-off | computed · `battery.thevenin.l2` |
| Usable mission energy | E_use | 18.000 Wh | E_nom × SOH × (SOC_max − SOC_min) = 20 × 1 × 0.9 | `battery.energy.l1` |

E_nom (20 Wh) stays the mission engine's value: Eclipse Survival and its verified fixtures are unchanged. The circuit model's energies follow from its cells.

## Two state-of-charge definitions

| Quantity | Symbol | Definition | Model |
| --- | --- | --- | --- |
| Charge-based SOC | SOC_q | Remaining charge / capacity, per cell. A series pack reports its **lowest** cell, which ends the discharge | `battery.thevenin.l2` |
| Energy-based SOC | SOC_E | Stored energy / effective capacity (E_nom × SOH) | `battery.energy.l1` |

Conversion for one cell is exact through the OCV table: SOC_E = U(SOC_q) / U(1), U(s) = ∫₀ˢ OCV (functions `energySocFromChargeSoc`, `chargeSocFromEnergySoc`). Every channel and export names which SOC it carries.

## Pack quantities of the circuit model

Pack current I (A, positive in discharge); pack voltage V = Σ cell terminal voltages; pack power P = V · I; cell voltage V_k = OCV(SOC_k) − I R0 − v1,k; heat I²R0 + v1²/R1 per cell (no entropic term); energy ledger: chemical = terminal + R0 heat + R1 heat + ΔRC stored + balancing, closing to rounding.
