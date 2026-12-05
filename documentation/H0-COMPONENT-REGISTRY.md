# H0 · Component registry (proposal)

Companion documents: [H0-HARDWARE-FIDELITY-AUDIT](H0-HARDWARE-FIDELITY-AUDIT.md) (reference keys in brackets are defined in its §8), [H0-REFERENCE-HARDWARE-ARCHITECTURE](H0-REFERENCE-HARDWARE-ARCHITECTURE.md), [H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md), [H0-BEHAVIORAL-MODEL-STRATEGY](H0-BEHAVIORAL-MODEL-STRATEGY.md), [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md), [H0-IMPLEMENTATION-PLAN](H0-IMPLEMENTATION-PLAN.md).

4 December 2026 · Status: proposal for review. Defines the identifiers, the record schema and the complete component hierarchy of CT-REF-3U hardware revision HW-A. H1 implements it as a versioned, schema-validated file (`spec/hardware/ct-ref-3u.hardware.json`) and a TypeScript/Python loader; until then `packages/core/src/components.ts` stays the source of truth.

## 1. Two trees, one set of IDs

The brief's examples (spacecraft → subsystem → assembly → component → construction → phenomenon) mix a **physical containment tree** with a **functional subsystem tree**. They differ: the BMS is physically on the battery carrier board but functionally part of the power subsystem; a Sun-sensor photodiode sits on a solar panel but belongs to ADCS. The registry therefore stores both:

- `parent` — physical containment. Drives assembly order, local explode, mass roll-up, picking and breadcrumbs.
- `subsystem` — functional allocation. Drives the system view, power budget, telemetry grouping and lessons.

Semantic zoom follows `parent`; the inspector shows both paths.

## 2. Levels

| Level | Meaning | Example | Typical V/B ceiling |
| --- | --- | --- | --- |
| L0 | Spacecraft | `ct-ref-3u` | V2 / B4 |
| L1 | Functional subsystem (grouping, no geometry of its own) | `sys:power` | — |
| L2 | Hardware assembly | `eps`, `battery`, `solar-px` | V3 / B4 |
| L3 | Individual electronic or mechanical component | `eps:L101`, `structure/rail-1` | V3 / B3 |
| L4 | Internal construction (published, generic or conceptual) | `eps:L101#winding` | V2 / B1–B3 |
| L5 | Underlying physical phenomenon (a model, not geometry) | `phen:faraday-induction` | B2–B3 |

Not every branch goes to L5: fasteners stop at L3 with `role: "structural, no independent dynamic model"`.

## 3. Identifier rules

| Kind | Pattern | Examples | Rule |
| --- | --- | --- | --- |
| Spacecraft | `ct-ref-3u` | | One per hardware revision file |
| Subsystem | `sys:<name>` | `sys:power`, `sys:adcs`, `sys:structure`, `sys:avionics`, `sys:comms`, `sys:thermal`, `sys:payload`, `sys:interconnect` | Fixed list |
| Assembly | existing R1 IDs, kebab-case | `eps`, `battery`, `solar-px`, `adcs-reaction-wheels` | **All 17 R1 IDs are kept unchanged**; new assemblies use the same style |
| Mechanical part | `<assembly>/<part>[-n]` | `structure/rail-1`, `structure/side-frame-py`, `solar-px/cell-3` | `n` counts from 1 in a documented order (rails: +X+Y, −X+Y, −X−Y, +X−Y) |
| Electronic part | `<board>:<refdes>` | `eps:L101`, `eps:Q102`, `battery:U1` | Reference designator from the CT-REF-3U schematic; frozen at release; renumbering requires an alias entry |
| Internal construction | `<id>#<feature>` | `eps:L101#core`, `battery:B1#jelly-roll` | `conceptual: true` unless taken from a published construction |
| Phenomenon / model | `phen:<name>` / existing model IDs | `phen:faraday-induction`, `solar.body-mounted.l1` | Links to a model card |
| Connector / pin | `<component>.<connector>.<pin>` | `eps.J101.1` | Pins named as on the schematic symbol |
| Interface | `IF-<KIND>-<nnn>` | `IF-PWR-001`, `IF-DATA-004` | KIND ∈ PWR, GND, SIG, DATA, RF, MECH, THM |
| Net | `net:<NAME>` | `net:VBAT`, `net:3V3`, `net:SA_PX_P` | From the schematic netlist |

IDs are lower-case except reference designators and net names, which keep EDA conventions.

## 4. Record schema (fields required by the brief §6)

```text
ComponentRecord {
  id, name, level (0–5), parent, subsystem
  role                    functional role, one sentence
  referenceSources[]      reference keys (H0-HARDWARE-FIDELITY-AUDIT §8) and how each was used
  hardwareRevision        "HW-A" …
  geometry {
    dimensionsMm [x, y, z] | parametric definition ref
    source                "parametric" | "pcb-generated" | "cad-derived" | "conceptual"
    asset                 GLB node path or generator ID
  }
  mass { valueG, basis: "computed" | "published" | "estimate", ref? }
  mounting { slot | parentTransform (position mm, quaternion), fasteners[] }
  orientation             body-frame axes of the part
  connectors[]            { id, type, pinCount, pins[] { id, net, function } }
  interfaces {
    mechanical[]          IF-MECH ids
    power[]               IF-PWR ids with rail, nominal/max current
    data[]                IF-DATA ids with protocol
    thermal[]             IF-THM ids with conductance basis
  }
  operatingRanges { temperatureC [min,max], voltageV?, currentA?, other? } each with provenance
  modelParameters[]       keys into spec/parameters/* or component parameter files
  models[]                model-card IDs (L1, L2, component labs)
  telemetry[]             channel IDs (engine or synthetic, labelled)
  provenance              per value: assumption | cited | derived | measured, ref
  license                 licence of the design source for this part's geometry/data
  fidelity { visual: V0–V4, behavioral: B0–B5, targetVisual, targetBehavioral, phase: H1–H4 }
  failureModes[], limitations[], verification[] (test IDs)
  conceptual              true when the representation is illustrative
}
```

The JSON Schema in H1 makes every field typed and range-checked; a test fails if any visible mesh, wire or label has no registry record, or if any record references a missing interface, parameter, model or test.

## 5. Interface registry (schema)

```text
InterfaceRecord {
  id (IF-KIND-nnn), kind, name
  from { component, connector, pin } , to { component, connector, pin }
  net                     for electrical kinds
  protocol                I²C, SPI, UART, PWM, analog, RF 50 Ω, …
  nominal { voltageV?, currentA?, dataRate? } with provenance
  stateSource             which model computes its live state (or "none: geometry only")
  route                   harness route ID (geometry is generated from this)
}
```

Visible wires and board-to-board connections are generated from this table; there are no hand-drawn conductors.

## 6. Proposed hierarchy (HW-A)

Columns: ID · role · current V/B (R1) → target V/B · phase. "new" means the ID does not exist in R1.

### 6.1 L0 and L1

| ID | Role | Target |
| --- | --- | --- |
| `ct-ref-3u` | Complete spacecraft; mass properties, envelope check | V2 / B4 (L1 engine + L2 options) |
| `sys:structure`, `sys:power`, `sys:avionics`, `sys:adcs`, `sys:comms`, `sys:thermal`, `sys:payload`, `sys:interconnect` | Functional groupings | — |

### 6.2 Structure (`sys:structure`)

| ID | Role | R1 → target | Phase |
| --- | --- | --- | --- |
| `structure` | Primary structure assembly | V1/B0 → V2/B2 (mass properties) | H1 |
| `structure/rail-1..4` | Hard-anodised rails, 8.5 mm, edge radius ≥ 1 mm, end standoffs | new → V2/B0 | H1 |
| `structure/side-frame-py`, `-my` | Machined side frames | new → V2/B0 | H1 |
| `structure/rib-1..4` | U-boundary ribs | new → V2/B0 | H1 |
| `structure/end-plate-pz`, `-mz` | End plates | partial → V2/B0 | H1 |
| `structure/stack-rod-1..4`, `structure/spacer-*`, `structure/nut-*` | Board stack hardware | partial → V2/B0 | H1 |
| `structure/fastener-*` (instanced) | Panel and frame screws, ISO metric | new → V2/B0 (structural, no dynamic model) | H1 |
| `structure/deploy-switch-1`, `-2` | Deployment switches, inhibits INH-1 and INH-2 (CDS 2.3.2; placement follows the CDS Figure 5 recommendation, a design choice) | new → V2/B2 (inhibit logic, pre-launch reset) | H1/H2 |
| `structure/sep-spring-1`, `-2` | Separation spring plungers on −Z standoffs (CDS 2.2.14) | new → V2/B0 | H1 |
| `structure/rbf` | Remove-before-flight pin and switch, inhibit INH-3 (CDS 2.3.5) | new → V2/B2 (inhibit logic) | H1/H2 |

### 6.3 Solar panels (`sys:power`; photodiodes `sys:adcs`)

For each face `f` ∈ {px, mx, py, my}:

| ID | Role | R1 → target | Phase |
| --- | --- | --- | --- |
| `solar-f` | Panel assembly (FR-4 substrate, string, connector) | V1/B2 → V3/B4 | H1 geometry, H2 behaviour |
| `solar-f/cell-1..6` | 40 × 80 mm triple-junction cell assemblies | new → V2/B3 | H2 |
| `solar-f/cell-n#coverglass`, `#interconnect-a/b`, `#bypass-diode` | Published assembly build-up | new → V2/B1 (diode B3 in string model) | H2 |
| `solar-f/cell-n#junction-stack` | InGaP/GaAs/Ge on Ge (published materials; layer thicknesses conceptual) | new → V2 conceptual / B1 | H2 |
| `solar-f:J1` | Panel connector | new → V3/B0 | H1 |
| `solar-f:RT1` | Panel temperature sensor | new → V3/B2 (reads a thermal node) | H4 |
| `adcs-sun-sensors` → `solar-f:PD1` | Coarse Sun-sensor photodiode (parent: panel; subsystem: ADCS) | V0/B0 → V3/B2 | H3 |
| `phen:photovoltaic` | Single-diode cell model, temperature dependence | B3 | H2 |

### 6.4 EPS board (`eps`, `sys:power`) — representative schematic HW-A

Reference designators use the channel hundreds: channel 1–4 = MPPT for +X, −X, +Y, −Y; 5xx regulators; 6xx load switches; 7xx housekeeping; 8xx MCU; 9xx connectors.

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `eps` | EPS board assembly, PC/104 | V0/B2 → V3/B4 | H2 |
| `eps:J101..J401` | Solar input connectors | V3/B0 | H2 |
| `eps:D101..` | Input TVS | V3/B2 | H2 |
| `eps:C101, C102` (×4 channels) | Input ceramic capacitors (≥ 25 V) | V3/B3 (I = C dV/dt, ripple) | H2 |
| `eps:Q101, Q102` (×4) | High-side and synchronous MOSFETs, 30 V | V3/B3 (switch model; conduction and switching loss) | H2 |
| `eps:U101` (×4) | Gate driver / buck control stage (driven by firmware P&O) | V3/B2 | H2 |
| `eps:L101` (×4) | 22 µH shielded power inductor | V3/B3 (V = L di/dt, ½ L I², DCR loss, saturation limit) | H2 |
| `eps:L101#core`, `#winding` | Ferrite core and copper winding (generic construction) | V2 conceptual / B1 | H2 |
| `eps:C103, C104` (×4) | Output capacitors 2 × 10 µF | V3/B3 (ripple, ESR loss) | H2 |
| `eps:R101`, `eps:U102` (×4) | Current shunt and sense amplifier | V3/B2 | H2 |
| `eps:R102, R103` (×4) | Input/output voltage dividers | V3/B2 | H2 |
| `eps:Q103`, `eps:U103` (×4) | Ideal-diode ORing FET and controller | V3/B2 (reverse-current blocking) | H2 |
| `eps:U501`, `L501`, … | 5 V buck regulator | V3/B3 (averaged) | H2 |
| `eps:U502`, `L502`, … | 3.3 V buck regulator | V3/B3 (averaged) | H2 |
| `eps:U601..U606` | Current-limited load switches LSW1–LSW6 | V3/B2 (trip, latch, retry state machine) | H2 |
| `eps:U701` | Housekeeping ADC | V3/B2 (quantisation) | H2 |
| `eps:U801`, `eps:Y801` | EPS MCU and clock | V3/B2 (firmware behaviour model, not emulation) | H2 |
| `eps:J901, J902` | Stack-through headers | V3/B0 | H1 |
| `eps:J903` | Inhibit harness connector (deployment switches, RBF) | V3/B0 | H2 |

Every part number on this board is generic ("30 V N-channel MOSFET, DFN 3.3 × 3.3, representative"); no manufacturer part numbers are invented.

### 6.5 Battery (`battery`, `sys:power`)

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `battery` | Pack assembly on carrier board | V1/B2 → V2/B4 | H2 |
| `battery:B1`, `B2` | 18650 Li-ion cells, 2.8 Ah rated (assumption) | V2/B3 (ECM) | H2 |
| `battery:B1#jelly-roll` with `#cathode`, `#anode`, `#separator`, `#electrolyte`, `#current-collectors`, `#can`, `#cap` | Generic cylindrical Li-ion construction | V2 **conceptual** / B1 (quantitative only via PyBaMM option) | H2 |
| `battery/holder-1..2`, `battery/strip-1..3`, `battery/insulator-*` | Holders, nickel interconnects, insulation | V2/B0 | H2 |
| `bms` → `battery:U1` | Cell monitor/protector (existing ID kept as the BMS group) | V0/B1 → V3/B2 (state machine) | H2 |
| `battery:Q1, Q2` | Back-to-back charge/discharge FETs | V3/B2 | H2 |
| `battery:F1`, `battery:R1` | Fuse, current shunt | V3/B2 | H2 |
| `battery:R2, R3, Q3, Q4` | Passive balancing | V3/B2 | H2 |
| `thermal-sensors` → `battery:RT1, RT2` | Cell thermistors | V0/B1 → V3/B2 | H2/H4 |
| `thermal-heater-battery` → `battery:HTR1` | Polyimide film heater (subsystem: thermal) | V1/B2 → V2/B3 | H4 |
| `battery:J1` | Pack connector to EPS | V3/B0 | H2 |
| `phen:li-ion-ecm`, `phen:coulomb-counting`, `phen:joule-heating` | Models | B3 | H2 |

### 6.6 Avionics (`obc`, `sys:avionics`)

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `obc` | OBC board | V0/B2 → V3/B2–B3 | H3 |
| `obc:U1` | Microcontroller | V3/B2 (task/CPU model) | H3 |
| `obc:U2`, `U3` | Non-volatile memory, RAM/FRAM | V3/B2 (storage model) | H3 |
| `obc:U4` | Supervisor/watchdog | V3/B2 (timeout → reset) | H3 |
| `obc:Y1` | Oscillator | V3/B0 | H3 |
| `obc:U5` | Regulator(s) | V3/B2 | H3 |
| `obc:J1..` | Stack headers, debug, payload/radio connectors | V3/B0 | H3 |
| `fsw:*` | Software layers (HAL, drivers, RTOS scheduler, applications, telemetry, mode machine) | B2 visual/behavioural model, **not** firmware execution | H3 |

### 6.7 ADCS (`sys:adcs`)

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `adcs-reaction-wheels` | Wheel assembly group (existing ID) | V0/B0 → V2/B4 | H3 |
| `adcs-reaction-wheels/rw-x`, `rw-y`, `rw-z` | Wheel assemblies | V2/B3 | H3 |
| `…/rw-x#housing`, `#flywheel`, `#rotor`, `#stator`, `#bearings`, `#shaft`, `#hall-sensors` | Construction (representative, cutaway) | V2/B1–B3 | H3 |
| `adcs:U1..U3` | Wheel motor drivers | V3/B2 | H3 |
| `adcs-magnetorquers` → `mtq-x`, `mtq-y` (rods), `mtq-z` (air coil) | Magnetorquers | V1/B0 → V2/B2–B3 | H3 |
| `adcs:U4..U6` | Torquer H-bridges | V3/B2 | H3 |
| `adcs:U7` | Magnetometer | V3/B2 (synthetic measurement model) | H3 |
| `adcs:U8` | IMU (gyroscope) | V3/B2 (synthetic measurement model) | H3 |
| `phen:angular-momentum`, `phen:lorentz-torque`, `phen:magnetic-dipole-torque` | Models | B3 | H3 |

### 6.8 Communications (`sys:comms`)

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `radio-uhf` | UHF transceiver board | V0/B2 → V3/B2–B3 | H4 |
| `radio-uhf:U1` (transceiver), `U2` (PA), `FL1..` (filters), `Y1` (TCXO), `SW1` (T/R), `J1` (RF connector), shields | Sections | V3/B2 | H4 |
| `antenna-uhf` | Antenna end-cap | V1/B0 → V2/B2 | H4 |
| `antenna-uhf/element-1..4`, `/release-1..4` (burn resistor and line), `:U1` (phasing network) | Elements and release; release power through the burn-wire switches (inhibit INH-5) | V2/B2 (deployment event, energy) | H4 |
| `harness/coax-1` | Coaxial cable radio → antenna | V2/B0 | H4 |
| `phen:free-space-path-loss`, `phen:dipole-pattern` | Models with cited sources | B2 | H4 |

### 6.9 Payload (`sys:payload`)

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `payload-hm` | Health-monitoring payload board and sensor head | V0/B2 → V3/B2 | H4 |
| `payload-hm:U1` (ADC front-end), `U2` (MCU), `U3` (memory), shunts and dividers | Measurement chain whose channels map to real EPS interfaces | V3/B2 (sampling, resolution, noise: SYNTHETIC) | H4 |

### 6.10 Interconnect (`sys:interconnect`)

| ID | Role | Target | Phase |
| --- | --- | --- | --- |
| `harness` | Harness group (existing ID) | V1/B1 → V2/B2 | H1 geometry, H2 electrical |
| `harness/<IF-id>` | One route per interface, generated | V2/B2 (I²R where current is modelled) | H1–H2 |
| `stack-bus` | Board-to-board bus through the headers | V3/B2 | H1–H2 |

## 7. Example drill-downs (brief §7)

| Path | L5 content | Fidelity of each step |
| --- | --- | --- |
| `ct-ref-3u` → `sys:power` → `eps` → `eps:L101` → `eps:L101#core`/`#winding` → `phen:faraday-induction` | V = L di/dt, E = ½ L I²; ripple ΔI = V_in D (1 − D)/(L f); saturation as a limit parameter | V2/V3 geometry; B3 at L3; L4 conceptual (generic construction) |
| `ct-ref-3u` → `sys:power` → `battery` → `battery:B1` → `battery:B1#jelly-roll` → `phen:li-ion-ecm` | OCV(SOC, T) + R0 + R1‖C1, Coulomb counting, Joule heat | L4 labelled **conceptual**; quantitative electrochemistry only via the optional PyBaMM lab |
| `ct-ref-3u` → `sys:adcs` → `adcs-reaction-wheels/rw-z` → `#rotor`/`#stator` → `phen:lorentz-torque` | τ = k_t i, back-EMF k_e ω, h = I_w ω, body response through total angular momentum | Representative geometry; B3/B4 when L2 dynamics enabled |
| `ct-ref-3u` → `sys:power` → `solar-px` → `solar-px/cell-3` → `#junction-stack` → `phen:photovoltaic` | Single-diode I–V fitted to the published Voc, Isc, Vmp, Imp; temperature coefficients | Junction layer thicknesses conceptual; electrical points cited |
| `eps:Q101` → package construction → conceptual cross-section → `phen:mosfet-switching` | Switch with R_DS(on), gate charge as parameters; conceptual vertical-MOSFET cross-section | Package generic; die internals **conceptual**, never presented as a specific product |

## 8. Mapping from R1

| R1 ID | HW-A role | Change |
| --- | --- | --- |
| `structure`, `solar-px/mx/py/my`, `eps`, `battery`, `obc`, `radio-uhf`, `antenna-uhf`, `adcs-reaction-wheels`, `adcs-magnetorquers`, `payload-hm`, `harness` | L2 assemblies | Same IDs; gain children |
| `bms` | BMS group on the battery board (parent `battery`) | Re-parented; ID kept |
| `thermal-heater-battery` | Heater on the pack (parent `battery`, subsystem thermal) | Re-parented; ID kept |
| `thermal-sensors` | Group of all temperature sensors (panel, cell, board) | Becomes a functional group; members are L3 refdes |
| `adcs-sun-sensors` | Group of four panel photodiodes (parent panels, subsystem ADCS) | Becomes a functional group |

Lessons, Keynote anchors (`COMPONENT_ANCHORS`) and telemetry channels that use R1 IDs keep working; a test checks that every R1 ID still resolves.
