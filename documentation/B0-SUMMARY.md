# B0 · Battery Digital Twin: existing implementation audit and baseline

Workstream B (CubeTwin — Battery Digital Twin), phase B0 · 8 December 2026 · Status: **for review before B1**. Audit and baseline only: no product code, parameter, model, fixture or page was changed. Nothing has been committed, pushed or deployed.

*Physics-Based Battery Engineering, Simulation & Experimental Research.* The brief's gates R0–R6 are named **B0–B6** here, because the project's current release is already called R1.

## What B0 found

1. **The existing Battery Pack is a complete 2S1P pack with its own BMS**, not a cell or a module: two 18650-format cells (2.8 Ah, 3.6 V, assumptions with no part number) on a PC/104-outline carrier board with a monitor/protector, back-to-back protection FETs, fuse, shunt, passive balancing, film heater, two thermistors and stack headers; 33 registry records under `battery`. "One to four batteries" therefore means one to four instances of this pack, each keeping its cells and BMS ([inventory](B0-BATTERY-HARDWARE-INVENTORY.md) §1, §5).
2. **The geometry is good and should be reused unchanged.** Package-accurate parts, lathe-profiled cans, welded strips, cradles and taped thermistors already read as hardware; deep links, the inspector and the tree work on desktop and phone. Missing: the cell's internal construction (a conceptual record with no geometry) and a cell section view.
3. **The registry netlist does not close the power path.** The series strip carries no net, the fuse input does not meet the cell, the cell stack never reaches the shunt and protection FETs, and the FET gates are absent. Any current animation must wait for this correction (inventory §6, correction C-01).
4. **Two verified battery models run side by side and disagree.** Eclipse Survival, the Platform, the Explorer and the Keynote use the L1 energy reservoir (20 Wh, constant 95 % efficiencies, energy-based SOC, no voltage); the lessons use the L2 Thevenin ECM with BMS (charge-based SOC, voltage, 20.84 Wh chemical energy at full charge). Both are numerically verified; neither is experimentally compared ([physics](B0-BATTERY-PHYSICS-AUDIT.md) P-01 to P-04).
5. **More exists than the registry admits.** The ECM, CC/CV charging, BMS faults with hysteresis, balancing, SOC estimation (EKF), ageing with Monte Carlo uncertainty and a coupled battery thermal node are implemented and tested; the registry still says "Planned (H2)" (P-06). Data is consistent with one exception: the balancing resistor is 39 Ω on the hardware and 47 Ω in the model (P-05).
6. **Everything ships static; there is nowhere to run Python.** The hosted site, the embedded host snapshot and the Mac app are static (the Windows app is deferred, D27). The brief's PyBaMM service is a new tier; the plan keeps the browser ECM as the always-available model and adds PyBaMM through a local service first ([architecture](B0-BATTERY-SOFTWARE-ARCHITECTURE-AUDIT.md) §5).
7. **PyBaMM 26.11.0.1 works here, but describes other cells.** ECM, SPM, SPMe and DFN (with lumped thermal, CC/CV, SEI and plating) all solve in under a second for one cell; none of the 19 bundled parameter sets is a 2.8 Ah 18650, and the lumped thermal option assumes convection by default (physics §7).
8. **CI has been red since at least 6 December, so the e2e suite has not been running.** Windows fails two "file is current" tests (probably line endings); the e2e job is skipped as a result; locally the e2e suite stops on a stale selector. Both predate this workstream and are entry tasks for B1 ([baseline](B0-REGRESSION-BASELINE.md) §3).

## Baseline at `6ee7551`

Typecheck pass · TypeScript **521 passed, 1 skipped by design, 0 failed** · Python **170 passed** · production build pass (0 warnings) · lab ZIP byte-identical across two builds · e2e **fails (pre-existing)** · browsers: 6 of 8 profiles clean on all 10 pages, Android phone and tablet 9/10 (Keynote toolbar over the menu, pre-existing and made worse by the wider EV.ENGINEER™ logo of 8 Dec) · hardware scenes 60 fps, flicker at doc 19's post-fix values · eight Eclipse Survival scenarios pinned with their battery outputs.

## Decisions needed before B1 (full table: [plan §11](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md))

BD-01 where PyBaMM runs (recommend a local research service first) · BD-02 authoritative pack energy (keep L1 20 Wh) · BD-03 complete the pack netlist · BD-04 balancing resistor (39 Ω) · BD-05 external names in existing content (keep existing; neutral wording in new work) · BD-06 rename the Platform "Live" chip · BD-07 multi-pack rules (parallel on a test bench; series disabled until ratings exist) · BD-08 PyBaMM parameter set (published set, labelled "not this battery") · BD-09 route `/subsystems/battery` · BD-10 fix CI and e2e first · BD-11 fix the Keynote phone overlap separately.

## Documents

| Document | Contents |
| --- | --- |
| [B0-BATTERY-HARDWARE-INVENTORY](B0-BATTERY-HARDWARE-INVENTORY.md) | Hierarchy, brief §5 mapping, 34-record engineering inventory with classification, configuration unit, netlist analysis, visual realism, missing specifications |
| [B0-BATTERY-PHYSICS-AUDIT](B0-BATTERY-PHYSICS-AUDIT.md) | Models, equations, sign conventions, thermal boundaries, 15 findings, energy accounting, maturity, fixtures, PyBaMM probe |
| [B0-BATTERY-SOFTWARE-ARCHITECTURE-AUDIT](B0-BATTERY-SOFTWARE-ARCHITECTURE-AUDIT.md) | Layers, state flow, reuse candidates, gaps against brief §19, deployment constraint, rendering stability, breakpoints, conventions |
| [B0-BATTERY-COMPONENT-TRACEABILITY](B0-BATTERY-COMPONENT-TRACEABILITY.md) | Component → geometry, parameters, models, telemetry, UI, tests, documents; brief requirement → coverage → gap → gate |
| [B0-REGRESSION-BASELINE](B0-REGRESSION-BASELINE.md) | Environment, results, pre-existing failures PF-01 to PF-05, browser, rendering and numerical baselines, regression protocol |
| [B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md) | Entry tasks, architecture, contract, multi-pack rules, fidelity levels, provenance labels, gates B1–B6, experiments, UI, corrections, risks, decisions |
| [B0-ASSUMPTIONS-AND-LIMITATIONS](B0-ASSUMPTIONS-AND-LIMITATIONS.md) | 51 assumptions with class and replacement evidence, 12 limitations, "not specified" list, rules |

Evidence: [evidence/b0/](evidence/b0/) (test reports, browser, performance and flicker baselines, PyBaMM capability, visual references). Probe script: [b0/pybamm_capability_probe.py](b0/pybamm_capability_probe.py).
