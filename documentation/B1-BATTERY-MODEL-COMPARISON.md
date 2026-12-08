# B1 · Battery model comparison

Workstream B, gate B1 · 8 December 2026 · Status: comparison complete; no model deleted or silently replaced (decision D28). Canonical quantities: [spec/models/battery-quantities.md](../spec/models/battery-quantities.md). Interface: [spec/models/battery-subsystem.md](../spec/models/battery-subsystem.md).

| Aspect | Mission energy model `battery.energy.l1` | Circuit and BMS model `battery.thevenin.l2` | PyBaMM reference cell (research service) |
| --- | --- | --- | --- |
| Governing equations | dE/dt = η_c P_ch − P_dis/η_d in a SOC window; curtailed and unmet power reported | dSOC/dt = −I/(3600 Q); C1 dv1/dt = I − v1/R1; V = OCV(SOC) − I R0 − v1; BMS state machine | PyBaMM's own: Thevenin ECM, SPM, SPMe, DFN (Fickian diffusion, Butler–Volmer kinetics, electrolyte transport for SPMe/DFN) |
| Scope | Pack | Pack of two cells in series, per-cell states | One cell |
| Capacity | E_nom × SOH = 20 Wh (D5) | Q = 2.8 Ah per cell (HD3), seeded spread ±2 % | The parameter set's (e.g. `Chen2020`: 5 Ah) |
| Nominal energy | 20 Wh | Nameplate 20.16 Wh | Not applicable to CT-REF-3U |
| Stored energy | E (J), energy-based | ∫OCV dQ per cell; open-circuit content 20.844 Wh at SOC 1 | From the solution |
| Usable energy | 18 Wh (window 0.1–1.0) | Rate- and cut-off-dependent, e.g. 20.066 Wh at C/5 to 3.0 V per cell | From the solution |
| Voltage | Not modelled ("display only" 7.2 V) | Per cell and pack | Cell terminal voltage |
| Current | Not modelled | Pack current, positive in discharge | Positive in discharge |
| SOC definition | Energy-based | Charge-based per cell; pack = lowest cell | Charge-based (initial SOC input) |
| Initial conditions | SOC 0.8, SOH 1.0 (reference mission) | Per-cell SOC, RC state 0, BMS initial | Initial SOC |
| Charging | Power-limited (10 W), efficiency 0.95 | CC/CV 1.4 A to 4.2 V per cell, termination C/20 (research configuration) | Experiment steps (charge, hold) |
| Discharging | Power-limited (20 W), efficiency 0.95 | Current request; BMS under-voltage and over-current protection | Experiment steps |
| Efficiency / losses | Constant η | I²R0 + v1²/R1 per cell, exact ledger | From the model |
| Protection limits | SOC window only | OV/UV/OC/OT/UT-charge with hysteresis and latches (13 thresholds, assumptions) | Voltage cut-offs of the parameter set |
| Temperature | Spacecraft node (one-node thermal) | Isothermal input (sets BMS temperature limits) | Isothermal in B1 (lumped thermal disabled: convective default) |
| Parameters | `reference-3u.json` | `eps-l2.json`, OCV table | PyBaMM bundled set |
| Consumers | Mission engine: Eclipse Survival, Platform, Hardware Explorer telemetry, Keynote, lessons 14, 20, 21 | Lessons 16, 17, 24; **Battery Digital Twin** | **Battery Digital Twin** (local service) |
| Tests | Closed form, ledger, cross-runtime fixture (8 scenarios) | 15 TS + 8 Python ECM tests, PyBaMM Thevenin reference fixture, 14 twin tests | 10 service tests (all four levels run; failure handling) |
| Verification / validation | Numerically verified / none | Numerically verified / none | PyBaMM's own verification / none for CT-REF-3U |

## Findings carried from B0

- **P-01 (two models)**: both kept. The mission engine keeps L1; the twin runs L2 through the shared contract; L1 is available through the same contract as a backward-compatible adapter (`runMissionEnergy`, tested against the L1 closed form). Consolidation in the spacecraft (B5) only after verification, never silently.
- **P-02 (20 vs 20.16 vs 20.84 Wh)**: explained as three quantities; none chosen.
- **P-03 (SOC)**: both definitions kept, named in every channel and export, with an exact conversion.
- **P-04 (no voltage in L1)**: voltage and current come from L2; L1 reports them as unavailable.
