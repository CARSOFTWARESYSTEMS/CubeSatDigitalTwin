---
id: battery.energy.l1
name: Battery energy reservoir
version: 1.0.0
intended_use: Energy reserve, SOC trajectory, curtailed and unmet energy for mission-level studies
assumptions: [energy reservoir with constant charge/discharge efficiencies, power limits, usable SOC window, static SOH during a run, no voltage or temperature dependence]
inputs: {request_W: P_load - P_bus (positive = discharge), dt: s}
outputs: {E: J, SOC: '-', P_ch: W, P_dis: W, curtailed: W, unmet: W, H_batt: W, dE/dt: W}
parameters: {nominalEnergy: Wh, soh: '-', socMin: '-', socMax: '-', chargeEfficiency: '-', dischargeEfficiency: '-', maxChargePower: W, maxDischargePower: W}
numerical_method: exact integration for constant request within a sub-step; window limits located as events
operating_range: {soh: (0, 1]}
limitations: [no terminal voltage (L2 Thevenin), no temperature or rate effects, no ageing during the run]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [constant discharge closed form, window limits as events, ledger closure, curtailment and unmet accounting]}
validation: {status: none}
references: []
---

# Battery energy reservoir (L1)

Quantities (13-SCIENTIFIC-CORRECTIONS §13.3): nominal capacity `E_nom`, `SOH`, effective capacity `E_eff = E_nom·SOH`, stored energy `E`, `SOC = E/E_eff`, usable window `[SOC_min, SOC_max]·E_eff`. In R1, SOH is static and `E(0) = SOC₀·E_eff`.

For a sub-step of length Δt with a constant bus request `P_b = P_load − P_bus`:

```
charging  (P_b < 0):  P_ch  = min(−P_b, P_ch,max, (E_max − E)/(η_c Δt))      Ė = η_c P_ch
                      curtailed = −P_b − P_ch                                  H_batt = (1 − η_c) P_ch
discharging (P_b > 0): P_dis = min(P_b, P_dis,max, (E − E_min) η_d / Δt)      Ė = −P_dis/η_d
                      unmet = P_b − P_dis                                      H_batt = (1/η_d − 1) P_dis
```

**Events.** If `E` would cross `E_min` or `E_max` inside a sub-step, the runtime splits the step at the crossing time `t* = (E_lim − E)/Ė` (13.6). The limiting `min()` terms then act only after the event, so curtailment and unmet power start at the located time rather than being averaged over the step.

**Ledger.** Generated bus energy, served load energy, curtailed energy, battery heat and stored energy satisfy `E₀ + ∫P_bus − ∫P_served − ∫curtailed − ∫H_batt − E_end = 0`. Nothing is clamped silently.

**Verification cases.** Constant discharge `P` from `E₀`: `E(t) = E₀ − P t/η_d` until `E_min`, at the located time `(E₀ − E_min)η_d/P` (relative 1e-12); after it, unmet = P. Symmetric charge case to `E_max`. Ledger closure over 24 h within absolute 1e-9 Wh. Property tests: SOC always in the window, all flows non-negative.
