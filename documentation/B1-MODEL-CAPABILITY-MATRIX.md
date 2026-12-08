# B1 · Battery model capability matrix

Workstream B, gate B1 · 8 December 2026 · From the model descriptors in `packages/core/src/battery-twin/contract.ts` (`availability()`, tested) and the research service's `/v1/capabilities`. "—" means **unavailable**: the model does not compute it and the twin does not show it.

| Quantity | Mission energy (L1) | Circuit and BMS (L2) | PyBaMM ECM | PyBaMM SPM | PyBaMM SPMe | PyBaMM DFN |
| --- | --- | --- | --- | --- | --- | --- |
| Pack voltage / current / power | — | ✓ | — | — | — | — |
| Cell voltage / current | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| SOC, charge-based | — | ✓ | — | — | — | — |
| SOC, energy-based | ✓ | ✓ (from the OCV table) | — | — | — | — |
| Stored energy | ✓ | ✓ | — | — | — | — |
| Heat generation | ✓ (conversion loss) | ✓ (I²R0 + v1²/R1) | — | — | — | — |
| Temperature | — (spacecraft node in the engine) | — (input) | — | — | — | — |
| BMS state, FET state, balancing | — | ✓ | — | — | — | — |
| Events | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Energy ledger | ✓ | ✓ | — | — | — | — |
| Electrode surface concentration | — | — | — | ✓ | ✓ | ✓ |
| Electrolyte concentration | — | — | — | — | ✓ | ✓ |
| Curtailed / unmet power | ✓ | — | — | — | — | — |

| Property | Mission energy (L1) | Circuit and BMS (L2) | PyBaMM levels |
| --- | --- | --- | --- |
| Class | cubetwin-mission-energy | cubetwin-circuit-bms | pybamm-reference-cell |
| Runs in | Browser (Web Worker) | Browser (milliseconds per run) | Local research service |
| Scope | Pack | Pack (2S, one BMS) | One reference cell |
| Protocols | Bus power | Discharge, charge, CC/CV, rest, load profile | Discharge, charge, hold, rest |
| Parameter set | Mission budget values | CT-REF-3U reference design assumptions | `ECM_Example` (ECM), `Chen2020` (SPM, SPMe, DFN) |
| Relation to the hardware | Mission assumption | The CT-REF-3U pack's reference design | None established |
| Maturity | Numerically verified | Numerically verified | Solver verified upstream; not compared with CT-REF-3U data |
| Disabled in B1 | — | — | Lumped thermal (convective default), degradation, pack |

Maturity words follow the directive: geometry available · behaviour implemented · numerically verified · experimental comparison available · experimentally validated · physically connected. **No battery model of CT-REF-3U is experimentally compared, experimentally validated or physically connected.**
