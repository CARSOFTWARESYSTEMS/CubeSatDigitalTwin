# B0 · Engineering assumptions and limitations register

Workstream B (Battery Digital Twin), phase B0 · 8 December 2026 · Status: register as found at `6ee7551`. Values are quoted from their files; no value was changed or added.

Companion documents: [B0-SUMMARY](B0-SUMMARY.md) · [B0-BATTERY-PHYSICS-AUDIT](B0-BATTERY-PHYSICS-AUDIT.md) · [B0-BATTERY-HARDWARE-INVENTORY](B0-BATTERY-HARDWARE-INVENTORY.md)

Source classes are the repository's own: **assumption** (stated, with a note), **derived** (computed from other entries or a decision), **cited** (from a referenced document), **measured** (none exist for the battery). "Replace with" says what evidence would retire the entry; the Digital Twin shows the class next to every value.

## 1. Assumptions in use

### 1.1 Cell (`spec/parameters/eps-l2.json` → `batteryCell`, registry template `li-ion-cell`)

| ID | Item | Value | Class | Used by | Replace with |
| --- | --- | --- | --- | --- | --- |
| A-01 | Rated capacity | 2.8 Ah | derived from decision HD3 (generic cell, no part) | L2, lessons, registry | Cell data sheet or capacity test |
| A-02 | Nominal voltage | 3.6 V | derived (generic Li-ion) | L2, registry | Data sheet |
| A-03 | Series resistance R0 | 0.04 Ω (range considered 0.02–0.08) | assumption; no SOC or temperature dependence | L2, lesson 24 | Pulse test (HPPC) of the chosen cell |
| A-04 | RC resistance R1 | 0.02 Ω | assumption | L2 | Pulse test |
| A-05 | RC capacitance C1 | 1500 F (τ = 30 s) | assumption | L2 | Pulse test |
| A-06 | OCV(SOC) | 201-point table, 2.5–4.2 V, piecewise linear | derived from published electrode potentials of another cell (PyBaMM `Chen2020`), labelled "Not data of that cell" | L2, lessons | Low-rate OCV or GITT of the chosen cell |
| A-07 | Cell format and size | 18650, drawn 18.4 × 65.0 mm | standard format (typical outline) | geometry | Data sheet drawing |
| A-08 | Cell mass | 46 g | estimate (≈ 10.1 Wh at ≈ 220 Wh/kg, survey range 150–270 Wh/kg) | mass roll-up, lesson 24 heat capacity | Weighed part or data sheet |
| A-09 | Operating temperature | 0 to +45 °C charge; −20 to +60 °C discharge | assumption (generic Li-ion) | Inspector | Data sheet |
| A-10 | Operating voltage | 3.0–4.2 V per cell | assumption | Inspector | Data sheet |

### 1.2 Pack (`eps-l2.json` → `pack`, `battery`; decision HD3)

| ID | Item | Value | Class | Replace with |
| --- | --- | --- | --- | --- |
| A-11 | Topology | 2S1P | derived (HD3) | — (design choice) |
| A-12 | Pack nominal / minimum voltage | 7.2 V / 6.0 V | derived (2 × 3.6 V; 2 × 3.0 V) | — |
| A-13 | Cell-to-cell capacity spread | ±2 % (uniform, seeded) | assumption | Lot statistics of the chosen cell |
| A-14 | Cell-to-cell R0 spread | ±5 % | assumption | as A-13 |
| A-15 | Initial SOC spread | ±1 % absolute | assumption | Measurement |
| A-16 | Spread generator seed | 20261206 (xoshiro128**) | assumption | — (determinism) |
| A-17 | Balancing bleed resistor | **47 Ω** in the model; **39 Ω** on the hardware record | assumption; **inconsistent** (BD-04) | One approved value |
| A-18 | Balancing threshold | 0.01 V above the lowest cell's rest voltage | assumption | BMS design |
| A-19 | Balancing minimum voltage | 3.9 V; never during discharge | assumption | BMS design |

### 1.3 BMS research configuration (`eps-l2.json` → `bms`; none from a device data sheet)

| ID | Item | Value | ID | Item | Value |
| --- | --- | --- | --- | --- | --- |
| A-20 | Over-voltage trip / release | 4.25 V / 4.15 V per cell | A-25 | Charge blocked below / allowed above | 0 °C / 3 °C |
| A-21 | Under-voltage trip / release | 2.8 V / 3.0 V per cell | A-26 | CV limit | 4.2 V per cell |
| A-22 | Over-current, discharge | 4.0 A, latched until reset | A-27 | CC charge current | 1.4 A (0.5 C) |
| A-23 | Over-current, charge | 2.0 A, latched until reset | A-28 | Charge termination | 0.14 A (C/20) |
| A-24 | Over-temperature trip / release | 60 °C / 50 °C | | | |

All thirteen are class **assumption**. The twin presents them as a research configuration and lets the user change them as user-defined values; it never calls them device limits.

### 1.4 Mission-level battery (`spec/parameters/reference-3u.json` → `battery`, `initial`; model `battery.energy.l1`)

| ID | Item | Value | Class | Note |
| --- | --- | --- | --- | --- |
| A-29 | Nominal energy | 20 Wh | assumption (decision D5) | Nameplate of A-01 × A-02 × 2 = 20.16 Wh; L2 chemical energy at SOC 1 = 20.84 Wh (P-02) |
| A-30 | Usable SOC window | 0.10–1.00 (energy-based) | assumption | Operational reserve, not protection |
| A-31 | Charge / discharge efficiency | 0.95 / 0.95 | assumption | Constant; no rate or temperature effect |
| A-32 | Charge / discharge power limits | 10 W / 20 W | assumption | ≈ 0.5 C and 1 C at 7.2 V (consistent with A-27 and A-22) |
| A-33 | Initial SOC / SOH | 0.8 / 1.0 | assumption | SOH static within a run |
| A-34 | Display voltage | 7.2 V | assumption | "Display only in L1" |

### 1.5 Thermal

| ID | Item | Value | Class | Source |
| --- | --- | --- | --- | --- |
| A-35 | Heater power and supply | 1.0 W at 7.2 V (implies 51.8 Ω, derived here) | assumption | `reference-3u.json` `thermal.heaterPower`, registry HTR1 |
| A-36 | Heater thermostat | on below 0 °C, off above 3 °C; **disabled** in the reference mission | assumption (correction 13.9) | `reference-3u.json` |
| A-37 | Battery mount conductance | 0.2 W/K to the inside node | assumption | `thermal-coupled.ts` (lesson 24) |
| A-38 | Battery heat capacity | spacecraft average specific heat (3600 J/K for 4 kg, i.e. 900 J/(kg K)) × pack mass | derived | `thermal-coupled.ts` |
| A-39 | Spacecraft boundary | radiation to space and conduction inside; **no convection** | modelling choice | `thermal.md`, `thermal-3u.ts` |

### 1.6 Ageing (`packages/core/src/battery-ageing.ts`, lesson 18)

| ID | Item | Value | Class |
| --- | --- | --- | --- |
| A-40 | Calendar fade | 0.03/√365 per √day at 25 °C, 50 % SOC (≈ 3 %/year); Eₐ 50 kJ/mol; SOC stress 0.6 + 0.8·SOC | representative, not fitted |
| A-41 | Cycle fade | 2 × 10⁻⁴ per equivalent full cycle (20 % after 1000); Eₐ 30 kJ/mol | representative, not fitted |
| A-42 | Resistance growth | factor 1 + 2.5 (1 − SOH); Eₐ 25 kJ/mol | representative |
| A-43 | Uncertainty (1σ) | ±30 % on both fade coefficients; ±4 K temperature; ±2 % initial capacity; seeded Monte Carlo | stated |

### 1.7 Board parts (registry values; assumptions)

| ID | Item | Value | ID | Item | Value |
| --- | --- | --- | --- | --- | --- |
| A-44 | Pack fuse F1 | 5 A | A-47 | Battery bus nominal (`IF-PWR-005`) | 6.0–8.4 V |
| A-45 | Current shunt R1 | 5 mΩ | A-48 | Ground-test connector J1 pin use | VBAT, GND, RT1, RT2 (reference assignment) |
| A-46 | Decoupling and sense filter C1, C2 | 100 nF | A-49 | Class operating ranges | BMS IC −40 to +85 °C; MOSFET junction −55 to +150 °C; thermistor −40 to +125 °C |

### 1.8 External reference models (PyBaMM, B0 probe)

| ID | Item | Value | Class |
| --- | --- | --- | --- |
| A-50 | PyBaMM parameter sets | 19 bundled sets of published cells; none is a 2.8 Ah 18650 | cited (each set's own reference); **not the CT-REF-3U cell** |
| A-51 | Lumped thermal boundary in PyBaMM | convective heat-transfer coefficient by default | not valid in vacuum; replace before use |

## 2. Limitations

| ID | Limitation | Where stated |
| --- | --- | --- |
| L-01 | L1 has no terminal voltage, current, temperature or rate effects; SOH is static in a run | `spec/models/battery.md` |
| L-02 | L2 is isothermal (temperature enters only the BMS thresholds); R0, R1, C1 constant; one RC pair (no diffusion tail); no OCV hysteresis; no self-discharge; no entropic heat; balancing current held over a step; ideal FETs; CV regulates the highest cell | `spec/models/battery-ecm.md` |
| L-03 | Two models with different SOC definitions and full-battery energies (P-01 to P-03) | B0 physics audit |
| L-04 | Pack model is series-only (2S) | `battery-ecm.ts` |
| L-05 | Battery temperature is the spacecraft node in L1; a separate battery node exists only in lesson 24 | `thermal-coupled.ts` |
| L-06 | Ageing is representative; no remaining-useful-life prediction exists or will be presented as guaranteed | `battery-ageing.ts` |
| L-07 | The registry netlist does not close the power path; no circuit-level or animated current is topology-faithful yet | B0 inventory §6 |
| L-08 | The cell's internal construction is conceptual and not drawn | registry `#jelly-roll` |
| L-09 | PyBaMM runs offline only today; no service | B0 architecture §5 |
| L-10 | No measured battery data exists; nothing is experimentally compared or validated | B0 physics §5 |
| L-11 | Mobile rendering performance is unmeasured | B0 baseline §5 |
| L-12 | Browser checks use Playwright engines with emulation, not physical devices | B0 baseline §4 |

## 3. Not specified (shown as "Not specified" until a source exists)

Cell part number and data sheet · measured capacity, resistance, OCV and mass of the actual cell · cell specific heat and thermal conductivity · protection FET ratings (V_DS, R_DS(on), gate threshold) · BMS IC part, its own thresholds, timing and message set · shunt tolerance and temperature coefficient · thermistor R25, β and tolerance (the lesson 8 chain uses lesson assumptions) · heater resistance tolerance · nickel strip and weld resistance · cradle material properties · PCB stack-up and copper weight · connector parts · any space qualification status · any experimental result.

## 4. Rules for adding entries (B1 onwards)

1. Every new value enters a parameter file with `value`, `unit`, `source` class and `note`, and appears in this register.
2. A value without a source is a user-defined parameter or "Not specified"; it is never filled with a plausible number.
3. A published parameter set of another cell is labelled "reference parameter set, not this battery" wherever its results appear.
4. Changing an existing value is a versioned change with regenerated fixtures and an entry in [10-RISKS-AND-DECISIONS](10-RISKS-AND-DECISIONS.md).
