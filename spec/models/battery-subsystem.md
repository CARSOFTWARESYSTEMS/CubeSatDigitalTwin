---
id: battery.subsystem
name: Battery subsystem interface (contract v1)
version: 1.0.0
intended_use: One interface for every battery model of the Battery Digital Twin and, later, for its spacecraft integration (B5); the shape future subsystem twins will follow (brief §27)
implementation: packages/core/src/battery-twin/contract.ts, pack-twin.ts, export.ts, research-client.ts; python/battery_service
verification: {status: tested 2026-12-08, tests: [packages/core/src/battery-twin/battery-twin.test.ts, export.test.ts, research-client.test.ts, python/battery_service/tests/test_service.py]}
decision: D28
---

# Battery subsystem interface v1

## Model descriptor

Every battery model declares, before it runs: `id`, `version`, `label`, `class`, `scope` (pack or cell), `runsIn` (browser or research service), `provides` (the quantities it computes), `protocols`, `limitations`, and its `parameterSet` (`id`, `source`, `relationToHardware`). A quantity not in `provides` is **unavailable**: it is never computed from another model or filled in (`availability()`).

Model classes stay distinct:

| Class | Meaning | Implementation in B1 |
| --- | --- | --- |
| `cubetwin-reference-hardware` | The registry: geometry, parts, connectivity; no behaviour | `spec/hardware/ct-ref-3u.hardware.json`, `ct-ref-3u.battery-circuit.json` |
| `cubetwin-circuit-bms` | Circuit and BMS model of the CT-REF-3U pack | `battery.thevenin.l2` (browser) |
| `cubetwin-mission-energy` | The mission engine's energy reservoir | `battery.energy.l1` (adapter `runMissionEnergy`) |
| `pybamm-reference-cell` | A published electrochemical cell, not the CT-REF-3U cell | `pybamm.ecm`, `pybamm.spm`, `pybamm.spme`, `pybamm.dfn` (local service) |
| `calibrated-physical-battery` | A model calibrated on measurements of a real battery | none exists (B6) |

## Single-pack run (circuit and BMS model)

**Input** `PackTwinConfig`: initial charge-based SOC per cell; cell temperature (input, the model is isothermal); cell set (`reference` seeded spread or `identical`); balancing resistance (Ω); protocol steps (`discharge`, `charge` with a positive current, `charge-cccv`, `rest`, `profile` of signed current segments); solver step (s). `validateConfig` returns every reason a configuration cannot run; `configWarnings` lists what will happen but does not block (over-current trip, cold-charge block, a non-legacy balancing value).

**Output** `TwinRun`: `samples` (time, pack current, pack voltage, pack power, cell voltages, charge- and energy-based SOC, RC overpotentials, balancing flags, BMS mode, FET states), `events` (located BMS faults, charge start and termination), `ledger` (exact chemical, terminal, R0 and R1 heat, RC stored, balancing energy; per-cell charge), `ledgerResidualJ`, and `record`.

**Run record** `cubetwin.battery-run/1`: run ID (deterministic from the configuration), provenance `SIMULATED`, model (ID, version, class, limitations), parameter set and its relation to the hardware, every parameter value used, protocol, initial and boundary conditions, solver (method, step, event tolerance, CV sub-step), termination, status, runtime, contract version.

## Telemetry provenance

`SIMULATED` (a model run), `EMULATED` (as a connected system would read it), `ESTIMATED` (an estimator's output), `REPLAYED` (an imported dataset), `MEASURED` (a physical source; none in B1). "Live" is reserved for a genuine physical connection that meets data-freshness requirements; none exists.

## Export and dataset contracts

- Result export: CSV (comment header with the run record, units and sign convention, then one row per sample) and JSON (`spec/datasets/battery-run.schema.json`). Round trip is lossless (tested).
- Dataset contract for B4 import, replay and validation: `spec/datasets/battery-dataset.schema.json` (`cubetwin.battery-dataset/1`): source, provenance (including `SYNTHETIC-FIXTURE` so test fixtures can never pass as measurements), sign convention, units, battery and cell identifiers, parameter-set and model identifiers, columns, rows and the list of transformations applied. Raw data is preserved; missing values are never fabricated.

## Research service API v1 (local only)

`GET /v1/health`, `GET /v1/capabilities` (models, parameter sets with their relation to the hardware, limits, tolerances, disabled options), `POST /v1/runs` (model, parameter set, initial SOC, steps: discharge/charge by C-rate until a voltage or for a duration, hold at a voltage until a C-rate, rest), `GET /v1/runs/<id>`. Status codes: 400 invalid, 422 unsupported combination, 429 busy, 500 solver failure, 504 timeout; every error is a message, never a substitute result. Details: [documentation/B1-PYBAMM-RESEARCH-SERVICE.md](../../documentation/B1-PYBAMM-RESEARCH-SERVICE.md).

## Spacecraft integration (B5, not yet implemented)

The adapter will take spacecraft time, bus request, charging power available, illumination, thermal boundary, operating mode and initial conditions, and return voltage, current, SOC, available energy, temperature where modelled, charge acceptance, discharge capability, protection state, constraints, energy margin and time to cut-off, through the engine's existing `coupling` seam. Eclipse Survival keeps the mission energy model by default.
