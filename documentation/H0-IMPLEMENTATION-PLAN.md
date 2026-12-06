# H0 · Implementation plan (workstream H)

4 December 2026 · Status: plan for review. Turns the H0 findings into phases H1–H6 with deliverables, dependencies, measurable acceptance criteria and risks. Nothing is implemented until the product owner approves decisions **HD1–HD11** ([H0-REFERENCE-HARDWARE-ARCHITECTURE §8](H0-REFERENCE-HARDWARE-ARCHITECTURE.md)).

Inputs: [H0-HARDWARE-FIDELITY-AUDIT](H0-HARDWARE-FIDELITY-AUDIT.md) (findings, inventory, references §8), [H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md) (IDs, schema, hierarchy), [H0-BEHAVIORAL-MODEL-STRATEGY](H0-BEHAVIORAL-MODEL-STRATEGY.md) (tiers, models, coupling), [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md) (geometry sources, licences, budgets).

## 1. Relation to R1 and other work

- **R1 completion continues separately** (JSON Schema for parameters, browser end-to-end tests, CI workflow written but not run, lab package rebuild, AutonomousEV resync and regression, R1 reports). Workstream H does not change R1 deliverables and does not block them.
- **H1 starts only after the owner approves HD1–HD11.** Decisions that change verified mission values (HD2 array area, HD7 mass and heat capacity) are applied as versioned parameter changes with regenerated fixtures, never silently.
- **The L1 engine stays the mission baseline.** Every H milestone re-runs the full R1 verification suite (TypeScript and Python, cross-runtime agreement) and must leave it unchanged and passing.
- **Landing page and routes** are being reworked in a separate task; H work plugs into whatever route hosts the engineering platform and does not edit landing-page files.
- **Nothing is committed, pushed or deployed without approval** (D13).

## 2. Entry tasks (before H1 code)

| # | Task | Why | Output |
| --- | --- | --- | --- |
| E1 | Owner decisions HD1–HD11 | Freeze outline, cells, battery, power architecture, licences, OBC origin, mass policy, solver, attitude, labels, OCV curve | Decision log entry in `documentation/10-RISKS-AND-DECISIONS.md` |
| E2 | Verify the PC/104 hole pattern, hole diameter and stack-through header (pin count, height, board pitch) from the PC/104 Consortium specification or the LibreCube board specification (now on Codeberg) | HD1 geometry freeze; [PC104] is secondary only | Cited values in the registry |
| E3 | Read the NASA SST-SOA 2026 chapter PDFs for Power (bus voltage, cell table), Structures, Thermal, Avionics, GNC, Communications | Several SOA facts came from a summary [SOA-*] | Verified quotes in the audit §8 table |
| E4 | Confirm licences: KiCad libraries (footprints and 3D models, and the exception for designs), CadQuery, FreeCAD, gltf-transform and any compression tool, ngspice `COPYING` in the current release, EEcircuit-engine's bundled ngspice | Asset and solver licensing (§6 of the pipeline) | Licence register entries |
| E5 | Read the PyCubed v05 schematic and BOM; resolve UPSat's per-repository licence (CERN OHL v1.2 vs v2) and EDA format | HD6; study references | Notes in the audit §8 table |
| E6 | Local tool installs: KiCad 9 or newer, ngspice, PyBaMM (Python, project-local environment) | **D11: no system-wide installs without approval**; the owner approves each install and where it goes | Install record and versions |
| E7 | Select a citable OCV–SOC curve for the representative Li-ion cell (or approve a labelled parametric curve); now decision HD11 | ECM must not present an invented curve as a specific cell | Parameter file with provenance |
| E8 | Confirm the textbook references (Erickson & Maksimović, Plett, Markley & Crassidis, Gilmore, Balanis, Villalva et al.) bibliographically | They are "to verify" in the audit | Updated reference status |

Nothing marked "to verify" may be shown in the product as a cited fact until its entry task is done.

### 2.1 Entry-task status (5 December 2026)

Results are recorded in the audit's reference table ([H0-HARDWARE-FIDELITY-AUDIT §8](H0-HARDWARE-FIDELITY-AUDIT.md)) and applied in the architecture.

| # | Status | Result | Still open |
| --- | --- | --- | --- |
| E1 | **Done** | HD1–HD11 approved as recommended on 5 Dec 2026 (D19) | — |
| E2 | **Done** | PC/104 v2.6 read: outline 90.17 × 95.89 mm, 1.57 mm board, four Ø3.18 mm holes on Ø6.35 mm pads at (5.08, 5.08), (5.08, 85.09), (90.81, 8.89), (90.81, 82.55) mm, 15.24 mm standoffs, top components ≤ 11.05 mm. LibreCube: two 52-pin headers, 16 mm pitch, components ≤ 8.5 mm top / ≤ 4.5 mm bottom. CubeSat Kit: 15 mm inter-module height | Physical 2 × 26 header arrangement (LibreCube drawing not read) |
| E3 | **Partly done** | Power chapter read in full (HTML): 8.2 V bus with 5.0 V and 3.3 V outputs; Li-ion 150–270 Wh/kg at 3.6 V; 18650 table values | Chapters 5–9 (GNC, structures, thermal, avionics, communications) |
| E4 | **Mostly done** | KiCad libraries CC BY-SA 4.0 with a waiver for designs; CadQuery Apache-2.0; FreeCAD LGPL-2.1; glTF-Transform MIT; meshoptimizer MIT; ngspice Modified BSD with listed per-file exceptions | Whether EEcircuit-engine's npm `dist` contains the ngspice WebAssembly binary and ngspice's COPYING; tail of ngspice COPYING against a release tarball |
| E5 | **Mostly done** | PyCubed v05 BOM read (parts listed in the audit); UPSat per-repository licences: hardware CERN OHL v1.2, software GPLv3 | UPSat OBC hardware, ADCS software and structural repositories; EDA formats |
| E6 | **Done** | Approved project-local (D20): PyBaMM 26.11 in `python/.venv-solvers`, ngspice 47 (Homebrew), KiCad 10.0.8 in `.tools/` ([H-TOOL-INSTALLS](H-TOOL-INSTALLS.md)) | A system-wide KiCad install needs an administrator password (owner's step, optional) |
| E7 | **Researched → HD11** | Chen et al. 2020 (LG M50, GITT OCV; article CC BY-NC-ND 4.0); PyBaMM ships its fitted electrode OCP functions under BSD-3-Clause. NASA PCoE battery sets: no licence stated, no low-rate OCV. Battery Archive and data.matr.io: licence pages not machine-readable | Owner choice (HD11); full-text check of the Chen et al. fitted equations |
| E8 | **Mostly done** | Confirmed: Erickson & Maksimović 2020, Markley & Crassidis 2014, Gilmore 2002 (corrected to the Crossref record), Balanis 2016, Villalva et al. 2009 | Plett 2015–2016 (no record found yet) |

## 3. Phases

Relative size: S < M < L < XL (no dates). Each phase ends with a review gate: screenshots at three sizes, the measured performance table, the full test report, and an updated fidelity table.

### H1 — Detailed spacecraft anatomy (L)

Depends on E1, E2, E4, E5 (and E6 for the KiCad spike).

| Deliverable | Content |
| --- | --- |
| Hardware registry | `spec/hardware/ct-ref-3u.hardware.json` (HW-A) + JSON Schema + TypeScript and Python loaders; physical (`parent`) and functional (`subsystem`) trees; interface table (`IF-*`); provenance and licence per record; fidelity V/B with targets |
| Registry tests | Schema validation; every R1 ID resolves (lessons, Keynote anchors, telemetry); no dangling references to interfaces, parameters, models or tests; no record claims a model ID without an implementation |
| Structure | CDS-compliant parametric structure: rails with ≥ 1 mm edge radius and end standoffs (6.5 × 6.5 mm contact), side frames and ribs, tapped holes, instanced ISO fasteners, two deployment switches, separation spring plungers, RBF feature; hard-anodise material |
| Stack | PC/104 boards (90.17 × 95.89 mm with rail notches) on the verified hole pattern; rods, spacers, nuts; stack-through headers; CT-REF-3U stack bus pin map published in the registry |
| Interaction | Assembly graph with precedence; hierarchical explode (each node relative to its parent); local explode of the selected assembly; panel removal; cutaway planes; ghosting of occluders; damped camera focus (instant under reduced motion) |
| Component Engineering Inspector | Tabs: Overview, Hardware, Internal construction, Specifications, Interfaces, Schematic, Physics, Mathematics, Behaviour, Firmware, Telemetry, Faults, Source, Verification, References; breadcrumbs for the physical and functional paths; V/B labels (HD10); tabs without content say so instead of disappearing |
| Selection sync bus | One selection state shared by 3D, hierarchy tree, schematic, model card, telemetry and source views |
| Harness | Routes generated from the interface table; each conductor has an `IF-*` ID, endpoints at connector pins; the hand-placed `ROUTES` retire |
| Mass properties | Bottom-up mass, centre of mass and inertia tensor; tests against CDS Table 1 (3U ≤ 6.00 kg) and Table 2 (CoM ±2 cm X/Y, ±7 cm Z); the L1 4 kg assumption stays until HD7 says otherwise |
| Textures | `pcbTexture()` random traces and `solarCellTexture()` speckle retired; boards show their own copper and silkscreen; cells show a labelled representative grid |
| Spike | EPS board through both PCB routes (KiCad GLB export vs procedural generation from `.kicad_pcb`), measured on size, draw calls, frame rate, naming fidelity and colour fidelity; decision recorded per board class |

**Status (5 December 2026): delivered.** Review gate: [H1-REVIEW-GATE](H1-REVIEW-GATE.md) (screenshots at three sizes, performance table, test report, fidelity table, deviations). Spike: [H1-PCB-ROUTE-SPIKE](H1-PCB-ROUTE-SPIKE.md): procedural for every board class (29 against 16,897 draw calls for the EPS board).

### H2 — Electrical Power System flagship (XL): the first mandatory prototype (brief §29)

Depends on H1 (registry, inspector, harness, EPS board geometry), E6 (ngspice, PyBaMM), HD11 (OCV curve).

Models (details in the behavioural strategy §4.1–4.5):

- Cell single-diode model fitted to the published 4×8 cm 3G30-class points (Voc 2700 mV, Isc 520 mA, Vmp 2411 mV, Imp 504 mA at 28 °C, AM0 1367 W/m²) with the published temperature coefficients [AZUR-3G30-4x8].
- 6S string per long face with a bypass diode per cell; partial-illumination masks.
- Per-face synchronous buck MPPT: L = 22 µH, f_sw = 500 kHz, C_out = 2 × 10 µF (worked sizing in the architecture §5.2); switching and averaged models; perturb-and-observe tracking in the EPS firmware model; reference netlist run in ngspice locally with results stored as fixtures.
- 2S1P generic 18650 pack (2.8 Ah rated, 20.2 Wh nominal, HD3): Thevenin ECM per cell, Coulomb counting, cell spread, passive balancing; BMS state machine; protection FETs.
- 5 V and 3.3 V regulators (averaged with loss maps); load switches LSW1–LSW6 with current limit, trip and latch; overcurrent fault injection.
- Inhibit scheme of the architecture §5.7 (INH-1…INH-5) with the pre-launch reset on a deployment-switch toggle.
- L2 mission power path: `ConverterMap`, `CellIV` and `CellECM` coupled into a mission run that is compared with L1 over the same scenario; ledgers close at both levels.

The 16-step workflow:

| Step (brief §29) | Feature | Model / data | Test |
| --- | --- | --- | --- |
| 1 Select the spacecraft solar panel | Pick `solar-px` in 3D or the tree; inspector opens on Overview | Registry record | Selection e2e |
| 2 Inspect the individual cells | Drill to `solar-px/cell-n`; I–V and P–V at the current irradiance and temperature | Cell model (4.1) | Datasheet-point fixture |
| 3 Modify illumination and orientation | Controls for incidence angle (or attitude and time from the mission run), irradiance, cell temperature, per-cell shading mask | Cell + string models | Parameter → output change e2e |
| 4 Observe computed electrical output | Operating point, string power, bypass-diode state per cell | String model + MPPT state | Shading cases fixture (multiple maxima) |
| 5 Follow the connection to the EPS | Select the harness route `IF-PWR-*`; camera follows it to `eps:J101` | Interface table | Route endpoints match the netlist |
| 6 Inspect the DC-DC converter | MPPT channel 1 highlighted on the board and in the schematic | Registry + schematic SVG | Selection sync ≤ 100 ms |
| 7 Select an inductor, MOSFET or capacitor | `eps:L101`, `eps:Q101`, `eps:C103` inspectors with equations, parameters and provenance | Component models (4.3) | Model card ↔ implementation check |
| 8 Run a focused circuit experiment | Switching lab: switch-node voltage, inductor current, output ripple over a few periods; controls D, f_sw, L, C, load | Switching model (4.2) | Ripple vs analytic; ngspice fixture |
| 9 Observe the subsystem-level output | Averaged converter efficiency vs load; MPPT tracking trace over seconds | Averaged model + P&O | Averaged vs switching mean |
| 10 Follow power to the battery | VBAT bus, ORing, battery path, inhibits | Interface table + BMS | Route and state e2e |
| 11 Inspect individual battery cells | `battery:B1`, construction drill-down (conceptual, labelled) | ECM + registry | Conceptual label present |
| 12 Modify battery model parameters | R₀, R₁C₁, capacity, SOH, temperature | ECM parameters | Parameter → output change e2e |
| 13 Observe electrical and thermal effects | Terminal voltage, current, I²R heat, BMS state transitions; lumped cell heat labelled (no thermal map until H4) | ECM + BMS | Energy closure fixture |
| 14 Return to the spacecraft-level simulation | Run the mission with the L2 power path | L2 mission | L2 ledger closure |
| 15 Observe the resulting energy behaviour | Flagship charts with L1 and L2 overlaid; difference explained | L1 + L2 | Documented L1–L2 difference test |
| 16 (reproducibility) | Lab 02 EPS download package | All of the above | Clean-environment package test |

**Lab 02 EPS package:** KiCad project of the EPS and battery boards, schematic PDF, generic BOM (no invented part numbers), TypeScript and Python model sources, Jupyter notebook, scenario files, fixtures (including stored ngspice and PyBaMM reference outputs with solver versions), verification results, licence files (HD5), README stating "educational reference design, not manufacturing-ready, not flight hardware". Deterministic ZIP, tested in a clean environment as Lab 01 was.

### H3 — Attitude and avionics (L)

Depends on H1; benefits from H2 (load switches, FSW interfaces).

- Reaction-wheel assemblies (housing, flywheel, rotor, stator, bearings, shaft, Hall sensing, driver) with exploded and cutaway views; magnetorquers with drivers; magnetometer, IMU, panel Sun-sensor photodiodes.
- L2 rigid-body dynamics with wheels (opt-in, HD9), magnetorquer torque in a tilted-dipole field, B-dot detumbling, PD slews, momentum dumping; dynamic attitude feeding the same face-illumination function L1 uses (example 04). L1 kinematic modes stay and stay labelled.
- OBC board (HD6) and the flight-software behaviour model: task scheduling, CPU load, memory and storage, watchdog and reset, telemetry frames, sensor-dropout FDIR (example 06). Visual layers for HAL, drivers, RTOS, applications, telemetry, mode machine. No firmware execution claimed.

### H4 — Communications and thermal (L)

Depends on H1; thermal sources from H2.

- UHF transceiver board sections (transceiver, PA, filters, TCXO, T/R switching, RF connector, shields); antenna end-cap with stowed and deployed states and the release mechanism (representative).
- Earth-rotation (ECEF) extension so ground-station visibility, slant range and elevation are computed (L1 has no Earth rotation); link budget with free-space path loss; analytical dipole/turnstile patterns with a cited source; data volume per pass.
- Multi-node thermal network (13 nodes proposed) with conductances from the registry geometry, internal radiation with labelled simplified view factors, per-face environmental loads, heat from H2 losses; heater on the battery node; panel and cell temperature sensors read their nodes. The one-node limit must reproduce L1.

### H5 — Integrated verification (M)

Depends on H2–H4.

- Component, subsystem and coupling tests; cross-runtime agreement; stored external-solver fixtures; L1 regression; geometry tests (§8 of the pipeline); performance measurements at three sizes; local (standalone app, lab packages offline) and web (AutonomousEV vendored routes, only if the owner asks for integration) behaviour; screenshot review; updated fidelity table.

### H6 — Keynote and tutorial reuse (M)

Depends on H5.

- Keynote slides 4 (Inside a CubeSat), 5 (How do we build it?) and 6 (From physical laws to executable models) and the orientation lesson use the same registry, geometry, inspector and models. No separate decorative spacecraft. Captions and values stay engine-computed.

## 4. Dependencies

```mermaid
flowchart LR
  E["Entry tasks E1–E8"] --> H1["H1 Anatomy (L)"]
  H1 --> H2["H2 EPS flagship (XL)"]
  H1 --> H3["H3 ADCS + OBC (L)"]
  H1 --> H4["H4 Comms + thermal (L)"]
  H2 --> H3
  H2 --> H4
  H2 --> H5["H5 Integrated verification (M)"]
  H3 --> H5
  H4 --> H5
  H5 --> H6["H6 Keynote + tutorial reuse (M)"]
```

H3 and H4 can run in parallel after H2's interfaces (load switches, loss heat sources) exist.

## 5. Acceptance criteria (brief §30 → measurable checks)

| Brief §30 criterion | Check | Threshold |
| --- | --- | --- |
| Major components recognisable without labels | Screenshot review at three sizes by the owner; label-hidden review pass | Owner sign-off per assembly |
| Stable identities | Registry coverage test | 100 % of meshes, wires and labels map to a registry record; every R1 ID resolves |
| Geometry from documented information or labelled representative designs | Provenance test | Every geometry record has a source and licence; every L4 visual carries `conceptual: true` and a visible CONCEPTUAL label |
| Physical interfaces consistent | Interface test | Every `IF-*` has two endpoints on existing pins; visible conductors = interface table; nets = schematic netlist |
| Inspect individual components | Inspector e2e | Every L3 record opens an inspector with Overview, Specifications, Interfaces and References populated |
| Internal or exploded views | Explode/cutaway e2e | Local explode works on structure, each subsystem, battery pack, cells, wheels, antenna, packages |
| Circuit geometry matches schematic | PCB consistency test | Parts in scene = layout = BOM; board outline within ±0.1 mm of PC/104 |
| Models drive behaviour | Honesty test | No animated quantity without a model output; no model ID claimed without implementation |
| Scientifically consistent parameter changes | Model fixtures | Cell: Voc and Isc exact by construction, Vmp and Imp within 0.5 %, temperature slopes within 5 %. Buck: ripple within 2 % of analytic (CCM); averaged vs switching mean within 0.5 %; per-period energy balance within 1e-6 relative; ngspice efficiency within 1 percentage point. ECM: charge and energy closure ≤ 1e-9 relative. Rigid body: angular momentum conserved torque-free within 1e-9 relative. Thermal: one-node limit equals L1 within 1e-6 relative |
| Documented coupling | Coupling tests | Exchange-step halving changes results less than the stated tolerance; `ConverterMap` interpolation error ≤ 0.2 % on a held-out grid; L1–L2 difference documented per scenario |
| No fabricated telemetry or evidence | Data-origin test | Every series is ENGINE, SPEC, SYNTHETIC (with stated noise model) or MEASURED (none exist) |
| No decorative animation | Code review + honesty test | Power-flow, wheel spin, switch states driven by model outputs only |
| Existing regression passes | Full R1 suite | TypeScript and Python suites and cross-runtime agreement unchanged and passing at every milestone |
| Local and web execution | Offline test | Standalone app and lab packages run with networking disabled after install |
| Reproducible downloads | Package test | Deterministic ZIP (identical hash on rebuild); clean-environment run passes |
| Visual quality measured | Performance table | ≥ 60 fps at L0 and at EPS board zoom on the reference M1 with the DPR cap 1.5; ≤ 400 draw calls at L0; ≤ 1.5 M triangles at L0 and ≤ 3 M at board zoom; board GLB ≤ 3 MB compressed; selection sync ≤ 100 ms. Misses are reported with the measured value and the profiled cause |
| Fidelity and limitations communicated | Label test | V/B labels in the inspector and exports; no component above B4; no B5 anywhere |
| Mechanical compliance | CDS tests | Envelope 100 × 100 × 340.5 mm; side protrusions ≤ 6.5 mm; rail width ≥ 8.5 mm; bottom-up mass ≤ 6.00 kg; CoM within ±2 cm X/Y, ±7 cm Z |
| Electrical safety features | Inhibit test | ≥ 3 independent inhibits between power and RF transmission (CDS 2.3.7) and between power and antenna release (2.3.8); RBF removes all power (2.3.5); deployment-switch toggle resets to the pre-launch state (2.3.2.4); battery protection present (2.3.6) |

## 6. Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Licensing of reference designs and libraries | Medium | High | E4/E5 before any reuse; own designs by default (HD5, HD6); licence test on every asset |
| Tool installs not approved or not available offline | Medium | Medium | E6 asks first; browser models never depend on external solvers; stored fixtures for CI |
| Performance with detailed boards | Medium | High | H1 spike measures both PCB routes; lazy loading, instancing, LOD; budgets measured, not assumed |
| Scope creep (modelling every part) | High | High | One flagship (H2) first; per-part declared modelling role; fasteners and passives stop at B0–B2 unless a lab needs them |
| Overclaiming fidelity | Medium | High | V/B labels, honesty tests, conceptual labels, "planned" states for missing couplings, no B5 |
| Parameter changes alter verified R1 results | Medium | Medium | HD2/HD7 as versioned changes with regenerated fixtures and owner approval |
| Proprietary detail leaking in | Low | High | ISISPACE and AZUR files never stored in the repository; paraphrase-only rule for benchmarks |
| Concurrent work in the same repository (landing page, R1 completion) | Medium | Medium | H work starts on its own branch after approval; registry changes coordinated with route owners |

## 7. Out of scope

- Manufacturing-ready or flight-qualified hardware designs, ECSS/NASA qualification claims, and any claim of affiliation with or endorsement by NASA, SpaceX, ISISPACE, AZUR SPACE or Libre Space Foundation.
- Structural stress, modal or vibration results without a real solver (extension points only).
- Firmware execution or CPU instruction emulation.
- Electrochemical models in the browser (PyBaMM stays a local option).
- Measured data, physical demonstrators and B5 validation (R4 and later).
- Changes to AutonomousEV, the Interns2026 login service or other hosts, unless the owner asks separately.
