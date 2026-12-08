# B0 · Battery physics audit

Workstream B (Battery Digital Twin), phase B0 · 8 December 2026 · Status: audit for review. No model, parameter or fixture was changed.

Companion documents: [B0-SUMMARY](B0-SUMMARY.md) · [B0-BATTERY-HARDWARE-INVENTORY](B0-BATTERY-HARDWARE-INVENTORY.md) · [B0-ASSUMPTIONS-AND-LIMITATIONS](B0-ASSUMPTIONS-AND-LIMITATIONS.md) · [B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md)

## 1. Battery models in the repository

| Model ID / module | What it computes | Code (TypeScript · Python) | Parameters | Used by | Verification | Validation |
| --- | --- | --- | --- | --- | --- | --- |
| `battery.energy.l1` v1.0.0 | Stored energy, SOC, charge/discharge power, curtailed and unmet power, battery heat | `packages/core/src/battery.ts`, `simulate.ts` · `python/cubesat_twin/simulate.py` | `spec/parameters/reference-3u.json` `battery`, `initial` | Mission engine: Platform, Hardware Explorer telemetry, **Eclipse Survival**, Keynote, lessons 14, 20, 21; spacecraft 3D power flow | G2 (spec front matter): closed-form discharge, window events, ledger closure, curtailment and unmet accounting; cross-runtime fixture (8 scenarios) | None |
| `battery.thevenin.l2` v1.0.0 | Per-cell SOC, RC overpotential, terminal voltage; 2S pack with seeded spread; passive balancing; BMS (CC/CV, OV/UV/OC/OT/UT-charge faults with hysteresis, latch and reset); event location; energy and charge ledger | `packages/core/src/eps/battery-ecm.ts` · `python/cubesat_twin/eps/battery_ecm.py` | `spec/parameters/eps-l2.json` `batteryCell`, `pack`, `bms`; OCV table `spec/parameters/ocv-lgm50-chen2020.json` | Lessons 16, 17 (via `battery-lab.ts`, `ecm-estimation.ts`), lesson 24 (pack resistance only) | G2: PyBaMM Thevenin reference over discharge–rest–charge–rest (`spec/fixtures/battery-ecm.json`), analytic pulse and relaxation, semigroup property, per-step energy closure, BMS cases, seeded determinism, cross-runtime | None |
| Ageing (lesson 18) | Calendar fade ∝ √t with Arrhenius and SOC stress; cycle fade ∝ equivalent full cycles; resistance growth; seeded Monte Carlo of SOH | `packages/core/src/battery-ageing.ts` (TypeScript only) | Representative coefficients in code, **not fitted to any cell**, with stated 1σ uncertainty | Lesson 18 | `battery-ageing.test.ts` (5) | None |
| Battery laboratory (lesson 16) | CC discharge to cut-off with charge and energy ledger; charge-based ↔ energy-based SOC | `packages/core/src/battery-lab.ts` (calls the L2 cell unchanged) | L2 | Lesson 16 | `battery-lab.test.ts` (4) | None |
| SOC estimation (lesson 17) | Coulomb counting, OCV lookup, EKF on [SOC, v1] with exact discretisation; seeded sensor noise and bias | `packages/core/src/ecm-estimation.ts` | L2 + stated sensor assumptions | Lesson 17 | `ecm-estimation.test.ts` (4), `estimation.test.ts` (4) | None |
| Coupled electrical–thermal (lesson 24) | Battery as its own thermal node (mount conductance to the inside node); pack series resistance follows temperature through the Arrhenius factor; extra I²ΔR loss heats the battery; heater on the battery node | `packages/core/src/thermal-coupled.ts` (TypeScript only), hooks `coupling.batteryExtraOhm` in `simulate.ts` | `batteryMountWPerK` 0.2 W/K (assumption), L2 R0 + R1, ageing activation energy | Lesson 24 | `thermal-coupled.test.ts` (6) | None |
| Survival analysis (lesson 21, Eclipse Survival) | Per-eclipse ledger, verdict, safe-mode bound, fault propagation; faults expressed as parameter changes (e.g. `battery-capacity` → SOH) | `packages/core/src/survival.ts` (reads L1 runs) | L1 | Lesson 21, Eclipse Survival | `survival.test.ts` (6) | None |

PyBaMM is used **offline only**, to produce the OCV table and the Thevenin reference fixture (`scripts/generate_battery_fixtures.py`, PyBaMM 26.11.0.1 in `python/.venv-solvers`). No PyBaMM model runs at product run time. Probe results for the installed version: §7.

## 2. Equations as implemented

**L1** ([spec/models/battery.md](../spec/models/battery.md)). `E_eff = E_nom·SOH`; `SOC = E/E_eff`; usable window `[SOC_min, SOC_max]·E_eff`. For a sub-step with constant bus request `P_b = P_load − P_bus` (positive = discharge): charging `P_ch = min(−P_b, P_ch,max, (E_max − E)/(η_c Δt))`, `Ė = η_c P_ch`; discharging `P_dis = min(P_b, P_dis,max, (E − E_min) η_d/Δt)`, `Ė = −P_dis/η_d`; curtailed and unmet power and heat `H = (1 − η_c) P_ch` or `(1/η_d − 1) P_dis` are reported, never clamped silently.

**L2** ([spec/models/battery-ecm.md](../spec/models/battery-ecm.md)). Current positive in discharge. `dSOC/dt = −I/(3600 Q)`, `C1 dv1/dt = I − v1/R1`, `V = OCV(SOC) − I R0 − v1`. Closed-form integration for constant current per step; ledger `U(SOC0) − U(SOC1) = ∫V I dt + ∫I²R0 dt + ∫v1²/R1 dt + ½C1(v1₁² − v1₀²)` with `U(s) = 3600 Q ∫₀ˢ OCV` exact for the piecewise-linear OCV. Threshold crossings located by bisection to 1 µs; CV current recomputed every 1 s.

**Dimensional consistency.** Both models carry units in their parameter files (`unit` on every entry); the L1 ledger closes in joules and the L2 ledger in joules per step; both are tested to rounding. No inconsistency of units was found.

**Sign conventions.** L1 bus request and L2 cell current are both **positive in discharge**. The engine's bus quantities (`busW`, `servedW`, charge, discharge, curtailed) are all non-negative flows with direction carried by the name. The Digital Twin keeps this convention and states it in every import and export (brief §15.2).

**Thermal boundary conditions.** No convection appears anywhere in `packages/core/src` (vacuum is respected): the spacecraft exchanges heat by radiation; internal nodes by conduction and internal radiation ([thermal.md](../spec/models/thermal.md), `thermal-3u.ts`). The battery node of lesson 24 conducts to the inside node through 0.2 W/K (assumption). This is the right base for brief §18 ("do not assume atmospheric convection in vacuum"). PyBaMM's lumped thermal option uses a convective heat-transfer coefficient by default (§7); a vacuum-appropriate equivalent boundary is required before its temperatures are used.

## 3. Findings

| ID | Finding | Evidence | Severity | Treatment |
| --- | --- | --- | --- | --- |
| P-01 | **Two battery models run side by side and disagree.** Eclipse Survival, the Platform, the Hardware Explorer and the Keynote use L1; the lessons use L2. Nothing connects them. | §1 | High (brief §18: "avoid permanent duplication of inconsistent battery physics") | A versioned subsystem contract with L1 as the preserved default and L2 as an explicit option (plan B1, B5); consolidation only after verification |
| P-02 | **Three "full battery" energies.** L1 `nominalEnergy` 20 Wh (decision D5); nameplate 2 × 3.6 V × 2.8 Ah = 20.16 Wh; L2 chemical energy at SOC 1 = 2 × 2.8 Ah × 3.7221 V (mean OCV of the table) = 20.84 Wh. | `reference-3u.json`, `eps-l2.json`, OCV table (computed in B0) | Medium | State the mapping in the contract; the owner chooses whether L1 stays at 20 Wh (recommended, it is verified mission baseline) (BD-02) |
| P-03 | **Two SOC definitions.** L1 SOC is energy-based (`E/E_eff`); L2 SOC is charge-based (`Q_remaining/Q`). `battery-lab.ts` already converts between them (`energyFraction`). | code | Medium | Contract states which SOC each channel is; conversion through the existing function, tested |
| P-04 | **L1 has no voltage.** `battery.nominalVoltage` 7.2 V is "display only"; the L1 engine has no terminal voltage or current. | `reference-3u.json` note | Medium (brief §18 requires voltage and current from the subsystem) | L2 provides them; L1 outputs stay as they are |
| P-05 | **Balancing resistor disagrees with the hardware.** Model 47 Ω (`pack.balancingResistance`, assumption) vs registry R2/R3 39 Ω. | `eps-l2.json`, registry | Low (balancing current 85 mA vs ≈ 103 mA at 4 V) | One value, chosen by the owner, applied as a versioned parameter change with regenerated fixtures (BD-04) |
| P-06 | **Registry text is behind the code.** The cell template says "Planned (H2): Thevenin ECM…", the BMS IC template "Planned (H2): protection state machine"; cell records link only `battery.energy.l1`. Both models exist and are verified. | registry templates | Low (but visible in the Inspector "Behaviour" tab) | Update template text and model links (C-03), regenerating `ct-ref-3u.hardware.json` |
| P-07 | **All BMS thresholds are assumptions.** OV 4.25 / release 4.15 V, UV 2.8 / 3.0 V, OC 4.0 A discharge / 2.0 A charge (latched), OT 60 / 50 °C, charge blocked below 0 / 3 °C, CV 4.2 V, CC 1.4 A (0.5 C), termination 0.14 A (C/20). Each carries a note; none comes from a device data sheet. | `eps-l2.json` `bms` | Acceptable under brief §12.4 if presented as a "research configuration" | Label as research configuration in the UI; never as device protection limits |
| P-08 | **The OCV shape belongs to another cell.** The table combines published electrode potentials of an NMC811 / graphite–SiOx 21700 cell (PyBaMM `Chen2020`, cited) over its stoichiometry window, applied to the generic 18650 as a representative shape; the file says "Not data of that cell". | `ocv-lgm50-chen2020.json` | Acceptable (honestly labelled) | Keep the label wherever the curve appears |
| P-09 | **L1 limits match L2 rates.** `maxChargePower` 10 W ≈ 0.5 C × 7.2 V; `maxDischargePower` 20 W ≈ 1 C × 7.2 V; the 4 A over-current trip and 5 A fuse sit above. | parameter files | Consistent (no action) | Record in the contract |
| P-10 | **Cell operating range vs protection.** Template operating range 3.0–4.2 V per cell (assumption); UV trip 2.8 V (below the range, as a protection margin); OCV table spans 2.5–4.2 V. | registry template, `eps-l2.json`, OCV | Consistent if documented | Document in the assumptions register |
| P-11 | **Isothermal electrical model.** L2 has no temperature or SOC dependence of R0, R1, C1, no hysteresis, no self-discharge, no entropic heat; temperature enters only the BMS thresholds (and lesson 24's Arrhenius factor on R). | `battery-ecm.md` limitations | Known limitation | PyBaMM thermal options (with a vacuum boundary) and a temperature-dependent ECM are plan items, not B1 claims |
| P-12 | **Ageing is representative.** Coefficients give ≈ 3 % calendar fade per year at 25 °C, 50 % SOC and 20 % after 1000 full cycles; uncertainty is stated and propagated; no remaining-useful-life prediction is made. | `battery-ageing.ts` | Acceptable (honest) | PyBaMM degradation (SEI, plating) only with a parameter set that supports it, labelled as that cell's |
| P-13 | **Pack topology is 2S only.** `runPack` has cells in series; no parallel strings, no pack-of-packs. | `battery-ecm.ts` | Gap for brief §8 | Generalise to N units and series/parallel strings with KCL/KVL (plan B2) |
| P-14 | **Heat sources differ.** L1 battery heat = conversion loss (1 − η); L2 heat = I²R0 + v1²/R1 (no entropic term); lesson 24 adds I²ΔR. | code | Low | Contract reports the model's own heat and names its terms |
| P-15 | **Battery heat capacity is derived, not measured.** Lesson 24 gives the battery node the spacecraft's average specific heat (900 J/(kg K), aluminium-like) times the pack mass. | `thermal-coupled.ts` | Low (Li-ion cells are of the same order) | Keep, labelled; replace when a cell specific heat is sourced |

No equation was found to be scientifically incorrect. The corrections above are consistency, labelling and linkage issues, not errors in the verified physics.

## 4. Energy accounting

- **L1** ledger: `E0 + bus − served − curtailed − battery heat − E_end = 0` per run (tested; `verification.test.ts`, `properties.test.ts`), including the degraded-battery scenario's heat identity.
- **L2** ledger per step: chemical energy change = terminal energy + R0 loss + R1 loss + change of capacitor energy, to rounding (`battery-ecm.test.ts`); charge ledger by Coulomb count.
- **Power chain** (lesson 20): `bus + discharge = served + charge + curtailed` and `pv − bus = converter heat` at every sample (`power-chain.test.ts`).

These ledgers are the template for the pack and multi-pack ledgers (plan B2): every new model must close its energy and charge ledgers to a stated tolerance before it is shown.

## 5. Verification status by model (brief §17 maturity words)

| Model | Geometry reference | Physics implemented | Numerically verified | Experimentally compared | Experimentally validated | Physically connected |
| --- | --- | --- | --- | --- | --- | --- |
| L1 energy reservoir | — | Yes | **Yes** (closed form, ledger, cross-runtime) | No | No | No |
| L2 Thevenin ECM + BMS | — | Yes | **Yes** (PyBaMM Thevenin reference, analytic RC) | No | No | No |
| Ageing | — | Yes (representative) | Internally (Monte Carlo reproducible) | No | No | No |
| Coupled thermal battery node | — | Yes | Yes (network balance tests) | No | No | No |
| Cell and pack geometry | **Yes** (reference design) | — | — | — | — | — |

Nothing is experimentally compared: there is no measured battery dataset in the repository. The product must not show a validation badge (brief §17).

## 6. Existing fixtures that pin battery behaviour

- `spec/fixtures/battery.json` — L1 cases (closed-form discharge and charge, window events).
- `spec/fixtures/battery-ecm.json` — L2 cases against PyBaMM's Thevenin model (generator, solver and versions recorded in the file).
- `spec/fixtures/crossruntime-reference.json` — eight mission scenarios with full samples, ledgers and metrics; battery outputs per scenario are listed in [B0-REGRESSION-BASELINE](B0-REGRESSION-BASELINE.md) §6.
- `spec/fixtures/crossruntime-eps.json`, `ngspice-eps.json` — EPS L2, including the battery bus.

## 7. PyBaMM capability on this machine (probe)

Script: [documentation/b0/pybamm_capability_probe.py](b0/pybamm_capability_probe.py); output: [evidence/b0/pybamm-capability.json](evidence/b0/pybamm-capability.json). PyBaMM 26.11.0.1, pybammsolvers 0.13.0, CasADi 3.8.1, NumPy 2.5.5, SciPy 1.18.1; solvers IDAKLU, CasADi, SciPy available (JAX listed, not installed); liionpack **not installed**; BPX package **not installed**. 19 bundled parameter sets.

| Case | Parameter set | Status | Wall time | Result |
| --- | --- | --- | --- | --- |
| Thevenin ECM, 1 C to 3.2 V | `ECM_Example` (100 Ah example cell) | Solved | 0.83 s | 3.656 → 3.200 V |
| SPM, 1 C to 2.5 V | `Chen2020` (5 Ah) | Solved | 0.05 s | 4.063 → 2.5 V, 4.955 Ah |
| SPMe, 1 C to 2.5 V | `Chen2020` | Solved | 0.09 s | 4.036 → 2.5 V, 4.939 Ah |
| DFN, 1 C to 2.5 V | `Chen2020` | Solved | 0.15 s | 4.038 → 2.5 V, 4.938 Ah |
| SPMe, lumped thermal | `Chen2020` | Solved | 0.15 s | 4.948 Ah, end 311.6 K (from 298.15 K, **convective default boundary**) |
| DFN, lumped thermal | `Chen2020` | Solved | 0.20 s | 4.947 Ah, end 311.9 K (same caveat) |
| SPMe, discharge–rest–CC–CV | `Chen2020` | Solved | 0.41 s | CV hold to C/20 completed |
| SPM + SEI, 3 cycles | `OKane2022` | Solved | 0.15 s | LLI 0.007 % |
| SPM + SEI + plating, 3 cycles | `OKane2022` | Solved | 0.21 s | LLI 0.24 % |

Conclusions for the plan: all four fidelity levels of brief §9.1 run fast enough here for interactive research use (single-cell, sub-second); **no bundled parameter set describes a 2.8 Ah 18650** (the nearest nominal capacities are 2.28 Ah, `Ai2020`, and 2.3 Ah, `Prada2013`; neither is the reference cell), so every PyBaMM result is a reference-cell result until a parameter set for the reference cell exists (BD-08); the thermal option needs a vacuum boundary before its temperatures mean anything for the spacecraft; pack simulation with liionpack is unevaluated (not installed; licence and model support to be checked in B2).
