# H0 · Hardware fidelity audit

Workstream H (hardware fidelity), phase H0 · 4 December 2026 · Status: audit for review. Nothing in the code, the parameters or the verified models was changed by H0.

Companion documents: [H0-REFERENCE-HARDWARE-ARCHITECTURE](H0-REFERENCE-HARDWARE-ARCHITECTURE.md), [H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md), [H0-BEHAVIORAL-MODEL-STRATEGY](H0-BEHAVIORAL-MODEL-STRATEGY.md), [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md), [H0-IMPLEMENTATION-PLAN](H0-IMPLEMENTATION-PLAN.md).

## 1. Verdict

The review feedback is correct. CT-REF-3U is **recognisable as a 3U CubeSat, but not inspectable as hardware**. The spacecraft-level science (orbit, eclipse, attitude modes, body-mounted solar power, battery energy, EPS modes, one-node thermal) is verified at L1 and stays. The hardware layer underneath it is a set of procedural placeholders:

- No board corresponds to a circuit. The EPS is a black square with four cylinders and one chip; the PCB texture draws **random traces and random pads** (`pcbTexture()` in `packages/three/src/materials.ts`, a seeded LCG), which is exactly the decorative detail the brief rules out.
- No wire corresponds to an interface. The five harness routes in `CubeSat.tsx` are hand-placed curves; their animated dashes are driven by real engine power, but the routes themselves are not derived from a connectivity graph.
- Board outlines (86 × 86 mm) do not match the PC/104 outline the registry itself declares (90 × 96 mm envelope), and the stack has no spacers, no stack connectors and no fasteners.
- The structure lacks features the CubeSat Design Specification requires or recommends (deployment switch, separation springs, RBF pin, rounded hard-anodised rails, rail end standoffs).
- Interaction stops at the assembly level: one global explode slider, one flat inspector with lists, no hierarchy below the 17 component IDs.

None of this invalidates R1. It means the visual layer currently claims more engineering content than it carries, and H1–H2 must replace it with geometry that is traceable to a reference design.

## 2. Scope and method

Inspected (working tree, uncommitted, base commit `2d124ca`):

| Area | Files |
| --- | --- |
| Component registry | `packages/core/src/components.ts` (17 components, interfaces, failure modes, envelopes) |
| Model registry | `packages/core/src/registry.ts` (9 L1 model cards) |
| Reference mission | `spec/parameters/reference-3u.json` v0.3.0, `reference-3u.scenarios.json` |
| Geometry | `packages/three/src/CubeSat.tsx` (procedural model, explode, assembly, flows, selection), `materials.ts` (procedural textures), `SpacecraftStage.tsx`, `OrbitStage.tsx`, `frames.ts` |
| Experience | Lab view (`apps/web/src/App.tsx`), Keynote slides 1–10, lesson, flagship experiment |
| Documentation | R0 documents 00–11, 13, R1 decisions (doc 10) |

Evidence captured for this audit (Chromium, ANGLE Metal, 1440 × 900), in `documentation/evidence/h0/` by `scripts/capture-h0.mjs`:

| File | View |
| --- | --- |
| `01-assembled.png` | assembled, Nominal, Sun-pointing |
| `02-exploded.png` | global explode = 1 |
| `03-exploded-xray.png` | explode = 1 with x-ray |
| `04-exploded-closeup.png`, `05-exploded-macro.png` | camera zoomed into the stack |
| `06-eps-selected-inspector.png` | EPS selected, inspector |
| `07-battery-selected-inspector.png` | battery selected, inspector |

The brief refers to an attached screenshot; no image arrived with the H0 message. The audit therefore uses the screenshot the product owner shared earlier in this R1 conversation (lab view, Reduced power scenario, nadir attitude, explode ≈ 0.6, power flow on) together with the seven captures above. They show the same model.

Fidelity categories are the brief's internal project scales (not aerospace standards):

- **Visual** V0 placeholder · V1 recognisable · V2 detailed dimensional · V3 CAD/PCB-derived · V4 verified as-built.
- **Behavioural** B0 geometry only · B1 descriptive/conceptual · B2 analytical functional · B3 dynamic physics-based · B4 coupled subsystem · B5 experimentally validated asset-specific.

## 3. What is already right (retain)

| Item | Why it stays |
| --- | --- |
| Stable component IDs shared by geometry, registry, parameters, telemetry and lessons | The brief's identity requirement; H1 extends the scheme downwards, it does not rename. |
| "Scientific model → computed state → visualization" (the renderer computes no physics) | Matches §25. `SpacecraftStage`/`OrbitStage` read trajectories only; `frames.ts` is the single frame conversion. |
| Verified L1 engine, fixtures, TS↔Python agreement (rel 1e-9) | Mission-scale reduced-order baseline (§21); never replaced, only extended. |
| CDS envelope 100 × 100 × 340.5 mm, 8.5 mm rails | Cited to CDS Rev 14.1; the new structure keeps these dimensions. |
| Body frame (+Z long axis, ±X/±Y long faces), face IDs `+X…−Z` | Used by attitude, solar and thermal models; the geometry must keep it. |
| PBR material set (anodised aluminium, PCB, nickel, Kapton, copper, ferrite, glass) | Good physical base; textures change, materials stay. |
| Power-flow intensity from engine samples | The principle is right; the routes must come from the connectivity graph. |
| Honest labels already in place: "one-node L1" thermal view, "statistical" tumbling, ILLUSTRATION badges | Pattern for every new fidelity label. |
| Adaptive DPR and measured 60 fps (M1) | Performance discipline carries into the heavier model. |

## 4. Cross-cutting findings

| # | Finding | Evidence | Consequence |
| --- | --- | --- | --- |
| X1 | PCB surfaces are **decorative**: 90 random 3-segment traces and 140 random pads per board, the same "CT-REF-3U" silkscreen on every board | `materials.ts` `pcbTexture()` | Replace with geometry and textures generated from a real (representative) layout: copper, mask and silkscreen from the board files. |
| X2 | Solar cell texture uses random speckle and an arbitrary finger pitch; cells are 2 × 4 of 22 cm², not a commercial cell format | `solarCellTexture()`, `CubeSat.tsx` cell grid | Parametric cell from published dimensions (40 × 80 mm, 30.18 cm² class); grid drawn as a labelled representative pattern. |
| X3 | Board outlines are 86 × 86 mm squares; registry envelopes say 90 × 96 mm; PC/104 is 90.17 × 95.89 mm | `geo.board`, `components.ts` | Adopt the PC/104 outline with rail notches (decision HD1). |
| X4 | No stack hardware: no spacers, stack-through connectors, fasteners or threaded-rod nuts; four Ø3 mm rods sit at ±40 mm, not on a documented hole pattern | `geo.rod`, `railPos` | Model the stack from the board specification; rods through PC/104 holes. |
| X5 | Missing CDS features: deployment switch(es) (CDS 2.3.2, *shall*), separation springs (2.2.14, required when sharing a dispenser), RBF pin (2.3.5), rail end standoffs (2.2.8), rail edge radius ≥ 1 mm (2.2.7, *should*); no representation of battery protection (2.3.6), ≥ 3 independent RF inhibits (2.3.7) or ≥ 3 inhibits for deployables (2.3.8) | CDS Rev 14.1 text; model has none of these | Add to the structure and to the EPS: the inhibit scheme is in the architecture §5.7. |
| X6 | Harness routes are not interfaces: five hand-placed curves; three registry interfaces (I²C, UART, SPI) have no geometry at all | `ROUTES` in `CubeSat.tsx` | Generate harness and board-to-board connections from the interface registry; every visible conductor has an interface ID. |
| X7 | One global, linear explode; assembly order is a per-component integer; no local explode, no panel removal, no cutaways | `EXPLODE`, `STEP` | Hierarchical explode per assembly node; assembly graph with precedence; cutaway planes. |
| X8 | Inspector is one flat card (purpose, physics, models, interfaces, failure modes); no hierarchy, breadcrumbs, schematic, equations, telemetry or source tabs | `apps/web/src/App.tsx` | Component Engineering Inspector (H1). |
| X9 | Selection reaches only the 17 assembly-level IDs; the selection box is hidden behind panels when they are attached | `06-eps-selected-inspector.png` | Hierarchical picking with occlusion handling (auto-hide or ghost occluders). |
| X10 | Mass properties are a single assumption (4 kg); there is no bottom-up mass, centre of mass or inertia | `structure.mass` | Mass, CoM and inertia from registry parts; checked against CDS Table 1 (3U ≤ 6.00 kg) and Table 2 (CoM ±2 cm X/Y, ±7 cm Z). |
| X11 | Components carry no electrical quantities: no voltages, currents, rails, connector pins | `components.ts` | Electrical architecture with rails and pin maps (architecture doc §5). |
| X12 | Battery cells read as electrolytic capacitors (blue wrap, nickel caps, mounted on a bare board) | `02-exploded.png`, `05-exploded-macro.png` | Battery pack assembly: cell holders, nickel strips, insulation, sense wires, thermistors. |

## 5. Component inventory (existing 17 IDs)

For each component: (1) visual fidelity, (2) geometric representation, (3) physical model, (4) mathematical model, (5) interactive behaviour, (6) data interfaces, (7) missing engineering detail, (8) required improvement, (9) proposed modelling approach, (10) hardware references. Reference keys are listed in §8.

### 5.1 `structure` — Primary structure and rails

1. **V1.** Recognisable rails and frame; no fasteners or machining features.
2. Four 8.5 mm square bars over the full 340.5 mm length; four thin frame rings at z = ±167.25 and ±56.7 mm; four Ø3 mm rods; one −Z end plate. No +Z plate (the antenna board stands in for it).
3. None (B0). Structural role is described only.
4. None.
5. Selectable as one part; does not explode.
6. Mechanical interfaces declared to `solar-px` and `eps` only.
7. Rail edge radii, end standoffs (6.5 × 6.5 mm contact), hard anodise (CDS 2.2.13), side frames/shear panels, board mounting holes, fasteners and their counts, separation spring plungers, deployment switch pockets, RBF and access-port features, material and mass per part.
8. **Replace** with a parametric structure built from the CDS envelope and a documented frame concept (two side frames + rails, or four rails with ribs); fasteners as instanced ISO metric parts; mass and CoM per part.
9. Mass properties (B2: summation of rigid parts); extension points for modal and thermal-expansion analysis only through a real solver (no fabricated stress).
10. [CDS14.1] §2.2, §2.3; [SOA-STRUCT]; open structures for study: UPSat structure (hybrid aluminium/carbon fibre, [UPSAT]).

### 5.2 `solar-px`, `solar-mx`, `solar-py`, `solar-my` — Solar panels

1. **V1.** Cells with cropped corners and busbars are recognisable; layout is not a commercial format.
2. FR-4-coloured substrate 83 × 326 × 1.6 mm with eight 39 × 56.5 mm planes (2 × 4), random-speckle texture; one glass square per face labelled as a Sun sensor.
3. Photovoltaic conversion at fixed efficiency, projected area ∝ max(0, cos θ), cylindrical eclipse (B2, coupled into the mission engine).
4. P = S · A_cell · η_cell · max(0, n̂·ŝ) · (1 − shadow); η_conv on the bus side. Verified against independent fixtures (rel 1e-5).
5. Selectable per panel; per-face cos θ and power shown (lesson, flagship, normals overlay); explode moves the panel 0.1 m outward.
6. Power to EPS (array string → MPPT input); mechanical to structure.
7. Cell count and format, coverglass, interconnects, bypass diodes, string wiring, panel connector, panel temperature sensor, panel substrate build-up, mounting points, hinge/fixed mounting.
8. **Replace** with a parametric panel using the published 40 × 80 mm (30.18 cm²) triple-junction cell format: six cells per long face in one series string (keeps the L1 area within 0.6 %, decision HD2), per-cell bypass diode, coverglass layer, interconnects, connector, RTD/thermistor, Sun-sensor photodiode.
9. Cell: single-diode I–V model fitted to datasheet points (Voc, Isc, Vmp, Imp) with temperature coefficients (B3 at component level); string: series connection with bypass diodes (B3); mission: reduced-order P(θ, T) (B4 when coupled). Cosine-only model remains L1.
10. [AZUR-3G30-4x8] (dimensions, electrical points, temperature coefficients, assembly build-up); [SOA-POWER]; [VILLALVA2009].

### 5.3 `eps` — Electrical Power System board

1. **V0.** Not identifiable as a power converter: black square, four ferrite cylinders, one chip, one connector block.
2. 86 × 86 mm board at z = −5 mm; decorative texture.
3. Lumped conversion efficiency and bus energy balance; mode logic (nominal, payload, downlink, safe) with hysteresis and dwell (B2).
4. P_bus = η_conv · P_pv; served/unmet/curtailed accounting; safe entry/recovery thresholds; energy ledger closes to ~1e-12 Wh.
5. Selectable; inspector text only.
6. Power to battery and OBC; I²C housekeeping to OBC (declared, not drawn).
7. Everything at circuit level: solar input connectors, MPPT converters (switches, inductors, capacitors), current/voltage sensing, battery charge path, protection (back-to-back FETs, fuses), distribution switches, regulators, MCU, stack connector, test points.
8. **Replace** with a representative EPS designed for CT-REF-3U (architecture doc §5): per-face synchronous buck MPPT channels, battery protection, 5 V and 3.3 V buck rails, current-limited load switches, housekeeping ADC, EPS MCU. Board geometry generated from its own layout (V3 target).
9. Component lab: switching buck model (B3) cross-checked with ngspice; subsystem: averaged converter with loss model and P&O MPPT (B3/B4); mission: efficiency map η(P_in, V_bat) feeding the engine (L2, B4). L1 lumped efficiency stays as the verified baseline.
10. [ISIS-ICEPS2] (architecture benchmark only: PCU/PBU/PDU split, per-panel P&O MPPT, ideal-diode outputs, back-to-back protection, load switches); [UPSAT] EPS (software MPPT); [PYCUBED] power sheet; [SOA-POWER]; [ERICKSON2020].

### 5.4 `battery` — Battery pack (2S Li-ion)

1. **V1** for cell size (18 × 65 mm is correct); reads as capacitors.
2. Two cylinders with nickel caps lying on a green board; Kapton half-shell heaters over them.
3. Energy reservoir with charge/discharge efficiency, SOC window, SOH capacity scaling, power limits (B2, coupled).
4. dE/dt = η_c P_in − P_out/η_d within [socMin, socMax] · E_nom · SOH; curtailed and unmet tracked; threshold events located.
5. Selectable; SOC and energy shown on the HUD and charts.
6. Power to EPS; data to BMS; thermal to heater.
7. Cell holders/brackets, nickel strip interconnects, insulation, fuse, sense wires, thermistors per cell, pack connector, terminal voltage, internal resistance, OCV–SOC, cell imbalance, temperature dependence.
8. **Replace** with a pack assembly (2S1P, carrier board, holders, strips, insulation, sense harness, thermistors, connector).
9. Cell: Thevenin ECM (OCV(SOC, T), R0, R1C1) with Coulomb counting (B3); pack: series cells with variation and passive balancing (B3/B4); degradation as an explicit SOH model (B2); optional PyBaMM physics models local-only. The L1 energy model stays and must agree with the ECM on energy within a stated tolerance.
10. [SOA-POWER] (18650 COTS cells; Li-ion energy densities); [PYBAMM] Thevenin model; [PLETT2015]; [ISIS-ICEPS2] (pack-level protection functions, benchmark only).

### 5.5 `bms` — Battery management electronics

1. **V0.** One chip on the battery board.
2. 14 × 14 × 1.8 mm box.
3. Only as the SOC-window clamp inside the battery model (B1/B2).
4. None of its own.
5. Selectable.
6. Data to battery (sense lines) and OBC (I²C), declared only.
7. Cell voltage sensing, balancing resistors and switches, protection comparator thresholds, charge/discharge FETs, current shunt, thermistor inputs, state machine.
8. **Replace** with BMS circuitry on the battery carrier board (or on the EPS, decision in H2).
9. BMS state machine (B2: idle, charge, discharge, balance, OV/UV/OC/OT fault, latched) driven by the ECM terminal quantities; protection thresholds as parameters with provenance.
10. [ISIS-ICEPS2] (protection features, benchmark only); [PLETT2015].

### 5.6 `obc` — Onboard Computer

1. **V0.** Green board with one 14 mm package, three small packages and a connector block.
2. 86 × 86 mm board at z = −45 mm.
3. Mission mode logic (safe entry/exit, recovery dwell) is the only flight-software behaviour (B2), and it lives in the EPS/mode model.
4. Hysteresis thresholds on SOC; dwell timer.
5. Selectable.
6. UART to radio, SPI/I²C to ADCS, SPI to payload (declared only).
7. MCU, external memory (RAM/flash/FRAM), oscillator, regulators, watchdog/supervisor, transceivers, debug header, stack connector, SD card, RTC.
8. **Replace** with a representative OBC; option to base it on the open PyCubed mainboard (CC BY-SA 4.0 hardware, KiCad, [PYCUBED]) with attribution, or design our own (decision HD6).
9. Discrete-event model of tasks, scheduling, CPU load, memory, watchdog and resets (B2/B3); explicitly not instruction emulation.
10. [PYCUBED]; [UPSAT] OBC (STM32F4, FreeRTOS); [SOA-AVIONICS].

### 5.7 `radio-uhf` — UHF transceiver

1. **V0.** Blue board with one shield can.
2. 86 × 86 mm board at z = +95 mm.
3. Power states only: receive (0.3 W) and transmit (4 W) during scheduled passes; RF fraction feeds the thermal model (B2).
4. Load schedule from passes per day and pass duration.
5. Selectable.
6. RF to antenna (coax), UART to OBC.
7. Transceiver IC, PA, filters (SAW/LC), TCXO, T/R switch, RF connector, coax, shielding sections.
8. **Replace** with representative transceiver board layout (sections with shields).
9. Link budget (free-space path loss, antenna gains from a documented analytical pattern, system noise), ground-station visibility from orbit geometry, data volume per pass (B2/B3).
10. [UPSAT] COMMS (TI CC1120, CERN-OHL); [SOA-COMMS]; [BALANIS2016] for dipole/turnstile patterns.

### 5.8 `antenna-uhf` — UHF tape antenna

1. **V1.** Four deployed tape elements on an end-cap board with burn-wire blocks.
2. Elements ≈ 0.17 m (quarter wave at 437 MHz), deployed only.
3. None (B0).
4. None.
5. Selectable; explodes with the stack.
6. RF to radio.
7. Stowed configuration, hold-down/release (burn wire, resistor, thread), deployment hinge or spring tape, phasing network for a turnstile, feed points, deployment switch feedback.
8. **Improve**: stowed ↔ deployed states and a release mechanism representation labelled as representative.
9. Deployment as a discrete event with energy draw of the burn resistor (B2); radiation pattern from an analytical model with cited source (B2).
10. [CDS14.1] 2.2.4 (deployables constrained by the CubeSat); [BALANIS2016].

### 5.9 `adcs-reaction-wheels` — Reaction wheels

1. **V0/V1.** Three plain cylinders with a torus rim on a black board.
2. Ø27 × 11 mm cylinders; no housing, motor, bearings, electronics.
3. None (B0). Pointing is kinematic (attitude modes set orientation directly); wheel power is a lumped load.
4. None.
5. Selectable as one part.
6. Data to OBC, 5 V from EPS (declared).
7. Housing, flywheel, rotor/stator, bearings, shaft, motor driver, Hall/encoder speed sensing, connector.
8. **Replace** with a reaction-wheel assembly (housing, cutaway, motor) on a mounting bracket.
9. BLDC motor model (τ = k_t i, back-EMF, friction) and wheel momentum (B3); coupled rigid-body dynamics with the spacecraft (B4) as an L2 attitude option; kinematic modes stay L1 and stay labelled as kinematic.
10. [SOA-GNC]; [MARKLEY2014].

### 5.10 `adcs-magnetorquers` — Magnetorquers

1. **V1.** Two copper rods with ferrite cores and one air-core coil.
2. Rods 62 mm, coil Ø68 mm.
3. None (B0).
4. None.
5. Selectable.
6. PWM drive from OBC (declared).
7. Winding count, core material, driver (H-bridge), current sense, mounting.
8. **Improve** dimensions and add driver electronics on the ADCS board.
9. Dipole m = N I A (air coil) or with core gain (rod); torque τ = m × B in a documented geomagnetic field model (B2/B3).
10. [SOA-GNC]; [MARKLEY2014].

### 5.11 `adcs-sun-sensors` — Sun sensors

1. **V0.** An 11 mm glass square on each long face.
2. Box 11 × 11 × 1.8 mm.
3. None (B0); the Sun vector is truth.
4. None.
5. Selectable.
6. ADC to OBC (declared).
7. Photodiode(s), aperture, cosine response, connector, mounting on panel.
8. **Improve**: photodiode package on each panel, wired through the panel connector.
9. Coarse Sun sensor: I = I_max · max(0, cos θ) + noise/albedo terms (B2), output to an attitude-determination model; synthetic data labelled SYNTHETIC.
10. [SOA-GNC].

### 5.12 `payload-hm` — Health-monitoring payload

1. **V0.** Blue board with two packages, a connector and a cylindrical sensor head with a window on −Z.
2. Board at z = −135 mm; head Ø20 × 18 mm.
3. Power load with duty schedule (B2).
4. P = 1.5 W during the payload window.
5. Selectable.
6. SPI to OBC; switched rail from EPS.
7. The payload is fictional and purpose-designed for CT-REF-3U; its content must be defined (high-rate current/voltage/temperature sampling of the bus).
8. **Improve** as a representative measurement board (ADC front-end, shunts, MCU, memory) whose channels match real interfaces of the EPS.
9. Measurement model: sampled engine/subsystem quantities with stated ADC resolution and noise (SYNTHETIC label), data volume.
10. Internal design (no external product).

### 5.13 `thermal-heater-battery` — Battery heater

1. **V1.** Kapton half-shells over each cell.
2. Half-cylinders 50 mm long.
3. Thermostat with hysteresis coupled to the one-node model; disabled by default (correction 13.9) (B2).
4. Joule heating P_h when T < T_on until T > T_off.
5. Selectable; heater state appears in telemetry when enabled.
6. Thermal to battery; switched rail from EPS.
7. Flat polyimide film geometry on the pack, leads, thermostat sensor location, switch on the EPS.
8. **Improve** geometry; couple to a battery node in a multi-node model before re-enabling in the reference mission.
9. Multi-node thermal (L2, B3) with the heater on the battery node.
10. [ISIS-ICEPS2] (integrated battery heater, benchmark only); [GILMORE2002].

### 5.14 `thermal-sensors` — Temperature sensors

1. **V0.** Two white dots on the battery board.
2. 4 × 4 mm boxes.
3. Telemetry channel reads the single node temperature (B1).
4. None of their own.
5. Selectable.
6. ADC/1-Wire to OBC (declared).
7. Sensor type (thermistor/RTD/digital), locations on panels, battery, boards; wiring.
8. **Improve**: sensors placed where the multi-node model has nodes; each reads its node (never a fabricated field).
9. Sensor model: T_meas = T_node + bias + noise, with resolution (SYNTHETIC).
10. [GILMORE2002].

### 5.15 `harness` — Wiring harness

1. **V1.** Tubes along plausible paths with animated flow dashes.
2. Five Catmull-Rom tubes (4 array, charge, load, coax).
3. Losses lumped into conversion efficiency (B1).
4. None of its own.
5. Selectable; dash speed and opacity follow engine power.
6. Panel strings to EPS.
7. Connectivity graph, connectors at both ends, conductor gauge, current per conductor, routing clearances.
8. **Replace** with harness generated from the interface registry (each route = interface ID, endpoints = connector pins).
9. Conductor resistance I²R loss (B2) where currents are modelled.
10. Internal design.

## 6. Summary ratings and decisions

| ID | Visual now → target | Behaviour now → target (H2–H4) | Decision |
| --- | --- | --- | --- |
| structure | V1 → V2 | B0 → B2 (mass properties) | Replace |
| solar-px/mx/py/my | V1 → V2 (cells) / V3 (panel PCB) | B2 → B3 component, B4 coupled | Replace |
| eps | V0 → V3 | B2 → B3/B4 | Replace (H2 flagship) |
| battery | V1 → V2 | B2 → B3/B4 | Replace (H2) |
| bms | V0 → V3 | B1 → B2 | Replace (H2) |
| obc | V0 → V3 | B2 → B2/B3 | Replace (H3) |
| radio-uhf | V0 → V2/V3 | B2 → B2/B3 | Replace (H4) |
| antenna-uhf | V1 → V2 | B0 → B2 | Improve (H4) |
| adcs-reaction-wheels | V0/V1 → V2 | B0 → B3/B4 | Replace (H3) |
| adcs-magnetorquers | V1 → V2 | B0 → B2/B3 | Improve (H3) |
| adcs-sun-sensors | V0 → V2 | B0 → B2 | Improve (H3) |
| payload-hm | V0 → V2/V3 | B2 → B2 | Improve (H4) |
| thermal-heater-battery | V1 → V2 | B2 → B3 (multi-node) | Improve (H4) |
| thermal-sensors | V0 → V2 | B1 → B2 | Improve (H4) |
| harness | V1 → V2 | B1 → B2 | Replace (H1 geometry, H2 electrical) |

No component is or will be labelled B5: there is no measured, asset-specific data.

## 7. Licensing status of current assets

| Asset | Origin | Status |
| --- | --- | --- |
| All spacecraft geometry and textures | Procedural code in this repository | MIT, ours; no third-party CAD or PCB data |
| Earth day/night/cloud maps | NASA Blue Marble / Black Marble, copied from AutonomousEV | Public domain per NASA; provenance entry in `THIRD_PARTY_NOTICES.md` still to be confirmed (R1 open item) |
| Fonts | System/Google fonts in the host apps | Unchanged by H0 |

H1–H4 add third-party references; the licence rules for them are in [H0-3D-ASSET-PIPELINE §6](H0-3D-ASSET-PIPELINE.md).

## 8. References used in H0

Status: **read** = the primary document was read during H0; **secondary** = only a secondary source or summary was available; **to verify** = cited from knowledge, not re-read in H0.

*Updated 5 December 2026* with the results of entry tasks E2–E5, E7 and E8 ([H0-IMPLEMENTATION-PLAN §2.1](H0-IMPLEMENTATION-PLAN.md)). Items that could not be confirmed from a primary source keep their **to verify** marker.

| Key | Reference | Status and notes |
| --- | --- | --- |
| CDS14.1 | Cal Poly, *CubeSat Design Specification Rev. 14.1*, CP-CDS-R14.1 (document classification: public domain; file dated 2022-02-09) | **Read**: §2.1.7 TML ≤ 1.0 %, CVCM ≤ 0.1 %; §2.2.3 protrusion ≤ 6.5 mm; §2.2.5 rail ≥ 8.5 mm to first protrusion; §2.2.6 roughness < 1.6 µm (should); §2.2.7 rail edge radius ≥ 1 mm (should); §2.2.8 6.5 × 6.5 mm rail-end contact; §2.2.9 ≥ 75 % rail contact; Table 1: 3U 6.00 kg; Table 2: 3U CoM ±2 cm X/Y, ±7 cm Z; §2.2.12 aluminium alloys (7075, 6061, 6082, 5005, 5052); §2.2.13 hard anodise; §2.2.14 separation springs (guideline < 6.7 N, stroke > 2.5 mm); §2.3.1 power system off from delivery until deployment (powered battery protection may be permitted); §2.3.2 ≥ 1 deployment switch, actuated while in the dispenser, disconnecting the power system from the powered functions, and a toggle resets to a pre-launch state (2.3.2.4); §2.3.5 RBF pin cuts all power, ≤ 6.5 mm protrusion; §2.3.6 battery charge/discharge protection; §2.3.7 ≥ 3 independent RF inhibits (a timer is not an inhibit); §2.3.8 ≥ 3 independent inhibits against release of deployables; (read again 6 Dec 2026 for H2: §2.3.1.1 power systems include all battery assemblies and solar cells; §2.4.4 deployables wait ≥ 30 min after the deployment switches are activated; §2.4.5 no signal generated or transmitted earlier than 45 min after on-orbit deployment); change log: 3U length 340.5 ± 0.3 mm. |
| SOA-POWER, -STRUCT, -THERMAL, -AVIONICS, -GNC, -COMMS | NASA Ames, *State-of-the-Art of Small Spacecraft Technology*, 2026 edition (May 2026), chapters 3, 6, 7, 8, 5, 9 (nasa.gov/smallsat-institute/sst-soa) | Landing page and Power chapter **read** (part verbatim): CubeSats "typically use fixed body-mounted solar cells, small batteries, and a single low-voltage bus"; "COTS 18650 (18 x 65 mm) cylindrical cells are cost-effective"; multi-junction cells "a nominal efficiency of 30% and a high of 34%". Power chapter (HTML version, dated 7 May 2026) **read in full** on 5 Dec: §3.6 "Traditional small spacecraft EPS operate with a main battery bus voltage of 8.2 V" with regulated outputs at 5.0 V and 3.3 V; §3.4.1 commercial Li-ion cells "typically provide 150-270 Wh/kg and an average voltage of 3.6 V"; Table 3-4 lists Panasonic NCR18650B (3350 mAh) at 243 Wh/kg and LG INR18650-MJ1 (3500 mAh) at 260 Wh/kg; MPPT appears only as a feature that some COTS PMAD devices lack; direct energy transfer is not discussed; the page notes that its performance data have not been independently verified by NASA subject-matter experts. The PDF version could not be text-extracted. Chapters 5–9: **to verify**. No citation format or reuse statement is given. |
| AZUR-3G30-4x8 | AZUR SPACE, *TJ 3G30-Advanced (4x8)* data sheet, DB 00010891-01, issued 11-Apr-2025 | **Read**: 40.00 × 80.00 mm, 30.18 cm², 150 µm, ≤ 86 mg/cm² (2.6 g) bare; assembly 31.13 cm² glassed, 290 µm, ≤ 118 mg/cm² (3.6 g), 100 µm AR coverglass, Si bypass diode, Ag-coated Kovar interconnects; BOL (AM0 1367 W/m², 28 °C) Voc 2700 mV, Isc 520 mA, Vmp 2411 mV, Imp 504 mA, η 29.5 %; temperature coefficients BOL ΔVoc/ΔT −6.2 mV/°C, ΔIsc/ΔT +0.36 mA/°C, ΔVmp/ΔT −6.7 mV/°C, ΔImp/ΔT +0.24 mA/°C; EOL tables at 5E13–1E16 e/cm². © AZUR SPACE: facts cited with attribution; the PDF and its CAD files are **not** redistributed. |
| ISIS-ICEPS2 | ISISPACE, *ICEPS2 Datasheet*, ISIS-ICEPS2-DSH-0001 v1.2, 2024-07-26; product page isispace.nl/product/compact-electrical-power-system | **Read**. Marked PUBLIC but "All rights reserved … disclosure … not permitted except with express written permission". Used **only** as a commercial architecture benchmark in paraphrase (PCU/PBU/PDU partition; per-channel boost MPPT with perturb-and-observe; ideal-diode outputs; back-to-back protection MOSFETs; load-switched 3.3 V/5 V/unregulated domains; integrated battery heater; 2S1P and 4S1P 18650 packs). No values, figures or STEP files are reused in CT-REF-3U. The product page (22.5 Wh Type A) and the datasheet (28.8 Wh 2S1P) differ. |
| PYCUBED | PyCubed hardware, github.com/pycubed/hardware | **Read** (README, file listing): hardware CC BY-SA 4.0, software MIT; KiCad (ported from Eagle); mainboard v01–v05 and battery board v01/v01b with schematics, `.kicad_pcb`, BOM, STEP, Gerbers; 4-layer, PC/104 layout. Mainboard v05 BOM (`mainboard-v05/bom/mainboardv05.csv`) **read** on 5 Dec: U2 Microchip ATSAMD51J19A-AU (MCU); U23 HopeRF RFM98PW 433 MHz 1 W radio module; U3 Bosch BMX160 (9-axis IMU); U6 Analog Devices LTC4121EUD (solar-input MPPT battery charger); U17 TI BQ25883RGER (battery charger); U5 TI TPS54226PWPR (3.3 V buck); U21 TI TPS7A4501 (LDO, U7 KF50BD as alternative); U4 ADM1176 (power monitor); U1 MAX706 (watchdog); J1 microSD socket; Y1 32.768 kHz crystal; U16 TE PE014006 relay. The U8 memory row is inconsistent in the file (W25Q80DV vs MR25H40). Board dimensions are not in the BOM. These are PyCubed's parts; none is adopted into CT-REF-3U unless HD6 chooses a PyCubed-derived OBC. |
| UPSAT | Libre Space Foundation, UPSat (libre.space/projects/upsat; gitlab.com/librespacefoundation/upsat) | **Read**: 2U (QB50 GR-02), STM32F4 OBC with FreeRTOS, TI CC1120 UHF, EPS with software MPPT, hybrid aluminium/carbon-fibre structure; decayed 2018-11-12. Licences: the project page says CERN-OHL v2 / GPL-3.0, but each repository states its own; on 5 Dec the repository pages gave `upsat-eps-hardware`, `upsat-adcs-hardware` and `upsat-comms-hardware`: CERN Open Hardware Licence v1.2; `upsat-eps-software`, `upsat-obc-software`, `upsat-comms-software`: GNU GPLv3. The repository licence governs reuse of that repository. `upsat-obc-hardware`, `upsat-adcs-software` and `upsat-structural`: **to verify**. EDA formats: **to verify** (file trees did not render). |
| PC104 | PC/104 Embedded Consortium, *PC/104 Specification Version 2.6*, 13 October 2008 (pc104.org) | **Read** (Figure 3, 16-bit module, p. A-3; Appendix D): outline 3.550 × 3.775 in (90.17 × 95.89 mm); board 0.062 in (1.57 mm); four Ø0.12 in (3.18 mm) holes on Ø0.250 in (6.35 mm) pads at (5.08, 5.08), (5.08, 85.09), (90.81, 8.89) and (90.81, 82.55) mm, measured from the bus-connector corner along the 95.89 mm and 90.17 mm edges; component height ≤ 0.435 in (11.05 mm) top and ≤ 0.100 in (2.54 mm) bottom; standoffs 0.600 ± 0.005 in (15.24 ± 0.127 mm), stainless steel preferred; bus connectors J1 (64 pins) and J2 (40 pins) at 0.100 in pitch. © PC/104 Embedded Consortium: dimensions cited, document not redistributed. |
| LIBRECUBE-BOARD | LibreCube, *Board Specification* (librecube.codeberg.page/docs/standards/board_specification/; changelog to v1.1, undated) | **Read**: stack headers H1 and H2 with pin tables 1–52 each; "Spacing between boards is 16 mm"; components ≤ 8.5 mm above the top side and ≤ 4.5 mm below the bottom side; bus pins include CAN A, UART TM/TC buses, a permanent 5 V output, four switched 5 V lines with enables, a charge input (2.5–5.5 V), a direct battery output (2.5–4.2 V, i.e. one cell), RBF and deployment-switch lines (H2 49–52). Outline and hole drawings are images (not read); the page cites PC/104 v2.6. Documentation licence CC BY 4.0 (site footer). |
| CSK | Pumpkin, CubeSat Kit modules page (cubesatkit.com/content/electronics/modules.html; © 2000–2013) | **Read**: modules share PC/104 mounting points and outline, "nominally 90x96mm"; "Normal inter-module height is 15mm". Stack-through connector pin count: not stated. Possibly dated. |
| KICAD-CLI | KiCad 9.0 CLI reference (docs.kicad.org/9.0/en/cli) | **Secondary** (search results show `pcb export glb` and `pcb export step` in the 9.0 manual; KiBot states KiCad ≥ 9 for its 3D export). Confirm flags on the installed version. |
| EECIRCUIT | EEcircuit and EEcircuit-engine (github.com/eelab-dev) | **Read**: MIT; browser circuit simulator "based on ngspice" using WebAssembly. EEcircuit-engine's `build-ngspice.sh` copies `spice.wasm` and `spice.js` from a Docker ngspice build into the source tree, and the npm package ships `dist` only. Whether the WebAssembly binary and ngspice's COPYING are inside `dist`: **to verify** before any bundling (HD8 condition). |
| NGSPICE | ngspice COPYING (GitHub mirror github.com/imr/ngspice, 2026 header) and FAQ §1.5 | **Read**: "Modified BSD" licence for the source, test and example files, with per-file exceptions: `src/tclspice.c` LGPLv2; `src/maths/sparse` MIT-style; `src/maths/KLU` LGPLv2; `src/osdi` MPL-2.0; `spicelib/devices/ndev` and `src/xspice` public domain except `src/xspice/icm/table` (GPLv2 or later); `src/frontend/numparam` LGPLv2 or later; manual CC BY-SA 4.0. The tail of the file was only summarised: confirm against the release tarball before redistribution. CT-REF-3U uses ngspice locally and stores its outputs; it does not redistribute it. |
| PYBAMM | PyBaMM (github.com/pybamm-team/PyBaMM) | **Read**: BSD-3-Clause; Thevenin ECM in `pybamm.equivalent_circuit` (OCV, R0, n RC pairs, lumped thermal). The `Chen2020` parameter set (`packages/pybamm/src/pybamm/input/parameters/lithium_ion/Chen2020.py`) defines the LG M50 electrode open-circuit potentials as fitted functions (`graphite_LGM50_ocp_Chen2020`, `nmc_LGM50_ocp_Chen2020`) with a citation to [CHEN2020]. |
| CHEN2020 | Chen, C.-H., Brosa Planella, F., O'Regan, K., Gastol, D., Widanage, W. D., Kendrick, E., "Development of Experimental Techniques for Parameterization of Multi-scale Lithium-ion Battery Models", *J. Electrochem. Soc.* 167, 080534, 2020, doi:10.1149/1945-7111/ab9050 | **Read** (abstract and licence): LG M50 21700 cell, NMC811 positive and graphite–SiOx negative electrodes; thermodynamic OCV from GITT in half-cell and three-electrode configurations. Article licence: CC BY-NC-ND 4.0. Fitted equations and parameter table: **to verify** in the full text. Candidate OCV source for decision HD11. |
| KICAD-LIB | KiCad library licence (kicad.org/libraries/license) | **Read**: libraries are CC BY-SA 4.0 with an exception: the copyright holder waives article 3 for designs, and files generated from them, that use library data; redistributed library collections must stay CC BY-SA 4.0. |
| TOOLS | CadQuery (github.com/CadQuery/cadquery), FreeCAD (github.com/FreeCAD/FreeCAD), glTF-Transform (github.com/donmccurdy/glTF-Transform), meshoptimizer (github.com/zeux/meshoptimizer) | **Read** (LICENSE files): CadQuery Apache-2.0; FreeCAD LGPL-2.1; glTF-Transform MIT; meshoptimizer MIT. |
| ERICKSON2020 | Erickson, R. W., Maksimović, D., *Fundamentals of Power Electronics*, 3rd ed., Springer International Publishing, Cham, 2020, ISBN 978-3-030-43879-1, doi:10.1007/978-3-030-43881-4 | **Confirmed** (Crossref record): title, authors, publisher, year, ISBNs, DOI. The edition number is not in the record. |
| PLETT2015 | Plett, G. L., *Battery Management Systems*, Vols. I–II, Artech House, 2015–2016 | **To verify**: no Crossref record found for the ISBNs tried; publisher page not yet read. |
| MARKLEY2014 | Markley, F. L., Crassidis, J. L., *Fundamentals of Spacecraft Attitude Determination and Control*, Springer New York, 2014, ISBN 978-1-4939-0801-1, doi:10.1007/978-1-4939-0802-8 | **Confirmed** (Crossref record). |
| GILMORE2002 | Gilmore, D., *Spacecraft Thermal Control Handbook, Volume I: Fundamental Technologies*, American Institute of Aeronautics and Astronautics, 2002, ISBN 978-1-884989-11-7, doi:10.2514/4.989117 | **Confirmed** (Crossref record, which lists Gilmore as author and AIAA as publisher; the earlier "(ed.)", "2nd ed." and "Aerospace Press" are not in the record and were removed). |
| BALANIS2016 | Balanis, C. A., *Antenna Theory: Analysis and Design*, 4th ed., Wiley, 2016, ISBN 978-1-118-64206-1 | **Confirmed** (Wiley product page: 4th edition, hardcover February 2016). |
| VILLALVA2009 | Villalva, M. G., Gazoli, J. R., Ruppert Filho, E., "Comprehensive Approach to Modeling and Simulation of Photovoltaic Arrays", *IEEE Trans. Power Electronics* 24(5), 1198–1208, May 2009, doi:10.1109/TPEL.2009.2013862 | **Confirmed** (Crossref record; it lists the third author as "E.R. Filho"). |

Every "to verify" item is listed again in the implementation plan as an H1 entry task; nothing marked "to verify" may appear in the product as a cited fact until it has been read.
