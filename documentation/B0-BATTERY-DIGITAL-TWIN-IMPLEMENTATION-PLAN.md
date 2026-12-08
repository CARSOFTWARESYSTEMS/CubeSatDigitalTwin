# B0 · Battery Digital Twin implementation plan

Workstream B (Battery Digital Twin), phase B0 · 8 December 2026 · Status: plan for review. Turns the B0 findings into gates B1–B6 with deliverables, measurable acceptance criteria and decisions. **No B1 code starts until the product owner has answered the decisions in §11.**

Inputs: [B0-BATTERY-HARDWARE-INVENTORY](B0-BATTERY-HARDWARE-INVENTORY.md), [B0-BATTERY-PHYSICS-AUDIT](B0-BATTERY-PHYSICS-AUDIT.md), [B0-BATTERY-SOFTWARE-ARCHITECTURE-AUDIT](B0-BATTERY-SOFTWARE-ARCHITECTURE-AUDIT.md), [B0-BATTERY-COMPONENT-TRACEABILITY](B0-BATTERY-COMPONENT-TRACEABILITY.md), [B0-REGRESSION-BASELINE](B0-REGRESSION-BASELINE.md), [B0-ASSUMPTIONS-AND-LIMITATIONS](B0-ASSUMPTIONS-AND-LIMITATIONS.md).

## 1. Principles carried into every gate

- **Gate names.** B1–B6 are the brief's R1–R6 (renamed: the project's current release is called R1).
- **Additive and versioned.** Existing models, parameters, fixtures, routes and pages stay as they are. New behaviour sits behind versioned contracts; existing modules are called unchanged, as the lessons already do with `battery-ecm.ts`.
- **One geometry, one inspector, one registry.** The twin renders the existing `BatteryPack` and battery board, opens the existing Inspector and reads the existing registry.
- **Two compute tiers.** The browser always runs the L2 ECM (interactive, offline, desktop apps). PyBaMM adds fidelity through a service when one is connected, and the UI says so when it is not.
- **Nothing invented.** Missing data stays "Not specified" (assumptions register §3). Thresholds come from `spec/parameters/eps-l2.json` and are shown as a research configuration.
- **Evidence per gate.** Each gate ends with a report under `documentation/` and evidence under `documentation/evidence/b<n>/`, and the B0 regression protocol ([B0-REGRESSION-BASELINE](B0-REGRESSION-BASELINE.md) §9).

## 2. Entry tasks (before B1 code)

| # | Task | Why | Size |
| --- | --- | --- | --- |
| E1 | Fix PF-01: add `.gitattributes` (`* text=auto eol=lf` for JSON and sources) or compare normalised line endings in the two "is current" tests; confirm a green Windows CI run | CI must gate battery changes on all three operating systems | S |
| E2 | Fix PF-02: point `scripts/e2e.mjs` at the current research-study markup; re-run e2e locally and in CI; refresh the traceability record only if values are unchanged | The flagship and traceability checks are the Eclipse Survival regression net | S |
| E3 | Owner answers BD-01 … BD-11 (§11) | Architecture, corrections and multi-pack rules depend on them | — |
| E4 | Corrections C-03 (registry text and model links) and, if approved, C-01 (netlist) and C-02 (balancing resistor) as versioned registry and parameter changes with regenerated files | The twin must not show stale or contradictory data | S–M |

PF-03 (Keynote toolbar on phones) and PF-05 are outside battery scope; they are listed for a separate fix.

## 3. Target architecture

### 3.1 Where the code goes (existing conventions)

```text
spec/models/battery-subsystem.md          subsystem contract v1 (front matter + equations + sign conventions)
spec/parameters/battery-parameter-sets.json  registry of parameter sets (metadata only; values stay in their files),
                                          with its .schema.json beside it, as for the existing parameter files
spec/datasets/battery-dataset.schema.json    measured / replay dataset schema v1 (CSV and JSON) with an example dataset
packages/core/src/battery-twin/           contract types, topology (1–4 packs), pack network solver, BMS v2,
                                          virtual sensors, emulation, run records; calls battery-ecm.ts unchanged
python/battery_service/                   PyBaMM service (separate uv dependency group; engine package untouched)
packages/experience/src/battery-twin/     workspace UI (reuses HardwareStage/CubeSat, Inspector, HardwareTree, LineChart, clock)
apps/web/src/BatteryTwinPage.tsx          route /subsystems/battery (routes.ts, prerender "client", vercel.json rewrite)
```

### 3.2 Subsystem contract v1 (brief §18, §27)

A pure-data interface every battery model implements, so the spacecraft never depends on Python or on one model:

- **Inputs:** simulation time; bus request (W, positive = discharge) or terminal current (A, positive = discharge); charging power available; illumination state; boundary temperature or conductance and radiative sink; operating mode; initial conditions (per-cell SOC, SOH, temperature, RC state).
- **Outputs (each with unit, source, timestamp, validity, model ID and version):** pack and per-cell voltage, current, power, SOC (charge-based and energy-based, named), available energy, temperature, heat generation, charge acceptance and discharge capability, protection state, balancing state, events, ledger, time to the configured cut-off.
- **Implementations:** `battery.energy.l1` (adapter; outputs it cannot provide are "not modelled"), `battery.thevenin.l2` (browser), PyBaMM `ecm | spm | spme | dfn` (service).
- **Common subsystem shape** (brief §27): registry IDs, parameter-set reference, configuration, capability discovery, step/run, telemetry descriptors, events, validation hooks. Only the battery implements it now; no other subsystem is started.

### 3.3 Python service (if BD-01 = A or B)

FastAPI with pinned PyBaMM 26.11.0.1, pybammsolvers, NumPy, SciPy (versions from the B0 probe); liionpack only if B2 adopts it. Versioned endpoints `/v1/`: capabilities, parameter sets, configuration validation, runs (create, status, cancel, result, telemetry stream), dataset validation, model validation, export. Every run stores a reproducibility record (configuration, model and options, parameter-set version, solver and tolerances, software versions, protocol, initial and boundary conditions, termination, status). Failures are returned as failures: no fabricated telemetry, no silent fallback.

### 3.4 Configuration rules: 1–4 pack instances (brief §8)

The configurable unit is the complete 2S1P pack (inventory §5). Initial enablement, pending BD-07:

| Units | Topology | Initial status | Reason |
| --- | --- | --- | --- |
| 1 | 1S1P | **Enabled** | The reference pack |
| 2 | 1S2P | Enabled on the **test bench** only | Parallel identical packs; cross-current and BMS interaction stated as assumptions; does not fit the spacecraft |
| 3 | 1S3P | Test bench only | As above |
| 4 | 1S4P | Test bench only | As above |
| 2 | 2S1P | **Disabled: requires verified specifications** | Stacking packs in series needs protection-FET and monitor voltage ratings that are not specified |
| 3, 4 | 3S1P, 4S1P, 2S2P | Disabled, same reason | |

Cell-level configuration (capacity, R0, initial SOC, temperature per cell) is enabled inside each pack from B2. A configuration is validated before it runs; a rejected configuration says which rule failed.

### 3.5 Model fidelity and parameter sets (brief §9)

| Level | Model | Where | Parameter set at start | Status label |
| --- | --- | --- | --- | --- |
| 1 | Thevenin ECM | Browser (existing L2); PyBaMM ECM as cross-check | CT-REF-3U reference cell (assumptions, `eps-l2.json`) | Reference design assumption |
| 2 | SPM | Service | `Chen2020` (published 5 Ah cell) unless BD-08 decides otherwise | Reference parameter set, not this battery |
| 3 | SPMe | Service | as above | as above |
| 4 | DFN | Service | as above | as above |
| Thermal | lumped | Service | requires a vacuum-equivalent boundary (no convective default) | Disabled until the boundary exists |
| Degradation | SEI, plating | Service | `OKane2022` | Reference parameter set; no lifetime claim |

The parameter-set registry records, for each set: identifier, chemistry, reference cell, source, version, supported options, valid temperature and current ranges where known, voltage limits, calibration status, assumptions, limitations and class (reference, manufacturer-supplied, experimentally calibrated, user-defined). Unsupported combinations are not offered.

### 3.6 Telemetry provenance

| Brief label | Existing `Source` | Meaning in the twin |
| --- | --- | --- |
| SIMULATED | ENGINE | Output of a numerical model run |
| EMULATED | (new) | Value as a connected system would read it through virtual sensors and interfaces |
| ESTIMATED | (new) | Output of an estimator (Coulomb count, EKF) |
| REPLAYED | (new) | Imported dataset played back |
| MEASURED | MEASURED | From a physical source (B6 only) |
| — | SPEC, SYNTHETIC, ILLUSTRATIVE | Kept for existing pages; the twin uses SPEC for parameters and never ILLUSTRATIVE for data |

The twin never shows "LIVE".

## 4. Gates

### B1 — Single-battery physics foundation (L)

Deliverables: contract v1 spec and types; L1 and L2 adapters; parameter-set registry (reference cell + PyBaMM sets with metadata); PyBaMM service skeleton with levels 1–4 for a single cell (if BD-01 = A/B; otherwise fixture-backed C); run records; route `/subsystems/battery` with the **Hardware** workspace (existing geometry, tree and inspector, isolate on the pack) and a **Operate** workspace for one pack (CC discharge, CC/CV charge, rest, load step) on the browser ECM with a running clock (start, pause, resume, stop, reset, step) separate from the render loop; the CTA "Launch Battery Digital Twin" in the Battery Pack inspector (one CTA, keeps the selected ID); telemetry with provenance.

Acceptance: L2 adapter output equals `battery-ecm.ts` output to the bit for the fixture profiles; PyBaMM Thevenin cross-check within the existing fixture tolerance; SPM/SPMe/DFN runs reproduce from their run record within stated tolerances; charge and energy ledgers close (≤ 1e-9 relative for ECM); sign conventions tested; all B0 protocol checks pass; `/hardware#battery` unchanged.

### B2 — Multi-battery configuration (L)

Deliverables: topology module for 1–4 packs and per-cell configuration; network solver for parallel strings (KCL/KVL, exact per step for the linear ECM); compatibility validation (§3.4); pack and per-unit telemetry; virtual test bench layout in 3D (instances of the same pack, spaced, never resized or overlapping, labelled "laboratory test bench"); liionpack evaluation report (licence, supported models, experiments, events) and adoption only if it passes.

Acceptance: KCL at every node and KVL around every loop to 1e-9; charge and energy ledgers close per unit and for the pack; parallel packs with equal state share current equally; mismatch cases converge as the analytic two-cell solution; rejected topologies are rejected with the rule named.

### B3 — Operational hardware behaviour (XL)

Deliverables: completed netlist (C-01) and generated schematic; optional overlays with legends and units (current direction and magnitude on the completed netlist, per-cell voltage and SOC, lumped temperature per cell drawn as a uniform value never as a hotspot, balancing activity, protection state); labelled schematic cell section (magnified, conceptual); BMS v2 states (initialization, standby, charging, discharging, resting, balancing, protection active, fault, isolated, recovery) with existing thresholds; virtual sensors (thermistor chain from `sensors.ts`, shunt sense voltage and quantisation, sampling, offsets, delays, dropouts) and a generic, labelled software interface for emulation (no register map); a battery scene in `probe-flicker.mjs`; mobile frame-rate measurement on named reference devices.

Acceptance: overlay updates change uniforms or overlay materials only (no scene rebuild, verified by draw-call and allocation counts); flicker on battery scenes within the hardware baseline; deterministic emulation for a seed; BMS transitions located to the event tolerance; overlays off = baseline visuals.

### B4 — Research experiments and data (L)

Deliverables: experiment definition schema (all brief §13 fields) with an implementation and verification status per experiment; first set: CC discharge, CC/CV charge, pulse response, OCV and relaxation, internal resistance estimation, capacity, C-rate comparison, efficiency, multi-pack mismatch cases, BMS protection cases; dataset schema v1 with sign conventions and SI units; CSV and JSON import workflow (validation, preview, column and unit mapping, missing and duplicate detection, original preserved, every transformation recorded); export (raw, processed, results, configuration, parameters, solver and versions, events, metrics, assumptions, limitations) as a reproducible package; validation metrics (voltage RMSE, MAE, max error; temperature RMSE, MAE; capacity and energy errors; residuals) with separate calibration and validation datasets.

Acceptance: round-trip export → import reproduces configuration and results within tolerance; metric functions tested against hand-computed cases; no experiment without an implementation is offered as runnable.

### B5 — Spacecraft integration (M)

Deliverables: versioned EPS adapter using the existing `coupling` seam; Eclipse Survival keeps L1 by default; the twin's model can be selected explicitly, labelled, with its own results beside the default ones; orbital power, load and thermal boundary inputs; spacecraft energy accounting through the contract.

Acceptance: with the default model, `crossruntime-reference.json` and the e2e traceability records are unchanged; with the twin's model selected, the energy ledger closes and differences from L1 are explained by P-02/P-03/P-04, not unexplained.

### B6 — Physical Digital Twin integration (only with hardware)

Deliverables: read-only connectivity adapter (file and stream ingestion), connection status, timestamps and data quality; state estimation against measured data; physical versus digital comparison; documented validation envelope. Hardware control stays disabled. **Not claimable without a physical battery, measurements and evidence.**

## 5. Experiment library: initial status

| Group (brief §13) | B1 | B4 | Later / unsupported |
| --- | --- | --- | --- |
| Electrical | CC discharge, CC/CV charge, rest, load step | Pulse, OCV, relaxation, R estimation, capacity, C-rate, efficiency, operating limits | — |
| Thermal | — | Temperature-dependent cases with a vacuum boundary (service) | Thermal cycling, radiation boundary studies after B5 |
| Electrochemical | Variables exposed by SPM/SPMe/DFN runs | Concentration, potentials, overpotential studies | — |
| Degradation | — | SEI and plating with `OKane2022` (labelled) | RUL as a guaranteed prediction: **never** |
| Multi-battery | — | (B2 network) mismatch, balancing, contribution | — |
| BMS and faults | Existing protection cases | Sensor offset, missing data, interruption, disconnection, recovery (software only) | Thermal runaway, radiation damage, mechanical abuse: **unsupported** |
| Mission | — | — | Eclipse, sunlight charging, orbital cycles, payload, safe mode, end of life (B5) |

## 6. UI plan (brief §20)

One route, five workspaces (Hardware, Configure, Operate, Experiments, Data & Validation) inside the existing navigation and design tokens (`--ct-*`), the 3D stage as the largest area, collapsible tree and inspector panels reusing the Explorer's 1100 px and 520 px behaviour, a bottom bar for run controls and the clock, synchronised graphs below. Mobile: tabbed workspaces, bottom sheets for the inspector and telemetry, full-screen stage with the existing fallback, safe-area insets. No new theme, no gradients, no glow, no decorative motion.

## 7. Corrections queue (controlled, tested, versioned)

| ID | Correction | Files | Needs |
| --- | --- | --- | --- |
| C-01 | Complete the pack netlist: strip nets (series link, pack positive, pack negative), fuse input, shunt-to-protection path, FET gate nets, stack-bottom sense. Joins existing nodes only | `registry.ts` → regenerated `ct-ref-3u.hardware.json` | BD-03 |
| C-02 | One balancing resistor value (39 Ω or 47 Ω) | `eps/parameters.ts` or `registry.ts`; fixtures regenerated | BD-04 |
| C-03 | Update "Planned (H2)" behaviour text; link `battery.thevenin.l2` to cells and BMS | `registry.ts`, `catalog.ts` | — |
| C-04 | Geometry-basis wording for standard-format outlines | `hardware/model.ts` | Owner wording choice |
| C-05 | "Live" chip on the Platform page | `apps/web/src/App.tsx` | BD-06 |

## 8. Dependencies

E1–E4 → B1 → B2 → B3; B4 needs B1 (experiments) and B2 (multi-pack experiments); B5 needs B1 and the verified adapter; B6 needs hardware. The Python service (BD-01) gates PyBaMM levels 2–4 in B1, not the browser ECM work.

## 9. Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| A Python service changes the deployment architecture | High | High | BD-01 option A first; browser ECM always available |
| Parameter sets mistaken for the real cell | Medium | High | Class label on every result; no "validated" wording without data |
| Topology animation drawn on an incomplete netlist | High until C-01 | Medium | Overlays only after C-01 |
| Regression in Eclipse Survival | Low | High | Default unchanged; fixtures and traceability as gates |
| CI red hides regressions | **Present** | High | E1, E2 before B1 |
| Mobile performance of overlays | Medium | Medium | Measure on reference devices in B3; adaptive quality |
| Scope (the brief is large) | High | High | Gates; each gate shippable; unsupported items labelled, not stubbed |

## 10. Out of scope

Thermal runaway, radiation damage and mechanical abuse models; structural simulation; physical hardware control; any claim of space qualification, certification or affiliation; other subsystems' twins (only the contract shape is defined).

## 11. Decisions for the product owner

**Status after the owner's directive of 8 December 2026 (decision D28):** BD-01, BD-03, BD-06, BD-07, BD-08, BD-10, BD-11 authorized as recommended; BD-02 and BD-04 resolved differently from the recommendation (no value is chosen: canonical definitions for BD-02; both resistor values kept as separate assumptions for BD-04); **BD-05 and BD-09 remain open**. A remediation stage B0.1 (CI, e2e, telemetry wording, Keynote layout) precedes B1.


| ID | Decision | Options | Recommendation |
| --- | --- | --- | --- |
| BD-01 | Where PyBaMM runs | A local research service · B hosted service · C fixtures only | **A** first (no hosting change; data stays local); B later with security review |
| BD-02 | Authoritative pack energy for the contract | Keep L1 20 Wh as mission baseline and map L2 (20.84 Wh chemical at SOC 1) to it · move L1 to an L2-derived value (versioned change) | **Keep 20 Wh** in L1; document the mapping |
| BD-03 | Complete the pack netlist (C-01) as part of the reference design | Approve · defer overlays | **Approve** (joins existing nodes only) |
| BD-04 | Balancing resistor | 39 Ω (hardware) · 47 Ω (model) | **39 Ω**: the hardware record is what the user selects; regenerate fixtures |
| BD-05 | External names in existing content (OCV file identifier and label, a lesson citation, site-wide credits) versus the brief's no-names rule | Keep (preserve existing pages and IDs) · rename (breaking IDs, versioned) | **Keep existing**; the twin's own UI and documents use neutral wording and reference identifiers |
| BD-06 | "Live" chip on the Platform page (PF-04) | Keep · rename to the provenance label | **Rename** to "Simulated" (one word, existing page) |
| BD-07 | Multi-pack rules (§3.4) | Approve as listed · allow series with stated assumed ratings | **Approve as listed**: series stays disabled until ratings are specified |
| BD-08 | PyBaMM parameter set for the reference cell | Published set as reference · capacity-scaled published set (labelled modelling assumption) · user-supplied set only | **Published set as reference**, labelled "not this battery", until a cell is chosen and characterised |
| BD-09 | Route | `/subsystems/battery` · other | **`/subsystems/battery`** (no existing route changes) |
| BD-10 | Fix PF-01 and PF-02 as entry tasks | Yes · no | **Yes** |
| BD-11 | Fix the Keynote phone overlap (PF-03, PF-05) separately | Now · later | **Now, separately** (it affects every phone visitor; outside battery scope) |
