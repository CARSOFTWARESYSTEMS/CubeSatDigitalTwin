---
id: eps.balance-modes.l1
name: Electrical power balance, loads and mission modes
version: 1.0.0
intended_use: Bus power balance, load scheduling and safe-mode behaviour for mission energy studies
assumptions: [loads are constant powers per state, scheduled windows known in advance, single regulated bus, shunt dissipation of curtailed power]
inputs: {t: s, SOC: '-', T: K, schedule: windows}
outputs: {mode: nominal | payload | downlink | safe, P_load: W, P_RF: W, heater: on | off}
parameters: {loads: W, payloadDuty: '-', payloadPhase: '-', passesPerDay: 1/day, passDuration: s, firstPassOffset: s, reserveSoc, safeEntrySoc, recoverySoc, recoveryDwell: s, heaterPower: W, heaterOnBelow: degC, heaterOffAbove: degC}
numerical_method: discrete state machine evaluated at sub-step starts; thresholds and windows located as events
limitations: [no bus voltage model, no converter efficiency curve, ground contacts are scheduled rather than geometric (R3)]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [load sums per state, safe-mode hysteresis and dwell, payload deferral below reserve, thermostat hysteresis]}
validation: {status: none}
references: []
---

# EPS balance, loads and modes (L1)

**Schedules.** The payload window is open when `frac((t/T) − payloadPhase) < payloadDuty`. Ground contacts: `passesPerDay` windows of `passDuration` seconds, the first starting at `firstPassOffset`, spaced `86400/passesPerDay` s apart. All window edges are breakpoints.

**Mode logic** (evaluated at the start of every sub-step; transitions happen at located events):

```
safe-mode entry:  SOC falls through safeEntrySoc (located event), or SOC < safeEntrySoc at t = 0   → safe
safe-mode exit:   SOC rises through recoverySoc (located), then stays ≥ recoverySoc for recoveryDwell
                  (breakpoint at the end of the dwell; falling back below recoverySoc cancels the timer)
payload go/no-go: decided when each payload window opens: if SOC < reserveSoc (or safe mode is active)
                  the whole window is deferred. A running window continues unless safe mode is entered.
                  Deciding once per window avoids chattering at the reserve threshold.
mode label:       safe > downlink (contact window) > payload (window open, not deferred) > nominal
```

Located SOC events are processed with their direction (falling or rising) from the event itself, not by re-comparing SOC with the threshold, so a state that sits exactly on a threshold cannot be ambiguous.

**Loads (W)** with `obc`, `epsOverhead`, `adcsPointing`, `adcsSafe`, `radioReceive`, `radioTransmit`, `payload`, `heaterPower`:

| State | Load |
| --- | --- |
| not safe | obc + epsOverhead + adcsPointing + radioReceive (+ payload if payload active) (+ radioTransmit in a contact window) |
| safe | obc + epsOverhead + adcsSafe + radioReceive + safeBeaconDuty·radioTransmit |
| any | + heaterPower while the heater is on (only when `thermal.heaterEnabled`; off in the reference mission, 13.9) |

`P_RF = radioRfFraction · (transmit power actually served)`. The attitude follows `operations.attitude`, or `operations.safeAttitude` in safe mode.

**Heater thermostat.** On when `T < heaterOnBelow`, off when `T > heaterOffAbove`, otherwise unchanged. **Sampled** at each sub-step start (delay ≤ Δt), like a periodic firmware control loop; temperature crossings are not located.

**Bus balance.** `P_b = P_load − P_bus` goes to the battery model. Served load `P_served = P_load − unmet`. Curtailed power is dissipated by a shunt inside the spacecraft (heat).
