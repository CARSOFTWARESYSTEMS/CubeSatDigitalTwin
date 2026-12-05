# 12 · R1 implementation and review report

**CubeTwin — Digital Twin Research Platform · Release R1 · 4 December 2026**

Status: R1 is implemented and verified **locally**. Nothing has been committed, pushed, merged, released or deployed in either repository (decision D13). This report states only what was done and measured; where something was not done, it says so.

Companion reports: [14 Verification](14-VERIFICATION-REPORT.md) · [15 Visual review](15-VISUAL-REVIEW.md) · [16 Performance](16-PERFORMANCE-REPORT.md) · [17 Download package verification](17-DOWNLOAD-PACKAGE-VERIFICATION.md) · [18 AutonomousEV regression](18-AUTONOMOUSEV-REGRESSION-REPORT.md). Registers: [10 Decisions and risks](10-RISKS-AND-DECISIONS.md) · [11 References](11-REFERENCES.md) · [13 Scientific corrections](13-SCIENTIFIC-CORRECTIONS.md) · model index [`spec/models/README.md`](../spec/models/README.md).

---

## 1. Executive summary

R1 delivers an integrated, numerically verified L1 simulation of the fictional teaching spacecraft CT-REF-3U, implemented twice (TypeScript and Python) from one set of specifications, and the experiences built on it: a ten-slide Keynote, the flagship lesson *Why does spacecraft orientation determine energy autonomy?*, the flagship experiment *Will the spacecraft survive its next eclipse — and the next fifty?*, a 3D lab view, and one independently runnable research package (Lab 01 ZIP). The Keynote and lesson are integrated into AutonomousEV as public routes on every host that serves `/space`.

Evidence in brief: TypeScript 157 passed / 0 failed / 1 opt-in timing test skipped; Python 89 passed; TypeScript–Python agreement at relative 1e-9; electrical energy ledgers close to about 1e-11 Wh over 50 orbits; browser e2e 20/20 (standalone) and 18/18 on each of two AutonomousEV hosts; every flagship number shown in the browser is bit-identical to the engine re-run in Node (99 of 99 values, Chromium and WebKit); every measured 3D scene runs at 60 fps on an Apple M1 in headless Chromium; the lab ZIP is byte-reproducible and passes in a clean environment and offline. AutonomousEV: build passes, scoped lint 0/0, and the full suite matches the baseline (the only failure is one already present on `main`).

CubeTwin is at internal maturity **M2 (integrated simulation)**. Its models are verified against independent derivations; none is physically validated. It is not a complete 36-lesson platform: one lesson is available, 35 are labelled planned.

## 2. Completed R1 milestones

| Milestone | Delivered |
| --- | --- |
| R1.0 Specification and foundation | Decisions D1–D16 recorded (D17 added during R1); scientific corrections §4.1–4.8 applied (13-SCIENTIFIC-CORRECTIONS); references re-verified (11-REFERENCES); nine model specifications with credibility cards (`spec/models`); versioned parameter file with per-value unit and provenance, **and its JSON Schema** (`spec/parameters/reference-3u.schema.json`, 2020-12, `urn:cubetwin:schema:mission-parameters:1.0.0`); independent fixtures (`scripts/generate_fixtures.py`); npm and uv lockfiles; AutonomousEV baseline |
| R1.1 Scientific engine | `packages/core` (TypeScript) and `python/cubesat_twin` (Python, standard library only): orbit, Sun (β and ephemeris modes), cylindrical eclipse, kinematic attitude, body-mounted solar array, battery energy reservoir with explicit capacity semantics, EPS loads and modes with safe-mode hysteresis, one-node thermal ledger, hybrid event-splitting runtime |
| R1.2 Visualization | One parametric CT-REF-3U model with stable component IDs (18 components); assembled, exploded, x-ray, guided assembly, component selection, power flow, Sun vector; added in the completion pass: **orbit stage** (true-scale Earth and orbit, engine eclipse arcs, Sun direction, cylindrical shadow, enlarged spacecraft), **face normals with cos θ labels**, **one-node thermal view** with an explicit fidelity label, **camera presets** (top/side/front), **full screen** for every stage |
| R1.3 Keynote, lesson, experiment, package | Exactly ten slides with all controls required by §11 (slide 1 now opens on Earth and the orbit; slide 2 shows the spacecraft in the five states model → simulator → emulator → shadow → twin, with honest "illustration / no asset connected" labels); the flagship lesson (Wonder → Research, three levels); **the flagship experiment** (1 orbit to 14 days; attitude and scenario comparisons; orbit view, per-face incidence and power, conversion losses, battery charge/discharge, load, per-orbit balance, SOC, unmet and curtailed energy, capacity, safe-mode transitions, thermal state; the four-question panel separating eclipse survival, long-term sustainability, battery reserve and sustainable operations; CSV/JSON export and validated JSON import); Lab 01 ZIP |
| R1.4 AutonomousEV | Vendored snapshot with checksum test; public routes `/space/cubesat/keynote`, `/space/cubesat/tutorial`, `/space/cubesat/tutorial/orientation-energy-autonomy`; Explore CubeTwin + Keynote on the CubeTwin row of `/space` on four hosts |

## 3. Scientific corrections

All corrections required by §4 of the authorization are implemented and documented in [13-SCIENTIFIC-CORRECTIONS](13-SCIENTIFIC-CORRECTIONS.md): thermal accounting as one control volume with a term-by-term ledger (§13.2); battery capacity semantics — nominal, effective (E_nom · SOH), stored, usable window (§13.3; now exposed as the engine function `batteryCapacity()`, which `simulate()` itself uses); complete attitude conventions with tumbling as an orientation average (§13.4); mutually exclusive Sun and β modes (§13.5); located, scheduled and sampled events labelled (§13.6); independent verification (§13.7); maturity wording (§13.8); heater coupling off by default in a one-node model (§13.9, found during R1.1).

**R0 draft values recomputed (authorization §7):** orbit-average bus power at β = 0°: Sun-pointing face 3.8407 W, Sun-pointing edge 5.4315 W, nadir 2.1079 W, tumbling 3.8407 W (independent quadrature, `spec/fixtures/solar.json`) — the R0 values 3.84 / 5.43 / 2.11 W are confirmed. The R0 eclipse depth of discharge of 6.9 % is **not** reproduced by the nominal scenario, which gives **5.33 %**. Cause, checked: R0 assumed the 2.2 W orbit-average load throughout the 35.75-minute eclipse; the R1 run follows the operating schedule, in which neither the payload window nor a ground pass falls in the first eclipse, so the eclipse load is 1.70 W (1.70 W × 35.75 min ÷ 0.95 = 1.066 Wh = 5.33 % of 20 Wh). Both numbers are correct for their assumptions; the Keynote shows the engine's value, and no R0 number is hard-coded.

## 4. Implemented mathematical models

| Model ID (version) | Content |
| --- | --- |
| `orbit.circular.l1` (1.0.0) | Circular two-body orbit; μ = 3.986004418e14 m³/s², spherical Earth with R = 6378.137 km (D4); RK4 propagator used for convergence checks |
| `environment.sun.l1` (1.0.0) | USNO approximate solar coordinates (ephemeris mode) or a Sun fixed at angle β (β mode) |
| `environment.eclipse.cylindrical.l1` (1.0.0) | Cylindrical shadow, f = acos(√(h² + 2Rh) / (a cos β)) / π; events located by bisection to 1 ms |
| `attitude.kinematic.l1` (1.0.0) | Sun-face, Sun-edge, nadir, inertial, tumbling (Cauchy orientation average ⟨cos θ⟩ = 1/4) |
| `solar.body-mounted.l1` (1.0.0) | P = S · A · η_cell · max(0, n̂·ŝ) per face, η_conv at the bus |
| `battery.energy.l1` (1.0.0) | Energy reservoir: E_eff = E_nom · SOH, SOC window, charge/discharge efficiencies and power limits, curtailed and unmet energy |
| `eps.balance-modes.l1` (1.0.0) | Loads, payload schedule, ground passes, safe-mode entry/recovery with hysteresis and dwell |
| `thermal.one-node.l1` (1.0.0) | One node: absorbed solar, albedo and Earth IR, internal heat, radiation; H = Q_abs + Q_alb + Q_IR − Ė − P_RF |
| `runtime.hybrid.l1` (1.0.0) | Base step plus event splitting, Simpson-mean array power, exact battery energy integration, self-consistent SOC threshold events |

## 5. Verified references

[11-REFERENCES](11-REFERENCES.md) gives every reference a status: 9 verified, 6 partly verified, 4 not verified (Gilmore 2002, Plett 2015, Markley 2014, Montenbruck 2000: publisher pages inaccessible; none of their values is used). Parameter values changed by verification: Earth IR 236 W/m² and albedo 0.30 (Rickman 2023, NASA TFAWS), solar irradiance 1361 W/m² (Kopp & Lean 2011), Sun position from USNO, 3U mass limit from CDS Rev. 14.1.

## 6. Architecture changes

The R0 architecture is kept: `packages/core` (physics), `packages/three` (rendering only; reads engine state, computes no physics), `packages/experience` (Keynote, lessons, experiment), `apps/web`, `python/`, `spec/`. Changes made in R1, with their reason:

- Engine runs in Web Workers. A pool of min(4, cores − 1) workers runs comparison sets in parallel (14-day four-scenario comparison: 14.6 s on one worker → 3.5 s); the result cache is bounded by stored samples (400,000), and long comparison runs keep every n-th engine sample for their charts while metrics come from the full run.
- The flagship stores each result with the configuration that produced it, so exports always reproduce what is on screen, and the UI reports busy until the displayed run matches the controls (found by the traceability test).
- Displayed values carry `data-metric` / `data-value` attributes (unrounded) so browser tests can trace them to the engine.
- Pure flagship configuration module (`packages/experience/src/flagship/config.ts`): durations, ranges, validation, export formats (`cubetwin.flagship-config/1`, `cubetwin.flagship-run/1`).
- New rendering components: `OrbitStage`, thermal colour scale, face-normal overlay, camera presets, `FullscreenFrame`.
- Deterministic vendoring into AutonomousEV with a manifest (base commit, dirty status, tree digest, per-file SHA-256, model and parameter versions, lockfile digests).

## 7. Existing code reused and its authorization status

- **AutonomousEV CubeTwin code: not reused.** Decision D1: no porting until copyright ownership and an explicit MIT authorization are confirmed. The R1 engine was written from the specifications in `spec/models`.
- **Gamyaa Python twin: not used** in code, documentation, data or assets. Interaction patterns were re-implemented independently.
- **Earth imagery** (`assets/earth/*`): copied from AutonomousEV's public folder, documented there as NASA Blue Marble / Black Marble. Checked 5 Dec 2026 against NASA's Blue Marble pages and usage policy: the source family is identified (the cloud layer matches the published 2002 `cloud_combined_2048.jpg` name, size and date pattern), NASA material is generally not subject to US copyright and NASA asks to be credited (credit shown on the landing page). The exact files are **not pixel-matched**; that needs a download of NASA's originals. Details in `THIRD_PARTY_NOTICES.md`.
- Third-party packages: MIT-licensed npm packages (React, three.js, React Three Fiber, drei, KaTeX). KaTeX fonts checked 5 Dec 2026: they ship under the package's MIT licence and are generated by KaTeX's MIT-licensed `katex-fonts` scripts; KaTeX states no separate font licence. Dev-only: Ajv 8 added in this pass for schema tests.

## 8. Newly created files

CubeSatDigitalTwin: everything except `LICENSE` and `README.md` is new in R0/R1 (untracked on top of the initial commit `2d124ca`):

- `packages/core/src` (engine, 25 files incl. tests), `packages/three/src` (11), `packages/experience/src` (21), `apps/web` (standalone app), `python/cubesat_twin`, `python/tests`, `python/pyproject.toml`, `uv.lock`, `requirements.txt`
- `spec/models/*.md`, `spec/parameters/reference-3u.json`, `reference-3u.scenarios.json`, `reference-3u.schema.json`, `spec/fixtures/*.json`
- `labs/lab-01-orientation-energy/` (README, notebook)
- `scripts/`: fixtures, excerpts, lab builder, AutonomousEV sync, Keynote/lesson/model captures, offline check, performance, cross-runtime and timing tests; added in this completion pass: `e2e.mjs`, `e2e-trace.test.ts`, `smoke-webkit.mjs`, `capture-model.mjs`, `check-autonomousev-routes.mjs`
- `.github/workflows/ci.yml` (not executed), `.gitignore`, `.npmrc`, `.nvmrc`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `THIRD_PARTY_NOTICES.md`
- `documentation/00–18` and `documentation/evidence/**`

Added in the completion pass inside existing packages: `packages/core/src/parameters-schema.test.ts`; `packages/three/src/OrbitStage.tsx`, `thermal.ts`; `packages/experience/src/flagship/config.ts`, `config.test.ts`, `decimate.ts`; `apps/web/src/ExperimentPage.tsx`; `python/tests/test_parameter_schema.py`.

Not part of R1 (other work in the same tree, by another session at the product owner's request): `documentation/H0-*.md` (hardware-fidelity audit), the landing page (`apps/web/src/landing/*`, `apps/web/src/earth.ts`, `assets/landing/*`, `documentation/LANDING-PAGE.md`, decision D18), `documentation/evidence/h0`, `documentation/evidence/landing`, `scripts/capture-h0.mjs`.

AutonomousEV (new): `src/vendor/cubetwin/**`, `src/vendor/cubetwin-manifest.test.ts`, `public/cubetwin/earth/*`, `src/app/space/cubesat/keynote/page.tsx`, `tutorial/page.tsx`, `tutorial/orientation-energy-autonomy/page.tsx`, `_cubetwin/experience.tsx`, `cubetwin-routes.test.tsx`.

## 9. Modified files

CubeSatDigitalTwin: `README.md` (install and run instructions for macOS, Linux and Windows).

AutonomousEV: `src/config/premiumAuthRoutes.ts`, `src/app/space/components/showcase/TutorialShowcase.tsx`, `showcase.module.css`, `src/app/space/page.test.tsx`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.mts`, `.claude/launch.json` (details: 18-AUTONOMOUSEV-REGRESSION-REPORT §1). No other AutonomousEV file, host, auth rule or legacy CubeTwin file was changed. The login service (Interns2026) was inspected read-only and needs no change.

## 10. Actual test commands

```bash
# CubeSatDigitalTwin
npm run typecheck
npx vitest run
python/.venv/bin/python -m pytest python/tests -q
CUBETWIN_TIMING=1 npx vitest run scripts/time-simulation.test.ts
npm run build && npm run preview            # then, against http://localhost:4173:
node scripts/e2e.mjs http://localhost:4173
node scripts/smoke-webkit.mjs http://localhost:4173 ~/Library/Caches/ms-playwright/webkit-2359/pw_run.sh
npx vitest run scripts/e2e-trace.test.ts
node scripts/capture-model.mjs http://localhost:4173
node scripts/capture-keynote.mjs http://localhost:4173 documentation/evidence/keynote
node scripts/capture-lesson.mjs http://localhost:4173 documentation/evidence/lesson
node scripts/measure-performance.mjs http://localhost:4173 documentation/evidence/performance-r1-final.json
node scripts/build-labs.mjs                 # twice, comparing SHA-256
node scripts/check-offline.mjs http://localhost:8765 / /platform/ /lesson/orientation-energy-autonomy/ "/keynote/#8" /tutorial/ /experiment/eclipse-survival/
node scripts/sync-to-autonomousev.mjs

# AutonomousEV
npx tsc --noEmit
npx eslint src/vendor/cubetwin src/app/space/cubesat src/app/space/components/showcase
npx vitest run src/vendor/cubetwin-manifest.test.ts src/app/space/cubesat src/app/space/page.test.tsx src/lib/cubetwin
npx next build && git checkout -- next-env.d.ts
npx next start -p 3100                      # then, from CubeSatDigitalTwin:
node scripts/check-autonomousev-routes.mjs 3100
node scripts/e2e.mjs http://autonomous.ev.engineer:3100 --site=autonomousev --map-host=autonomous.ev.engineer --tag=autonomousev
node scripts/e2e.mjs http://aerospace.stellrspace.com:3100 --site=autonomousev --map-host=aerospace.stellrspace.com --tag=stellrspace
npx vitest run                              # full suite
```

## 11. Passed, failed and skipped tests

| Suite | Passed | Failed | Skipped |
| --- | --- | --- | --- |
| CubeSatDigitalTwin TypeScript (Vitest) | 157 | 0 | 1 (opt-in timing run) |
| CubeSatDigitalTwin Python (pytest) | 89 | 0 | 0 |
| Lab 01 package, clean environment (pytest) | 89 | 0 | 0 |
| Browser e2e, standalone (Chromium) | 20 | 0 | 0 |
| Browser e2e, AutonomousEV autonomous.ev.engineer | 18 | 0 | 0 |
| Browser e2e, AutonomousEV aerospace.stellrspace.com | 18 | 0 | 0 |
| AutonomousEV CubeTwin-related tests | 110 | 0 | 0 |
| AutonomousEV full suite | 2,519 | 1 | 1 |

The AutonomousEV failure is the satellite-explorer EXPLODE assertion, which fails on `main` before any R1 change. Baseline: 2,515 tests, 2,513 passed, 1 failed (the same test), 1 skipped. Earlier runs on a loaded machine also timed out two diagnostics-toolkit tests; they pass alone (43/43) and passed in the final run.

## 12. Scientific benchmark results

| Benchmark | Result |
| --- | --- |
| Orbital period, 500 km | 94.616 min (closed form; fixture tolerance rel 1e-12) |
| Critical β, eclipse duration, eclipse fraction | Closed forms; located eclipse events agree with a brute-force geometric scan within 0.1 s |
| Orbit-average bus power, β = 0° / 60° | Face 3.8407 / 4.7491 W; edge 5.4315 / 6.7163 W; nadir 2.1079 / 5.4265 W; tumbling 3.8407 / 4.7491 W (independent quadrature) |
| RK4 propagation order | ≈ 4 (measured 4.04 and 4.02 over one orbit at 10 / 5 / 2.5 s) |
| Energy closure, 50 orbits | Electrical ledger residual ≤ 7.2e-11 Wh in every reference scenario; heat identity relative error ≤ 6.4e-16 |
| Deterministic replay | Two runs bit-identical |
| Step convergence | Results converge with the base step 10 → 5 → 2.5 s within the specified tolerances |
| Scenario outcomes, 50 orbits (Python engine) | Nominal: +2.493 Wh/orbit, min SOC 80.0 %, 0 safe entries. Increased demand, nadir: +0.023 Wh/orbit only after 2 safe-mode entries, min SOC 30.0 %. Degraded battery (SOH 60 %): 13 safe-mode entries, min SOC 27.3 %. Reduced power: +0.943 Wh/orbit, min SOC 79.9 %, 0 safe entries |

## 13. Cross-runtime comparison results

Eight cases (four 24-hour scenarios, β = 45° sun-edge, ephemeris-mode tumbling, the heater illustration, a 30-minute artificial eclipse): every metric of the Python engine agrees with the TypeScript reference at relative 1e-9 (`test_crossruntime`, 9/9). Browser vs Node: 99/99 displayed values bit-identical (Chromium V8 worker and WebKit JavaScriptCore against Node V8).

## 14. Actual screenshots

- Model, three sizes, ten states: `evidence/visual/` (e.g. `desktop-1440x900-orbit.jpg`, `tablet-768x1024-xray-exploded.jpg`, `phone-390x844-layout.jpg`)
- Keynote, every slide and build: `evidence/keynote/` (73 images, 0 overlap/clipping issues)
- Lesson, all stages: `evidence/lesson/`
- AutonomousEV routes and the `/space` row: `evidence/autonomousev-r1/`
- WebKit smoke: `evidence/e2e/webkit-*.jpg`

## 15. Performance measurements

All twelve measured scenes at 60.1–60.2 fps, mean frame 16.6 ms, p95 ≤ 18.7 ms (Apple M1, headless Chromium 151, ANGLE Metal, 1440×900), including the new orbit stage, slide 1 opening, slide 2 states and the experiment page. Engine: 24 h in 47 ms, 50 orbits in 166 ms, 14 days in 714 ms (Node). Details and caveats: [16-PERFORMANCE-REPORT](16-PERFORMANCE-REPORT.md).

## 16. Actual local application URLs

Standalone app (`npm run dev` → port 5173; `npm run preview` → port 4173):

- `http://localhost:5173/` — landing page (decision D18; built by another session at the product owner's request, documented in `LANDING-PAGE.md`)
- `http://localhost:5173/platform` — 3D lab view
- `http://localhost:5173/lesson/orientation-energy-autonomy` — flagship lesson
- `http://localhost:5173/experiment/eclipse-survival` — flagship experiment
- `http://localhost:5173/tutorial` — curriculum map

AutonomousEV (`npm run dev` → port 3000): `http://localhost:3000/space/cubesat/tutorial`, `http://localhost:3000/space/cubesat/tutorial/orientation-energy-autonomy`. Verified in this pass on the production build at `http://autonomous.ev.engineer:3100/…` and `http://aerospace.stellrspace.com:3100/…` (hostnames mapped to 127.0.0.1).

## 17. Actual local Keynote URL

- Standalone: `http://localhost:5173/keynote` (deep links `#1` … `#10`, `#n.b` for a build)
- AutonomousEV: `http://localhost:3000/space/cubesat/keynote`

## 18. Local ZIP package location

`/Users/ananth/Developer/CubeSatDigitalTwin/dist/labs/cubetwin-lab-01-orientation-energy.zip` (5,072,574 bytes, 138 files, SHA-256 `e174d63c9b8213b5a09e72da0832777ecfe52549f9735acc407f889ea8838d2f`, rebuilt 5 Dec 2026; see 17-DOWNLOAD-PACKAGE-VERIFICATION), also served by the standalone app at `/downloads/cubetwin-lab-01-orientation-energy.zip`. Local package only; not released.

## 19. Existing functionality preservation

`/space/cubesat` (legacy CubeTwin) is unchanged and still gated for signed-out visitors; its tests pass. Other `/space` rows, host branding, auth rules (apart from the three new public entries) and rewrites are unchanged. Full-suite comparison with the baseline: no new failures attributable to CubeTwin (§11). Details: [18-AUTONOMOUSEV-REGRESSION-REPORT](18-AUTONOMOUSEV-REGRESSION-REPORT.md).

## 20. Known limitations

- L1 physics: circular orbit without J2, drag or eccentricity (β does not drift in multi-day runs, so the reference scenarios use β mode); cylindrical shadow without penumbra; kinematic attitude (no rigid-body dynamics, wheels or torques); constant cell and conversion efficiencies, no I–V curve or temperature coefficient; energy-only battery (no OCV, internal resistance or ageing; SOH constant within a run); one-node thermal model (one temperature for the whole spacecraft; heater coupling off by default).
- The 3D model is procedural and recognisable but simplified; it is not derived from a schematic, PCB layout or CAD data (see the product owner's H0 hardware-fidelity brief, handled separately).
- All data are simulated; synthetic measurements are labelled SYNTHETIC. No measured data, no physical validation.
- One lesson of 36 is available; research labs beyond Lab 01 are planned.
- Optional GLB export (D9) is **not implemented**.

## 21. Unresolved issues

1. **Native Safari not tested.** Only Playwright WebKit 26.5 (a separate build) was run. A read-only native Safari check was attempted on 5 Dec 2026 and blocked: the Claude app has no macOS Accessibility and Screen Recording permission on this Mac.
2. **CI not executed.** The workflow is written; nothing was pushed. Windows untested.
3. Any later change to the standalone app or the engine changes the lab ZIP: rebuild it (`node scripts/build-labs.mjs`) before handing it out; this report's SHA-256 is for the build made after the landing page was final.
4. D17 exception (amended in 10-RISKS-AND-DECISIONS by the landing-page work): the repository link appears only in the standalone landing-page footer. Keynote, lesson, experiment, the lab package and the AutonomousEV pages show no GitHub link (verified by e2e, the route checks and a search of the packaged build). The repository has no release yet, so that link leads to the source, not to a download.
5. Earth textures: source family identified and credit shown; exact NASA files not pixel-matched (needs a download of NASA's originals). KaTeX font licence confirmed (MIT).
6. The legacy `/space/cubesat` page shows a 94.5-minute period (6371 km Earth) while the Keynote shows 94.6 minutes (6378.137 km, D4). Legacy pages keep 6371 km until an approved migration (D4); the difference is visible to visitors who compare both.
7. AutonomousEV: two diagnostics-toolkit tests are sensitive to machine load (5 s timeouts) and the EXPLODE test fails on `main`. Both pre-exist R1.
8. Touch-swipe navigation and screen-reader behaviour were not tested on real devices.
9. Four references remain unverifiable from this environment (§5); none supports a value in use.
10. `npm audit` (4 Dec 2026): 3 advisories, none high or critical — Vitest and @vitest/mocker (moderate, development only) and KaTeX (low, prototype pollution bypassing `trust`; CubeTwin renders only its own formula strings with `trust` off). Upgrade both before a public release; not changed in R1 to avoid altering verified rendering and the AutonomousEV lockfile without review.

## 22. Recommended R2 scope

Subject to approval, in priority order:

1. **Hardware fidelity H0 → H1/H2 (product owner's new brief).** Take the H0 audit to an engineering component registry and the first EPS component-to-system prototype, reusing the R1 engine, inspector and verification approach. This addresses the largest visual and engineering gap reviewers will see.
2. **Power and Energy Laboratory (roadmap R2):** battery L2 (Thevenin equivalent circuit with OCV–SOC and temperature dependence), cell temperature coefficient coupled to a multi-node thermal model, numerical orbit L2 with J2 so β evolves over multi-day runs.
3. Publication steps that need your approval: commit and push both repositories, run CI on three operating systems, publish Lab 01 as a GitHub release, then add a real download link.
4. Native Safari and real-device checks (iPhone, iPad, Android).
5. CubeTwin-1.0 parity and migration of `/space/cubesat` to `core`, only after the copyright and MIT authorization under D1 is confirmed.
6. Lessons 10–21 (core subset), each with its own downloadable package built by the same pipeline.
