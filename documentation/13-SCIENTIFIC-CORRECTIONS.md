# 13 · Scientific corrections (R1.0)

4 December 2026 · Responds to §4 of the R1 authorization. Each section states the problem, the decision and how it is tested. These definitions override anything in 03, 04 or 05 that disagrees, and they are carried into `spec/models/*.md`.

## 13.1 References verified

See 11-REFERENCES, rewritten with a verification status for every entry. Values that changed as a result:

| Parameter | R0 draft | R1 | Why |
| --- | --- | --- | --- |
| Earth infrared flux | 237 W/m² ("Gilmore, to verify") | **236 W/m²** | Value used in the NASA TFAWS 2023 worked example (Rickman, p. 124). Gilmore's handbook could not be accessed (publisher page returned 403). |
| Albedo | 0.30 ("Gilmore, to verify") | **0.30** | Now cited to TFAWS 2023 pp. 64 and 124. The same source shows engineering extremes of about 0.06–0.50 for albedo and 97–350 W/m² for OLR, depending on averaging time (p. 78). Those ranges become the uncertainty bounds in R5. |
| Solar irradiance | 1361 W/m² | **1361 W/m²** | Kopp & Lean (2011), doi:10.1029/2010GL045777, report 1360.8 ± 0.5 W/m² at the 2008 solar minimum. Verified. |
| Sun position | Vallado Algorithm 29 (not accessed) | **USNO "Computing Approximate Solar Coordinates"** | Publicly accessible and verified; stated accuracy about 1 arcminute within two centuries of 2000. The code now uses the USNO coefficients exactly. |
| 3U mass limit | "to verify" | **6.00 kg typical maximum** | CDS Rev. 14.1, Table 1, §2.2.10 (text extracted from the PDF). |

## 13.2 Thermal accounting (correcting 04 §2)

**Problem.** The R0 draft wrote `− P_array + Q_diss`, where `P_array` was the bus power after conversion while converter losses were also listed as heat. That mixes two boundaries and invites double counting.

**Decision.** One control volume: the whole spacecraft, bounded by its outer surface. Every power term is named and computed separately each sub-step:

| Term | Symbol | Definition |
| --- | --- | --- |
| Incident direct solar | `Q_inc` | `S · Σ_k A_k · c_k · (1 − shadow)`, over all six faces, with `c_k = max(0, n̂_k·ŝ)` |
| Absorbed direct solar | `Q_abs` | `α · Q_inc` |
| Absorbed albedo | `Q_alb` | `α · A_tot · F̄ · a · S · max(0, r̂·ŝ) · (1 − shadow)` |
| Absorbed Earth IR | `Q_ir` | `ε · A_tot · F̄ · q_IR`, with `F̄ = (1 − √(1 − (R/r)²))/2` |
| PV electrical output, before conversion | `P_pv` | `S · η_cell · Σ_k A_cell,k · c_k · (1 − shadow)` |
| Cell heat | `H_cell` | `Q_abs − P_pv` |
| Bus power from the array | `P_bus` | `η_conv · P_pv` |
| Converter heat | `H_conv` | `P_pv − P_bus` |
| Shunt (curtailment) heat | `H_shunt` | curtailed bus power. The EPS dissipates surplus in a shunt, inside the boundary |
| Battery heat | `H_batt` | `(1 − η_c)·P_ch + (1/η_d − 1)·P_dis` |
| Stored chemical energy rate | `Ė` | `η_c·P_ch − P_dis/η_d` |
| Load dissipation | `H_load` | served load power − `P_RF` |
| Exported RF | `P_RF` | `rfFraction · P_tx`, while transmitting |
| Radiated heat | `Q_rad` | `ε · σ · A_tot · T⁴` (T in kelvin) |

Heat generated inside the boundary is `H = H_cell + H_conv + H_shunt + H_batt + H_load + Q_alb + Q_ir`. By energy conservation it must also equal `Q_abs + Q_alb + Q_ir − Ė − P_RF`. **Both expressions are computed independently**, and a test requires them to agree on every sub-step. The node equation is `C · dT/dt = H − Q_rad`.

**Validity condition.** `α ≥ η_cell` is required (a cell cannot convert more light than the surface absorbs), and the validator enforces it.

**Thermal verification cases (independent of the code):**
1. Radiative cooling with no input, `C dT/dt = −k T⁴`, has the exact solution `T(t) = (T₀⁻³ + 3kt/C)^(−1/3)`. RK4 must match it, with observed order 4 ± 0.2.
2. Constant input Q gives the equilibrium `T_eq = (Q/(εσA))^¼`, reached within 1e-6 K.
3. The ledger identity above holds on every sub-step (relative 1e-12).
4. Integrated thermal energy, `C·(T_end − T₀) − ∫(H − Q_rad) dt`, converges to zero as Δt is halved.

## 13.3 Battery capacity semantics

| Quantity | Symbol | Meaning |
| --- | --- | --- |
| Nominal capacity | `E_nom` | Rated energy of the new pack (parameter, Wh) |
| State of health | `SOH` | `E_eff / E_nom`, in (0, 1] |
| Effective capacity | `E_eff` | `E_nom · SOH`: energy the pack holds between 0 and 100 % SOC today |
| Stored energy | `E` | State variable: chemical energy in the pack, before discharge efficiency |
| State of charge | `SOC` | `E / E_eff` |
| Usable window | `[SOC_min, SOC_max] · E_eff` | Limits enforced by the EPS |

**R1 behaviour.** SOH is a static scenario parameter, so `E₀ = SOC₀ · E_eff` and capacity does not change during a run. Nothing is clamped silently. Reaching a window limit produces curtailed or unmet power, located as an event (13.6).

**Capacity change events (specified now, implemented with fault injection in R2).** Two kinds, never confused:

1. **Recalibration** (a better estimate of `E_eff`): the physical stored energy `E` does not change, so SOC is recomputed. If `E` exceeds the new window maximum, the excess is booked as *reclassified energy above the usable window*. It is still in the cells; it is neither heat nor a loss.
2. **Physical capacity loss** (e.g. an isolated cell string): the energy held in the lost fraction, `E · (1 − E_eff,new/E_eff,old)`, leaves the usable state and is booked as *isolated energy*, with SOC preserved. It is not heat unless a separate dissipative fault is specified.

The legacy AutonomousEV behaviour (clamp the excess) resembles case 1, and the private Gamyaa model's (preserve SOC) is case 2. The ledger carries both terms, so energy closure holds in either case.

## 13.4 Attitude conventions

**Body frame.** Origin at the geometric centre. +Z along the long (340.5 mm) axis, towards the end cap carrying the UHF antenna. +X and +Y are the outward normals of two adjacent long faces. Right-handed. The six faces are ±X, ±Y (cells, 0.018 m² active each) and ±Z (no cells).

All modes are **kinematic**: the attitude is prescribed by the mode, with no torques or dynamics (rigid-body dynamics is R3). Each mode defines the complete rotation `R_body→ECI`, whose columns are the body axes in ECI:

| Mode | +X | +Z | +Y | Notes |
| --- | --- | --- | --- | --- |
| `sun-face` | `ŝ` | unit(`ĥ − (ĥ·ŝ)ŝ`) | `Z × X` | One long face normal to the Sun. Roll about the Sun line is fixed by putting the long axis as close to the orbit normal as possible. Fallback when `|ĥ·ŝ| > 1 − 10⁻¹²`: use the ECI axis least aligned with ŝ. |
| `sun-edge` | `(ŝ − b)/√2` | as `sun-face` | `(ŝ + b)/√2` | `b = Z × ŝ`. Two adjacent long faces at 45° to the Sun. |
| `nadir` | `−r̂` | unit(`v − (v·X)X`) | `Z × X` (= orbit normal for a circular orbit) | +X face looks at Earth, long axis along track. |
| `inertial` | ECI X | ECI Z | ECI Y | Fixed in inertial space. |
| `tumbling` | — | — | — | **Statistical, not a trajectory.** For a convex body in uniformly random orientation, the mean projected area is a quarter of the surface area (Cauchy), so each face's direct-sun factor is taken as 1/4. The renderer shows an illustrative rotation labelled *"illustrative rotation; power uses the orientation average"*, and the trajectory carries `attitudeIsStatistical: true`. |

The **same** rotation (stored as a quaternion in the trajectory) drives solar power, thermal absorption and the 3D rendering. The renderer never computes attitude itself.

## 13.5 Sun and β-angle scenario modes

`environment.sunModel` selects exactly one:

1. **`ephemeris`.** Sun direction from the USNO formulae at `epoch + t`; β follows from the geometry; `betaAngle` must be `null`.
2. **`beta`.** An analytical experiment. With the ascending-node direction `P̂ = [cos Ω, sin Ω, 0]`, `Q̂ = ĥ × P̂`, the Sun is fixed at `ŝ = cos β · P̂ + sin β · ĥ`, so orbit noon falls at argument of latitude u = 0. Irradiance is constant (`scaleIrradianceWithDistance` must be `false`).

Contradictory combinations are rejected by the validator, not reconciled silently. **`simulation.eclipseOverride`** replaces the geometric shadow with a window of the given length centred on orbit midnight. It is reported in every result as `eclipseModel: "artificial override"` and labelled wherever it is shown. Albedo is zero inside that window.

Limitation stated in the spec: L1 has no J2, so the orbit plane does not precess. In `ephemeris` mode over several days, β is therefore less realistic than the Sun direction suggests (at 51.6° and 500 km the real node regresses by several degrees per day). The reference scenarios use `beta` mode for this reason.

## 13.6 Event handling

| Event | R1 policy | Located or sampled |
| --- | --- | --- |
| Simulation clock | base grid `t_k = k·Δt`; sub-steps split at events | — |
| Eclipse entry and exit | bisection on the shadow function to ≤ 1 ms, then split | **located** |
| Artificial eclipse window | same bisection to ≤ 1 ms on the window edge; an override of a full period or more is permanent shadow | **located** |
| Payload windows, ground-contact windows | known in advance, inserted exactly | **located** |
| Battery window limits (SOC_min, SOC_max) | crossing time from the linear energy change within the sub-step, then split | **located** (within the sub-step's averaged-power approximation) |
| SOC thresholds (reserve, safe entry, recovery) | as above | **located** (same approximation) |
| Recovery dwell timer | breakpoint scheduled at `t_recovery + dwell`; safe mode exits there if SOC stayed above the recovery threshold | **located** |
| Heater thermostat | evaluated at the start of each sub-step, like a periodic firmware control loop | **sampled** (delay ≤ Δt; stated in the model card) |
| Fault events | not in R1; the breakpoint mechanism is ready | — |
| Telemetry sample times | the trajectory holds every sub-step boundary; uniform-rate telemetry is produced by a resampler (zero-order hold for discrete states, linear for continuous) | — |

*Averaged-power approximation:* within one sub-step, array power is replaced by its Simpson-rule mean (the shadow state is constant inside a sub-step, because shadow events split steps). Battery energy is then linear in time inside the sub-step, which makes threshold crossings exact **for that approximation**. A convergence test halves Δt (10 → 5 → 2.5 s) and checks that event times, final SOC and the energy ledger converge. The documentation never calls these events "exact" without this qualification.

## 13.7 Independent verification

- **Golden expected values come from `scripts/generate_fixtures.py`.** It is a separate, standard-library-only program that **does not import either implementation**. It uses closed forms in an orbit-plane formulation (trigonometry in u and β), not the ECI vector and matrix route of the engines. Each fixture records its derivation, tolerance and justification.
- **Cross-runtime fixtures** (a TS trajectory stored and replayed by Python) are labelled *agreement tests*. They show that the two implementations match; they are not independent verification.
- **Tolerances:** relative for magnitudes, absolute for quantities that can be zero (e.g. power behind a panel: absolute 1e-12 W; energy closure: absolute 1e-9 Wh). They are written into the fixture before the engines run against it and are never loosened to obtain a pass.
- **Property-based tests:** fast-check (TS) and Hypothesis (Python), covering SOC within the window, non-negative powers, both forms of the ledger identity, and unit-vector norms.

## 13.8 Maturity and wording

R1 target: **M2, integrated simulation**. Product wording: *CubeTwin — Digital Twin Research Platform*. Every surface that mentions maturity states: "An operational, asset-specific Digital Twin requires data from an identified physical asset, synchronization and validation for a stated purpose. A physical connection alone does not establish predictive accuracy."

## 13.9 Heater coupling in a one-node model (found while implementing R1.1)

**Problem.** The first integrated runs had the battery heater thermostat (on below 0 °C) reading the one-node temperature, which is the whole-spacecraft mean. A 1 W heater cannot measurably warm a 3600 J/K node that radiates about 40 W, so in nadir attitudes the heater ran for about 95 % of the time and turned an otherwise energy-positive reduced-power plan negative. In reality a battery heater warms a small, insulated battery, so heater duty depends on the battery's own heat leak. A one-node model cannot represent that, and it overstates heater energy.

**Decision.** `thermal.heaterEnabled` is `false` in the reference mission. The flagship energy narrative therefore rests on attitude, battery and load, which L1 models credibly. The heater and thermostat stay in the model (sampled thermostat, load and heat coupling). They can be enabled only as a labelled illustration of thermal–electrical coupling, with the caveat above. Realistic heater energy waits for the L2 battery node. The node temperature is still computed and shown in every scenario, with its fidelity label.
