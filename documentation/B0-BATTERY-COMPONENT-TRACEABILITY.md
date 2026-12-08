# B0 · Battery component and requirements traceability

Workstream B (Battery Digital Twin), phase B0 · 8 December 2026 · Status: baseline for review.

Companion documents: [B0-SUMMARY](B0-SUMMARY.md) · [B0-BATTERY-HARDWARE-INVENTORY](B0-BATTERY-HARDWARE-INVENTORY.md) · [B0-BATTERY-PHYSICS-AUDIT](B0-BATTERY-PHYSICS-AUDIT.md) · [B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md)

Two matrices: (1) each battery component to its geometry, parameters, models, telemetry, UI surfaces, tests and documents as they exist at `6ee7551`; (2) each requirement of the brief to its existing coverage, the gap and the gate that closes it. Gates B1–B6 are the brief's R1–R6, renamed so they do not collide with the project's release names (R1 is the current release).

## 1. Component traceability (existing)

Paths: registry `packages/core/src/hardware/registry.ts` → `spec/hardware/ct-ref-3u.hardware.json`; geometry `packages/three/src/hardware/`; L1 `packages/core/src/battery.ts` + `simulate.ts`; L2 `packages/core/src/eps/battery-ecm.ts`; Python mirrors under `python/cubesat_twin/`.

| Component | Geometry asset | Parameters (file → key, source class) | Models | Telemetry | UI surfaces | Tests | Documents |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `battery` (pack) | `Board.tsx#battery` (layout-generated), explode group `battery` in `CubeSat.tsx` | `reference-3u.json` → `battery.*` (assumption, D5); `eps-l2.json` → `battery.nominalVoltage`, `minimumVoltage` (derived) | `battery.energy.l1`; `battery.thevenin.l2` (not linked in the registry) | `battery.soc`, `battery.energy` (ENGINE) | `/hardware#battery` tree, 3D, inspector; Platform; Eclipse Survival; Keynote; lessons 14, 16–18, 20, 21, 24 | `hardware.registry.test.ts`, `verification.test.ts`, `properties.test.ts`, `battery-ecm.test.ts`, `test_battery_ecm.py` | H0-REFERENCE-HARDWARE-ARCHITECTURE §4.4 (HD3); spec/models/battery.md, battery-ecm.md |
| `battery:B1`, `B2` | `BatteryPack` lathe can, cap, insulator (`Assemblies.tsx`); layout `BATTERY_CELLS` (`layout.ts`) | `eps-l2.json` → `batteryCell.capacity` 2.8 Ah (derived from HD3), `seriesResistance`, `rcResistance`, `rcCapacitance` (assumption), OCV table (derived, PyBaMM `Chen2020`) | `battery.thevenin.l2` per cell; `battery.energy.l1` at pack level | Pack SOC and energy shown on the cell | Explorer; lessons 16, 17 | `battery-ecm.test.ts` (15), `battery-lab.test.ts`, `ecm-estimation.test.ts` | spec/parameters/ocv-lgm50-chen2020.json provenance |
| `battery:Bn#jelly-roll`, `#can`, `#cap` | Conceptual (jelly roll not drawn); can and cap are the cell mesh | — | — | — | Explorer tree, "Internal construction" tab | registry test | H0-COMPONENT-REGISTRY §6.5 |
| `bms`, `battery:U1` | `Board.tsx#battery` package outlines | `eps-l2.json` → `bms.*` (13 thresholds and limits, all assumption) | L2 BMS (`bmsEvaluate`) | — | Explorer; lesson 16 (CC/CV), 17 | `battery-ecm.test.ts` BMS cases | battery-ecm.md |
| `battery:Q1`, `Q2` | DFN-8 outlines | — (no ratings) | Ideal switches in L2 | — | Explorer | registry test | — |
| `battery:F1`, `R1` | 1206 / 2512 outlines | Values in the registry (5 A, 5 mΩ) | — | — | Explorer | registry test | — |
| `battery:R2`, `R3`, `Q3`, `Q4` | 1206 / SOT-23 outlines | Registry 39 Ω; model `pack.balancingResistance` 47 Ω (assumption) **(mismatch)** | L2 balancing | — | Explorer | `battery-ecm.test.ts` balancing case | — |
| `battery/strip-1..3`, `holder-1..2` | Parametric boxes, extrusions, instanced welds | — | — | — | Explorer | registry test | — |
| `thermal-heater-battery`, `battery:HTR1` | Half-cylinder film per cell (translucent in Internals) | `reference-3u.json` → `thermal.heaterEnabled` (false), `heaterPower` 1 W, `heaterOnBelow` 0 °C, `heaterOffAbove` 3 °C (assumption) | L1 heater; lesson 24 heater on the battery node | `thermal.node_temperature` (ENGINE) | Explorer; lesson 24 | `thermal-coupled.test.ts` | 13-SCIENTIFIC-CORRECTIONS §13.9 |
| `battery:RT1`, `RT2`, `thermal-sensors` | NTC0603 on Kapton tape | — (no R25 or β); lesson 8 NTC chain parameters are lesson assumptions | `phen:ntc-resistance`; `sensors.ts` chain | `thermal.node_temperature` (spacecraft node, not the cell) | Explorer; lesson 8 | `sensors.test.ts` | — |
| `battery:J1`, `J901`, `J902` | Package outlines; interfaces `IF-PWR-005`, `IF-PWR-010`, `IF-THM-001` | Interface nominal values (`IF-PWR-005` 6.0–8.4 V) | Bus in EPS L2 | — | Explorer (Interfaces, Schematic tabs) | `distribution.test.ts`, registry test | H0-REFERENCE-HARDWARE-ARCHITECTURE §5 |

## 2. Requirements traceability (brief → existing → gap → gate)

| Brief § | Requirement | Existing coverage | Gap | Gate |
| --- | --- | --- | --- | --- |
| 2.1 | Preserve existing functionality, URLs, tests, deployment | B0 regression baseline; e2e traceability; cross-runtime fixtures | CI red on Windows (PF-01); e2e stale (PF-02) | B1 entry |
| 2.3 | No imaginary engineering; label missing data | Registry provenance and limitations; parameter source classes | UI wording for "research configuration"; "Not specified" fields | B1, B3 |
| 3 | R0 audit and baseline | This document set | — | **B0 (done)** |
| 4 | Battery Digital Twin route, CTA, five workspaces | — | All | B1 (route, Hardware workspace, CTA), B2–B4 (others) |
| 5 | Reuse the existing pack, IDs, hierarchy | Registry, `BatteryPack`, Explorer | Model links; completed netlist (C-01) | B1, B3 |
| 6.1 | Photorealistic hardware | Reference-design geometry, PBR materials | Cell section view (schematic, labelled); negative terminal feature | B3 |
| 6.2 | BMS realism, animation follows topology | Package-accurate parts, representative copper | Netlist not closed (inventory §6) | B3 (after BD-03) |
| 6.3 | Inspector shows all engineering fields | Inspector (15 tabs) | Per-cell telemetry; model fidelity per record | B1, B3 |
| 7 | Views and optional overlays with legends | Explode, X-ray, cutaway, internals, isolate, power flow, thermal tint | Battery overlays (current, voltage, SOC, temperature, balancing, protection) and legends; cell section | B3 |
| 8 | 1–4 pack instances; topology validation | 2S cell string | Pack instances, series/parallel, compatibility, test bench | B2 |
| 9 | PyBaMM levels 1–4, parameter-set records, liionpack evaluation | PyBaMM 26.11.0.1 offline; ECM cross-check fixture; probe (B0) | Service, adapters, parameter-set registry, pack evaluation | B1 (levels 1–4 single cell), B2 (pack) |
| 10 | Simulation, emulation, replay & validation, connected modes | Simulation (L1, L2) | Emulation layer, replay, connected adapter | B1, B3, B4, B6 |
| 11 | Unified clock, state machine, single authoritative state | Trajectory pattern; playback clock | Running-solver clock, solver progress, step forward | B1, B3 |
| 12 | Component-level behaviour (cells, interconnects, sensors, BMS, mechanics) | Cell ECM, BMS, NTC chain | Interconnect resistance, sensor sampling and validity, extended BMS states | B3 |
| 13 | Experiment library with definitions and statuses | Fixed lesson procedures | Experiment schema, execution, statuses | B4 (definitions start in B1) |
| 14 | Telemetry channels with provenance labels | ENGINE / SPEC / SYNTHETIC / MEASURED / ILLUSTRATIVE | SIMULATED / EMULATED / ESTIMATED / REPLAYED mapping; per-channel metadata; "Live" chip (PF-04) | B1 |
| 15 | CSV/JSON import and export, schema, round trip | Flagship config JSON and samples CSV | Dataset schema v1, import workflow, reproducible package | B4 |
| 16 | Physics and mathematics with one authoritative implementation | Model specs, lessons, inspector Mathematics tab | Contract-level references; PyBaMM formulation exposure | B1, B4 |
| 17 | Calibration and validation with separated datasets | `fit.ts`, lesson identification | Workflow, metrics, reports | B4 |
| 18 | Versioned Eclipse Survival adapter, defaults preserved, vacuum thermal | L1 engine, coupling hooks, radiative/conductive thermal | Contract and adapter; opt-in L2 | B5 |
| 19 | Modular architecture, Python service, API, reproducibility | Layered packages; fixtures with versions | Service tier (BD-01), API, run records | B1 |
| 20 | Premium UI reusing the design system; mobile first-class | Design system, Explorer layouts | Twin workspace layouts | B1–B4 |
| 21 | No flicker or rendering defects | Doc 19 fixes; B0 flicker baseline | Battery scene in the probe; overlay stability | B3 |
| 22 | Measured performance | B0 performance baseline (desktop) | Mobile device measurements | B3 |
| 23 | Security and reliability | Static site, no uploads | Only once a service or upload exists | B1 (service), B4 (uploads) |
| 24 | Automated tests by category | 521 TS + 170 Python tests; ≈ 78 battery-related | New categories per gate | Every gate |
| 25–26 | Maturity gates, definition of done | — | — | B1–B6 |
| 27 | Common subsystem contract | Model specs, registry | Contract definition | B1 |
| 28 | Documentation set | B0 documents | Per gate | Every gate |
