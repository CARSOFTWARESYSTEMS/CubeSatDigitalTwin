# 06 · Keynote storyboard and flagship lesson design

Release R0 · 4 December 2026 · Status: proposal for review

## Part A — Keynote: *From First Principles to Digital Twins*

Subtitle: *Understanding, Modeling and Validating Spacecraft Systems*. Exactly 10 slides, 15–20 minutes, no hidden slides.

### A.1 Conventions for every slide

- **Composition:** large title left (Gamyaa scale), at most one secondary line and one row of mono labels; live 3D or diagram right or full-bleed. On phones the 3D sits above the text.
- **Builds:** Next (→, Space, swipe left) reveals the slide's next build before moving on. Back lands on the previous slide fully built.
- **Values:** every number has a source tag: `ENGINE` (computed live from `core` with the current parameters), `SPEC` (reference-mission parameter), `SYNTHETIC` or `MEASURED`. No number is typed into slide text; slide copy interpolates engine output, and a test fails if a rendered number differs from the engine's.
- **Scientific Details (D key or button):** an overlay with the equations, parameter values, assumptions and model-card status behind what is on screen.
- **Presenter view (P key, or `?presenter=1` in a second window):** notes, the next slide, a timer. Two windows stay in sync through `BroadcastChannel` (local only, no server).
- **Captions and transcript:** each build has a caption line; the full transcript is one click away and printable. Narration (optional, off by default) reads the same text via the browser's speech synthesis. Audio starts only after a user gesture.
- **Autoplay (optional):** advances on caption length. Any pointer, key or control interaction on a live experiment pauses it until the presenter resumes.
- **Fallbacks:** reduced motion gives instant transitions and a static camera; without WebGL each slide shows a still rendered from the same scene plus the live numbers.
- **URL:** `/space/cubesat/keynote#3` (slide) or `#3.2` (slide and build), shareable, mirrored with `replaceState` so Back leaves the keynote in one step.

### A.2 Slides

**1 · Can we understand a spacecraft without touching it?**
- Visual: night-side Earth with terminator → camera approaches the reference 3U → a scan line sweeps the hull and the digital representation (component outlines and IDs) appears beneath it → title.
- Builds: (1) Earth and orbit, (2) spacecraft close-up, (3) digital reveal, (4) the question.
- Live values: altitude 500 km (`SPEC`), speed 7.61 km/s and period 94.6 min (`ENGINE`).
- Note: "CT-REF-3U is a fictional teaching spacecraft." Narration: "Five hundred kilometres up, moving at seven and a half kilometres per second, a spacecraft can only be understood through its models and the data it sends."

**2 · A Digital Twin is more than a simulation.**
- Visual: the same spacecraft in five states, one per build. **Digital model** (static geometry, grey) → **Simulator** (orbit and power animate from the model) → **Emulator** (OBC board highlighted; a concept panel shows software running against an emulated interface, labelled *concept illustration*) → **Digital shadow** (a one-way arrow from an identified physical asset into the model) → **Digital twin** (two-way: data in, decisions out, tied to one identified asset). An *AI tools* chip attaches to the side: "assists analysis; does not replace physics".
- Classification after Kritzinger et al. (2018) and the National Academies (2024) report.
- Honest status line: "CubeTwin today: integrated simulation (M2 target). An operational twin needs an identified physical asset (M3+)."

**3 · Physics. Mathematics. Data.**
- Visual: Sun rays hit one face. The presenter drags the attitude dial; θ, cos θ, P_array and SOC update with substituted values: `P = 1361 × 0.018 × 0.28 × 0.90 × cos θ`.
- Builds: (1) physics, the photons and the face; (2) mathematics, the equation with live substitution; (3) data, a few `SYNTHETIC` measurement points with error bars beside the predicted curve; (4) calibration and validation as one sentence each; (5) where AI helps: learning residuals the physics leaves out, inside physical bounds.

**4 · Inside a CubeSat.**
- Visual: premium exploded view of the 3U. Click or keyboard-select a component → inspector card (purpose, mass and power from the mission spec, its model, its telemetry channels, its failure modes).
- Components: structure, four body-mounted panels, EPS, battery, OBC, ADCS (sun sensors, magnetorquers, reaction wheels), UHF radio and tape antenna, thermal (battery heater, sensors), health-monitoring payload, harness.
- Builds: (1) assembled, (2) exploded, (3) X-ray power path (array → EPS → battery → loads, from the engine's current flows), (4) free inspection.

**5 · How do we build it?**
- Visual: lifecycle ribbon *Mission concept → Requirements → Architecture → Hardware → Firmware → Flight software → Ground software → Integration → Verification → Validation*. A synchronized 3D assembly: chassis → board stack (EPS, OBC, radio) → battery → ADCS → harness → panels → antenna stowed.
- Each stage shows the artefact it produces (requirement, block diagram, schematic, firmware module, test report) as small labelled cards.
- Stage names follow the NASA Systems Engineering Handbook life-cycle vocabulary in simplified form, and say so.

**6 · From physical laws to executable models.**
- Visual: the model graph (03-ARCHITECTURE §4), **generated from the model registry**, not drawn by hand. Edges animate with the values flowing along them. Selecting a node shows its equation, a short TypeScript excerpt and the matching Python excerpt (from the real source files, inserted at build time).
- Builds: orbit → Sun and eclipse → attitude → solar → EPS → battery → thermal → modes.

**7 · Connect the model to reality.**
- Visual: a laboratory demonstrator on a bench (sensors, microcontroller, serial link) → ground software → time alignment → estimator → model. Packets flow; the estimator plot shows predicted SOC, `SYNTHETIC` measurements and the updated estimate with its uncertainty band (a Kalman update of a one-state SOC model).
- Honest label on every data element: "SYNTHETIC: generated by the engine plus a stated sensor noise model. No physical demonstrator is connected yet."

**8 · Will the spacecraft survive? (flagship, live)**
- Question on screen: *Will it survive the next eclipse, and the next fifty?*
- Controls: scenario (`nominal`, `nadir-science`, `degraded-battery`, `reduced-load`), attitude, payload duty, SOH, initial SOC, battery capacity, minimum reserve, and an eclipse override labelled as an override.
- Visual: orbit around Earth with the eclipse arc, spacecraft attitude, a power-flow ribbon, and below it the SOC trace for 24 h with reserve and safe-mode lines, plus the energy ledger (generated, consumed, losses, curtailed, unmet) and mode timeline. A scrubber reads the precomputed trajectory.
- Verdict line computed from explicit criteria: minimum SOC versus reserve, unmet energy = 0, per-orbit margin sign, time to reserve if negative. Example wording: "Energy-negative: −0.49 W per orbit. Reserve reached at T+… h." The numbers are filled in by the engine; this document deliberately does not predict them.
- Compare: pin up to three runs side by side.
- Footnote: "A positive energy balance in this simplified model does not establish flight readiness."

**9 · How do we know the model is credible?**
- Builds: (1) **Verification**: benchmark tiles pass live in the browser (period vs formula, eclipse vs formula, energy closure residual, TS vs Python fixture agreement). (2) **Validation**: predicted vs observed with residuals and an uncertainty band. Observations are `SYNTHETIC` (a "truth" model with perturbed parameters plus noise) and are labelled so. No measured data exists yet. (3) **Maturity ladder** M0–M5 with CubeTwin's actual position marked. (4) Advantages and limitations, two short columns. (5) Open research questions.

**10 · Build. Experiment. Reproduce.**
- Visual: the spacecraft rotates slowly above the four pillars: tutorial, research laboratory, open source, physical hardware.
- CTAs, shown **only when their target exists** at release time: *Explore Tutorial* (R1: the solar lesson), *Open Research Lab* (shown as "Planned · R5" text, not a button, until it exists), *Download Source Code* (GitHub ZIP of the tagged release), *View GitHub*.
- Closing line: *From First Principles to Digital Twins.*

### A.3 Keynote acceptance checks

10 slides exactly; keyboard ← → Space PageUp PageDown Home End 1–9 and 0 for slide 10, F full screen, Esc exits full screen, O overview, D details, P presenter, N narration, C captions; swipe; overview grid; progress bar; deep links; autoplay pauses on interaction; captions on every build; no number on screen that the engine did not produce or the spec does not hold; axe without serious issues; works at 1440×900, 1280×800, 390×844; frame rate measured and reported.

## Part B — Flagship lesson (R1): *Why does a spacecraft lose power when its orientation changes?*

Covers the core of curriculum lessons 13–14 and seeds 15. Built on the lesson shell that every later lesson reuses.

| Stage | Content |
| --- | --- |
| 1 Wonder | Two identical 3U spacecraft in the same orbit: one keeps a face to the Sun, one points at Earth. One stays charged; the other drains. Why? |
| 2 Observe | 3D: the spacecraft over one orbit with per-face illumination coloured by n̂·ŝ, a Sun vector, and a live power trace. Switch attitude modes. |
| 3 Understand | Photons, irradiance, projected area, why only the normal component counts, eclipse. Plain language, one diagram per idea. |
| 4 Derive | From irradiance to power: `P = S·A·η·cos θ` from projected area; vectors and the dot product; sum over faces with `max(0, ·)`; orbit average as an integral; Cauchy's result for tumbling bodies; β and eclipse fraction. Every symbol, unit, assumption and validity limit. |
| 5 Implement | The TypeScript function and the Python function side by side, each line linked to its equation term; the fixture file they both pass. |
| 6 Experiment | Controls: attitude mode, β, cell efficiency, area, conversion efficiency. Outputs: per-face power, array power over one orbit, orbit-average power, margin against load. Substitution panel, chart, 3D, reset, shareable scenario URL. |
| 7 Validate | Live checks: normal-incidence maximum, cosine law, zero behind the panel, sun-pointing average = (1 − f)·P_face, Monte Carlo tumbling average vs Cauchy. Limitations: no temperature effect, albedo, partial shading or degradation (L1). |
| 8 Research | Questions (best attitude for a nadir-pointing imager? effect of β over a year?), the L2 temperature model, references, and the downloadable lab: notebook, Python package, fixtures. |

**Depth levels:** *Concept* (stages 1–3 and a simplified 6), *Engineering* (all stages, equations, code), *Research* (adds β-year sweeps, Monte Carlo attitude statistics, notebook export). No level is locked.

## Part C — UI and UX plan (summary)

- **Design language:** AutonomousEV's Space theme (Manrope / Inter, `spaceTheme` tokens) inside the site, raised to the iTelematics bar the owner set: deep navy surfaces, cyan for telemetry, gold only for the spacecraft, mono uppercase labels, generous spacing. Highlights use animated borders, not filled backgrounds. Text is never clipped or overlapping: an automated overlap and clipping audit runs at three viewport sizes.
- **Lesson layout (desktop):** collapsible chapter navigation left; 3D centre; collapsible inspector right (component, principle, equations, parameters, code, telemetry, fidelity, evidence, references); synchronized charts and timeline bottom. **Tablet and phone:** 3D on top, inspector as a bottom sheet, navigation in a drawer, reduced render quality, no horizontal overflow, horizontally scrollable equations.
- **Progressive disclosure:** a few details by default, expand for more. Every 3D view has a keyboard path and a non-3D alternative (table and diagram with the same numbers).
- **3D quality:** physically based materials with a generated environment map (no HDR download); procedural textures for cells and foil; the Satellite Explorer quality tiers (device memory, cores, WebGL 2, software rendering); DPR clamp 1.75; labels as a DOM overlay projected per frame (drei `<Html>` crashes under React 19 when labels mount and unmount often).
- **Performance budget, measured not assumed:** frame time, draw calls, triangles and main-thread time captured per scene on an Apple Silicon Mac in Chrome and Safari, reported with hardware and browser versions.
