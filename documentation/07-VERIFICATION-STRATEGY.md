# 07 · Verification and test strategy

Release R0 · 4 December 2026 · Status: proposal for review

Verification asks whether the code implements the equations correctly. Validation asks whether the equations represent the physical system. This document covers verification and the application tests. Validation needs measured data, which does not exist yet (04-SCIENTIFIC-MODELS §6, gate G4).

## 1. Layers

| Layer | Tool | Runs in | What it proves |
| --- | --- | --- | --- |
| Golden fixtures | JSON in `spec/fixtures`, read by Vitest and pytest | CubeSatDigitalTwin | TS and Python implementations agree with the specified values within stated tolerances |
| Analytical benchmarks | Vitest + pytest | CubeSatDigitalTwin | Closed-form cases (04 §4), convergence order, conservation |
| Property tests | fast-check (TS), Hypothesis (Python) | CubeSatDigitalTwin | Invariants hold for random valid inputs: SOC within limits, energy closure, power never negative, unit normalisation |
| Scenario regression | stored trajectories (CSV, hashed) | CubeSatDigitalTwin | A change that alters results is visible in review; regenerating needs an explicit command and a reason |
| CubeTwin-1.0 parity (R2) | existing `src/lib/cubetwin` outputs as fixtures | CubeSatDigitalTwin | The new core reproduces the current page, or each difference is documented |
| Notebooks | nbmake / nbclient | CubeSatDigitalTwin CI | Every notebook executes from a clean environment |
| Lab packages (R2+) | script: unzip → fresh venv → install → pytest → run notebook | CI matrix: macOS, Windows, Linux | Each download works on its own, offline after install |
| Component tests | Vitest + Testing Library | both repos | Controls, inspector, keyboard paths, values rendered equal engine values |
| Browser acceptance | Playwright scripts (the AutonomousEV `scripts/test-*.cjs` pattern) | both repos | Keynote controls, deep links, full screen, captions, mobile layouts, no console errors, analytics blocked during runs |
| Accessibility | axe in Playwright + manual keyboard pass | both repos | No serious or critical violations; keyboard-only completion of the keynote and the lesson |
| Visual audit | Playwright screenshots + overlap/clipping script | both repos | No clipped or overlapping text at 1440×900, 1280×800 and 390×844, in every slide and build |
| Performance | rAF frame-time sampling, WebGL draw-call and triangle counters, CDP main-thread metrics | both repos | Measured frame rate per scene and quality tier, with hardware and browser recorded |
| Offline | Playwright with network disabled after install | CubeSatDigitalTwin | The standalone app and labs need no network |

## 2. Tolerances

Defined in each fixture before the first run, each with a justification (examples in 04-SCIENTIFIC-MODELS §4). Rules:

- Closed-form comparisons: relative 1e-12.
- Cross-runtime comparisons: relative 1e-9, to allow for libm differences in transcendental functions.
- Integrator results: tolerance set from the integrator's order and step, and an **observed order of convergence** test, so the tolerance is backed by evidence and not chosen to pass.
- Monte Carlo: compare within 3 standard errors, using a fixed seed.

## 3. Reporting

Every release report lists the commands run, test counts (passed / failed / skipped, with reasons), the machine, OS, browser and Node and Python versions, and links to stored artefacts (screenshots, JSON results). No result is reported that was not produced by a run in that release.

## 4. AutonomousEV regression protocol

1. Before any change, record a baseline full `npx vitest run` on `main` with nothing else running. On 25 Nov 2026 some failures appeared that are unrelated to any change: a Satellite Explorer EXPLODE test, and load-sensitive analytics tests.
2. After the change, rerun the full suite. Any failing file is rerun alone. A failure that persists is compared against the baseline commit in an external worktree before it is attributed to the change.
3. `npm run build` (needs network for Google Fonts), `npx tsc --noEmit`, scoped ESLint on touched paths.
4. Browser checks on a production build (`npm run start -- --port 3100`): `/space` (all hosts that render it, including the aerospace.stellrspace.com copy, via host-resolver mapping), `/space/cubesat` (signed in and signed out, via the mocked session used in earlier releases), `/space/cubesat/keynote`.
5. Before and after screenshots of the CubeTwin showcase row, to show that only the added buttons changed.
