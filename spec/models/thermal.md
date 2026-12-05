---
id: thermal.one-node.l1
name: One-node spacecraft thermal balance
version: 1.0.0
intended_use: Indicative mean spacecraft temperature and its coupling to the battery heater; not component temperature prediction
assumptions: [single isothermal node for the whole spacecraft, uniform absorptivity and emissivity, battery at node temperature, sphere-averaged Earth view factor, albedo proportional to the cosine of the sub-satellite solar zenith angle, deep space at 0 K]
inputs: {geometry: r, s_hat, attitude; electrical ledger terms: W}
outputs: {T: K, ledger terms: W}
parameters: {absorptivity, emissivity, heatCapacity: J/K, initialTemperature: degC, earthInfrared: W/m^2, albedo: '-'}
numerical_method: classical RK4 per sub-step with geometry evaluated at the RK4 stages; electrical terms constant within the sub-step
operating_range: {T_K: [100, 400]}
limitations: [no internal gradients (battery vs panels), no conduction network (L2), crude albedo model, no MLI or radiator modelling; uncalibrated]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [radiative cooling exact solution, equilibrium temperature, ledger identity per sub-step, thermal energy closure convergence]}
validation: {status: none}
references: [Rickman2023]
---

# One-node thermal balance (L1)

**Control volume:** the whole spacecraft, bounded by its outer surface of area `A_tot`. Every term of 13-SCIENTIFIC-CORRECTIONS §13.2 is computed separately each sub-step.

```
Q_inc  = S · Σ_k A_k c_k (1 − shadow)                over all six faces
Q_abs  = α Q_inc
F̄      = (1 − √(1 − (R_E/r)²)) / 2                   sphere-averaged view factor to Earth
Q_alb  = α A_tot F̄ · albedo · S · max(0, r̂·ŝ) (1 − shadow)
Q_ir   = ε A_tot F̄ · q_IR
H      = (Q_abs − P_pv) + H_conv + H_shunt + H_batt + (P_served − P_RF) + Q_alb + Q_ir
       ≡ Q_abs + Q_alb + Q_ir − Ė − P_RF                (identity, tested)
C dT/dt = H − ε σ A_tot T⁴                              (T in kelvin)
```

Validity: `α ≥ η_cell` (enforced). Temperatures are kelvin internally and in all radiation terms; °C appears only in parameters and displays.

**Fidelity label in every visualization:** "One-node L1 thermal model: mean spacecraft temperature, uncalibrated. Not a component temperature or a finite-element result."

**Verification cases.**
1. No inputs: `T(t) = (T₀⁻³ + 3εσA t/C)^(−1/3)` (relative 1e-9 at Δt = 10 s; observed RK4 order 4 ± 0.2).
2. Constant `H`: `T → (H/(εσA))^¼` within 1e-6 K.
3. Ledger identity on every sub-step (relative 1e-12).
4. `C(T_end − T₀) − ∫(H − Q_rad)dt` converges to zero as Δt halves.
