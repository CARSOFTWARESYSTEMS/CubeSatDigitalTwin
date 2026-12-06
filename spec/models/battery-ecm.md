---
id: battery.thevenin.l2
name: Li-ion cell equivalent circuit (Thevenin, one RC), 2S pack with spread and passive balancing, and BMS
version: 1.0.0
intended_use: Terminal voltage, state of charge, losses and protection behaviour of the 2S1P reference pack (HD3) for the L2 power path; teaching the ohmic step, RC relaxation, CC/CV charging, balancing and BMS faults
assumptions: [isothermal electrical model (temperature enters only the BMS thresholds until the L2 thermal network, H4), no entropic heat, constant R0, R1, C1 (no SOC or temperature dependence), OCV piecewise linear in SOC from the HD11 table (a representative shape, not the reference cell's data), cell capacity at 100 % SOH (SOH is an L1 input; ageing is later), balancing compares rest voltages (OCV − v1) and its bleed current is set at the start of each step and held, the charger regulates the highest cell (cell-level CV), protection FETs are ideal switches]
inputs: {pack current or request (current, CC/CV charge, rest): A, cell temperature: degC}
outputs: {per-cell SOC, RC overpotential, terminal voltage, pack voltage, BMS mode, FET states, faults, balancing flags, events with times, energy and charge ledger}
parameters: {batteryCell: spec/parameters/eps-l2.json, pack: spec/parameters/eps-l2.json, bms: spec/parameters/eps-l2.json, ocv: spec/parameters/ocv-lgm50-chen2020.json}
numerical_method: closed-form integration of the linear ECM for a constant current over each step (exact SOC, v1, ∫V, ∫v1², chemical energy through the exact integral of the piecewise-linear OCV); threshold crossings (CV entry, over-voltage, under-voltage) located by bisection inside the step to the event tolerance (1e-6 s); CV current recomputed every 1 s sub-step
operating_range: {SOC: 0–1 (the table is extended linearly outside), current: up to the 4 A discharge and 2 A charge protection limits, step: 10 s default}
limitations: [one RC pair (no diffusion tail), no hysteresis of the OCV, no thermal coupling yet, no ageing, no self-discharge, balancing is a constant current over each step rather than a continuously varying resistor current, a physics-based (SPM/DFN) model is not run in the browser]
verification: {status: G2 verified 2026-12-06 (TypeScript and Python test suites against PyBaMM's Thevenin model and analytic RC results), cases: [PyBaMM Thevenin ECM over a discharge–rest–charge–rest profile, analytic pulse and relaxation, semigroup property of the exact step, per-step energy closure and Coulomb count, BMS over-current latch and reset, temperature faults with hysteresis, voltage faults with hysteresis, under-voltage and over-voltage events located in the step, CC/CV charge with termination, passive balancing to the threshold, seeded pack determinism, cross-runtime agreement]}
validation: {status: none}
references: [PYBAMM, CHEN2020]
---

# Battery cell, 2S pack and BMS (L2)

Implements [H0-BEHAVIORAL-MODEL-STRATEGY §4.4](../../documentation/H0-BEHAVIORAL-MODEL-STRATEGY.md) for the 2S1P pack of the reference design (HD3). TypeScript `packages/core/src/eps/battery-ecm.ts`; Python `python/cubesat_twin/eps/battery_ecm.py`; parameters in `spec/parameters/eps-l2.json` (`batteryCell`, `pack`, `bms`); OCV table in `spec/parameters/ocv-lgm50-chen2020.json`.

## Cell

Current I is positive in discharge.

```
dSOC/dt = −I / (3600 Q)
C1 dv1/dt = I − v1/R1                      (τ = R1 C1 = 30 s)
V = OCV(SOC) − I R0 − v1
```

For a constant current over a step of length h, with A = I R1, B = v1₀ − A and e = exp(−h/τ):

```
v1(h)   = A + B e
∫v1 dt  = A h + B τ (1 − e)
∫v1² dt = A² h + 2 A B τ (1 − e) + ½ B² τ (1 − e)(1 + e)
U(s)    = 3600 Q ∫₀ˢ OCV ds                (exact for the piecewise-linear table)
chemical energy released = U(SOC₀) − U(SOC₁)
∫V dt   = (U(SOC₀) − U(SOC₁))/I − I R0 h − ∫v1 dt     (OCV(SOC₀)·h when I = 0)
```

**Ledger per step:** U(SOC₀) − U(SOC₁) = I∫V dt + I² R0 h + ∫v1² dt / R1 + ½ C1 (v1₁² − v1₀²), which closes to rounding (test: 1e-12 relative).

## OCV (decision HD11)

The full-cell OCV against SOC from PyBaMM's `Chen2020` parameter set [PYBAMM], LG M50 electrode potentials fitted by [CHEN2020]: OCV(SOC) = U_p(y₀ − SOC (y₀ − y₁₀₀)) − U_n(x₀ + SOC (x₁₀₀ − x₀)), with the stoichiometry window (x₀ 0.0264, x₁₀₀ 0.9106, y₁₀₀ 0.2639, y₀ 0.8540) that PyBaMM's electrode-SOH solver finds for the set's 2.5 V and 4.2 V limits. 201 points, 2.500 V at SOC 0, 4.200 V at SOC 1, 3.751 V at SOC 0.5; ∫OCV over the full window × 2.8 Ah = 10.42 Wh per cell. **Label:** a representative Li-ion shape (NMC811 / graphite–SiOx 21700) used for the generic 18650 of the reference design, not data of that cell. Regenerate: `python/.venv-solvers/bin/python -I scripts/generate_battery_fixtures.py` (PyBaMM 26.11).

## Pack (2S1P)

Two cells in series. Each cell's capacity and R0 are spread by seeded uniform draws (±2 % and ±5 %), and its initial SOC by ±0.01, from the pack seed (`xoshiro128ss`, identical in both runtimes).

**Passive balancing:** never while discharging; a cell bleeds through 47 Ω when its rest voltage (OCV − v1) is above 3.9 V and more than 10 mV above the lowest cell. The bleed current is the resistor current at the start of the step, held for the step: (OCV − v1 − I R0)/(R_bal + R0). The pack ledger adds a balance term: Σ chemical = terminal + balance + heat(R0) + heat(R1) + ΔE_C1.

## BMS

| Fault | Trip | Release | FETs opened |
| --- | --- | --- | --- |
| Over-voltage (highest cell) | ≥ 4.25 V | ≤ 4.15 V | charge |
| Under-voltage (lowest cell) | ≤ 2.80 V | ≥ 3.00 V and a charge current flowing | discharge |
| Over-current, discharge | > 4.0 A | latched until reset | discharge |
| Over-current, charge | > 2.0 A | latched until reset | charge |
| Over-temperature | ≥ 60 °C | ≤ 50 °C | both |
| Under-temperature, charge | ≤ 0 °C | ≥ 3 °C | charge |

Modes: idle, charging (CC), charging (CV), discharging, fault. **Reset** (a ground command or the deployment-switch reset of H2 step 5) clears the latched over-current faults. **Charger:** 1.4 A (C/2) constant current until the highest cell reaches 4.2 V; then the pack current that holds that cell at 4.2 V under its own current (pack current plus its bleed), recomputed every second; termination below 0.14 A (C/20). The charge does not restart until the request changes.

**Events:** crossings of the CV voltage, the over-voltage and the under-voltage thresholds inside a step are located by bisection to 1e-6 s; the BMS is re-evaluated at the located time, so the fault and the FET change happen at the crossing, not at the next step.

## Results with the reference parameters

| Case | Result |
| --- | --- |
| CC/CV from SOC 0.50 / 0.49 (equal cells) | CV reached after 3192 s, termination after 4088 s at 0.140 A; final SOC 0.995 / 0.990; highest cell within 0.12 mV of 4.2 V in CV |
| Energy of that charge | 40.83 kJ in at the terminals: 39.84 kJ stored, 536 J in R0, 267 J in R1, 189 J in the balancing resistor |
| 2 A discharge from SOC 0.12 / 0.10 | under-voltage after 378.5 s; the low cell is 0.76 nV below 2.8 V at the located event |
| Balancing at rest from SOC 0.95 / 0.88 | the high cell bleeds 1.26 kJ over 4350 s and stops with the rest voltages 10 mV apart (SOC 0.920 / 0.880) |

## Verification

| Case | Reference | Bound | Achieved |
| --- | --- | --- | --- |
| 1C discharge 30 min, rest 10 min, C/2 charge 20 min, rest 5 min from SOC 0.9: V, SOC, v1 at 118 times | PyBaMM 26.11 `equivalent_circuit.Thevenin` with the same OCV table and parameters, CasADi solver rtol 1e-10 (`spec/fixtures/battery-ecm.json`) | 10 nV, SOC 1e-10 | V ≤ 6e-11, SOC ≤ 3e-12, v1 ≤ 6e-11 |
| Pulse v1 = I R1 (1 − e^(−t/τ)), relaxation v1₀ e^(−t/τ), ohmic step ΔI R0 | analytic | 1e-13 relative | — |
| One 900 s step vs 900 × 1 s | semigroup | 1e-12 | — |
| Energy closure per step (discharge, charge, rest, both table ends) and over pack runs | ledger | 1e-12 per step, 1e-11 per run | ~2e-16 |
| Coulomb count: ∫I dt = 3600 Q ΔSOC per cell | identity | 1e-12 relative | — |
| BMS: over-current latch and reset; OT both FETs and UT charge FET with hysteresis; OV and UV hysteresis; UV releases only under charge | state-machine property | — | — |
| Under-voltage and over-voltage events | bisection to 1e-6 s | crossing voltage within 10 µV | ≤ 1 nV |
| CC/CV: event order, CC current, CV within 1 mV of 4.2 V, termination below C/9 on the last CV sample, no restart | property | — | 0.12 mV |
| Balancing: stops within 1 mV below the 10 mV threshold, narrows SOC spread by > 0.02, never during discharge | property | — | — |
| Seeded pack: same seed, same pack; spreads within bounds | property | — | — |
| TypeScript ↔ Python: seeded pack, a 4 h discharge–rest–CC/CV run (events, ledger, samples) | `spec/fixtures/crossruntime-eps.json` | 1e-9 relative; event times 1e-8 s | — |

PyBaMM's "Element-1 overpotential" has the opposite sign convention to v1 here; the tests compare with its negative.

## Credibility card

- **Level:** B3 (cell and pack); B2 (BMS state machine); B4 when coupled in the L2 power path (H2 step 6).
- **Verification:** G2 (two runtimes; PyBaMM and analytic references).
- **Validation:** none. R0, R1, C1 are representative assumptions; the OCV is a published cell's shape used for a generic cell.
- **Use:** teaching and design exploration of the power path and its protection. Not a battery-management design tool (no ageing, temperature dependence, hysteresis or cell-to-cell thermal effects).
