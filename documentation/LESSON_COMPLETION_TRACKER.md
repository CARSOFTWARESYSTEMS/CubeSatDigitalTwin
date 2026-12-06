# Lesson completion tracker

The persistent record of the 36-lesson implementation (owner's mandate of 6 Dec 2026: all 12 chapters and 36 lessons, sequentially, each verified before the next; nothing left planned). It is the checkpoint a later session resumes from.

**Status key.** *Accepted* = passed the lesson completion gate below and listed in `ACCEPTED_LESSONS` (`packages/experience/src/learn/curriculum.ts`), so it is linked and published. *In progress* = module exists (`packages/experience/src/lessons/`, registered in `learn/loaders.ts`), viewable on the dev server with `?preview=1`, not linked. *Not started* = only its registry entry (stable ID, slug, question) exists.

**Lesson completion gate** (master brief §16), every item recorded per lesson:
1 curriculum requirements confirmed · 2 complete content in all 8 stages and 3 levels · 3 interactive experience · 4 calculations verified (engine functions or fixtures; automated test) · 5 responsive layouts (1440, 1280, 390 px: no overflow, no console errors) · 6 controls and links work · 7 navigation and progress (shell) · 8 automated tests · 9 rendered screenshots inspected · 10 traceability updated · 11 accepted.

## Checkpoint

- **Last accepted:** L08 *Embedded firmware, sensors, drivers and interfaces* (6 Dec 2026).
- **Current lesson:** L09 *Flight software, ground software and integrated verification*.
- **Exact next action:** write `packages/core/src/flightsw.ts` (command/telemetry packet model, scheduler, mode logic) with tests, then `packages/experience/src/lessons/L09FlightGroundSoftware.tsx`, register it in `learn/loaders.ts`, run the gate.
- **Then:** L10 → L36 in order (no lesson skipped); after L36 the final regression (all 36 through `scripts/accept-lesson.mjs`, `scripts/e2e-nav.mjs` full, production build, performance) and the documentation set listed in `documentation/PREMIUM-IMPLEMENTATION-REPORT.md` §17.
- **How to resume:** read this file and `documentation/PREMIUM-IMPLEMENTATION-REPORT.md`; start the dev server (`npx vite --config apps/web/vite.config.ts apps/web --port 5191 --host 127.0.0.1`); open an unaccepted lesson with `?preview=1`; run `node scripts/accept-lesson.mjs http://127.0.0.1:5191 <slug> --preview` (eight viewports, levels, every control, full screen, knowledge check, completion persistence, deep link, previous/next; captures and `report.json` in `documentation/evidence/premium/lessons/<ID>/`); inspect the three contact sheets (`<ID>-sheet-viewports.jpg`, `-desktop.jpg`, `-phone.jpg`) and any capture they flag; fix; add the lesson number to `ACCEPTED_LESSONS`; run `npx tsc --noEmit -p tsconfig.json` and `npx vitest run`; re-run the acceptance script without `--preview`; update the tables below.

## Shared infrastructure (done)

| Part | Where | Verified by |
| --- | --- | --- |
| Shared site navigation (Phase 1 fix) | `packages/experience/src/design/SiteNav.tsx`, `nav.ts` | `scripts/e2e-nav.mjs` (quick: 246/246) |
| Design system | `packages/experience/src/design/system.css`, `icons.tsx`, `widgets.tsx`, `Callout3D.tsx` | screenshots, `documentation/evidence/premium/` |
| Learning engine: registry, shell, levels, stages, deep links, progress, knowledge check, completion, model cards, references, prev/next | `packages/experience/src/learn/*` | `learn/learn.test.ts` |
| Laboratory controls (timeline, clock store, playback speed separate from simulation time) | `learn/lab.tsx` | lesson tests, screenshots |
| Data-driven building blocks (least squares by QR, feature maps) | `packages/core/src/fit.ts` | `fit.test.ts` (5/5) |
| Full screen on every 3D stage (icon, bottom right) | `ui/primitives.tsx` `FullscreenFrame` | `e2e-nav.mjs` full-screen step |
| Tutorial journey, progress, continue, reset | `apps/web/src/TutorialPage.tsx` | screenshots, SSR prerender |
| Lesson acceptance run (8 viewports, levels, controls, full screen, check, completion, deep link, prev/next, contact sheets) | `scripts/accept-lesson.mjs` | per-lesson `report.json` |
| Host co-brand: Gamyaa logo + CubeTwin on `cubetwin.gamyaa.in` only | `packages/experience/src/design/brand.ts`, `SiteNav.tsx`, `assets/brand/gamyaa/` | `learn.test.ts` host co-brand; `scripts/capture-brand.mjs` → `documentation/evidence/premium/brand/` |

## Acceptance status (one row per lesson; detail in the next table)

Browser acceptance = `scripts/accept-lesson.mjs` on the published route (eight viewports; `report.json`). Screenshots = `documentation/evidence/premium/lessons/<ID>/`. "Regression pending" = accepted earlier, current-evidence run not yet recorded.

| ID | Status | Science | UI | Route | Unit tests | Browser acceptance | Visual review | Remaining issues |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L01 | Accepted | verified | complete | `/lesson/what-is-a-digital-twin` | `learn.test.ts` L01 | regression pending | regression pending | — |
| L02 | Accepted | verified | complete | `/lesson/model-simulator-emulator-twin` | `learn.test.ts` L02, `fit.test.ts` | regression pending | regression pending | — |
| L03 | Accepted | verified | complete | `/lesson/physics-data-hybrid-twins` | `learn.test.ts` L03 | regression pending | regression pending | — |
| L04 | Accepted | verified | complete | `/lesson/what-is-a-satellite` | `learn.test.ts` L04, `coverage.test.ts` | regression pending | regression pending | — |
| L05 | Accepted | verified | complete | `/lesson/cubesat-anatomy-interfaces` | `learn.test.ts` L05 | regression pending | regression pending | — |
| L06 | Accepted | verified | complete | `/lesson/requirements-budgets-lifecycle` | `learn.test.ts` L06, `budgets.test.ts` | regression pending | regression pending | — |
| L07 | Accepted | verified | complete | `/lesson/structure-hardware-bom` | `learn.test.ts` L07, `budgets.test.ts` | regression pending | regression pending | — |
| L08 | Accepted 6 Dec 2026 | verified | complete | `/lesson/firmware-sensors-interfaces` | `sensors.test.ts` (5), `learn.test.ts` L08 (2) | 57/57, 36 captures | inspected: journey signal-chain text too small at 1440 and on phones → layouts tall/wide/phone panel; I²C labels collided, caption clipped → fixed; re-run clean | no I²C address in the registry (figure states "example address") |
| L14 | Accepted (reference) | verified | complete | `/lesson/orientation-energy-autonomy` | `learn.test.ts` L14 | regression pending | regression pending | — |
| L09–L13, L15–L36 | Not started | — | — | registry slug only | — | — | — | — |

## Lessons

| ID | Chapter | Title | Status | Interactive experience | Engine / models | Verification | UI review | Tests |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L01 | 01 Digital Twin Science | What is a Digital Twin? | **Accepted** | Hero: the live CT-REF-3U as model / shadow / twin with animated data links; journey: live twin loop; experiment: stand-in asset vs open-loop model vs Kalman shadow (battery health, initial charge, sensor σ, sample period, outage, q) | battery.energy.l1, eps.balance-modes.l1, runtime.hybrid.l1, `syntheticSoc`, `kalmanSoc` | shadow RMS < model RMS / 5, coverage ≥ 90 % at q = 1e-7, reproducible seed | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L01 |
| L02 | 01 | Digital model vs simulator vs emulator vs AI vs Digital Twin | **Accepted** | Hero: x-ray CT-REF-3U with a question chooser that lights the tools able to answer; journey: capability map (5 tools × 6 capabilities) following the selected tool; observe: six question-to-tool matching tasks with explained feedback; experiment: train a polynomial surrogate on 33 engine runs inside a chosen β range (degree, noise, attitude) and compare everywhere | orbit, eclipse, attitude, solar models; `packages/core/src/fit.ts` (Householder QR) | surrogate in-range vs out-of-range error measured; overfitting shown (degree 6: lower error inside, > 10× worse outside); simulator fixtures | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L02, `fit.test.ts` |
| L03 | 01 | Physics-based, model-based, data-driven and hybrid twins | **Accepted** | Hero: orbit with two orbits of measured history and a toggle between data-only and physics + data forecasts; journey: knowledge-versus-data map whose circles become measured forecast errors; observe: four forecasts against the hidden asset with an operations-change toggle; experiment: hidden health, initial charge, sensor noise, operations change, with fit and forecast errors and learned-parameter counts | battery, EPS, solar, runtime models; `syntheticSoc`; `fit.ts`; calibrated engine re-run | identification recovers SOH to < 0.03 when the observed window holds no mode change (tested at 4 points); calibrated forecast ≪ uncalibrated; data-driven fails after an operations change; violated identification assumption detected and flagged | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L03 (3 tests) |
| L04 | 02 Spacecraft Systems Engineering | What is a satellite? Types, missions and architectures | **Accepted** | Hero: to-scale orbit atlas (LEO, SSO, MEO, GEO) with satellites at their true relative angular rates, Earth's shadow and the footprint cone, plus a regime picker with live numbers; journey: the atlas, switching to the 3D CT-REF-3U architecture (payload, power, C&DH, comms, ADCS, structure isolated) in Understand; observe: mission-to-orbit matching and a regime table; experiment: altitude, β and minimum elevation with period, eclipse and footprint charts | orbit and eclipse closed forms; new `packages/core/src/coverage.ts`; HardwareStage | GEO period = sidereal day (|Δ| < 1e-6 s); horizon slant range = Pythagoras; v·T = 2πa; LEO closed forms equal the engine's located eclipse (< 0.01 s); integrated simulation not used outside its LEO validity | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L04, `coverage.test.ts` (5) |
| L05 | 02 | Interactive CubeSat anatomy and subsystem interfaces | **Accepted** | Hero: the cinematic exploded CT-REF-3U (frame and panels aside, every board along the long axis) with registry counts; journey: 3D hardware with harness, click any part, subsystem focus; observe: interactive N² chart of all 36 registry interfaces with kind, nominal value, protocol and route; experiment: fail subsystems or cut interfaces and see lost / degraded mission functions | hardware registry (`HARDWARE`), new `lessons/interfaces.ts` dependency analysis (stated rules: supplies, OR-redundant EPS sources, commands, information; non-propagated links listed) | every interface mapped (36/36); redundancy (battery link alone keeps the bus); all sources lost ⇒ bus and every powered subsystem lost; OBC loss ⇒ radio and payload lost, ADCS degraded; test caught and fixed an internal-link bug | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L05 (2) |
| L06 | 02 | Mission requirements, system budgets and the engineering life cycle | **Accepted** | Hero: CT-REF-3U flying the plan with power flow and a payload-duty / attitude control answering "can it afford its payload?" (engine, 24 h); journey: live requirement flow-down tree (mission → energy, mass, data budgets → subsystems) with pass/fail; observe: six mission inputs, five shall-statements verified live with method and result; understand: life-cycle phases and reviews (NASA SE Handbook, simplified); experiment: 18 one-day runs, energy balance vs payload duty for two attitudes | EPS, battery, solar, runtime (24 h runs); hardware registry roll-ups; new `packages/core/src/budgets.ts` | ledger closes (< 1e-6 Wh); mass rows = registry roll-up (< 0.5 g); nadir + 30 % payload energy-negative, Sun-pointing positive; data budget hand-checked | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L06, `budgets.test.ts` (4) |
| L07 | 03 Building a Physical CubeSat | Structure, electrical hardware, components and bill of materials | **Accepted** | Hero: the CubeSat assembling itself (16 steps, cinematic lighting) with the step's assemblies; journey: 3D assembly stage driven by a step scrubber, click any part for its BOM line; observe: the guided sequence with purpose, mounting and envelope; implement: BOM generated from 361 registry parts, filter by assembly, CSV export; experiment: add a payload mass and position, centre of mass against the CDS box in a to-scale side view | hardware registry, `massProperties()`, new `addPointMass` (budgets.ts) | HW-A within CDS mass and CoM limits; inertia symmetric and satisfies triangle inequalities; BOM export holds every part; filtered BOM consistent | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L07, `budgets.test.ts` |
| L08 | 03 | Embedded firmware, sensors, drivers and interfaces | **Accepted** | Hero: the EPS board in 3D (ADC U701) with a live temperature → resistance → voltage → code → telemetry panel; journey: 3D chain parts (battery:RT1, eps:U701, eps:U801, obc:U1) in Wonder/Observe/Research, the animated signal chain elsewhere (live chain values, divider curve with its steepest point, ADC staircase around the operating point, the I²C register read on SCL/SDA with the ADC code's bits); observe: temperature, ADC bits, divider resistor, I²C clock; experiment: error and one-code step over −40…85 °C, sampling the engine's 24 h temperature with aliasing | new `packages/core/src/sensors.ts` (beta NTC, divider, ideal ADC, inverse, I²C timing, aliasing); engine one-node thermal run | round trips exact (1e-9 K); quantisation ≤ ½ LSB in voltage and ≤ 1 code in temperature over −40…85 °C; 12→8 bit ≈ 16× coarser; hourly sampling of the engine's orbit aliases, 10 min does not; I²C frame bits decode to the code; (9n+3)/f timing | 1280/1366/1440/1920, tablet portrait/landscape, 390/360: no overflow, no errors | `sensors.test.ts`, `learn.test.ts` L08 |
| L09 | 03 | Flight software, ground software and integrated verification | Not started | | | | | |
| L10 | 04 Orbital Mechanics | Gravity, Keplerian motion and orbital elements | Not started | | | | | |
| L11 | 04 | Coordinate systems, reference frames and numerical propagation | Not started | | | | | |
| L12 | 04 | Sunlight, eclipse geometry and perturbations | Not started | | | | | |
| L13 | 05 Solar Energy Engineering | Solar radiation and photovoltaic physics | Not started | | | | | |
| L14 | 05 | Why does spacecraft orientation determine energy autonomy? | **Accepted** (reference lesson, redesigned) | Hero: orbit with two attitude conditions and a roll dial evaluated by the engine; journey: 3D close-up with face normals, cos θ labels, HUD and timeline; understand: projected-area demonstrator; implement: `solarArray()` executed in the browser against the fixture; experiment: five attitudes at any β, flagship battery study; research: 68-run β sweep | solar.body-mounted.l1, attitude.kinematic.l1, environment.eclipse.cylindrical.l1, orbit.circular.l1, environment.sun.l1, runtime.hybrid.l1 | 12 orbit-average fixtures (rel 1e-5), cosine-law fixtures (rel 1e-12), live energy ledger residual | 1440 / 1280 / 390: no overflow, no errors | `learn.test.ts` L14 |
| L15 | 05 | MPPT, conversion efficiency and solar array modelling | Not started | | | | | |
| L16 | 06 Battery Engineering | Electrochemistry, capacity, energy and state of charge | Not started | | | | | |
| L17 | 06 | Equivalent-circuit models, voltage response and state estimation | Not started | | | | | |
| L18 | 06 | Temperature, ageing, state of health and uncertainty | Not started | | | | | |
| L19 | 07 Electrical Power System | Generation, conversion, storage and distribution | Not started | | | | | |
| L20 | 07 | Mission loads, operating modes and electrical budgets | Not started | | | | | |
| L21 | 07 | Eclipse survival, load scheduling and fault propagation | Not started | | | | | |
| L22 | 08 Thermal Engineering | Radiation, conduction, absorptivity and emissivity | Not started | | | | | |
| L23 | 08 | Lumped thermal models and multi-node networks | Not started | | | | | |
| L24 | 08 | Coupled electrical and thermal behaviour | Not started | | | | | |
| L25 | 09 Attitude, Avionics and Communications | Attitude dynamics, quaternions, sensors and actuators | Not started | | | | | |
| L26 | 09 | Onboard computer, scheduling and mission state machines | Not started | | | | | |
| L27 | 09 | Communication links, antennas and ground-station visibility | Not started | | | | | |
| L28 | 10 Data-driven Digital Twin | Telemetry acquisition, timestamps, data quality and provenance | Not started | | | | | |
| L29 | 10 | Sensor noise, filtering, state estimation and parameter identification | Not started | | | | | |
| L30 | 10 | Model calibration, synchronization and residual analysis | Not started | | | | | |
| L31 | 11 Spacecraft Health and Intelligence | Failure modes and subsystem fault propagation | Not started | | | | | |
| L32 | 11 | Fault detection, isolation and recovery | Not started | | | | | |
| L33 | 11 | Physics-constrained AI, prognostics and uncertainty-aware prediction | Not started | | | | | |
| L34 | 12 Scientific Verification and Research | Numerical verification, sensitivity and uncertainty analysis | Not started | | | | | |
| L35 | 12 | Software-, processor- and hardware-in-the-loop and experimental validation | Not started | | | | | |
| L36 | 12 | Reproducible research and independent Digital Twin development | Not started | | | | | |

## Totals

Chapters complete 2 / 12 · lessons accepted 9 / 36 · routes verified 9 / 36 · UI reviewed 9 / 36 (L08 with current evidence; L01–L07 and L14 regression runs pending) · science verified 9 / 36 · interactive verified 9 / 36 · responsive verified 9 / 36 · pending 27.

## Engine capabilities per lesson (reconciled 6 Dec 2026 against the code and its tests)

| Lesson | Capability | State | Evidence / plan |
| --- | --- | --- | --- |
| L08 | NTC thermistor, divider, ADC, I²C timing, aliasing | **Implemented** | `packages/core/src/sensors.ts`, `sensors.test.ts` (5) |
| L11 | ECI ↔ ECEF (GMST rotation), LVLH, body frames, round trips | Missing | new `packages/core/src/frames.ts`, tested against closed forms and circular-orbit identities |
| L12 | J2 secular rates (RAAN, argument of perigee, mean anomaly), β drift; J2 numerical propagation for comparison | Missing | new module; secular closed form vs numerical J2 integration, sun-synchronous condition as the analytic check |
| L13 | Single-diode cell fitted to a datasheet, irradiance and temperature, MPP, strings with bypass diodes, partial shading | **Implemented (H2 workstream)** | `packages/core/src/eps/pv.ts`, `pv.test.ts` (Voc/Isc exact, Vmp/Imp < 0.5 %, temperature slopes < 5 %, 29.5 % efficiency at reference) — reuse, do not duplicate |
| L15 | Synchronous buck with conduction/switching losses, averaged model, perturb-and-observe MPPT, tracking efficiency, partial shading | **Implemented (H2 workstream)** | `packages/core/src/eps/buck.ts`, `buck.test.ts` (ripple vs analytic, energy closure 1e-6, averaged vs switching 0.5 %, P&O ≥ 99 %) — reuse |
| L16 | Capacity, energy, SOC bookkeeping; OCV table | **Implemented** | `battery.ts` (L1 energy), `eps/battery-ecm.ts` OCV table (LG M50, Chen 2020) and ledger |
| L17 | Thevenin 1-RC cell, pulse response, energy closure | **Implemented (H2 workstream)** | `eps/battery-ecm.ts`, `battery-ecm.test.ts` (analytic RC pulse, semigroup 1e-12, energy closure 1e-12) |
| L17 | SOC estimation on the equivalent circuit (EKF) | Missing | new `packages/core/src/ecm-estimation.ts` (EKF on SOC and v1), tested for consistency (NEES) and convergence from a wrong initial SOC |
| L18 | Temperature dependence of R0 and capacity; ageing (capacity fade, resistance growth); SOH; uncertainty propagation | Missing | new module with stated empirical forms (Arrhenius resistance, square-root-of-time calendar fade, throughput-linear cycle fade), clearly labelled representative; Monte Carlo propagation with the seeded PRNG |
| L22–L24 | Multi-node conduction/radiation network with solar, albedo-free Earth IR, internal dissipation, eclipse | Missing | new `packages/core/src/thermal-network.ts`, verified against two-node analytic steady state, exponential transient, energy closure and step-size convergence |
| L25 | Rigid-body attitude dynamics, quaternion kinematics, wheel and magnetorquer actuators, gravity-gradient torque | Missing | new `packages/core/src/attitude-dynamics.ts`, verified against torque-free invariants (energy, angular momentum), norm preservation, intermediate-axis instability |
| L27 | Ground-station geometry (azimuth, elevation, range), contact windows, link budget | Missing | new `packages/core/src/link.ts`, verified against geometric closed forms and the Friis equation |
