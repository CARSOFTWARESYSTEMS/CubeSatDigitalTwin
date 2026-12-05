# H0 · Behavioural model strategy

Companion documents: [H0-HARDWARE-FIDELITY-AUDIT](H0-HARDWARE-FIDELITY-AUDIT.md) (reference keys in brackets are defined in its §8), [H0-REFERENCE-HARDWARE-ARCHITECTURE](H0-REFERENCE-HARDWARE-ARCHITECTURE.md), [H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md), [H0-BEHAVIORAL-MODEL-STRATEGY](H0-BEHAVIORAL-MODEL-STRATEGY.md), [H0-3D-ASSET-PIPELINE](H0-3D-ASSET-PIPELINE.md), [H0-IMPLEMENTATION-PLAN](H0-IMPLEMENTATION-PLAN.md).

4 December 2026 · Status: proposal for review. How component, subsystem and mission models are built, coupled and verified without forcing every physical process into one global time step, and without weakening the verified R1 engine.

## 1. Rules

1. **Model → state → visualization.** Every animated quantity (current, switch state, wheel speed, temperature, SOC) is an output of a model run. No pre-authored animation stands in for behaviour.
2. **The verified L1 engine is the mission baseline.** L1 stays the default, keeps its fixtures, and keeps passing its tests. New mission-level behaviour arrives as opt-in **L2** models with their own fixtures and a documented relation to L1.
3. **Fidelity is declared.** Each model card states its behavioural level (B0–B5), validity range, assumptions and verification. B5 is never claimed: CubeTwin has no measured asset data.
4. **Planned is not implemented.** A coupling that does not exist is shown as "planned (H*n*)" in the UI and documentation.
5. **Energy is accounted at every level.** Each model that moves energy reports a ledger that closes to a stated tolerance, as the L1 engine does.

## 2. Time scales and tiers

| Process | Time scale | Tier | Solver |
| --- | --- | --- | --- |
| Converter switching | 0.1–10 µs (f_sw = 500 kHz → 2 µs period) | C (component lab) | Piecewise-linear state equations per switch state; exact or RK4 sub-steps; ngspice cross-check (local) |
| Circuit settling, control loops | 10 µs – 10 ms | C/S | Averaged state-space models |
| MPPT perturb-and-observe | 1–100 ms per step | S | Discrete-time algorithm on averaged converter + cell model |
| Firmware tasks, watchdog | 1 ms – 10 s | S | Discrete-event simulation |
| Wheel and body dynamics | 0.1–100 s | S/M | RK4 rigid-body integration, multi-rate |
| Battery electrical (ECM) | 1 s – hours | S/M | RC states integrated exactly over each step |
| Thermal network | minutes – hours | S/M | Stiff network: implicit (backward Euler/Crank–Nicolson) or exponential integrator |
| Orbit and eclipse | 94.6 min period | M | L1 engine (verified) |
| Battery ageing | days – years | M | Empirical SOH model (later), separate from the electrical step |

**Tier C — component laboratories.** Focused experiments on one part or circuit (cell I–V, buck switching, inductor ripple, capacitor charging, MOSFET losses, ECM pulse test, wheel spin-up). They run on demand in a Web Worker for milliseconds to seconds of simulated time and never inside a multi-orbit run.

**Tier S — subsystem behavioural models.** Averaged converters, MPPT, BMS state machine, load-switch protection, FSW scheduler, ADCS loop, multi-node thermal. Valid over seconds to orbits.

**Tier M — mission models.** L1 (verified) plus L2 reduced-order options that take their maps and parameters from tiers C and S through explicit coupling interfaces.

## 3. Coupling interfaces

| Interface | Produced by | Consumed by | Approximation and its check |
| --- | --- | --- | --- |
| `ConverterMap` η(P_in, V_in, V_bat) and loss heat | Tier C switching model swept over the operating range (or averaged model with loss terms) | Tier S MPPT channel; Tier M L2 power path | Quasi-steady: switching period (2 µs) ≪ mission step (10 s). Test: averaged vs switching mean output power within 0.5 %; map interpolation error ≤ 0.2 % on a held-out grid |
| `CellIV` parameters (I_ph, I_0, n, R_s, R_sh at T_ref; temperature laws) | Tier C fit to published points | String model (S); L2 power (M) | Test: reproduces Vmp, Imp, Voc, Isc at 28 °C; temperature slopes within tolerance |
| `MpptTracking` efficiency | Tier S P&O run on the averaged chain | L2 power (M) | Tracking efficiency as a function of irradiance change rate; documented, tested |
| `CellECM` parameters | Tier C (pulse-test experiment on the model, or cited set) | Pack (S); L2 battery (M) | Exact RC integration; energy closure ≤ 1e-9 relative |
| `ThermalNetwork` nodes and conductances | Registry geometry and materials | L2 thermal (M) | Reduces to the L1 one-node result in the limit of large conductances (test) |
| `AttitudeState` (quaternion, ω, wheel momenta) | L2 dynamics (S/M) | L1/L2 solar incidence, comms geometry | Same frame conventions as L1; kinematic and dynamic modes are labelled differently |
| `LoadState` per channel | FSW scheduler and modes (S) | EPS distribution (S), L1/L2 load demand (M) | Event-located switching like the L1 runtime |

Coupling numerics: multi-rate operator splitting with the L1 hybrid runtime's event location (`runtime.hybrid.l1`) for discrete events. Each coupled L2 model documents its exchange step, the order of the splitting and a convergence test (halving the exchange step changes results by less than a stated tolerance).

## 4. Model catalogue

Each entry: equations · inputs/outputs · numerical method · verification · target level. Parameters live in versioned parameter files with provenance, as in R1.

### 4.1 Photovoltaic cell and string (H2)

- **Cell (single-diode):** I = I_ph − I_0 [exp((V + I R_s)/(n V_t)) − 1] − (V + I R_s)/R_sh, with V_t = kT/q.
- **Irradiance and angle:** I_ph = I_ph,ref · (G cos θ / G_ref) (the L1 cosine law); an angle-of-incidence loss term only with a cited source.
- **Temperature:** I_ph(T) and V_oc(T) from the published coefficients of the 4×8 cm 3G30-class cell (ΔIsc/ΔT +0.36 mA/°C, ΔVoc/ΔT −6.2 mV/°C at BOL) [AZUR-3G30-4x8].
- **Fit:** five parameters from Voc 2700 mV, Isc 520 mA, Vmp 2411 mV, Imp 504 mA and dP/dV = 0 at the maximum power point (method after [VILLALVA2009]); solved with Newton iterations or the Lambert-W explicit form.
- **String:** six cells in series share the current; each cell's voltage from its own I–V (own irradiance mask and temperature); bypass diode clamps a reverse-biased cell at −V_f (diode V_f ≤ 0.8 V at 620 mA as published for the assembly diode is the upper bound; the model uses a diode equation with a stated V_f parameter).
- **Outputs:** I–V and P–V curves, operating point, string power, per-cell dissipation.
- **Verification:** published points reproduced (Voc and Isc exact by construction, Vmp and Imp within 0.5 %); temperature slopes within 5 %; P = V·I; with uniform illumination the string P_mp = 6 × cell P_mp; partial-shading cases show the expected multiple local maxima; cross-runtime TS/Python.
- **Level:** B3 (component); B4 when coupled to the converter and mission.

### 4.2 Buck MPPT converter (H2)

- **Switching model:** state x = [i_L, v_C]; switch on: L di_L/dt = v_in − v_C − i_L(R_DS,hs + R_DCR), C dv_C/dt = i_L − i_out − v_C/R_ESR-path; switch off: L di_L/dt = −v_C − i_L(R_DS,ls + R_DCR); dead time optional (body diode). Solved per switching interval with matrix exponential or RK4 sub-steps; events at switch edges.
- **Averaged model:** ⟨v_sw⟩ = D v_in; same states without ripple; losses added explicitly: conduction I_rms² R, switching ½ V_in I (t_r + t_f) f_sw, gate drive Q_g V_g f_sw, inductor DCR, capacitor ESR.
- **Analytic checks:** ΔI_L = v_in D (1 − D)/(L f_sw); ΔV_C ≈ ΔI_L/(8 f_sw C) (+ ESR term); CCM/DCM boundary I_out = ΔI_L/2.
- **MPPT:** perturb and observe on the measured (modelled) input voltage and current, step size and period as parameters; also used in a commercial benchmark design [ISIS-ICEPS2] and as software MPPT in UPSat [UPSAT].
- **Outputs:** switch node voltage, inductor current, output ripple, efficiency, loss heat per part (L, Q, C), duty cycle, tracking trace.
- **Verification:** ripple within 2 % of analytic in CCM; averaged vs switching mean within 0.5 %; energy per period: input = output + losses within 1e-6 relative; reference netlist run in ngspice locally with results stored as a fixture (efficiency within 1 percentage point).
- **Level:** B3 (component and subsystem); B4 through the `ConverterMap` in L2.

### 4.3 Passive components and switches (H2 labs)

| Component | Model | Lab experiment |
| --- | --- | --- |
| Inductor | V = L di/dt; E = ½ L I²; DCR loss; saturation current as a limit flag (no nonlinear core model unless cited) | Step response and ripple vs L and f_sw |
| Capacitor | I = C dV/dt; E = ½ C V²; ESR loss; DC-bias derating only with a cited curve | Ripple vs C and ESR; RC charging |
| Resistor / shunt | V = I R; P = I² R | Shunt sensing resolution vs ADC bits |
| MOSFET | Switch: R_DS(on) when on, open when off, body diode, switching-time loss model; **no** device-physics simulation | Loss split vs f_sw; dead-time body-diode conduction |
| Diode (bypass, TVS, ORing) | Shockley equation with series resistance, or ideal-diode controller behaviour | Bypass activation under shading |

Semiconductor internals at L4 (die cross-sections) are conceptual drawings with a label; no behaviour is derived from them.

### 4.4 Battery cell, pack and BMS (H2)

- **Cell ECM (Thevenin, one RC):** dSOC/dt = −I/(3600 Q); dv₁/dt = −v₁/(R₁C₁) + I/C₁; V = OCV(SOC, T) − I R₀ − v₁; heat q = I² R₀ + v₁²/R₁ (entropic term optional, only with a cited coefficient). Integrated exactly for constant current over a step.
- **OCV–SOC:** decision HD11. Recommended: the LG M50 electrode open-circuit potentials from PyBaMM's `Chen2020` parameter set (BSD-3-Clause) [PYBAMM], combined over the cell's stoichiometry window into a full-cell OCV and cited to [CHEN2020] (GITT-measured, NMC811/graphite–SiOx 21700), labelled as a representative shape for the generic 18650. Alternative: a labelled parametric curve ("representative Li-ion shape, not a specific cell").
- **Parameters:** Q (2.8 Ah rated, HD3), R₀, R₁, C₁ as assumptions with stated ranges; optionally fitted to a cited dataset; PyBaMM's Thevenin model [PYBAMM] used locally as a cross-check of the implementation, not as a data source.
- **Pack:** 2S cells with capacity and resistance spread (seeded, deterministic), passive balancing, current limits.
- **BMS state machine:** idle, charging (CC/CV), discharging, balancing, faults (OV, UV, OC, OT, UT-charge), latched/recover; thresholds are parameters with provenance; protection FET states drive the circuit.
- **Degradation:** SOH as an input in H2 (as in L1); an empirical calendar/cycle ageing model later, with a cited source.
- **Coupling to L1/L2:** the ECM's terminal energy, losses and heat feed L2; a test compares L2 stored-energy change per orbit with L1 and reports the difference (expected: L2 lower by the resistive losses that L1 folds into η_c, η_d).
- **Verification:** charge conservation (Coulomb count vs integrated current); energy closure (ΔE_chem = E_terminal + heat) ≤ 1e-9 relative; pulse response matches the analytic RC solution; BMS transitions at thresholds located to the event tolerance.
- **PyBaMM option:** local-only Python lab (SPM/DFN) with reproduction instructions and result import; the browser shows that the full solver is not running in the browser.
- **Level:** B3 cell/pack, B2 BMS, B4 when coupled.

### 4.5 Power distribution and protection (H2)

- Regulators: averaged buck with efficiency map from 4.2 methods.
- Load switches: current limit, trip time, latch/retry state machine, fault flag; inrush as a stated transient model.
- Overcurrent experiment (brief example 07): inject a fault current on a channel → switch trips → OBC sees the flag (H3) → mode logic responds.
- Inhibits as in the architecture §5.7: deployment switches (INH-1, INH-2) between the bus and the distribution stage, RBF (INH-3) in the battery path, switched RF (INH-4) and antenna-release (INH-5) paths. A test checks the inhibit counts required by CDS 2.3.7 and 2.3.8, and a deployment-switch toggle resets the model to its pre-launch state (CDS 2.3.2.4).

### 4.6 Thermal network (L2, H4)

- C_i dT_i/dt = Q_ext,i + Q_int,i + Σ_j G_ij (T_j − T_i) + Σ_j σ A_i F_ij ε_eff (T_j⁴ − T_i⁴) − ε_i σ A_rad,i T_i⁴.
- Nodes (initial proposal, 13): four panels, two end plates, structure, battery, EPS, OBC, radio, ADCS, payload. Conductances from geometry and materials (k A/L for rods and spacers; contact conductance as a cited or labelled assumption). Internal radiation with simplified view factors (labelled).
- External loads per face: solar, albedo and Earth IR from the L1 environment model, now per face.
- Heat sources: converter, regulator and battery losses from tier S; radio RF fraction as in L1; heater from the BMS/EPS.
- Integration: implicit (stiff) with Newton for the T⁴ terms, or linearised radiation per step with a convergence test.
- Verification: steady-state energy balance closure; two-node analytic case; one-node limit equals L1; step-halving convergence.
- Rule: no temperature map is shown anywhere until this exists; afterwards only node temperatures are shown, on their nodes.

### 4.7 ADCS (L2, H3)

- Rigid body with wheels: J ω̇ = −ω × (J ω + h_w) − ḣ_w + τ_ext; q̇ = ½ Ω(ω) q (renormalised); wheel motor: J_w ω̇_w = k_t i − b ω_w − τ_c sign(ω_w) (friction terms only where justified), back-EMF k_e ω_w, electrical power from the motor equation.
- Magnetorquers: m = N I A (air coil) or with a core factor (rods); τ = m × B; geomagnetic field as a tilted dipole first (labelled), IGRF later.
- Sensors: Sun sensor I ∝ max(0, cos θ) + noise; magnetometer and gyro with bias and noise (SYNTHETIC).
- Control: PD/quaternion feedback for slews; B-dot detumbling; momentum dumping.
- Coupling: the dynamic attitude feeds the same face-illumination function L1 uses (example 04: wheel torque → attitude → solar generation).
- Verification: torque-free conservation of angular momentum and energy; single-axis slew vs analytic; saturation events; cross-runtime.
- L1 kinematic modes stay, and the UI never animates a rotation that the selected model did not compute.

### 4.8 OBC and flight-software behaviour (H3)

- Discrete-event model: periodic and sporadic tasks (period, execution time, priority), fixed-priority pre-emptive scheduling → CPU utilisation, response times (checked against rate-monotonic analysis), memory and storage counters, telemetry frames, watchdog timeout and reset.
- Fault logic (example 06): sensor dropout → driver returns "unavailable" → FDIR rule → mode change; every rule documented.
- Visual layers: HAL, drivers, RTOS, applications, telemetry, mode machine as diagrams bound to the event trace.
- Not claimed: firmware execution or instruction emulation.

### 4.9 Communications (H4)

- Link budget: P_rx = P_tx + G_tx + G_rx − L_fs − L_misc; L_fs = 20 log₁₀(4π d/λ); E_b/N₀ margin from system noise temperature and bit rate.
- Geometry: slant range and elevation need an Earth-fixed ground station, i.e. Earth rotation, which L1 does not model (no ECEF). H4 adds an Earth-rotation (ECEF) model as an L2 orbit extension; until then passes remain the L1 schedule and the UI says so.
- Antenna pattern: analytical dipole/turnstile patterns from a cited textbook [BALANIS2016], labelled as analytical (not measured, no spacecraft-body effects).
- Example 05: transmit window → radio power → reserve change (already in L1 as a load schedule; H4 adds the link-budget side).

## 5. The seven interactive chains (brief §23)

| # | Chain | Models needed | Phase | Today (R1) |
| --- | --- | --- | --- | --- |
| 01 | Solar incidence → solar output → EPS power → battery current → SOC | 4.1, 4.2, 4.4 (L2) | H2 | Partly: L1 cos θ → bus power → energy SOC (no current) |
| 02 | Battery internal resistance → terminal voltage → resistive heat → operating constraints | 4.4 | H2 | Planned |
| 03 | Converter duty cycle → output voltage and current | 4.2 | H2 | Planned |
| 04 | Reaction-wheel torque → angular momentum → attitude → solar generation | 4.7 + L1 solar | H3 | Planned (L1 attitude is kinematic) |
| 05 | Communication activity → radio power → energy reserve | L1 loads, 4.9 | H4 (link side) | **Implemented** (L1 pass schedule and loads) |
| 06 | Sensor dropout → firmware receives unavailable data → fault logic | 4.8, 4.7 | H3 | Planned |
| 07 | Overcurrent in the virtual circuit → protection responds | 4.5 | H2 | Planned |

## 6. Verification approach

- **Independent fixtures** as in R1: a Python generator that does not import the engine produces expected values for analytic cases (ripple, RC responses, rigid-body conservation, steady-state thermal balance).
- **Cross-runtime agreement** TS ↔ Python for every tier S and M model (rel 1e-9 where deterministic).
- **External reference solvers** run locally: ngspice for converter netlists, PyBaMM for battery models. Their outputs are stored as fixtures with the solver version, so CI and the browser never need the external solver.
- **Ledgers** at every level; L1 ledger unchanged.
- **L1 regression:** the full R1 suite (TypeScript and Python) must pass unchanged at every H milestone.
- **Honesty checks:** a test fails if a component card claims a model ID that has no implementation, or a behavioural level above its tests.

## 7. Where each model runs

| Model | Browser (TypeScript, worker) | Python reference | External (local only) |
| --- | --- | --- | --- |
| Cell, string, MPPT, averaged converter, ECM, BMS, protection, thermal network, ADCS, FSW scheduler, link budget | Yes | Yes (cross-runtime) | — |
| Switching converter lab | Yes (short horizons) | Yes | ngspice cross-check |
| Physics-based battery (SPM/DFN) | No (stated in the UI) | Optional lab | PyBaMM |

Solver choice follows decision HD8. No paid service, no cloud computation. Everything runs offline after installation.
