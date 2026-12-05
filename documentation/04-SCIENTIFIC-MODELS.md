# 04 · Scientific model strategy

Release R0 · 4 December 2026 · Status: proposal for review

This document fixes **which models come first, what they claim, and how each will be checked**. Full per-model specifications (`spec/models/*.md`) are written in R1 as gate G0, before their code.

## 1. Fidelity ladder and what is built when

| Subsystem | L1 (R1) | L2 (R2) | L3 (R3+) | L4+ |
| --- | --- | --- | --- | --- |
| Orbit | Circular, analytic | Two-body numerical (RK4), Keplerian elements | J2 secular drift, drag estimate | External reference (GMAT, SGP4 from published elements) used for benchmarking, not bundled |
| Environment | Cylindrical shadow; Sun from a low-precision ephemeris; β angle | Conical shadow with penumbra | Albedo and Earth IR on faces | — |
| Attitude | Kinematic modes: sun-pointing (face / edge), nadir, inertial, tumbling (orientation-averaged) | Quaternion kinematics with commanded slews | Rigid-body dynamics, reaction wheels, magnetorquers | — |
| Solar | Σ over faces S·A·η·max(0, n̂·ŝ), conversion efficiency | Linear temperature coefficient, degradation factor | Single-diode I–V per string, MPPT efficiency | Characterised array data |
| Battery | Energy / SOC with η_c, η_d, SOC limits, explicit curtailed and unmet energy | OCV(SOC) + R0 + one RC (Thevenin), exact P = V·I solution | Electro-thermal (R(T), capacity(T)), ageing | Electrochemical (e.g. PyBaMM, Python only), calibrated asset model |
| EPS | Bus power balance, distribution loss, load shedding by mode | Charge-power and discharge-power limits, converter efficiency curve | Bus voltage regulation detail | — |
| Thermal | One lumped spacecraft node, radiative balance | Multi-node network (panels, bus, battery), conduction and radiation | Coupled electro-thermal | External specialist tools |
| Avionics / modes | Mode state machine with hysteresis and dwell (ported from CubeTwin) | Scheduler, watchdog events | — | — |
| Comms | Visibility and contact windows (geometric) | Link budget (FSPL, Eb/N0), data volume | — | — |

Higher fidelity is not automatically more accurate. Each model card states intended use, cost, parameters, and the evidence that supports it. An L3 model with invented parameters is worse than an honest L1 model.

## 2. L1 governing equations (R1 scope)

All in SI internally; display units may differ and are converted only at the UI.

**Orbit (circular).** `a = R_E + h`, `n = √(μ/a³)`, `T = 2π/n`, `v = √(μ/a)`. Position in ECI from RAAN Ω, inclination i and argument of latitude u = u₀ + n·t.

**β angle.** `sin β = ŝ · ĥ`, with ĥ the orbit normal unit vector and ŝ the Sun unit vector.

**Cylindrical eclipse (circular orbit).** No eclipse if `|β| ≥ β* = asin(R_E / a)`. Otherwise the eclipse fraction is
`f = (1/π) · acos( √(h² + 2·R_E·h) / (a·cos β) )`,
centred on orbit midnight. Instantaneous test: shadow if `r·ŝ < 0` and `|r − (r·ŝ)ŝ| < R_E`.

**Solar array (body-mounted).** `P_array = η_conv · Σ_k S · A_k · η_cell · max(0, n̂_k · ŝ) · (1 − shadow)`. n̂_k is face k's outward normal rotated into ECI by the attitude. Zero in shadow.

**Battery (energy).** With bus request `P_b = P_load − P_array` (positive = discharge) over a sub-step Δt:
- charging: `P_in = min(−P_b, P_ch,max, (E_max − E)/(η_c·Δt))`, `E += η_c·P_in·Δt`, curtailed = `−P_b − P_in`
- discharging: `P_out = min(P_b, P_dis,max, (E − E_min)·η_d/Δt)`, `E −= P_out·Δt/η_d`, unmet = `P_b − P_out`

SOC = E / E_nom,eff with `E_nom,eff = E_nom · SOH`. Never clamped silently: every joule removed by a limit is booked as curtailed, unmet or capacity-removed.

**Energy closure (checked every run).** `E₀ + ∫P_array − ∫P_served − Curtailed − Losses − CapacityRemoved − E_end = 0`.

> **R1 corrections.** The thermal accounting, battery capacity semantics, attitude conventions, Sun/β modes, event handling and verification rules in [13-SCIENTIFIC-CORRECTIONS](13-SCIENTIFIC-CORRECTIONS.md) supersede the R0 text in this section where they differ. The R0 thermal paragraph below is kept for the record; its `P_array` term was ambiguous about the conversion boundary, which §13.2 resolves with a full term-by-term ledger. The R0 numbers in §3 are draft regression targets, recomputed independently in R1 (see 12-R1-IMPLEMENTATION-REPORT).

**Thermal (one node, L1), R0 text, superseded by §13.2.** The boundary is the whole spacecraft. `C·dT/dt = α·S·A_proj·(1−shadow) − P_array + Q_diss − ε·σ·A_rad·T⁴` (T in kelvin). Here `P_array` is the absorbed sunlight leaving the thermal balance as electricity, and `Q_diss` is the electrical power turned back into heat inside the boundary: loads, conversion and battery losses, minus RF power radiated by the antenna. Energy stored chemically in the battery is therefore not counted as heat, and nothing is counted twice. Integrated with RK4. Equilibrium benchmark with constant inputs: `T_eq = ((α·S·A_proj − P_array + Q_diss)/(ε·σ·A_rad))^¼`.

**Mode logic.** Ported from CubeTwin: safe-mode entry below SOC_safe, exit above SOC_rec after dwell t_d, deferral of non-critical activity below SOC_reserve.

## 3. What the draft numbers already show

From `documentation/r0/derived_values.py` (rerunnable, standard library only), using the draft parameters in 05-REFERENCE-MISSION:

| Quantity | Value |
| --- | --- |
| Period at 500 km (R_E = 6378.137 km) | 5677.0 s = 94.62 min (94.47 min with R = 6371 km, the existing engine's value) |
| Circular speed | 7.613 km/s |
| β* (no eclipse above) | 68.02° |
| Eclipse at β = 0°, 30°, 45°, 60°, 66° | 35.75, 33.85, 30.51, 21.83, 12.11 min |
| One long face at normal incidence, after conversion | 6.17 W |
| Orbit-average generation, β = 0° | sun-pointing edge 5.43 W · sun-pointing face 3.84 W · tumbling 3.84 W · **nadir 2.11 W** |
| Draft orbit-average load | 2.6 W, so the nadir attitude at β = 0° runs a **−0.49 W** deficit every orbit |
| Worst-case eclipse discharge (2.2 W, η_d = 0.95) | 1.38 Wh = **6.9 % DoD** of 20 Wh |

Scientific consequence for the flagship experiment: with a 20 Wh battery, a single eclipse is never the danger at these loads. The danger is a **negative per-orbit energy balance** that lowers SOC orbit after orbit, and it is driven by **attitude** far more than by eclipse length. The flagship question becomes "Will it survive the next eclipse, and the next fifty?" (06-KEYNOTE-AND-LESSON-DESIGN, slide 8).

## 4. Analytical benchmarks (become R1 tests)

| Benchmark | Expected | Tolerance and why |
| --- | --- | --- |
| Circular period | `2π√(a³/μ)` | rel 1e-12: same closed form, a few double-precision operations |
| Numerical two-body vs circular analytic, 15 orbits, RK4 at 10 s | position error | < 1 m, and observed convergence order 4 ± 0.2 when Δt halves. RK4 global error is O(Δt⁴); the order check proves the integrator, not just one number |
| Specific energy and angular momentum (numerical orbit) | constant | rel drift < 1e-9 over 15 orbits at Δt = 10 s; to be confirmed empirically in R1 and recorded, not assumed |
| Eclipse fraction, cylindrical | formula in §2 | event-located boundaries within 1 ms of analytic times |
| Solar at normal incidence | `S·A·η·η_conv` | rel 1e-12 |
| Cosine law | `P(θ)/P(0) = cos θ` for θ in [0°, 90°], 0 for θ > 90° | abs 1e-12 W |
| Sun behind the panel | 0 W | exact |
| Tumbling average (Cauchy's formula: mean projected area of a convex body = surface area / 4) | 1 face-equivalent for 4 cell-covered long faces | Monte Carlo over 10⁶ seeded orientations within 3σ of the sampling error (≈ 0.1 %) |
| Sun-pointing orbit average | `(1 − f)·P_face` | rel 1e-6 (numerical quadrature over the orbit) |
| Battery constant discharge | `E(t) = E₀ − P·t/η_d` until E_min, then unmet = P | abs 1e-9 Wh |
| Energy closure over 24 h | 0 | abs 1e-9 Wh: sum of ≈10⁴ terms each with rounding ≈1e-16 relative |
| Thermal equilibrium | `T_eq` above | |T − T_eq| < 1e-6 K after 50 time constants; convergence order 4 with Δt |
| Cross-runtime TS vs Python | identical fixtures | rel 1e-9 (same algorithms and step sequence; allows for libm differences in transcendental functions) |

Tolerances are written into each fixture file together with their justification before the implementation is run. Changing a tolerance is a reviewed change.

## 5. Model credibility card (one per model, `spec/models/<id>.md` front matter)

```yaml
id: solar.body-mounted.l1
name: Body-mounted solar array, cosine model
version: 1.0.0
intended_use: Teaching and preliminary energy-balance studies of the reference 3U; not array sizing for flight
governing_equations: [P = η_conv Σ S A_k η max(0, n_k·s)(1 − shadow)]
assumptions: [direct beam only, no albedo/IR, uniform illumination per face, η independent of T (L1)]
inputs:  {sun_eci: unit vector, attitude: quaternion, shadow: 0|1}
outputs: {p_array_w: W, per_face_w: W}
parameters: {S: 1361 W/m², A_k: m², η_cell: –, η_conv: –}
initial_conditions: none (algebraic)
numerical_method: algebraic, evaluated at each step and event
operating_range: {altitude_km: [300, 1200], beta_deg: [-90, 90]}
limitations: [no temperature effect, no partial shading, no degradation]
verification: {status: planned, evidence: [fixtures/solar/*.json]}
validation: {status: none, evidence: []}
uncertainty: not assessed
references: [Wertz et al. 2011 (SMAD) ch. power, Kopp & Lean 2011 (TSI)]
```

## 6. Quality gates per model

G0 specification reviewed → G1 implemented to spec (unit tests) → G2 analytical and numerical verification (fixtures pass in TS and Python) → G3 integrated (coupled scenario tests, closure) → G4 experimental validation (needs measured data; none exists today) → G5 independent reproduction (someone outside the team reruns a lab package) → G6 specialist review.

R1 targets G0–G2 for the L1 orbit, eclipse, solar, battery and EPS models, and G3 for their coupling. No model reaches G4 until measured data exists. Every model card and every lesson says so.

## 7. Uncertainty and research methods (R5, designed now)

Monte Carlo with declared distributions (normal, uniform, truncated normal) and optional correlation; Sobol or Morris sensitivity indices on per-orbit margin and minimum SOC; convergence plots of the estimate against the number of samples; Wilson intervals for probabilities (kept from CubeTwin). Calibration on one dataset, validation on another, always kept separate.
