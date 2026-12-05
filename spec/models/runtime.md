---
id: runtime.hybrid.l1
name: Hybrid simulation runtime
version: 1.0.0
intended_use: Deterministic coupled simulation of the L1 models with located events and replayable trajectories
assumptions: [fixed base step with event splitting, sequential coupling with documented lags]
inputs: {parameters: reference-3u.json (+ overrides)}
outputs: {trajectory: samples at every sub-step boundary, events, ledger, metrics, provenance}
numerical_method: base grid t_k = k dt; Simpson-mean array power per sub-step; exact battery integration; RK4 thermal
limitations: [threshold events exact only within the averaged-power approximation; heater thermostat sampled]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [deterministic replay, convergence with dt, ledger closure, cross-runtime agreement]}
validation: {status: none}
---

# Hybrid runtime (L1)

**Clock.** Simulation time `t` in seconds from the epoch, independent of wall-clock and frame rate. Base grid `t_k = k·Δt`.

**Sub-step algorithm** for `[t₀, t₁]` (a base step, possibly shortened by events):

1. At `t₀`: evaluate the discrete state (mode, heater, payload and contact windows, shadow), the attitude and the loads.
2. Shorten `t₁` to the next known breakpoint: window edge, dwell completion or end of run.
3. Shadow: if the shadow state at `t₁` differs from `t₀`, bisect to ≤ 1 ms and set `t₁` to the event.
4. Array power: Simpson mean `P̄_bus = (P(t₀) + 4P(t_m) + P(t₁))/6` (the shadow state is constant on the sub-step).
5. Battery: request `P_b = P_load − P̄_bus`. If the unconstrained `E` would cross a window limit or an SOC threshold inside the sub-step, set `t₁` to the first crossing `t* = t₀ + (E_x − E₀)/Ė` and redo steps 4–5 on the shorter interval.
6. Integrate battery energy exactly; compute the electrical ledger terms.
7. Thermal: RK4 from `t₀` to `t₁`, geometry evaluated at each stage, electrical terms constant.
8. Record a sample at `t₁` (state, ledger rates, attitude quaternion, per-face values, provenance flags), plus events.

**Coupling and lags.** Order within a sub-step: environment → attitude → solar → loads/modes → EPS → battery → thermal → sensors. Temperature affects the next sub-step's heater decision (sampled, delay ≤ Δt); SOC affects mode only through located threshold events.

**Determinism.** No randomness in the L1 runtime. Identical parameters give a bit-identical trajectory within one runtime. Cross-runtime (TS vs Python) agreement is tested with tolerances (libm differences).

**Outputs and replay.** The worker returns the full trajectory. Seeking and scrubbing read stored samples (linear interpolation of continuous states, zero-order hold for discrete ones); no state is reconstructed by reversing an animation. A resampler produces uniform-rate telemetry labelled `origin: SIMULATED`.

**Limits.** Duration ≤ 14 days; duration/Δt ≤ 500 000.

**Verification cases.** Two runs give identical output (bit equality); results at Δt = 10, 5 and 2.5 s converge (event times, final SOC, ledger); ledger closure within absolute 1e-9 Wh per 24 h; TS vs Python agreement on all reference scenarios.
