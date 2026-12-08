# B1 · Battery parameter provenance and discrepancy registers

Workstream B, gate B1 · 8 December 2026 · Machine-readable discrepancies: [spec/parameters/battery-discrepancies.json](../spec/parameters/battery-discrepancies.json), held to the code by `packages/core/src/battery-twin/battery-twin.test.ts`. Full assumption register: [B0-ASSUMPTIONS-AND-LIMITATIONS](B0-ASSUMPTIONS-AND-LIMITATIONS.md).

## 1. Parameter provenance register (values used by the Battery Digital Twin)

| Parameter | Value | Class | File → key | Shown to the user as |
| --- | --- | --- | --- | --- |
| Cell capacity | 2.8 Ah | derived from HD3 (assumption, no part) | `eps-l2.json` → `batteryCell.capacity` | Reference design assumption |
| Cell nominal voltage | 3.6 V | derived (generic) | `batteryCell.nominalVoltage` | Reference design assumption |
| R0 / R1 / C1 | 0.04 Ω / 0.02 Ω / 1500 F | assumption | `batteryCell.*` | Reference design assumption |
| OCV(SOC) | 201 points, 2.5–4.2 V | derived from published electrode potentials of another cell (PyBaMM `Chen2020`) | `ocv-lgm50-chen2020.json` | Representative shape |
| Cell spread (capacity, R0, initial SOC) | ±2 %, ±5 %, ±1 % (seed 20261206) | assumption | `pack.*` | "Reference spread (seeded)" or "Identical" |
| Balancing resistance | 47 Ω (model) or 39 Ω (hardware record) | assumption, **discrepancy BP-01** | `pack.balancingResistance`; registry R2/R3 | Configuration with both options |
| Balancing threshold / minimum voltage | 0.01 V / 3.9 V | assumption | `pack.*` | Research configuration |
| BMS thresholds (13) | OV 4.25/4.15 V, UV 2.8/3.0 V, OC 4.0 A / 2.0 A, OT 60/50 °C, cold charge 0/3 °C, CV 4.2 V, CC 1.4 A, termination 0.14 A | assumption | `bms.*` | "Research configuration, not data of a BMS IC" |
| Cell temperature | user input (default 20 °C) | user-defined | run configuration | "Configured input, not computed or measured" |
| Shunt R1 | 5 mΩ | assumption (registry value) | registry `battery:R1` | Used only for the displayed sense voltage I·R |
| PyBaMM sets | `Chen2020` (5 Ah, 2.5–4.2 V), `ECM_Example` (100 Ah, 3.2–4.2 V) | cited (each set's own reference) | PyBaMM 26.11.0.1 | "Reference electrochemical cell, not the CubeTwin battery" |

No value in this register was invented for B1. Values without a source are user-defined inputs or "Not specified".

## 2. Discrepancy register

| ID | Quantity | Values and where they live | Authoritative | Treatment | Decision |
| --- | --- | --- | --- | --- | --- |
| BP-01 | Balancing bleed resistance | 39 Ω (registry R2, R3) · 47 Ω (`eps-l2.json`) | None (no verified component specification) | Both kept as separate reference-model assumptions; the model keeps 47 Ω by default (lessons and fixtures unchanged); the twin offers 39 Ω as a labelled option and warns that results then differ from the lessons; neither represents verified hardware | D28 (BD-04) |
| BP-02 | Full-battery energy | 20 Wh (mission nominal) · 20.16 Wh (nameplate) · 20.844 Wh (open-circuit content) | None | Different quantities: canonical definitions | D28 (BD-02) |
| BP-03 | State of charge | energy-based (L1) · charge-based (L2) | None | Both kept and named; exact conversion | D28 (BD-02) |
| BP-04 | Cell diameter | 18 mm (format name) · 18.4 mm (drawn outline) | None needed | Format name vs typical outline; no change | — |

## 3. Calibration pathway (future, brief §10 and §17)

1. Choose and document a physical cell (part, data sheet) for the reference design; until then every PyBaMM result stays a reference-cell result.
2. Characterise it: capacity, low-rate OCV (or GITT), pulse tests (HPPC) at several temperatures, thermal properties; record as datasets in `cubetwin.battery-dataset/1`.
3. Identify ECM parameters (R0, R1, C1, OCV) and, separately, electrochemical parameters for a PyBaMM set, on a calibration dataset.
4. Validate on an independent dataset with the B4 metrics (voltage RMSE, MAE, max error; capacity and energy error), report the operating envelope.
5. Only then label a model "calibrated physical battery" and its maturity "experimentally validated within a defined envelope".
