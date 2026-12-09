# B2 · Battery Digital Twin implementation report — multi-pack virtual laboratory bench

Workstream B, gate B2 (one to four complete packs in parallel) · 9 December 2026 · Status: **implemented and verified locally; submitted for review. B3 has not started** (directive §26). Follow-up fixes after this report: [B2.1-REMEDIATION-REPORT](B2.1-REMEDIATION-REPORT.md) (heap retained across canvas remounts, corner controls on narrow screens, the full-screen button over the speed menu).

CubeTwin — Battery Digital Twin: one to four complete CT-REF-3U battery packs operated in parallel on a **virtual laboratory bench**. **Prototype with verified numerical capabilities: not experimentally validated, not physically connected.** P1 is the spacecraft pack; P2–P4 are further instances of the same reference design on the bench. The bench is never presented as an approved parallel wiring design.

Companion documents: [network model specification](../spec/models/battery-network.md) · [battery subsystem interface](../spec/models/battery-subsystem.md) · [bench export schema](../spec/datasets/battery-network-run.schema.json) · [B2-LIIONPACK-EVALUATION](B2-LIIONPACK-EVALUATION.md) · [B1-IMPLEMENTATION-REPORT](B1-IMPLEMENTATION-REPORT.md) · decisions D28 and D29 in [10-RISKS-AND-DECISIONS](10-RISKS-AND-DECISIONS.md) · evidence in [evidence/b2/](evidence/b2/)

## 1. Status by capability

| Capability | Status |
| --- | --- |
| BD-05 (external names) and BD-09 (route) decided and recorded | **Recorded** as D29 |
| One to four complete packs, parallel only; series rejected | **Fully implemented, tested** (`validateNetworkConfig`) |
| Independent per-pack state (cells, RC, BMS, protection, balancing, ledger, events) | **Fully implemented, tested**; no shared mutable state |
| Network solver (KCL/KVL, branch currents, bus voltage, redistribution, all isolated) | **Fully implemented, numerically verified** against closed-form networks and a continuous-time reference |
| Per-pack BMS interaction (isolation, re-solve, cascades, simultaneous events) | **Fully implemented, tested**; no automatic reconnection after under-voltage |
| Aggregate and individual energy and SOC (internal transfers separated) | **Fully implemented, tested** |
| Connection estimate (packs at different voltages): warning before the run | **Implemented, tested** (closed form; agrees with the run) |
| Bench export (CSV, JSON; versioned schema; reproducible from the file) | **Fully implemented, tested**; browser values traced to Node |
| UI: pack count, aggregate view, pack comparison, bench and pack circuits, charts, ledgers, per-cell research inputs | **Fully implemented**; one pack keeps the B1 layout |
| Hardware: 3D bench of the same pack model, instance selection, instance deep links | **Fully implemented** |
| liionpack | **Evaluated, not adopted** ([evaluation](B2-LIIONPACK-EVALUATION.md)) |
| Direction-specific conduction of one open FET, precharge, interconnect resistance, reconnection inrush | **Not modelled** (unspecified hardware; limited as stated in §4) |
| Thermal model | **Not implemented**: isothermal; temperature is an input, heat generation is shown separately |
| 3D state overlays (B3), data import and calibration (B4), emulation and connection (B3, B6) | **Not implemented** |
| Experimental validation | **Not achieved**: no measured data exists |
| Windows CI | **Passed** on the merge push to `main` (with B2.1; run 48244698244) |
| Physical phones and tablets | **Unverified** (Playwright engines with device emulation only) |

## 2. Multi-pack engineering audit (what B2 builds on)

| Existing element | Use in B2 |
| --- | --- |
| Thevenin cell ECM, closed-form step (`eps/battery-ecm.ts`) | Reused unchanged per cell; the network adds the step-average terminal voltage V̄(I) = U(s₀…s₁) − I·R0 − v̄₁ and its analytic slope |
| BMS state machine and thresholds (`bmsEvaluate`, `REFERENCE_BMS`) | One instance per pack; thresholds unchanged and labelled a research configuration, not data of a BMS IC |
| Single-pack runner (`pack-twin.ts`) | **Unchanged.** One pack in the interface still runs it; the bench with one pack reproduces it bit for bit (5 cases) |
| Reference cell spread (`referencePack(seed)`) | Pack *n* uses seed 20261206 + (n − 1); identical cells optional |
| Corrected battery circuit v1 (documented, inferred, unspecified) | Unchanged per pack; the bench bus is drawn as a separate, explicitly virtual element |
| Registry hardware (`BoardModel`, `BatteryPack`) | Rendered once and cloned for P2–P4 (shared geometry, materials, textures); no new geometry |
| Canonical quantities (20 / 20.16 / 20.844 Wh; charge vs energy SOC; L2 pack SOC = lowest cell) | Kept per pack; bench quantities are new, separately named IDs |
| Subsystem contract v1 | Extended: model scope `bench`, model `battery.network.l2`, schema `cubetwin.battery-network-run/1` |

Single-pack physics files (`pack-twin.ts`, `eps/`) and the hardware renderer (`hardware/`, `CubeSat.tsx`, `SpacecraftStage.tsx`) are not modified (`git diff` empty).

## 3. Electrical network (summary; full specification in [battery-network.md](../spec/models/battery-network.md))

- **Unknowns per step:** bus voltage V and the branch current I_k of every connected pack (positive out of the pack). **KCL:** Σ I_k = I_bus (current mode) or V given (constant-voltage charge). **KVL:** every connected pack's step-average terminal voltage equals V. Branch currents are held within a step (zero-order hold), so the cell update is the existing closed-form step.
- **Solver:** Newton iteration with an exact linear network solve per iteration (KCL exact by construction); converged at max |V̄_k − V| ≤ 10⁻¹² V; a stalled iteration is accepted only at ≤ 10⁻⁹ V, otherwise the run stops with `solver-failure`. Measured: ≤ 3–5 iterations, KCL ≤ 1.3·10⁻¹³ A, KVL ≤ 10⁻¹² V.
- **Events:** BMS thresholds are located by bisection to 10⁻⁶ s with the network re-solved at each trial; at an event the affected pack's FETs change, the network is re-solved for the rest of the step, and events at the same instant are processed in pack order (deterministic).
- **Bench charger (CC/CV):** 1.4 A per connected pack; constant voltage holds the highest cell of any connected pack at 4.2 V per 1 s sub-step; terminates below 0.14 A per connected pack.
- **Not divided, not averaged:** current sharing follows from each pack's OCV, R0, RC state and capacity; no current is divided by N and no voltage is averaged (an identical-pack split of exactly I/N is a verified *result*, not a rule).

## 4. Pack compatibility and protection rules

| Rule | Behaviour |
| --- | --- |
| Pack count | 1 to 4 (at most 8 cells and 4 BMS); otherwise the run is `invalid` with the reason |
| Topology | Parallel only. Series is rejected: "FET ratings, isolation and the BMS architecture for a series string of packs are not specified (decision D28)" |
| Isolation | A pack is connected while **both** protection FETs are closed. With either open it carries no current in **either** direction, because conduction through an open FET (body diode) is unspecified. This is a stated limitation, not a modelled diode |
| Reconnection | Only when the pack's own BMS releases every fault. Under-voltage releases only under charge current, which an isolated pack cannot receive: an under-voltage-isolated pack stays isolated (tested) |
| Over-temperature, cold charge | Compared per pack with its hottest cell (over-temperature) and coldest cell (cold-charge block); thermistor placement is unspecified |
| Packs at different voltages | Paralleled at t = 0 with no precharge or current limiting (none is specified). A pre-run estimate (OCV behind ΣR0, first-step bus current, KCL) warns when a branch exceeds its over-current threshold; the run then trips as warned |
| Research inputs | Per-cell capacity 0.5–5 Ah, R0 5–500 mΩ, SOC 0–1, temperature −40–85 °C; recorded as user-defined research inputs, never as measurements |
| Bus current | Within ±10 A per pack; step durations multiples of the solver step; protocol ≤ 7 days |
| Not invented | No contactors, precharge circuits, isolation devices, ideal-diode controllers, FET on-resistance, interconnect resistance or bus capacitance |

## 5. Model extensions

| Addition | Where |
| --- | --- |
| `battery.network.l2` 1.0.0 (scope `bench`), `runNetwork`, `solveParallel`, `meanOcv` (cancellation-free OCV mean), `cellMeanVoltage`, `evaluatePackBms`, `connectionInrush`, `networkWarnings`, `validateNetworkConfig`, `resolvePacks`, `networkRunId` | `packages/core/src/battery-twin/network.ts` |
| CSV and JSON bench export, quantity definitions, sign convention | `network-export.ts`, `spec/datasets/battery-network-run.schema.json` |
| 3D bench (`BatteryBench`): clones of the registry pack, instance selection, isolated-pack pad, framing | `packages/three/src/BatteryBench.tsx` |
| Bench views: readout, pack comparison, bench circuit, charts, ledger, definitions, per-cell research inputs, instance-aware component state | `packages/experience/src/battery-twin/BenchViews.tsx`, `BatteryTwin.tsx`, `battery-twin.css` |

Aggregate quantities (new IDs, the per-pack L2 SOC is never replaced): `socBench` (charge each pack can deliver before its first cell is empty ÷ the sum of its smallest cell capacities), `socLowest` (lowest L2 pack SOC), `energySocBench`, `storedWh` and `connectedStoredWh` (open-circuit energy content of all packs and of the connected ones). Definitions with units and meaning are shown in the interface (*Bench quantities and assumptions*) and exported.

## 6. Numerical verification (`network.test.ts`, 30 tests; `network-export.test.ts`, 4)

| Case (directive §20) | Independent reference | Result |
| --- | --- | --- |
| 1 · Single-pack regression | The unchanged B1 runner | Bit-identical for discharge + rest, CC/CV, under-voltage, pulse profile, identical cells with 39 Ω |
| 2–4 · Two, three, four identical packs | Analytical: I_k = I_bus/N | Exact to 10⁻¹² A; each pack's energy equals the single pack at I_bus/N |
| 5 · Initial SOC mismatch (rest) | Continuous-time reference (instantaneous KVL, RK4 at 5 ms) | Current error < 10⁻⁴ A at 0.5 s steps; branch currents opposite to 10⁻¹² A; > 100 J moved pack to pack, < 10⁻⁶ J external; giver's and receiver's chemical energy balance the heat; the SOC gap closes monotonically |
| 6 · Internal resistance mismatch | Closed-form step-average split within one OCV segment | First step < 10⁻¹¹ A |
| 6 · Mixed mismatch under load | Continuous-time reference | Branch-current error 1.1·10⁻³ / 2.2·10⁻⁴ / 5.4·10⁻⁵ A at h = 5 / 1 / 0.25 s (first order, ratios > 3.5); SOC error < 10⁻⁸ |
| 7 · Capacity mismatch | Charge balance and the capacity ratio (2.0 Ah / 2.8 Ah = 0.71) | Charge delivered: total 3.6 Ah to 10⁻⁹ Ah; smaller-to-larger ratio between 0.60 and 0.76; the smaller pack ends below 0.8 × the larger pack's current; SOCs stay within 0.05 |
| Affine networks, both modes | Closed-form linear networks | Exact |
| Step-average voltage | Numeric integral of the OCV table and the cell step | < 10⁻⁹ V |
| Connection estimate | KCL split with and without bus current | Closed form to 10⁻¹²; warning and run agree (trip and no-trip cases) |
| 14 · Reproducibility | Repeat run; re-run of the exported configuration | Byte-identical CSV and JSON; run ID from the configuration only |

**Every test run also checks the invariants on every step:** KCL ≤ 10⁻⁹ A, KVL ≤ 10⁻⁹ V (units: KCL residual |Σ I_k − I_bus| in A; KVL residual max_k |V̄_k − V| in V); each connected pack's terminal voltage equals the bus voltage; all ledger identities in §8.

## 7. BMS interaction verification

| Case | Result |
| --- | --- |
| 8 · Independent protection (under-voltage in one pack) | P3 (weak cell) trips, is isolated, carries 0 A; P1 and P2 carry exactly the 6 A (KCL to 10⁻¹²); no unserved current; P3 stays isolated |
| 9 · Current redistribution cascading into over-current | At the same instant, in order: P3 under-voltage, P3 isolated, P1 discharge over-current, P1 isolated, P2 discharge over-current, P2 isolated, all packs isolated |
| 10 · All packs isolated | Bus voltage empty (not 0 V), bus current 0, request 9 A unserved, state `all-isolated` |
| Simultaneous protection of identical packs | Deterministic, ordered by pack, identical in repeated runs |
| Per-cell temperature inputs | Over-temperature opens both FETs of that pack only; a cold cell blocks charge and isolates its pack on the bench |
| 12 · Charging | Bench CC/CV sequence (start, CV reached, terminated); CC split between unequal packs; highest cell ≤ 4.2 V (+1 mV within a sub-step); charge over-current of an emptier pack |
| 11 · Pulse load | Four packs, pulse profile; invariants hold on every step |
| Browser | e2e: the under-voltage isolation through the interface, currents redistributed, no reconnection; the connection-trip warning shown before a run that trips |

## 8. Energy conservation

Per pack (the B1 ledger, unchanged): chemical = terminal + R0 heat + R1 heat + RC stored + balancing. Bus, per step: pack energy out and in, **internal transfer** = min(out, in) (pack to pack, never external), **delivered** to the load and **received** from the charger from V·I_bus·h. Identities checked in every test: Σ terminal = delivered − received; out = delivered + internal; in = received + internal; aggregate = Σ packs. Resistive losses are counted once, in the pack ledgers (the bus has no resistance).

Runs exported by the browser (e2e, [battery-bench-trace-b2.json](evidence/b2/battery-bench-trace-b2.json)):

| Run | Chemical | To load | Pack to pack (internal) | R0 / R1 heat | Closure (aggregate / bus / transfer) |
| --- | --- | --- | --- | --- | --- |
| 3 packs, 4.2 A discharge 60 min + rest | 32.7094 Wh | 32.0157 Wh | 0.0080 Wh | 0.4604 / 0.2333 Wh | −8.7·10⁻¹¹ / 5.8·10⁻¹¹ / 1.1·10⁻¹⁰ J |
| 3 packs, P3.B1 at 10 %, 6 A (P3 isolated at 23.44 min) | 19.9892 Wh | 19.0979 Wh | 0.0958 Wh | 0.5991 / 0.2922 Wh | −1.5·10⁻¹¹ / 7.3·10⁻¹¹ / 0 J |

Per-pack energy to the bus in the isolation run: P1 8.7863 Wh, P2 8.7863 Wh, P3 1.5253 Wh (net of what it received while being charged by the others before it tripped); their sum equals the energy delivered to the load.

## 9. Parameter provenance

Unchanged from B1 and recorded in every bench run: reference-design cell assumptions (no part number, not measured), the representative OCV table of another cell, the BMS thresholds as a research configuration, both balancing values (47 Ω circuit model, default; 39 Ω hardware record, warning). Bench additions: seeds per pack (recorded), the bench assumptions (10, recorded as `assumptions`), research overrides recorded per cell (`overridden`) and labelled in the interface ("research inputs: B1"). No measured SOH, capacity fade or resistance variation is introduced. The PyBaMM service is unchanged (`npm run research:battery`, `npm run test:battery-service`); its reference cells remain the `pybamm-reference-cell` class and are not connected to the bench.

## 10. liionpack

Not installed and not adopted: it would add a mandatory Python dependency to bench operation, it does not provide per-pack BMS state machines or the event handling the bench needs, and the TypeScript network already meets the verification requirements in the browser. Full evaluation (licence, PyBaMM version compatibility, models, topology, protocols, BMS, events, unequal parameters, convergence, energy accounting, deployment): [B2-LIIONPACK-EVALUATION](B2-LIIONPACK-EVALUATION.md).

## 11. User interface

- **Packs 1 · 2 · 3 · 4** in the twin's header (default 1). One pack: the B1 page, unchanged apart from this control. Two to four: the header names the bench, the model chip reads *CubeTwin multi-pack bench (circuit and BMS model per pack)*, bus currents scale with the pack count (1.4 A per pack stays 1.4 A per pack).
- **Operate:** common settings for every cell, *Per-cell research inputs* (P1.B1 … P4.B2: SOC, capacity, R0, temperature; defaults greyed), the bench disclosure; **aggregate readout** (bench SOC gauge, bus voltage, current and power, lowest pack SOC, packs connected, stored energy; SIMULATED); **pack comparison** (branch current, terminal voltage, power, L2 pack SOC, cell voltages and SOC, heat generation, stored energy, BMS mode, FETs, temperature input, protection state); **bench circuit** (packs as parallel branches between the dotted virtual bus and its return; network currents with direction; isolated branches red and open, no current drawn through them) and the selected pack's corrected circuit; charts (branch currents with the bus current, bus voltage, pack SOC with bench SOC, the selected pack's cell voltages with thresholds); run record with residuals, the **bench energy ledger** and a per-pack table, events (click to seek), CSV and JSON export, the quantity definitions and bench assumptions.
- **Hardware:** the 3D bench (below), a *Pack instance* selector with each pack's current or "isolated", and the operating state of the selected component **of the selected instance** ("P3 bench instance · B1"). Circuit, charts, inspector and 3D all read the same sample of the one timeline.
- **Phones:** readings first; pack cards in a swipeable row; the 3D bench in two columns on a portrait stage.

## 12. Hardware workspace

The registry pack (carrier board and 2S1P cells, the H1 model) is rendered once as P1; P2–P4 are `Object3D.clone` copies that share P1's geometries, materials and textures (measured: textures and shader programs do not grow with the pack count, §14). Each instance sits on its own bench pad (dark when connected, red when isolated); no wiring is drawn between packs. Meshes keep their registry IDs; the instance is the nearest `packInstance`. Deep links: P1 keeps the B1 IDs (`#battery:B1`); P2–P4 are qualified (`#battery:B1@P2`), with `?packs=N` (only for N > 1). Selecting a component frames its instance (eased, immediate with reduced motion); selecting the pack returns to the whole bench; a change of stage size re-frames immediately; the end of an orbit drag is not a pick (pointer travel > 4 px, as in the Hardware Explorer). The spacecraft, the pack geometry and the Hardware Explorer's default rendering are unchanged.

## 13. Existing functionality regression (9 December 2026, this machine)

| Check | B1 baseline | B2 result |
| --- | --- | --- |
| Typecheck | pass | **pass** |
| TypeScript tests | 553 passed, 1 skipped | **590 passed, 1 skipped** (+37: network 30, bench export 4, bench traceability 3) |
| Python engine tests | 170 passed | **170 passed** |
| Research service tests | 10 passed | **10 passed** |
| Production build | pass, 50 prerendered files | **pass, 50**, no warnings |
| Lab ZIP built twice | byte-identical (`863c123d…`) | **byte-identical** (`78f92d8a…` both times; the hash differs from B1's because the package carries the web build, which now includes the bench; determinism holds); package tests 170 passed |
| Browser e2e (Chromium) | 21/21 | **24/24** (21 + three bench checks: sharing and residuals; isolation and warning; deep link, full screen and return to one pack) |
| Traceability | reported as 16/16; the B1 evidence file records **12** trace tests | **15/15** (12 + 3: the bench values exported by the browser agree with Node, 1923/1942 and 1790/1990 bit-identical, the rest within 5·10⁻¹⁵ absolute) |
| Browser and device matrix | 8/8 profiles on 11 pages | **8/8 profiles on 13 pages** (the 11 + the 4-pack bench in Operate and Hardware) |
| Keynote layout | 12/12 | **12/12 earlier in B2; 6–10/12 on the final build, environment-limited** — see note below |
| Generated specification files | deterministic | **unchanged** (no generator input changed) |

**Keynote layout on the final build.** The check passed 12/12 earlier in B2. In the final runs the machine's own indexing kept the load average at 6–14, and the check's Chromium profiles (Playwright's default headless Chromium, which renders WebGL in software with SwiftShader: about 3 fps on the Keynote, a tap about 5 s against the check's 4 s timeout) failed with tap timeouts; WebKit profiles passed every time. To separate the environment from B2, the unchanged check was run alternately against the B1 build (commit `26cddf6`) and the final B2 build: **B1 8/12 and 9/12, B2 9/12 and 10/12**, the same failure class on both ([keynote-layout-ab.txt](evidence/b2/keynote-layout-ab.txt), [keynote-layout-b2.txt](evidence/b2/keynote-layout-b2.txt)). B2 does not change the Keynote, the site navigation or the check. A clean 12/12 on the final build needs a quiet machine (or the check run with GPU rendering) and is **not demonstrated** here.

**Correction of the B1 record:** the B1 report states "trace test 16/16"; its own evidence (`evidence/b1/vitest-b1.json`) records 12 trace tests, all passing. The B2 figure above is measured.

**Regression classification.** Newly introduced failures: **none known.** Intentional behaviour changes: the *Packs* control in the twin's header; the twin's URL gains `&packs=N` only when N > 1; `parseRunCsv` accepts metadata keys with digits (the bench CSV's `assumption_1` …). Bugs found and fixed during B2 verification: a bench opened from `?packs=3` showed 4.199999999999999 A as its default bus current; resizing the stage re-framed the bench with the 0.6 s camera move on every resize step (the flicker probe's resize scene measured 1998 ppm reversing pixels, 0 after the fix: a size-only change now re-frames immediately); an orbit drag that ended on a component selected it (and moved the camera to it) because the bench's click handler lacked the Hardware Explorer's drag guard (pointer travel > 4 px is not a pick).

## 14. Rendering measurements (Chromium 151, headless, ANGLE Metal, the machine's integrated GPU; production build)

Frame rate and frame time ([performance-b2.json](evidence/b2/performance-b2.json); 1440 × 900, 6 s per scene, about 361 frames each; the display's 60 Hz vsync bounds the frame rate):

| Scene | Frame rate | Mean frame time | p95 frame time | Draw calls / frame | Triangles / frame | JS heap |
| --- | --- | --- | --- | --- | --- | --- |
| One pack (B1 hardware workspace) | 60.2 fps | 16.62 ms | 18.0 ms | 44 | 16 336 | 24.8 MB |
| Bench, 2 packs | 60.1 fps | 16.64 ms | 18.3 ms | 89 | 32 696 | 23.4 MB |
| Bench, 3 packs | 60.1 fps | 16.63 ms | 18.2 ms | 133 | 49 044 | 18.4 MB |
| Bench, 4 packs | 60.1 fps | 16.64 ms | 18.2 ms | 177 | 65 392 | 20.7 MB |
| Bench, 4 packs, DPR 2 (rendered at 1.75) | 60.1 fps | 16.64 ms | 18.3 ms | 177 | 65 392 | 17.4 MB |

Each pack adds 44–45 draw calls and 16 336 triangles; the cost is linear and far below the other 3D pages (280–646 draw calls, up to 577 k triangles). The 19 non-battery scenes all measure 60.0–60.2 fps (no regression from B1). The JS heap figure is a single reading at the end of the scene (garbage collection timing makes it vary by a few MB between runs). Three earlier full runs, with the machine's load average at 7–13 from system indexing, recorded some scenes below 60 fps (experiment replay and DPR 2 scenes 44.9–58 fps in two runs; the 3-pack bench once at 57.3 fps, the same scene 60.0–60.2 fps in the other runs); the run above waited for a load average below 6 and is the one recorded.

Temporal stability ([flicker-b2.json](evidence/b2/flicker-b2.json); every WebGL frame read back and compared with the two before it; a pixel reverses when its luminance jumps by more than 24 one way and back on the next frame; a flash is a frame whose mean luminance differs from both neighbours by more than 18):

| Scene | Frames | Reversing pixels, mean / worst frame | Flashes | Blank frames | Buffer sizes |
| --- | --- | --- | --- | --- | --- |
| One pack, static | 157 | 0 / 0 ppm | 0 | 0 | 760 × 708 |
| One pack, orbit drag | 515 | 21 / 102 ppm | 0 | 0 | 760 × 708 |
| Bench 2 packs, static | 158 | 0 / 0 ppm | 0 | 0 | 760 × 708 |
| Bench 4 packs, static | 157 | 0 / 0 ppm | 0 | 0 | 760 × 708 |
| Bench 4 packs, P3 · B1 selected, orbit drag | 377 | 62 / 264 ppm | 0 | 0 | 760 × 708 |
| Bench 4 packs, stage resized 760 → 500 → 760 → 600 → 760 px | 164 | 0 / 0 ppm | 0 | 0 | 4 sizes, no blank frame |

Static scenes are pixel-stable (no z-fighting or shimmer); the drag values are edge aliasing of moving detail and match the other drag scenes (45–135 ppm mean, 104–346 ppm worst frame). Two defects were found by this probe and fixed before the recorded run (§13): the resize scene measured 1998 ppm (worst frame 11 838 ppm) while every resize step started an eased camera move, and the selected-pack drag measured a worst frame of 3091 ppm when the end of the drag picked a component and started a camera move.

**GPU resource cleanup** ([battery-bench-cleanup-b2.json](evidence/b2/battery-bench-cleanup-b2.json)): live WebGL objects counted per context by instrumenting create/delete calls, while cycling the pack count 1 → 2 → 3 → 4 and the workspace Hardware → Operate → Hardware, six times. Every state returns to identical counts in every cycle: one pack 85 buffers, 12 textures, 16 programs, 39 vertex arrays, 5 framebuffers; two, three and four packs 101 / 112 / 123 buffers and 51 / 62 / 73 vertex arrays (each clone's per-instance matrix buffers; textures stay at 12 and programs at 16 because geometry, materials and textures are shared); Operate (canvas unmounted) **0** of each. Growth from cycle 1 to cycle 6: **0** buffers, textures, programs and vertex arrays in every state; WebGL contexts created 20, released 18, live 2 (the stage's and the page's one-off WebGL capability probe; 1 with the canvas unmounted). No console errors. JavaScript heap (after forced GC) drifts by about 0.4 MB per cycle (three canvas mounts); see §19.

## 15. Browser compatibility and devices

[browsers-b2.txt](evidence/b2/browsers-b2.txt): **8/8 profiles, 13/13 pages each** on the final build — iPhone 15 (iOS), iPad Pro 11 portrait and landscape (iPadOS) and Desktop Safari on WebKit 26.5; Pixel 7, Galaxy Tab S4 and Desktop Chrome / Edge on Chromium 151; Desktop Firefox 153. The 13 pages are B1's 11 plus `/subsystems/battery?ws=operate&packs=4` and `?ws=hardware&packs=4`. (One earlier run on the previous build, with the machine's load average above 10, recorded Desktop Safari 12/13: the orientation lesson's 3D canvas did not appear within the check's wait; that page is not changed by B2 and passed in the runs before and after.) Every page: HTTP 200, no script errors, no sideways scrolling, navigation and logo, touch menu, a WebGL canvas on the 3D pages; installable on Android and desktop Chromium. The bench pages were also checked at 390 × 844 (phone, DPR 2) and 1440 × 1000 in the screenshots below. **Not verified:** physical iPhones, iPads and Android devices (Playwright engines with device emulation are not the shipped browsers), mobile frame rate, Windows CI was pending a real Windows run when this report was written; it passed on the merge push to `main` (B2.1 report).

## 16. Screenshots (actual interface, production build)

| Evidence | File |
| --- | --- |
| One-pack operation (B1 layout) | [b2-operate-1-pack.jpg](evidence/b2/b2-operate-1-pack.jpg) |
| Two-pack operation | [b2-operate-2-packs.jpg](evidence/b2/b2-operate-2-packs.jpg) |
| Three-pack operation | [b2-operate-3-packs.jpg](evidence/b2/b2-operate-3-packs.jpg) |
| Four-pack operation | [b2-operate-4-packs.jpg](evidence/b2/b2-operate-4-packs.jpg) |
| Four-pack 3D hardware | [b2-hardware-4-packs.jpg](evidence/b2/b2-hardware-4-packs.jpg) |
| Individual pack inspection (P3 · B1, framed) | [b2-hardware-inspect-P3-B1.jpg](evidence/b2/b2-hardware-inspect-P3-B1.jpg) |
| Unequal current sharing (P2 at 80 mΩ, P3.B1 at 2.2 Ah) | [b2-unequal-sharing.jpg](evidence/b2/b2-unequal-sharing.jpg) |
| Pack isolation (results and 3D) | [b2-isolation-results.jpg](evidence/b2/b2-isolation-results.jpg), [b2-isolation-hardware.jpg](evidence/b2/b2-isolation-hardware.jpg) |
| Aggregate and individual energy ledgers | [b2-ledgers.jpg](evidence/b2/b2-ledgers.jpg) |
| Mobile operation | [b2-phone-operate-4-packs.jpg](evidence/b2/b2-phone-operate-4-packs.jpg), [b2-phone-pack-cards.jpg](evidence/b2/b2-phone-pack-cards.jpg), [b2-phone-hardware-4-packs.jpg](evidence/b2/b2-phone-hardware-4-packs.jpg) |

Produced by `node scripts/capture-battery-bench.mjs <base-url>`; every value in them is computed by the page.

## 17. How to test the bench

```bash
npm run typecheck && npx vitest run packages/core/src/battery-twin    # network, export, single pack, connectivity
npm run build && node scripts/serve-dist.mjs apps/web/dist 4180
node scripts/e2e.mjs http://127.0.0.1:4180 && npx vitest run scripts/e2e-trace.test.ts
node scripts/measure-battery-bench.mjs http://127.0.0.1:4180          # GPU resource cleanup
```

In the app: **Battery Digital Twin → Packs 3 → Operate**: open *Per-cell research inputs*, set P2.B1 and P2.B2 R0 to 80 mΩ and run (unequal sharing); set Cells *Identical*, Initial SOC 50 %, P3.B1 SOC 10 %, bus current 6 A and run, then click the "P3 Isolated" event (isolation and redistribution); set P3.B1 back with the others at 90 % to see the connection-trip warning; **Hardware** → pick P3, select B1 (the instance is framed and its state shown); export CSV and JSON.

## 18. Changed files (since the B1 commit `26cddf6`)

**Engine** — `packages/core/src/battery-twin/network.ts`, `network-export.ts` (new) and their tests; `contract.ts` (scope `bench`); `export.ts` (`parseRunCsv` metadata keys with digits); `index.ts`.
**Rendering** — `packages/three/src/BatteryBench.tsx` (new); `packages/three/src/index.ts`.
**Interface** — `packages/experience/src/battery-twin/BenchViews.tsx` (new), `BatteryTwin.tsx`, `battery-twin.css`; `apps/web/src/docs/pages/AppSummaries.tsx` (no-JavaScript summary).
**Specifications** — `spec/models/battery-network.md` (new), `spec/models/battery-subsystem.md`, `spec/models/README.md`, `spec/datasets/battery-network-run.schema.json` (new).
**Verification tooling** — `scripts/e2e.mjs` (three bench checks), `scripts/e2e-trace.test.ts` (bench traceability), `scripts/check-browsers.mjs` (two bench pages), `scripts/measure-performance.mjs` (four bench scenes), `scripts/probe-flicker.mjs` (four bench scenes), `scripts/measure-battery-bench.mjs` and `scripts/capture-battery-bench.mjs` (new).
**Documentation** — this report, `B2-LIIONPACK-EVALUATION.md`, `10-RISKS-AND-DECISIONS.md` (D29), `README.md`, `documentation/evidence/b2/`, `documentation/evidence/e2e/` (regenerated by the e2e run).

## 19. Known limitations

- Virtual bench: ideal bus without interconnect or connector resistance and without capacitance; no precharge or current limiting at connection; no inrush model on reconnection.
- FETs are ideal switches; a pack with one open FET is isolated in both directions because the body-diode conduction of the real parts is unspecified; no FET ratings.
- Isothermal: temperature is an input per cell; heat generation is computed and shown separately; no thermal coupling between packs or cells.
- One RC pair per cell with constant parameters; the representative OCV of another cell; no ageing. Research inputs are not measurements.
- Zero-order hold: KVL holds for step averages; instantaneous pack voltages differ from the bus by the drift within one step (`maxInstantDeviationV`, about 5 mV at 5 s steps, larger in the OCV knee); first-order accuracy in the step.
- No measured data, no calibration, no validation, no physical connection, no emulation, no 3D state overlays. Browser emulation only; physical devices and Windows CI unverified.
- ~~A canvas remount adds about 0.3 MB of JavaScript heap that is not returned~~ **Fixed in B2.1**: each unmounted renderer stayed reachable through its "dispose" listeners on shared geometry and three.js's DFG look-up texture; it is now released ([B2.1 report](B2.1-REMEDIATION-REPORT.md) §1, [heap-remount-b2.1.txt](evidence/b2/heap-remount-b2.1.txt)). The measurement as recorded for B2: [heap-remount-b2.txt](evidence/b2/heap-remount-b2.txt).
- ~~On phones the site's fixed contact button covers the right end of the 3D stage's playback dock, including the full-screen button~~ **Fixed in B2.1** without moving the contact button: on one-column layouts the stage keeps that corner free ([B2.1 report](B2.1-REMEDIATION-REPORT.md) §2).

## 20. B3 readiness assessment

Ready: one authoritative timeline with per-pack and per-cell state (current, voltage, SOC, heat, BMS, FETs, balancing) that the 3D bench, circuits, charts and inspector already sample together; instance-qualified registry IDs for every component; shared-material instancing with measured, flat GPU resource use; the contract and exports to carry B3 overlays. Needed for B3: state-driven 3D overlays (current paths, balancing, heat generation — not temperature without a thermal model) on the existing geometry; any schematic cell section labelled as such; the emulation interface. Unchanged constraints: series packs stay disabled; precharge, FET ratings and body-diode behaviour stay unspecified until hardware data exists. **B3 starts only after this report is reviewed.** Nothing is merged into `main`, pushed or deployed.
