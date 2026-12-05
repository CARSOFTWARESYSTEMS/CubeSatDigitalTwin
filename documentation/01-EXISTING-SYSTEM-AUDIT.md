# 01 · Existing system audit

Release R0 · 4 December 2026 · Status: draft for review

What exists today, what it does, and what it gets right or wrong scientifically. Facts come from reading source at the commits named below and from running the tests named below on this machine. Anything not inspected is marked as such.

## 1. Repositories and working-tree state

| Repository | Local path | Remote, visibility, licence | State at R0 |
| --- | --- | --- | --- |
| CubeSatDigitalTwin | `/Users/ananth/Developer/CubeSatDigitalTwin` | github.com/CARSOFTWARESYSTEMS/CubeSatDigitalTwin · **public** · MIT (© 2026 CAR SOFTWARE SYSTEMS) | `main` at `2d124ca` "Initial commit": `LICENSE` and a two-line `README.md`. Clean. |
| AutonomousEV | `/Users/ananth/Developer/AutonomousEV` | github.com/CARSOFTWARESYSTEMS/AutonomousEV · **public** · **no licence file** (all rights reserved by default) | `main` at `67a1a01`, clean, level with `origin/main`. Next.js 16.2.3, React 19.2.4, three 0.186, R3F 9.8, drei 10.7, postprocessing, zustand, Vitest 4, Playwright 1.62. Node 22.22.2 locally. |
| gamyaa-satellite-digital-twin | `/Users/ananth/Developer/gamyaa-satellite-digital-twin` | github.com/CARSOFTWARESYSTEMS/gamyaa-satellite-digital-twin · **private** · **no licence** | Python ≥3.10, Pydantic 2 and `sgp4`. About 18,200 lines of engine code. **993 tests pass** (`pytest`, run 4 Dec 2026, 108 s). README credits Gamyaa Aero Systems Pvt Ltd as developer. |
| iTelematicsWebApp | `/Users/ananth/iTelematics/iTelematicsWebApp` | github.com/CARSOFTWARESYSTEMS/iTelematicsWebApp · **public** · **no licence** | Source of itelematics.com, including the Space Digital Twin (`src/components/space-twin`, `src/lib/space-twin`). Next 15.5, three 0.186, R3F 9.8. |
| gamyaa | `/Users/ananth/Developer/gamyaa` | github.com/gamyaaaerosystems/gamyaa (another organisation) · **public** · **no licence** | Source of gamyaa.in, including the keynote (`src/components/keynote`, `src/content/keynote.ts`). Next 16.4.6, React 19.3. |

Nothing was committed, pushed or deployed in R0. The only changes are the files in `documentation/` of CubeSatDigitalTwin.

## 2. CubeTwin in AutonomousEV (`/space/cubesat`)

### 2.1 Route, access and hosts

- Route files: `src/app/space/cubesat/` (page, SEO, Open Graph card, icon, 7 components, 2,594-line CSS module).
- Engine and content: `src/lib/cubetwin/` (`engine.ts` 587 lines, `scenario.ts` 547, `content.ts`, `learning.json` with the 12-week plan, worker, export, download).
- **Access:** `src/config/premiumAuthRoutes.ts` lists `/space/cubesat` as `required-login` with `publicPreview: true`. Anonymous visitors get the server-rendered preview and a login card. The live page confirmed this: autonomous.ev.engineer/space/cubesat showed "Login to view premium content" in the R0 browser session. **The full live experience was therefore not inspected live**; it was audited from source at `67a1a01`. Route matching is exact: a new `/space/cubesat/keynote` would default to `optional-login` unless it is listed.
- **Hosts:** `/space/cubesat` is one of the pages aerospace.stellrspace.com serves from its own copy (`src/data/space-host-brands.ts`, `STELLR_SPACE.paths`, rewritten to `/stellrspace-space/space/cubesat`). Organisation names on the page come from `hostOrganisation()` / `hostText()`. Any new route or button has to be checked on the STELLR host as well.

### 2.2 Features (all retained by the plan)

| Area | What exists |
| --- | --- |
| Simulator | Editable scenario (orbit, solar, battery, loads, thermal, activities), runs in a Web Worker, recorded playback, power/SOC charts, full tabular history |
| Model outputs | SOC, depth of discharge, OCV-based voltage with resistance sag, current, lumped battery temperature, energy ledger (generated, consumed, rejected, unmet, conversion loss, capacity removed, closure residual), per-orbit margin, equivalent full cycles, brownout and safe-mode events, activity outcomes |
| Mission logic | Safe mode with separate entry and recovery thresholds, hysteresis and dwell time; deferral of non-critical payload and downlink below the reserve |
| Faults | 11 injectable faults: solar degradation, panel loss, extended eclipse, payload overrun, load spike, capacity fade, resistance rise, heater stuck on, SOC bias, telemetry dropout, charge loss. Truth, sensed and observed values are kept separate |
| Uncertainty | Seeded Monte Carlo (≤100 trials, ≤30 % uniform variation of capacity, resistance, solar and load), completion probability with a 95 % Wilson interval |
| Data | JSON and CSV export with units, version and assumptions; validated JSON import (bounds, duplicate IDs, overlapping activities, spreadsheet-formula neutralisation) |
| Learning | 12-week roadmap with checklists, 8 workbook exercises, local notes, 97-term glossary, FAQ, references, 35-page printable workbook |
| 3D / visuals | `HeroScene`, `OrbitVisual` (desktop WebGL reads recorded model state; mobile gets a static diagram) |
| Quality evidence on file | `docs/cubetwin-implementation.md` (12 Sep 2026): 15 browser acceptance checks, axe zero violations, Lighthouse a11y 100, performance 94 on simulated mobile |

### 2.3 The CubeTwin engine, scientifically

| Model | Implementation | Assessment |
| --- | --- | --- |
| Orbit | `T = 2π√((R+h)³/μ)`, R = 6371 km (mean radius), μ = 398600.4418 km³/s² | Correct for a circular two-body orbit. The mean radius differs from the WGS-84 equatorial radius (6378.137 km) used by most astrodynamics references and tools. At 500 km the period differs by 0.15 min (94.47 vs 94.62 min). |
| Eclipse | Fixed user-entered minutes at the end of each orbit; inclination is descriptive only | **Not derived from geometry.** The 35-minute default is close to the β = 0° worst case (35.7 min). No β angle, no season, no Sun position. |
| Solar | Peak-power mode, or `S·A·η·max(0, cos θ)` with a **fixed** incidence angle, × conversion × degradation × fault factors | Cosine law is correct. No attitude or panel geometry, so orientation cannot change power. The peak-power mode bypasses physics entirely. |
| Battery energy | Event-split integration of piecewise-constant power. Charge × η_c, discharge ÷ η_d, explicit rejected, unmet and loss terms | **Strong.** Exact for piecewise-constant inputs, conservation tested. It drains to 0 % (no minimum-SOC cutoff), which may be a deliberate teaching choice but should be a parameter. |
| Battery voltage | OCV(SOC) lookup, `I = P/OCV`, `V = OCV − I·R` | Disclosed approximation. It does not satisfy `P = V·I` at the terminal. The exact single-resistor solution is `I = (OCV − √(OCV² − 4RP)) / 2R`. The error grows with I·R/OCV, and undervoltage detection relies on this V. |
| Thermal | One battery node: `C dT/dt = I²R + Q_ext − (T − T_bus)/R_th` | Disclosed as uncalibrated. No radiation, no environment. Temperature does not feed back into capacity, resistance or efficiency (one-way coupling). |
| Capacity fade | Clamps stored energy to the reduced maximum (SOC rises relative to the new capacity) | Conservative and accounted for, but **different from the Python engine**, which preserves SOC and removes proportional energy (§4). |
| Monte Carlo | 32-bit LCG, independent uniform ±x %, ≤100 trials | Reproducible and fine for teaching. Too coarse for research use (no distribution choice, no correlation, no convergence check). |

Strengths to keep: event-splitting integration, explicit energy ledger with a closure test, truth/sensed/observed separation, deterministic seeded replay, validated import, Web Worker execution and honest labelling.

### 2.4 Tests run in R0

```
npx vitest run src/lib/cubetwin src/components/satellite-explorer/simulation src/components/space-academy/missions
Test Files 4 passed (4) · Tests 108 passed (108)
  src/lib/cubetwin/engine.test.ts                          43
  src/components/satellite-explorer/simulation/*.test.ts    49
  src/components/space-academy/missions/models.test.ts      16
```

The full AutonomousEV suite was not run in R0. Before R1 changes anything, a baseline run is recorded, because one Satellite Explorer UI test was known to fail on `main` on 25 Nov 2026 (EXPLODE control), independent of any change.

## 3. Other reusable work in AutonomousEV

| Asset | Location | Relevance |
| --- | --- | --- |
| **Satellite Explorer 3D** (≈13,000 lines) | `src/components/satellite-explorer/`, route `/space/satellite-engineering/interactive-3d`, doc `docs/satellite-explorer.md` | 6U Earth-observation reference spacecraft, procedural geometry with semantic component IDs, explode / X-ray / build mode, power, data and RF flow overlays, camera presets, label projector (DOM overlay, avoids the drei `<Html>` + React 19 crash), quality tiers, reduced motion, mission state machine with deterministic `missionSnapshotAt(t)`. Its `SatelliteStateSource` interface was written so that "CubeTwin, for example" could drive it. Physics: circular 525 km / 97.5° orbit over a rotating Earth, fixed Sun, numerically located eclipse and ground pass, 34 W array, 40 Wh energy-bucket battery. **Its simulation frame uses the three.js Y-up convention** (Y = north). |
| Earth rendering | `src/components/space-3d/RealEarth.tsx`, `public/space/satellite-explorer/earth-*.jpg` (3.2 MB) | Shader Earth with day/night/clouds. Textures are NASA Visible Earth Blue Marble (public domain), so redistribution in the MIT repo is allowed with credit. |
| Space Academy lesson engine | `src/components/space-academy/` | Mission Lab (Explore / Learn / Challenge), narration via Web Speech API, telemetry chart, model viewer. *Survive the Eclipse* derives eclipse fraction from geometry (`asin(R/(R+h))/π`, β = 0) and reuses `batteryStep` from CubeTwin. |
| Satellite Energy Academy | `src/app/space/satellite-energy-academy/` | Small solar-angle lesson engine and SVG diagram. |
| Mission-health twin | `src/app/space/components/health/` | Scenario numbers with consistency tests. |
| Space Research showcase | `src/components/space-research-showcase/` | Gold-foil spacecraft hero scene: the visual direction the owner accepted on 11 Nov 2026. |
| Model Rocketry presentation mode | `src/app/space/model-rocketry/components/PresentationMode.tsx` | A simpler in-page slide mode. |
| `/space` showcase | `src/app/space/components/showcase/TutorialShowcase.tsx` | The "Learn by building mission-ready thinking" section (`SpaceLanding.tsx:461`). The CubeTwin row has **one** CTA, "Explore CubeTwin". `Item.cta` is a single object, so adding Keynote and Source Code means extending the type with secondary actions. |

### 3.1 Duplicated scientific models (central finding)

At least five independent implementations of orbit, eclipse and power exist across the ecosystem, each with its own parameters and conventions:

| Implementation | Spacecraft | Orbit | Eclipse | Solar | Battery |
| --- | --- | --- | --- | --- | --- |
| CubeTwin engine (TS) | 3U | 500 km circular, R = 6371 | fixed 35 min | 20 W peak or S·A·η·cos θ (fixed θ) | 40 Wh, energy + OCV/R |
| Satellite Explorer (TS) | 6U | 525 km, 97.5°, rotating Earth, Y-up | numerically located | 34 W deployable | 40 Wh energy bucket |
| Space Academy eclipse (TS) | 1U | 500 km default, R = 6371 | geometric, β = 0 | 1.9 / 5.6 W averaged | packs of 5.4 Wh, CubeTwin `batteryStep` |
| Energy Academy (TS) | panel | none | none | S·A·η·cos θ | none |
| Gamyaa twin (Python) | configurable | L0 timing profile or L1 SGP4 | profile or cylindrical | array model + degradation | SOC limits, power limits; capacity loss preserves SOC |

None of them is wrong for its own lesson. Together, though, they cannot all be "the" CubeTwin model. Their conventions disagree: Earth radius, frame orientation, the semantics of capacity loss, the minimum SOC. That is exactly the situation brief §25 asks us to avoid. The plan does not rewrite them in place. It gives the new core one specification and golden fixtures, then migrates pages to it one at a time, with parity checks (03-ARCHITECTURE §6).

## 4. Gamyaa Satellite Digital Twin (Python)

The most complete scientific code in the ecosystem, and directly relevant:

- Engine with a model registry, orchestrator, events, scenarios (8, one on the real orbit of the KOYO Hex20 satellite), CSV telemetry import, synthetic telemetry generator, model-vs-data residuals and RMSE, battery capacity estimation, trade studies, a localhost API, a desktop app and 24 Physics & Maths lessons.
- Real external data: KOYO Hex20 telemetry via SatNOGS and CelesTrak orbit elements, with documented field mapping and an eclipse-timing check (`docs/orbit_twin_validation.md`).
- `docs/equations.md` documents every implemented equation with its code location. That is the pattern the brief asks for.

Constraints: the repository is **private with no licence**, and its README names Gamyaa Aero Systems as developer. Copying its code into the public MIT CubeSatDigitalTwin repository is a licensing and ownership decision (10-RISKS-AND-DECISIONS, D1). Independently of that decision, it is valuable as an **independent cross-check**: two separately written implementations agreeing on the same fixtures is stronger verification evidence than one shared implementation.

## 5. Keynote and twin references with local source

- **Gamyaa keynote** (`gamyaa/src/components/keynote/keynote.tsx`, 488 lines): a reducer with per-slide builds (Next reveals the next build before changing slide), one slide mounted at a time plus the outgoing one during a 0.7 s exit, slide number mirrored in the URL hash with `replaceState`, keys ← → Space PageUp PageDown Home End 1–6 F Esc, swipe, wheel deliberately ignored, controls hidden after 2.8 s idle. Slide wording lives in `content/keynote.ts`, and the worked example's values are **derived from the same data and rules** as the product demo, never retyped. That is the property CubeTwin's Keynote needs.
- **iTelematics Space Digital Twin** (`iTelematicsWebApp/src/components/space-twin`): four scenes (satellite, constellation, spacecraft, station), staged playback (Reveal → Explore → Health → Recovery), subsystem chips, full screen, share link, procedural textures, recorded narration MP3s for the solar-system scene. The provenance and licence of those audio files were not checked in R0.

## 6. What was not inspected

- The live CubeTwin full experience (login wall). Audited from source instead.
- Blueprint beyond its public landing page (no account was created).
- The iTelematics narration audio and texture provenance.
- None of the standards and references in 11-REFERENCES were opened in R0. Their editions are listed as to-be-verified.
