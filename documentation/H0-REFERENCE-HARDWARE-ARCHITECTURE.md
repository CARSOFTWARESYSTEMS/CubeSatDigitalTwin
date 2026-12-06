# H0 · Reference hardware architecture (CT-REF-3U, hardware revision HW-A draft)

Companion documents: [H0-HARDWARE-FIDELITY-AUDIT](H0-HARDWARE-FIDELITY-AUDIT.md) (reference keys in brackets are defined in its §8), [H0-REFERENCE-HARDWARE-ARCHITECTURE](H0-REFERENCE-HARDWARE-ARCHITECTURE.md), [H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md), [H0-BEHAVIORAL-MODEL-STRATEGY](H0-BEHAVIORAL-MODEL-STRATEGY.md), [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md), [H0-IMPLEMENTATION-PLAN](H0-IMPLEMENTATION-PLAN.md).

4 December 2026 · Status: proposal for review. Decisions marked **HD*n*** need the product owner's approval before H1 starts. Nothing here changes the verified R1 mission parameters; where a proposal would change one, it says so and names the decision.

## 1. Principles

1. **One coherent, representative educational design.** CT-REF-3U is fictional. Its hardware is designed for this platform from public engineering knowledge, published standards and published component data. It is not a copy of any commercial or open-source spacecraft, and it is not manufacturing-ready.
2. **Real references, used correctly.** Open hardware (PyCubed, UPSat) is studied for architecture and may be reused only under its licence (see [H0-3D-ASSET-PIPELINE §6](H0-3D-ASSET-PIPELINE.md)). Commercial documents (ISISPACE, AZUR SPACE) are cited for published facts and used as benchmarks; their files are never redistributed and their internal designs are never reproduced.
3. **No invented specifications.** Where a value is a design choice, it is derived from a stated calculation or labelled as an assumption. No manufacturer part numbers are invented. Generic parts are named by function and package ("30 V N-channel MOSFET, 3.3 × 3.3 mm DFN, representative").
4. **Mechanically and electrically coherent.** Every board fits the stack; every rail has a source and loads; every connector has a mate; every wire is an interface with two endpoints.
5. **Mission assumptions stay.** CDS envelope, D4 (Earth radius), D5 (20 Wh), D10 (51.6°), the reference loads and the operations plan are unchanged. The hardware is designed to meet them.

## 2. References and how each is used

| Reference | What it provides | Use in CT-REF-3U | Licence / restriction |
| --- | --- | --- | --- |
| CDS Rev 14.1 [CDS14.1] | Envelope, rails, mass, CoM, materials, deployment switch, separation springs, RBF, outgassing | Normative for the structure | Public domain document |
| NASA SST-SOA 2026 [SOA-*] | State of practice for power, structures, thermal, avionics, GNC, comms | Context and typical ranges; cited per chapter | NASA publication; reuse terms not stated on the page: cite, do not copy figures |
| AZUR SPACE 3G30-Advanced 4x8 [AZUR-3G30-4x8] | Cell format, build-up (CIC), electrical points, temperature coefficients | Solar cell geometry and the cell model's fitting targets | © AZUR SPACE: facts cited; PDF/STEP not redistributed |
| ISISPACE ICEPS2 [ISIS-ICEPS2] | Commercial compact EPS architecture | Benchmark: confirms the partition (conditioning, battery, distribution), per-panel MPPT, protection, load switching | All rights reserved: paraphrase only, no values or files reused |
| PyCubed [PYCUBED] | Open avionics/EPS/battery boards in KiCad | Study reference for an integrated avionics board; optional derivative source for the OBC (HD6) | Hardware CC BY-SA 4.0, software MIT |
| UPSat [UPSAT] | Open 2U spacecraft: EPS with software MPPT, STM32F4 OBC, CC1120 UHF | Study reference for subsystem partition and software MPPT | Per repository: hardware CERN OHL v1.2 (EPS, ADCS, COMMS), software GPLv3 |
| PC/104 Specification v2.6 [PC104] | Module outline, hole pattern, pads, board thickness, component heights, standoff height | Board outline and holes (HD1) | © PC/104 Embedded Consortium: dimensions cited, document not redistributed |
| LibreCube Board Specification [LIBRECUBE-BOARD] | Open CubeSat board standard: two 52-pin stack headers, 16 mm board spacing, component height limits, bus pin map | Stack spacing and height envelope (HD1); pin-map ideas | CC BY 4.0 documentation: cite and attribute |

## 3. System overview

```mermaid
flowchart LR
  subgraph PANELS["Solar panels ±X, ±Y (6S1P each)"]
    SA["SA-PX / SA-MX / SA-PY / SA-MY<br/>6 × TJ cells, bypass diodes"]
    SS["Sun-sensor photodiode"]
    PT["Panel temperature sensor"]
  end
  subgraph EPS["EPS board"]
    MPPT["4 × synchronous buck MPPT"]
    BUS["VBAT bus 6.0–8.4 V"]
    REG["5 V and 3.3 V buck regulators"]
    LSW["Current-limited load switches"]
    HK["Housekeeping ADC + EPS MCU"]
  end
  subgraph BAT["Battery pack 2S1P"]
    CELLS["2 × 18650 Li-ion"]
    BMS["BMS: cell sense, balance, protection FETs"]
  end
  INH["Deployment-switch inhibits INH-1, INH-2<br/>(RBF INH-3 sits in the battery path; §5.7)"]
  OBC["OBC"]
  ADCS["ADCS: 3 wheels, 3 torquers, sensors"]
  COM["UHF transceiver"] --- ANT["UHF antenna (4 tapes)"]
  PAY["Health-monitoring payload"]
  HTR["Battery heater"]
  SA -->|power| MPPT --> BUS
  CELLS --- BMS --> BUS
  BUS --> INH
  INH --> REG --> LSW
  INH --> LSW
  LSW -->|3.3 V| OBC
  LSW -->|5 V| ADCS
  LSW -->|5 V| PAY
  LSW -->|VBAT| COM
  LSW -->|VBAT| HTR
  HK <-->|I²C| OBC
  OBC <-->|UART| COM
  OBC <-->|I²C / SPI / PWM| ADCS
  OBC <-->|SPI| PAY
  SS -->|analog| ADCS
  PT -->|analog| HK
```

## 4. Mechanical architecture

### 4.1 Structure (normative values from CDS Rev 14.1)

| Item | Value | Source |
| --- | --- | --- |
| Envelope | 100.0 × 100.0 × 340.5 mm (length tolerance ±0.3 mm) | CDS Appendix B, change log |
| Rails | ≥ 8.5 mm wide to first protrusion; edge radius ≥ 1 mm; Ra < 1.6 µm; hard anodised; ≥ 75 % rail contact | CDS 2.2.5–2.2.9, 2.2.13 |
| Rail ends | ≥ 6.5 × 6.5 mm contact area on ±Z | CDS 2.2.8 |
| Protrusions | ≤ 6.5 mm normal to the rail plane on the side faces | CDS 2.2.3 |
| Material | Aluminium alloy (7075, 6061, 6082, 5005 or 5052 typical) | CDS 2.2.12 |
| Mass limit | 3U typical maximum 6.00 kg | CDS Table 1 |
| Centre of mass | within ±2 cm (X, Y) and ±7 cm (Z) of the geometric centre | CDS Table 2 |
| Power-off state | Power system (all battery assemblies and solar cells) off from delivery to the launch vehicle until deployment; powered battery protection circuitry may be permitted | CDS 2.3.1 |
| Deployment switches | ≥ 1, actuated at all times while in the dispenser; when actuated it electrically disconnects the power system from the powered functions; at or below the dispenser-contact surfaces; toggling resets the satellite to a pre-launch state | CDS 2.3.2 (recommended locations: CDS Figure 5) |
| Separation springs | on the −Z standoffs when sharing a dispenser; guideline < 6.7 N, stroke > 2.5 mm | CDS 2.2.14 |
| RBF pin | cuts all power to the satellite when inserted; protrudes ≤ 6.5 mm; within the dispenser access port if one exists | CDS 2.3.4, 2.3.5 |
| Battery protection | Charge/discharge protection circuitry to avoid unbalanced cell conditions | CDS 2.3.6 |
| RF inhibits | ≥ 3 independent inhibits against inadvertent RF transmission (a timer is not an inhibit) | CDS 2.3.7 |
| Deployable inhibits | ≥ 3 independent inhibits against inadvertent release of deployables (the UHF antenna) | CDS 2.3.8 |
| Outgassing | TML ≤ 1.0 %, CVCM ≤ 0.1 % | CDS 2.1.7 |

**Frame concept (representative):** two machined side frames (±Y) joined by ribs at each U boundary and by the four rails, aluminium 6061-T6 (assumption), with tapped holes for panel fasteners and stack rods. Kept parametric so the H1 geometry and the mass model come from one definition.

### 4.2 Stack (HD1)

- **Board outline:** PC/104 90.17 × 95.89 mm (3.550 × 3.775 in), 1.57 mm thick, with corner notches for the rails. Four Ø3.18 mm holes on Ø6.35 mm pads at (5.08, 5.08), (5.08, 85.09), (90.81, 8.89) and (90.81, 82.55) mm from the bus-connector corner [PC104]. A search-result excerpt of the LibreCube page gave the same four coordinates with the axes swapped; its drawing itself was not read.
- **Stack:** four threaded rods through the mounting holes with spacers between boards; board-to-board power and data through two 52-pin stack-through headers H1 and H2, as in the LibreCube specification [LIBRECUBE-BOARD] (pin tables 1–52 each; the 2 × 26 physical arrangement is shown only in a drawing: **to verify**). LibreCube's power pins assume a single-cell battery (2.5–4.2 V) and 5 V switched lines, so CT-REF-3U, with a 2S bus, keeps its own pin map (§5.6) and reuses LibreCube pin positions only where the function matches (RBF, deployment switch, data buses).
- **Order along +Z** (unchanged from R1 so lessons and screenshots stay valid): payload (−Z end, with the sensor window) → ADCS board → OBC → EPS → battery pack → UHF transceiver → antenna end-cap (+Z).
- **Board pitch:** published options are 15.24 mm (PC/104 standoff, 0.600 ± 0.005 in [PC104]), 15 mm (CubeSat Kit "normal inter-module height" [CSK]) and 16 mm (LibreCube, with components ≤ 8.5 mm above and ≤ 4.5 mm below each board [LIBRECUBE-BOARD]). Recommendation (HD1): the LibreCube 16 mm pitch and height envelope, because it is an open CubeSat-specific standard. Positions in the registry are stack slots; millimetre values are derived from the pitch, not typed.
- **Tall assemblies:** an 18650 cell lying flat is 18 mm high, above both the 8.5 mm LibreCube and the 11.05 mm PC/104 top-side limits, so the battery carrier occupies a double slot. The reaction-wheel assemblies are checked the same way in H3.

### 4.3 Solar panels (HD2)

- Six triple-junction cells of the 40 × 80 mm, 30.18 cm² class [AZUR-3G30-4x8] per long face, long side across the face (80.15 mm glass fits the 83 mm between rails), one series string (6S1P).
- Build-up per cell assembly: cell, corner-mounted Si bypass diode, three welded interconnects, 100 µm AR coverglass on adhesive (as published for the cell assembly; CT-REF-3U draws a representative version).
- Substrate: FR-4 panel PCB (assumption), with string traces, a panel connector near the −Z end, one temperature sensor and one Sun-sensor photodiode near the +Z end.
- **Area check:** 6 × 30.18 cm² = 181.08 cm² = 0.018108 m². The L1 parameter `solar.cellAreaPerLongFace` is 0.018 m² (assumption). The difference is 0.6 %. **HD2:** keep 0.018 in L1 until H2, then either keep it (documented rounding) or update it to 0.018108 m² with all fixtures regenerated. Recommendation: update in H2, because the L2 power chain recomputes every value anyway.
- **Efficiency check (observation, not a new justification):** with the published BOL temperature coefficients (ΔVmp/ΔT −6.7 mV/°C, ΔImp/ΔT +0.24 mA/°C per cell) the cell's maximum power at 50 °C is 0.949 of its 28 °C value, i.e. 29.5 % × 0.949 ≈ 28.0 %. The L1 assumption `solar.cellEfficiency` = 0.28 therefore corresponds to a cell temperature of about 50 °C at BOL. L2 replaces the fixed efficiency with the temperature-dependent cell model.

### 4.4 Battery pack (HD3)

- **2S1P** Li-ion, 18650 format (18 × 65 mm, [SOA-POWER]), generic cells of 2.8 Ah rated capacity and 3.6 V nominal (assumption; no part number). Pack nominal energy 2 × 3.6 V × 2.8 Ah = 20.2 Wh, satisfying D5 (20 Wh nominal). `battery.nominalVoltage` 7.2 V is unchanged.
- Context: the SOA power chapter lists flight-heritage 18650 cells of 3350 mAh (243 Wh/kg) and 3500 mAh (260 Wh/kg) [SOA-POWER]. A 2S1P pack of such cells would hold about 24–25 Wh; HD3 deliberately keeps the smaller representative cell so that D5 holds.
- Carrier board in the stack: cell holders or bonded cradles, nickel strip interconnects, insulation (fish paper/Kapton), per-cell thermistors, cell-voltage sense wires, film heater bonded to the cells, pack connector to the EPS.
- Power-limit consistency: `maxChargePower` 10 W ≈ 1.4 A ≈ 0.5 C; `maxDischargePower` 20 W ≈ 2.8 A ≈ 1 C at 7.2 V. Both plausible for the assumed cells.

### 4.5 Mass properties (HD7)

The R1 parameter `structure.mass` = 4 kg is a whole-spacecraft assumption, and `thermal.heatCapacity` (3600 J/K) is consistent with 4 kg × ~900 J/(kg·K). H1 computes a bottom-up mass, centre of mass and inertia tensor from the registry: geometric volume × density for parametric parts, published masses where available (e.g. cell assembly 3.6 g [AZUR-3G30-4x8]), and labelled estimates for populated boards. Tests check the result against CDS Table 1 and Table 2. **HD7:** the 4 kg assumption stays in L1 until the bottom-up mass exists; replacing it (and re-deriving heat capacity) changes verified results and needs approval.

## 5. Electrical architecture (HD4)

### 5.1 Power chain

| Stage | Representative design | Basis |
| --- | --- | --- |
| Solar input (×4) | 6S1P string per long face; Vmp ≈ 14.5 V, Imp ≈ 0.50 A, Pmp ≈ 7.3 W at 28 °C BOL, AM0 1367 W/m² | 6 × [AZUR-3G30-4x8] Vmp 2.411 V, Imp 504 mA |
| MPPT (×4) | Synchronous buck converter per face, perturb-and-observe in the EPS MCU firmware, output to the battery bus through ideal-diode ORing | Per-panel tracking as in [ISIS-ICEPS2] and [UPSAT] (software MPPT); buck because the string voltage exceeds the 2S battery voltage |
| Battery bus | Unregulated VBAT 6.0–8.4 V (2S, 3.0–4.2 V per cell: generic Li-ion limits, assumption) | A single low-voltage bus is typical for CubeSats; "Traditional small spacecraft EPS operate with a main battery bus voltage of 8.2 V" with regulated 5.0 V and 3.3 V outputs [SOA-POWER §3.6] |
| Charge control | MPPT channels limit output current/voltage for CC-CV charging (4.2 V/cell); BMS enforces cell limits | Design choice |
| Protection | Back-to-back MOSFETs (charge/discharge), fuse, cell OV/UV/OC/OT thresholds, passive balancing | Standard Li-ion practice [PLETT2015]; partition benchmarked on [ISIS-ICEPS2] |
| Inhibits | Deployment switches, RBF, and switched RF and release paths, arranged as in §5.7 | CDS 2.3.1–2.3.8 |
| Regulated rails | 5 V and 3.3 V synchronous buck regulators from VBAT | Design choice |
| Distribution | Current-limited load switches with fault flags, one per load channel, commanded by the EPS MCU | Design choice |
| Housekeeping | Shunt + current-sense amplifier and divider per channel; ADC; EPS MCU on I²C | Design choice |

### 5.2 MPPT converter sizing (representative, worked)

Worst-case ripple occurs at D = 0.5. With V_in = 14.5 V, f_sw = 500 kHz (assumption) and an inductor ripple target of 0.36 A (30 % of the 1.2 A maximum output current, P_mp/V_bat,min = 7.3 W / 6.0 V):

- L = V_in · D (1 − D) / (ΔI_L · f_sw) = 14.5 × 0.25 / (0.36 × 5 × 10⁵) ≈ 20 µH → **22 µH** (standard value).
- Output ripple (capacitive part) ΔV = ΔI_L / (8 f_sw C_out); with 2 × 10 µF: 0.36 / (8 × 5 × 10⁵ × 20 × 10⁻⁶) ≈ 4.5 mV.
- Input capacitor RMS current ≈ I_out √(D(1 − D)) = 1.2 × 0.5 = 0.6 A → two ceramic capacitors rated ≥ 25 V.
- Switches: 30 V N-channel MOSFETs (high side and synchronous low side), R_DS(on) a model parameter; conduction loss I² R_DS(on) per switch weighted by D and 1 − D; switching loss ≈ ½ V_in I_out (t_r + t_f) f_sw.
- Expected converter efficiency at full load is in the low-to-mid 90 % range for these assumptions; the component lab computes it, and the L1 `solar.conversionEfficiency` = 0.9 (which also lumps tracking and harness losses) is checked against the computed chain in H2.

These numbers fix the **size and package class** of the parts on the EPS board (e.g. a 22 µH shielded inductor needs a footprint of the order of 6 × 6 mm; ceramic capacitors in 0805–1210 packages). The board geometry is generated from this design, so the inductor a user clicks is the 22 µH inductor in the schematic.

### 5.3 Load-to-rail map (R1 loads unchanged)

| Load (parameter) | Power | Rail | Channel | Nominal current |
| --- | --- | --- | --- | --- |
| OBC (`loads.obc`) | 0.4 W | 3.3 V | LSW1 | 0.12 A |
| Sensors, thermistor bias | in `loads.epsOverhead` | 3.3 V | LSW6 | — |
| ADCS pointing / safe (`loads.adcsPointing` / `adcsSafe`) | 0.8 / 0.5 W | 5 V | LSW2 | 0.16 / 0.10 A |
| Payload (`loads.payload`) | 1.5 W | 5 V | LSW3 | 0.30 A |
| UHF receive / transmit (`loads.radioReceive` / `radioTransmit`) | 0.3 / 4.0 W | VBAT | LSW4 | 0.04 / 0.56 A at 7.2 V |
| Battery heater (`thermal.heaterPower`) | 1.0 W | VBAT | LSW5 | 0.14 A at 7.2 V |
| EPS MCU and quiescent (`loads.epsOverhead`) | 0.2 W | internal | — | — |

Regulator efficiencies are added in L2; in L1 the loads are bus-side powers.

### 5.4 Data architecture

| Link | Protocol | Endpoints |
| --- | --- | --- |
| Housekeeping bus | I²C | OBC ↔ EPS MCU, BMS monitor, board temperature sensors |
| ADCS bus | I²C or SPI (H3 decision) | OBC ↔ wheel drivers, magnetometer, IMU |
| Torquer drive | PWM + direction (H-bridges) | OBC/ADCS controller → 3 magnetorquers |
| Sun sensors | Analog → ADC | 4 panel photodiodes → ADCS ADC |
| Radio | UART | OBC ↔ UHF transceiver |
| Payload | SPI | OBC ↔ payload MCU |
| Deployment / burn wire | GPIO + MOSFET switch | OBC → antenna release resistors; deployment-switch sense |

### 5.5 RF

UHF transceiver (437 MHz amateur-satellite band, assumption consistent with the R1 antenna length) → coaxial cable → phasing/matching network on the antenna board → four tape elements (turnstile). Radiation pattern from a documented analytical model (H4).

### 5.6 Stack bus (CT-REF-3U definition, not a standard)

Pin groups on the stack headers: VBAT (several pins in parallel), 5 V, 3.3 V, switched channels LSW1–LSW6, GND (several), I²C housekeeping (SDA, SCL), I²C/SPI ADCS bus, UART radio, SPI payload, deployment-switch sense, RBF sense, reset lines. Pin numbers on the two 52-pin headers are allocated in H1 and published in the registry; geometry and schematic both read that table.

### 5.7 Inhibit scheme (representative; CDS 2.3.1–2.3.8)

An inhibit is a physical device between a power source and a hazard; a timer is not an inhibit (CDS 2.3.7.1–2.3.7.2). HW-A places them as follows (positions are design choices, to be reviewed in H2):

| Inhibit | Location in the circuit | Breaks |
| --- | --- | --- |
| INH-1 deployment switch 1 | Between the VBAT bus (battery + MPPT outputs, the "power system") and the distribution stage, high side | All powered functions (CDS 2.3.2.1) |
| INH-2 deployment switch 2 | Same path, return (low) side | All powered functions |
| INH-3 RBF switch | Battery path, ahead of the bus | All power to the satellite while the pin is inserted (CDS 2.3.5) |
| INH-4 radio load switch LSW4 | VBAT → UHF transceiver | RF transmission (counts only if it is a physical switch that stays open without software action) |
| INH-5 burn-wire switches | VBAT → antenna release resistors | Antenna release |

RF transmission is then blocked by INH-1, INH-2 and INH-4 (three independent devices; CDS 2.3.7), and antenna release by INH-1, INH-2 and INH-5 (CDS 2.3.8), with INH-3 in addition on the ground. Battery protection circuitry stays powered inside the pack (CDS 2.3.1.2, 2.3.6). Toggling a deployment switch resets the spacecraft model to its pre-launch state, including transmission and deployment timers (CDS 2.3.2.4); H2 models this as part of the EPS/FSW state machine, and a test checks that the inhibit counts hold.

**H2 review (6 Dec 2026), pending the product owner's confirmation:** CDS 2.3.1.1 counts the solar cells as part of the power system, and the MPPT outputs join the VBAT bus downstream of the battery. With INH-3 in the battery path, an illuminated array would energise the distribution stage (and the EPS MCU) with the RBF inserted, so the RBF would not cut all power (2.3.5). The L2 model therefore places INH-3 in the main power path, in series with INH-1 and INH-2, and supplies the EPS MCU behind the inhibits; the counts above are unchanged (RF: INH-1, INH-2, INH-4; deployables: INH-1, INH-2, INH-5). Evidence: [spec/models/distribution.md](../spec/models/distribution.md), tests in `packages/core/src/eps/distribution.test.ts`.

## 6. Thermal architecture

| Element | Representative design | Model role |
| --- | --- | --- |
| Panels | Coverglass/cell absorptivity (≤ 0.91 with AR coverglass [AZUR-3G30-4x8]), FR-4 back side | External radiative nodes |
| Structure | Anodised aluminium frame and rails | Conductive backbone node(s) |
| Boards | Conduction through rods and spacers to the frame | One node per board |
| Battery | Heater film on the cells, thermistors per cell | Battery node with heater |
| Coatings | Exposed aluminium/anodise optical properties as parameters | Per-surface α, ε |
| Thermal straps | None in HW-A (stated) | — |

The L1 one-node model remains the verified baseline. The multi-node model (L2) is specified in [H0-BEHAVIORAL-MODEL-STRATEGY §6](H0-BEHAVIORAL-MODEL-STRATEGY.md). Until it exists, no component-level temperature is shown anywhere.

## 7. ADCS, avionics and communications (summary; detailed in H3/H4)

- **ADCS board:** three orthogonal reaction-wheel assemblies on brackets, two torque rods and one air-core coil, magnetometer and IMU, wheel motor drivers, torquer H-bridges. Momentum, torque and dipole values are chosen in H3 from cited ranges ([SOA-GNC]; open literature) and labelled as representative.
- **OBC:** microcontroller with external non-volatile memory, supervisor/watchdog, oscillator, regulators, stack connector, debug header. HD6 decides between an own design and a PyCubed-derived design.
- **UHF:** transceiver, PA, filters, TCXO, T/R switching, RF connector and shields, on a stack board.

## 8. Decisions for the product owner

| ID | Decision | Recommendation | Consequence |
| --- | --- | --- | --- |
| HD1 | Board outline and stack | PC/104 outline and hole pattern (verified, §4.2); two 52-pin stack headers; LibreCube 16 mm pitch and height envelope; battery carrier in a double slot; CT-REF-3U's own pin map | Boards match the registry envelope; existing 86 mm squares retire |
| HD2 | Solar panel format | Six 4 × 8 cm triple-junction cells per long face, 6S1P, bypass diode per cell; update `cellAreaPerLongFace` 0.018 → 0.018108 m² in H2 with regenerated fixtures | +0.6 % array area; documented, versioned parameter change |
| HD3 | Battery cells | 2S1P generic 18650, 2.8 Ah rated, 20.2 Wh nominal (D5 kept) | No change to mission parameters |
| HD4 | Power architecture | Per-face buck MPPT → unregulated 2S bus → 5 V/3.3 V buck rails → current-limited load switches; inhibit scheme of §5.7 (two deployment switches, RBF, switched RF and release paths) | Defines the H2 EPS flagship |
| HD5 | Licence of CT-REF-3U hardware design files | CERN-OHL-P-2.0 (permissive) for board and mechanical sources; code stays MIT | Allows reuse in teaching and industry; compatible with the MIT codebase |
| HD6 | OBC origin | Own representative design; PyCubed as study reference | Avoids share-alike obligations in the board files; alternative: derive from PyCubed under CC BY-SA 4.0 with attribution |
| HD7 | Mass | Keep 4 kg in L1 until the bottom-up mass exists; then decide | Prevents silent change of verified results |
| HD8 | Circuit solver | In-browser TypeScript component models as default; ngspice [NGSPICE] local cross-check; EEcircuit-engine (MIT) [EECIRCUIT] WASM optional after its bundled-ngspice licence check | Offline, free, reproducible |
| HD9 | Attitude dynamics | Rigid body + wheels as opt-in L2; kinematic L1 stays default; geomagnetic field as a tilted dipole first, IGRF later | Clear separation of kinematic and dynamic modes |
| HD10 | Fidelity labels | Show V and B levels in the inspector and in exports | Users see what is modelled |
| HD11 | OCV–SOC curve of the representative cell | Use the LG M50 electrode open-circuit potentials from PyBaMM's `Chen2020` parameter set (BSD-3-Clause) [PYBAMM], cite [CHEN2020], and label the curve "OCV of a published commercial NMC811/graphite–SiOx 21700 cell, used as a representative shape" | Credible, citable shape. The source article is CC BY-NC-ND 4.0, so its text and figures are cited, never reproduced; if the owner prefers no dependence on that work, the alternative is a labelled parametric curve with no source data |
