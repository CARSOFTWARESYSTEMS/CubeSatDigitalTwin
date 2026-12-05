# 08 · Roadmap, R1 acceptance criteria and backlog

Release R0 · 4 December 2026 · Status: proposal for review

## 1. Recommended change to the release plan

The brief places the Keynote in R1 and the integrated power engine in R2. Slides 3, 6, 8 and 9 need live values from orbit, eclipse, solar, battery and EPS models, and the brief forbids hard-coded results. **Recommendation: move the L1 integrated power engine into R1.** R1 then delivers the Keynote on real science, and R2 extends it into the full Power and Energy Laboratory. The L1 models are small; the risk of R1 is in the visuals and the integration, not in the engine.

| Release | Scope | Exit criterion |
| --- | --- | --- |
| **R1** | Repo foundation; spec + fixtures; `core` L1 (orbit, eclipse, Sun, attitude modes, solar, battery energy, EPS, modes, one-node thermal); Python reference for the same; parametric 3U model; Keynote (10 slides); solar lesson; inspector; AutonomousEV route and CTAs; source-code link | §2 below |
| R2 | Power and Energy Laboratory: flagship lab UI, battery L2 (Thevenin), numerical orbit L2, CubeTwin-1.0 parity and migration of `/space/cubesat` to `core`, first lab ZIPs tested in clean environments, lessons 10–21 core subset | Lab packages pass on 3 OSes; parity report |
| R3 | Thermal L2 network, attitude kinematics → dynamics, comms visibility and link budget, avionics scheduler, configurator with budgets | Coupled scenario tests, budget checks |
| R4 | Telemetry ingestion, replay, estimation (Kalman SOC), calibration; physical lab demonstrator adapter (read-only) | First `MEASURED` dataset from an identified asset (needs hardware) |
| R5 | Research laboratory: sweeps, sensitivity, Monte Carlo, solver comparison, fault injection, exports | Reproduced study by someone outside the team |
| R6 | Complete 36 lessons, 12 labs, credibility cards, review package | Release acceptance per brief §43 |

> **R1 authorization (4 Dec 2026).** R1 is split into R1.0 (decisions, scientific corrections, verified references, specs, schema, independent fixtures, scaffold, lockfiles, AutonomousEV baseline), R1.1 (TS and Python L1 engines with verification), R1.2 (premium parametric CT-REF-3U visualization), R1.3 (Keynote, flagship multi-orbit experiment, flagship lesson *Why does spacecraft orientation determine energy autonomy?*, and **one complete local research package ZIP**, moved forward from R2) and R1.4 (AutonomousEV integration). Acceptance follows §17 of that authorization; the criteria below remain and are extended by it. The report is `12-R1-IMPLEMENTATION-REPORT.md`.

## 2. R1 acceptance criteria

**CubeSatDigitalTwin**
1. `npm ci && npm test` and `uv sync && uv run pytest` pass on macOS. The CI workflow is written; running it on GitHub needs the push approval.
2. L1 models implemented in TS and Python; every fixture passes in both within its stated tolerance; the benchmarks in 04 §4 that are in R1 scope pass; energy closure ≤ 1e-9 Wh over 24 h.
3. Model cards for each L1 model at G2 (verification) with evidence links; validation status "none" stated.
4. `spec/parameters/reference-3u.json` with provenance for every value; fixtures regenerate from it.
5. Standalone app (`apps/web`) serves the Keynote and the solar lesson offline after install (checked with network disabled).
6. Solar lesson: all eight stages, three depth levels, TS and Python code shown from source, live validation checks.
7. Notebook for the solar lesson executes from a clean environment.

**AutonomousEV**
8. `/space/cubesat/keynote` renders exactly 10 slides with the controls and checks in 06 §A.3; every rendered number traceable to `core` or the spec (tested).
9. The CubeTwin row on `/space` shows *Explore CubeTwin* (unchanged), *Keynote* and *Source Code* (→ github.com/CARSOFTWARESYSTEMS/CubeSatDigitalTwin), styled with the existing showcase CTA system; nothing else on the page changes (before and after screenshots and DOM diff).
10. Access rule for the new route set as decided in D2; the existing `/space/cubesat` gate unchanged.
11. Full Vitest suite: no new failures against the recorded baseline; `npm run build` and `tsc` pass; Playwright keynote script passes; axe clean; screenshots at 3 sizes; frame rate measured per slide on Apple Silicon (Chrome and Safari) and reported.
12. STELLR SPACE host renders `/space` correctly with the new buttons (or without, per D3).
13. Vendored `src/vendor/cubetwin` matches its `MANIFEST.json` checksums.

**Honesty**
14. No hard-coded result strings (lint rule plus a test that changes parameters and expects different output); every synthetic series labelled; maturity stated as M2 target; no affiliation implied.

## 3. Reuse, improve, build new, postpone

| Reuse as is (or as a pattern) | Improve | Build new | Postpone |
| --- | --- | --- | --- |
| CubeTwin energy accounting, event splitting, mode hysteresis, fault catalogue, import validation | Eclipse from geometry instead of fixed minutes | `spec/` with fixtures and credibility cards | L3+ models of every subsystem |
| Satellite Explorer patterns: frame-state driver, DOM label projector, quality tiers, camera rig, procedural textures, semantic IDs | Solar coupled to attitude and faces | `packages/core` (L1 runtime) | Attitude dynamics, reaction wheels (R3) |
| Earth shader and NASA Blue Marble textures (public domain) | Exact P = V·I battery terminal solution (L2) | Python `cubesat_twin` | Link budget (R3) |
| Gamyaa keynote controller pattern (re-implemented, not copied, unless D1 allows) | One physics frame (Z-up ECI) with a single render conversion | Parametric 3U model in `packages/three` | Kalman estimation, calibration, hardware adapters (R4) |
| Space theme tokens, fonts, header, analytics attributes, premium gate | Documented PRNG for Monte Carlo | Keynote and lesson shell in `packages/experience` | Research lab UI (R5) |
| Playwright acceptance-script pattern, overlap audit | Capacity-loss semantics decided once in the spec | Standalone Vite app | 36 lessons, 12 labs (R6) |
| Gamyaa Python twin as an independent cross-check | | Sync script and manifest | AI features, configurator AI, CanSat, WebAssembly, recorded voice |

## 4. R1 backlog, in order

| # | Item | Size | Depends on |
| --- | --- | --- | --- |
| 1 | Decisions D1–D6 answered | – | owner |
| 2 | Repo scaffold: workspaces, Node/Python pins, lint, Vitest, pytest, CI file (not pushed) | S | 1 |
| 3 | `spec/parameters/reference-3u.json` + schema + provenance; G0 review of §4–§5 values | M | 1 |
| 4 | L1 specs and fixtures: orbit, Sun, β/eclipse, attitude modes, solar, battery, EPS, modes, thermal | M | 3 |
| 5 | `core` L1 implementation + runtime (clock, events, coupling, worker API) | L | 4 |
| 6 | Python `cubesat_twin` L1 + fixture runner | M | 4 |
| 7 | `three`: parametric 3U, Earth, Sun, orbit arc, power-flow overlay, exploded and X-ray, label projector, quality tiers | L | 3 |
| 8 | `experience`: keynote controller, slide framework, details overlay, captions, presenter view, narration | L | 5, 7 |
| 9 | Slides 1–10 content and scenes | L | 8 |
| 10 | Lesson shell + solar lesson + notebook | L | 5, 6, 7 |
| 11 | Inspector (component graph view for the fixed mission) | M | 3, 7 |
| 12 | Standalone app + offline check | S | 8, 10 |
| 13 | Sync script + vendored copy in AutonomousEV + route + CTAs + access rule | M | 8 |
| 14 | Tests, visual audit, performance measurement, R1 report | M | all |

Sizes are relative (S < M < L), not time estimates.
