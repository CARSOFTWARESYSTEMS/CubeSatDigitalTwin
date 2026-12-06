---
id: eps.distribution.l2
name: Power distribution and protection — rail regulators, current-limited load switches, inhibit scheme and launch safety timers
version: 1.0.0
intended_use: Rail efficiency and VBAT input power for the L2 power path; load-switch current limiting, trips and fault flags for fault-injection experiments; inhibit counts and the pre-launch reset for the electrical safety checks (CDS Rev 14.1 §2.3–2.4)
assumptions: [regulators are forced-PWM synchronous bucks evaluated with the averaged model of buck-mppt.l2 at a regulated output and an ideal VBAT input, controller quiescent current from VBAT while enabled, load switches are quasi-static between events (output capacitor charging is fast against the fault timer), resistive loads, linear soft-start ramp for inrush, latch-off reset by an enable toggle, an illuminated array is assumed to energise the bus (converter self-start; conservative for the inhibit analysis), software-controlled switches are normally open and stay open while their controller is unpowered]
inputs: {regulator: {V_in: V, I_out: A}, load switch: {command, rail voltage: V, load resistance: ohm}, inhibits: {deployment switches, RBF, illumination, battery connection, software commands}, launch safety: {powered functions on or off over time}}
outputs: {regulator: {duty, input power, losses, efficiency, efficiency map}, load switch: {mode, current, output voltage, fault flag, trips, events, energy ledger, inrush peak}, inhibits: {energised functions, open inhibits per hazard}, launch safety: {hold-off events, pre-launch reset}}
parameters: {regulators: spec/parameters/eps-l2.json, loadSwitches: spec/parameters/eps-l2.json, safety: spec/parameters/eps-l2.json}
numerical_method: regulator operating point in closed form (duty from the averaged inductor balance, iterated on the ripple); load-switch and timer events at exact times inside each step (inputs constant over a step); inhibit analysis by path enumeration from each source
operating_range: {V_in: 6.0–8.4 V, regulator load: 1 µA–1.5 A, load-switch step: any (events are exact)}
limitations: [no regulator transient response or PFM light-load mode, no thermal derating of the switches (H4), no switch-node or inrush waveform beyond the linear soft-start model, no RTC (CDS 2.3.3) modelled, the OBC side of the fault flag (H3) is not modelled yet]
verification: {status: G2 verified 2026-12-06 (TypeScript and Python test suites; switching-model and analytic references; CDS Rev 14.1 text), cases: [regulator power balance, regulator vs switching model at four operating points, efficiency-map shape, load-switch operating point, latch-off trip timing and enable-toggle reset, auto-retry period and recovery, short overload without trip, energy closure, inrush below each channel's limit, launch configuration de-energised, inhibit counts for RF and deployables, RBF cuts all power in 16 configurations, H0-draft finding, on-orbit command paths, hold-off timer events, pre-launch reset, cross-runtime agreement]}
validation: {status: none}
references: [CDS14.1, SOA-POWER]
---

# Power distribution and protection (L2)

Implements [H0-BEHAVIORAL-MODEL-STRATEGY §4.5](../../documentation/H0-BEHAVIORAL-MODEL-STRATEGY.md) for the reference design's distribution stage ([architecture §5.1, §5.3, §5.7](../../documentation/H0-REFERENCE-HARDWARE-ARCHITECTURE.md)). TypeScript `packages/core/src/eps/{regulator,load-switch,inhibits}.ts`; Python `python/cubesat_twin/eps/{regulator,load_switch,inhibits}.py`; parameters in `spec/parameters/eps-l2.json` (`regulators`, `loadSwitches`, `safety`). Registry parts: regulators `eps:U501`/`eps:U502`, load switches `eps:U601`–`eps:U606`, deployment switches `structure/deploy-switch-1`/`-2`, RBF `structure/rbf`, burn-wire switch `obc:Q1`.

## Rail regulators (5 V and 3.3 V)

Synchronous bucks from VBAT (1 MHz, 4.7 µH, 2 × 22 µF; integrated 100/60 mΩ switches; assumptions in the parameter file). The voltage loop holds the output at its set point; at steady state i_L = I_out and the duty follows from the averaged inductor balance of [buck-mppt.l2](buck-mppt.md) (`averagedAtOutputVoltage`), with the same loss terms. VBAT supplies the power stage, the gate drive and the controller's quiescent current:

```
P_in = V_in ⟨i_hs⟩ + 2 Q_g V_g f_sw + V_in I_q,     η = V_out I_out / P_in
```

Forced PWM keeps switching at no load, so gate drive, ripple conduction and quiescent current dominate below about 50 mA. The **efficiency map** (`regulatorMap`) is computed, not interpolated, over V_in 6.0–8.4 V and I_out 5 mA–1.5 A.

| Rail, load | 6.0 V | 7.4 V | 8.4 V |
| --- | --- | --- | --- |
| 5 V, 0.46 A (ADCS pointing + payload) | 96.2 % | 95.9 % | 95.8 % |
| 5 V, 0.10 A (ADCS safe, payload off) | 92.4 % | 91.6 % | 91.0 % |
| 3.3 V, 0.12 A (OBC) | 89.9 % | 89.2 % | 88.6 % |
| 3.3 V, 5 mA | 30.2 % | 28.5 % | 27.5 % |
| Peak over the map | 5 V: 96.2 %; 3.3 V: 94.4 % | | |

## Load switches LSW1–LSW6

| Channel | Load | Rail | Limit | On fault |
| --- | --- | --- | --- | --- |
| LSW1 | OBC | 3.3 V | 0.5 A | auto-retry |
| LSW2 | ADCS | 5 V | 0.5 A | latch off |
| LSW3 | Payload | 5 V | 0.8 A | latch off |
| LSW4 | UHF transceiver (inhibit INH-4) | VBAT | 1.2 A | latch off |
| LSW5 | Battery heater | VBAT | 0.4 A | latch off |
| LSW6 | Sensors | 3.3 V | 0.3 A | auto-retry |

Retry on the OBC and sensor channels so a transient fault cannot leave the spacecraft without its computer; latch-off elsewhere so the OBC decides (H3) whether to re-enable a faulted load.

**Operating point** with a resistive load R: I = V/(R_on + R) if that is within the limit, otherwise I = I_lim and V_out = I_lim R (a dead short gives V_out = 0); the switch dissipates (V_rail − V_out) I.

**State machine:** off → on (enable) → limiting (overload) → tripped (latch) or retry-wait (retry) after the fault delay (8 ms) in limit; the fault flag asserts at the trip. A retry channel switches on again after 0.25 s and clears its flag when it comes up without limiting; a latched channel resets when its enable is toggled. Trips, retries and recoveries happen at their exact times inside a step. **Ledger:** rail energy = switch dissipation + load energy (test 1e-12).

**Inrush (stated transient model):** the switch ramps its output linearly over the soft-start time t_ss = 1 ms, so the peak current is C_load V/t_ss + V/R at t = t_ss. With 47 µF at each electronic load (1 µF at the heater) every channel's peak at its nominal load and the highest rail voltage stays below its limit (LSW4 at 8.4 V: 1.04 A of 1.2 A).

## Inhibits (CDS Rev 14.1 §2.3) — HW-A as reviewed in H2

The circuit is a set of series devices from the power system (battery assemblies **and solar cells**, CDS 2.3.1.1) to each powered function. A function is energised when a source reaches it through closed devices; the battery protection inside the pack stays powered (2.3.1.2, 2.3.6). An inhibit is a physical device between a power source and a hazard (2.3.7.1); timers are never counted (2.3.7.2).

```
battery (BMS FETs) ─┐
solar → MPPT ×4 ────┴─ VBAT bus ── INH-3 RBF ── INH-1 deploy sw (high) ── INH-2 deploy sw (return) ──┬── EPS MCU, regulators
                                                                                                      ├── LSW1–3, 5, 6 → loads
                                                                                                      ├── LSW4 = INH-4 → UHF transceiver
                                                                                                      └── obc:Q1 = INH-5 → antenna release
```

Software-controlled switches are normally open and close only while commanded and while their controller is powered (the EPS MCU for the load switches; the OBC for the RF switch INH-4 and the burn-wire switch INH-5).

| Check | Result |
| --- | --- |
| Launch configuration (switches actuated, RBF removed, dark, nothing commanded) | no powered function energised; battery protection powered |
| RF transmission (2.3.7) | INH-1, INH-2, INH-4 open: 3 independent inhibits (3 required) |
| Deployable release (2.3.8) | INH-1, INH-2, INH-5 open: 3 (3 required); also with every software command set |
| RBF inserted (2.3.5) | nothing energised in all 16 combinations of deployment switches, illumination, battery connection and commands |

**Review finding (H2).** The H0 draft of architecture §5.7 placed the RBF in the battery path. Because the solar cells are part of the power system (2.3.1.1) and the MPPT outputs join the bus downstream of the battery, an illuminated array would energise the EPS MCU with the RBF inserted and the deployment switches released, so the RBF would not cut all power (2.3.5). The model therefore moves INH-3 into the main power path in series with the deployment switches; the draft topology is kept (`HW_A_INHIBITS_H0_DRAFT`) and a test shows the difference. This change needs the product owner's confirmation at the H2 review gate.

## Launch safety timers and the pre-launch reset

Timers run from the moment the powered functions are energised (deployment): deployables are enabled after 30 min (CDS 2.4.4) and RF transmission after 45 min (2.4.5); both events are located at their exact times inside a step. Burn-wire commands are refused before the deployables hold-off. When the deployment switches toggle (the powered functions lose power), the model resets to the pre-launch state (2.3.2.4): timers cleared, every software command open; the antenna's physical deployed state is kept.

## Verification

| Case | Reference | Bound | Achieved |
| --- | --- | --- | --- |
| Regulator P_in = P_out + losses + quiescent (both rails, 3 × 4 points) | identity | 1e-12 relative | — |
| Regulator vs switching model: 5 V 7.2 V 0.5 A, 3.3 V 8.4 V 1.0 A, 5 V 6.0 V 1.5 A, 3.3 V 6.6 V 0.2 A | switching model of buck-mppt.l2 (G2 against ngspice) at the averaged duty | mean output 0.5 %, efficiency 0.5 pp, output power 1 % | — |
| Efficiency map: < 50 % at 5 mA, peak at 0.2–0.75 A, monotone either side, falls with V_in | property | — | — |
| Load-switch operating point (nominal, overload, short, open) | analytic | 1e-15 | — |
| Latch-off: limit at 0.100 s, trip at 0.108 s, stays off with the flag, enable toggle resets | exact event times | 1e-12 s | — |
| Auto-retry under a short: trips every 0.258 s, recovers at the retry after the short clears | exact event times | 1e-12 s | — |
| 5 ms overload on an 8 ms fault delay: limited, no trip | property | — | — |
| Rail energy = switch + load energy | ledger | 1e-12 relative | — |
| Inrush peak below the limit on every channel | design check | — | LSW4 1.04 A of 1.2 A |
| Inhibit checks above, the H0-draft finding, on-orbit command paths | CDS Rev 14.1 §2.3.1–2.3.8 | — | — |
| Hold-off events at 1800 s and 2700 s; reset and restart after a toggle; burn-wire refused before the hold-off | CDS Rev 14.1 §2.3.2.4, 2.4.4, 2.4.5 | 1e-9 s | — |
| TypeScript ↔ Python: regulator maps, two load-switch runs, inhibit counts, safety events | `spec/fixtures/crossruntime-eps.json` | 1e-9 relative; events 1e-12 s (switch), 1e-9 s (timers) | — |

## Credibility card

- **Level:** B3 (regulators, load switches); B2 (inhibit logic and timers); B4 when coupled in the L2 power path (H2 step 6).
- **Verification:** G2 (two runtimes; switching-model and analytic references; the CDS text for the safety requirements).
- **Validation:** none. Component values are representative class values (assumptions in the parameter file); the inhibit placement is a design study, not a launch-provider review.
- **Use:** teaching distribution, protection and launch safety; design exploration. Not a substitute for a launch provider's safety review.
