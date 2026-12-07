# 19 · Engineering fidelity and rendering stability (Hardware Explorer, Eclipse Survival)

Scope: `/hardware` and `/experiment/eclipse-survival`, plus the shared 3D code they use (and other pages use too).
Brief: *Engineering-Grade Hardware Fidelity, Research Excellence, 3D Rendering Stability & Ultra-Premium UI*.
Method: KEEP → OPTIMIZE → CONSOLIDATE → REMOVE. No feature, page or dashboard was added. No specification, telemetry or
qualification claim was invented, and the engine (`packages/core`) is unchanged.
Date: 7 Dec 2026. Evidence: [`evidence/stability/`](evidence/stability/). Nothing is committed.

| # | Deliverable | Section |
| --- | --- | --- |
| 1 | Product and architecture audit | §1 |
| 2 | Eclipse Survival decision | §2 |
| 3–5 | Hardware fidelity audit, traceability, verified vs approximate list | §3 |
| 6 | Geometry and material corrections | §4 |
| 7–8 | Flicker root causes and fixes | §5 |
| 9 | Before/after visual comparison | §6 |
| 10–12 | Theme assessment, Hardware Explorer, Eclipse Survival | §7 |
| 13 | Research value | §8 |
| 14 | Scientific verification | §9 |
| 15 | Performance | §10 |
| 16 | Browser and device validation | §11 |
| 17 | Limitations and reported ambiguities | §12 |
| 18 | Modified, added and removed files | §13 |

---

## 1. Audit (baseline, HEAD `26d1577`)

- **Stack.** `packages/core` holds the L1 engine and the HW-A registry. `packages/three` renders with React Three Fiber
  (three 0.186, R3F 9, drei 10). `packages/experience` holds the UI, and `apps/web` is the Vite app.
- **3D stages.**
  - `HardwareStage`: studio lighting; model in mm, scaled 0.001.
  - `OrbitStage`: Earth and orbit to scale.
  - `SpacecraftStage`: logarithmic depth buffer.
- **Registry.** 518 records: L0 1, L1 8, L2 20, L3 361, L4 114, L5 14; 36 interfaces.
  - The 475 modelled parts in the page strip are the L3 + L4 records.
  - The per-subsystem audit is [H0-HARDWARE-FIDELITY-AUDIT.md](H0-HARDWARE-FIDELITY-AUDIT.md) and is not repeated here.
- **Hardware Explorer.** Layout: tree | stage | inspector.
  - The 3D toolbar had 13 controls in one unlabelled wrapping row.
  - The inspector had 17 section tabs in one row.
  - Selected rows and pressed buttons pulsed with an infinite CSS glow.
  - The 3D selection border pulsed with a sine wave.
- **Measured baseline flicker.** See §5. Exploded and x-ray views shimmered strongly. Every board top was a z-fighting pair.

## 2. Eclipse Survival: KEEP

| Question | Finding |
| --- | --- |
| Does another page do the same job? | No. `/platform` shows one instant of one run. It has no multi-orbit or multi-day runs, no attitude or scenario comparison, no energy ledger, and no CSV/JSON export or validated import. Lesson 21 teaches load scheduling with its own figures, which is a different task. |
| Is code duplicated? | No. The page hosts the shared `Flagship` component. The Keynote (`slides-b.tsx`) and the L14 and orientation lessons reuse it with presets. Removing the page would delete only its route wrapper (`apps/web/src/ExperimentPage.tsx`), and with it the only place where all the controls appear without lesson narrative. |
| Is it consistent with the engine? | Yes. Every value comes from the engine (§9). The mean bus power is identical (3.840646466580723 W) in all four browser engines (§11). |

Decision: **keep it and optimize it in place.** The changes are rendering only: §5 causes 4, 6, 9, 11 and 12, plus the
`Flagship` time step. The page layout and content are unchanged.

## 3. Hardware fidelity: classification, traceability, verified vs approximate

Every L2–L4 hardware record (495) gets a **geometry basis**. The class is derived only from fields the registry already
records: geometry source, package, cited references and the conceptual flag. The rule is in
`packages/experience/src/hardware/model.ts` (`geometryBasis`) and is tested in `model.test.ts`.

| Class (brief) | Rule | Records | What is in it |
| --- | --- | --- | --- |
| Verified manufacturer geometry | manufacturer CAD checked against the part | **0** | None. HW-A uses no manufacturer CAD (licences, and none was supplied). The class is listed so the absence is visible. |
| Datasheet-based reconstruction | standard package outline, or the solar cell (AZUR 3G30 format and area) | **273** (L3) | MLCC 82, resistors 33, solar cells 24, connectors 19, MOSFETs 17, RF passives 14, headers 12, and all ICs (38 package outlines, e.g. C0402 ×61, R0402 ×23, DFN8-3.3 ×15, SOT23-6 ×12) |
| Reference-design geometry | layout-generated from the CT-REF-3U tables, or dimensions from CDS 14.1 / PC/104 / LibreCube board | **66** (L2 8, L3 58) | Rails, ribs, end plates, boards, panel PCBs, stack rods, spacers, cables, deploy switches, separation springs, RBF |
| Engineering approximation | everything else with a dimensioned shape | **111** (L2 6, L3 30, L4 75) | Cell coverglass, interconnects and bypass diodes (24 each), wheels and housings, torquer rods, air coil, antenna elements, thermistors, photodiodes, heater, bracket, sensor head |
| Illustrative placeholder | `conceptual` or conceptual geometry | **39** (L4) | Cell junction stacks (24), wheel flywheels, motors and bearings, battery jelly roll, can and cap |
| Insufficient source information | no geometry | **6** (L2) | Groupings with no shape of their own: wiring harness, stack bus, BMS electronics, battery heater, temperature sensors, sun sensors. Their parts carry their own basis. |

**Where it appears.** The inspector shows the class in the fidelity block, as a "Geometry" row under the Visual and
Behaviour meters, for every L2+ record. The Hardware tab has a "Geometry basis" row with the label, an explanation and the
generator (`layout-generated`, `parametric` and so on). No colour scale is used, so the class does not read as a score.

**Traceability.**

- 164 of the 495 records cite a reference. Citations: AZUR-3G30-4x8 ×124, CDS 14.1 ×31, LibreCube board ×7, PC/104 ×6,
  SOA power ×2.
- The other 331 are package outlines or layout-table parts. Their dimensions come from the package family or the
  CT-REF-3U layout, not from a cited document. See ambiguity A2 in §12.
- References are cited, never redistributed.
- The registry carries the CERN-OHL-P-2.0 licence for the HW-A design (decision D19/HD5).

## 4. Geometry and material corrections

These are rendering corrections. No dimension or position in the registry changed.

| Part | Was | Now | File |
| --- | --- | --- | --- |
| PCB top | laminate extrusion lid plus an artwork plane 0.004 mm above it, two coplanar surfaces | the extrusion lid is removed (`withoutLid`); the artwork is the board's only top surface, at z = 0 | `three/src/hardware/geometry.ts` |
| End-cap parts (chip capacitors, resistors, shunts, NTCs, fuses and tantalums, 0402 to 2512 and 7343) | caps overlapped the body faces | body length L − 2·cap, so caps sit on the ends | `Board.tsx` |
| Metal-lid packages (XTAL3225 crystal, TCXO2520) | lid and ceramic base shared faces | ceramic base `hb = min(0.3, 0.35 H)`, plus an inset lid (92 %) | `Board.tsx` |
| Pin-1 marks | coplanar with the package top | 0.015 mm above, 0.03 mm thick | `Board.tsx` |
| Cell interconnect tabs | 0.045 mm over the cell | 0.1 mm tab, clear of the cell face | `Assemblies.tsx` |
| Panel screw sockets, deploy and separation switch rings, RBF socket | 0.02–0.045 mm off their faces | ≥ 0.1 mm thick and offset | `Structure.tsx` |
| Kapton film and tape | opacity 0.90–0.94 (transparent pass, sorting pops) | opaque; at that opacity the see-through was not visible, only the sort changes were | `materials.ts` |

## 5. Flicker root cause analysis and fixes (P0)

**Method.** [`scripts/probe-flicker.mjs`](../scripts/probe-flicker.mjs) reads back every rendered WebGL frame in the page
and compares it with the two frames before it.

- A pixel *reverses* when its luminance moves by more than 24/255 one way and then the other way on the next frame.
  Smooth motion changes a pixel monotonically; z-fighting, shimmer and blinking flip it back and forth.
- A *flash* is a frame whose mean luminance differs from both neighbours by more than 18.
- The probe also records blank frames, drawing-buffer size changes, frame times and a heat map (red = reversing pixels).
- Each scene is 1440×900 at DPR 1 in Chromium with ANGLE/Metal on the Mac GPU. Motion is the turntable, or a 60 px drag
  over 3 s.

| Scene | Before: reversals ppm (worst frame) | After | Flashes / blank frames | p95 frame (ms) |
| --- | --- | --- | --- | --- |
| Hardware, assembled, static | 0 (0) | 0 (0) | 0 / 0 | 17.3 → 17.6 |
| Hardware, assembled, turntable | 145 (522) | **13 (32)** | 0 / 0 | 17.6 → 17.6 |
| Hardware, exploded, turntable | 4191 (11581) | **26 (64)** | 0 / 0 | 17.6 → 17.6 |
| Hardware, x-ray + internals, turntable | 2516 (4404) | **43 (87)** | 0 / 0 | 17.6 → 18.6 |
| Hardware, cinematic, turntable | 2654 (6454) | **54 (112)** | 0 / 0 | 17.0 → 18.6 |
| Hardware, EPS MCU cutaway, turntable | 103 (237) | 174 (246) | 0 / 0 | 17.6 → 17.7 |
| Hardware, resize during render | 0 (0) | 0 (0) | 0 / 0, 4 buffer sizes both | 17.2 → 18.6 |
| Hardware, play orbit + power flow | 0 (0) | 0 (0) | 0 / 0 | **32.5 → 18.6** |
| Experiment, orbit drag | 1206 (1622) | **453 (822)** | 0 / 0 | 17.6 → 18.6 |
| Experiment, orbit play | 41 (103) | 47 (99) | 0 / 0 | 17.7 → 17.6 |
| Platform, close-up drag | 192 (351) | 139 (275) | 0 / 0 | 33.5 → 34.7 |

Console errors: 0 in every scene, before and after.

**Remaining reversals, read from the heat maps.**

- EPS cutaway: the 1-px selection outline (now steady and brighter than the pulsing one) and fine silkscreen moving under
  the turntable. This is line aliasing, not a surface fighting.
- Orbit drag: stars and city lights moving across pixels, which is real motion.

Data: `evidence/stability/{before,after}-flicker.json` and `evidence/stability/heat/`.

| # | Root cause (evidence) | Fix | File |
| --- | --- | --- | --- |
| 1 | **Coplanar board surfaces.** The heat map shows every board top red in the exploded view. The artwork sat 0.004 mm over the laminate lid, below the depth resolution. | One surface (§4) | `geometry.ts` |
| 2 | **Thin offsets in parts.** Pin-1 marks, caps, lids, tabs, sockets and rings sat 0.004–0.045 mm apart. | Separated or inset (§4) | `Board.tsx`, `Assemblies.tsx`, `Structure.tsx` |
| 3 | **Depth precision in the studio.** Fixed near 2 mm / far 40 m (ratio 20 000) gave about 0.03 mm depth steps at 1 m. | Planes follow the orbit distance d: near = d/20 (1–50 mm), far = d + 4 m, updated only on a > 2 % change | `HardwareStage.tsx` (`ClipPlanes`) |
| 4 | **Depth precision in orbit.** Near 0.02 / far 3000 (ratio 150 000). | Near 0.5 / far 1200, which fits the scene and the zoom limits | `OrbitStage.tsx` |
| 5 | **Transparency sorting.** Kapton at 0.9–0.94 opacity re-sorted as the camera turned. | Opaque | `materials.ts` |
| 6 | **Star twinkle.** 1.6 px points landed on and off pixel centres. | 2.8 px sprite with a radial fall-off texture | `Space.tsx` |
| 7 | **Blinking UI.** A sine-pulsed 3D selection border, plus a CSS glow keyframe on selected rows and pressed pills. | Steady border; the keyframe is removed | `CubeSat.tsx`, `hardware.css` |
| 8 | **Cutaway quadrant chatter.** The cut side flipped while the camera crossed a face normal. | Hysteresis: a side changes only past about 5° (at least 5 mm) | `CubeSat.tsx` |
| 9 | **Jump after a background tab.** rAF loops advanced by the whole hidden interval. | Time step clamped to 0.1 s in every rAF loop | Hardware Explorer, `Flagship`, Keynote slide A, lessons L01–L04 and L06, `TutorialHero` |
| 10 | **60 Hz page re-render while the orbit plays.** The whole explorer re-rendered every frame (p95 32.5 ms, 600 style recalculations per 10 s). | Mission time is set only when the engine sample changes | `HardwareExplorer.tsx` |
| 11 | **Orbit view reframing on resize.** Entering full screen reset the user's camera. | After the user has moved the camera, a change of aspect alone no longer reframes it | `OrbitStage.tsx` |
| 12 | **Scalloped shadow edge** (found in the before/after captures). The 64-sided shadow cylinder had its corners on Earth's radius, so its faces dipped 0.12 % inside the Earth mesh near the terminator. | Faces on the radius (corners at R / cos(π/64)), so the wall never enters the sphere; the engine's shadow test is unchanged | `OrbitStage.tsx` |

No hacks were used: no polygon offset, no depth-test disabling, no render-order patches and no lowered quality. Each fix
removes the duplicated surface or the precision deficit that caused the flicker.

## 6. Before/after visual comparison

Same viewport, same scene, baseline build vs current build:
`evidence/stability/before-*.jpg` and `after-*.jpg` (capture script
[`scripts/capture-hardware.mjs`](../scripts/capture-hardware.mjs)).

| Pair | What to look at |
| --- | --- |
| `hardware-assembled` | Grouped toolbar; inspector families; steady panel edges |
| `hardware-exploded` | Board tops render cleanly (compare `heat/{before,after}-hardware-exploded-turntable-heat.png`) |
| `hardware-eps-mcu-closeup` | Steady selection box; "Geometry · Datasheet-based reconstruction" row |
| `hardware-solar-cell-closeup`, `hardware-battery-closeup` | Interconnect tabs and kapton without shimmer |
| `hardware-xray-internals`, `hardware-cinematic` | Internals without sorting pops |
| `hardware-phone` | 390 px layout unchanged; the toolbar scrolls on one line |
| `experiment-orbit` | Shadow begins on a clean line at the terminator (no scallops) |

Both reports (`before-report.json`, `after-report.json`) record 0 console errors and 0 px horizontal overflow in all 9 captures.

## 7. Theme assessment and UI changes

**Assessment.** The existing theme already follows the owner's reference direction: a dark glass surface, a cyan data
accent, mono labels and a hairline grid. The pages use the shared `--ct-*` and `--ctk-*` tokens. No new hue, glow or
gradient was introduced. The problems were in organisation and motion, not palette:

- 13 controls in one unlabelled row;
- 17 inspector tabs in one row, most off-screen;
- infinite glow and pulse animations that read as flicker.

**Hardware Explorer.**

- **Toolbar** in four labelled groups: *Layout* (Explode, Lift parts, Assemble, Cinematic), *Inspect* (Cutaway, X-ray,
  Internals, Isolate), *Show* (Harness, Power flow, Ground config) and *Motion* (Play orbit, Turntable, mission clock),
  then Reset.
  - Each group is a `role="group"` inside the existing `role="toolbar"`. Button names are unchanged, so tests and
    assistive technology see the same controls.
  - Labels sit in a fixed column, so wrapped rows line up at 1280, 1440 and 1920 px.
  - At ≤ 1100 px the labels hide and the toolbar keeps its one-line horizontal scroll.
- **Inspector** sections in four families: *Hardware* (Overview, Hardware, Internal construction, Specifications,
  Interfaces, Schematic), *Science* (Physics, Mathematics, Behaviour), *Software & data* (Firmware, Telemetry, Faults) and
  *Evidence* (Source, Verification, References). The tab row shows only the active family. All 17 sections remain.
- **Motion.** The selection is steady; nothing in the UI animates unless the user starts it.

**Eclipse Survival.** Kept as it is (§2). Its improvements are in the orbit view: causes 4, 6, 9, 11 and 12 in §5.

## 8. Research value

- Each part now says where its shape comes from (§3), next to its Visual/Behaviour fidelity, so a researcher can tell a
  datasheet-based package from a dimensioned approximation or an illustrative internal.
- The Science and Evidence families bring the Physics, Mathematics, Verification and References sections to the first
  click, instead of leaving them off-screen in a 17-tab row.
- The M2 maturity disclosure and the "Not flight hardware" strip are unchanged.

## 9. Scientific verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | clean |
| `npx vitest run` | 516 passed, 1 skipped (the opt-in timing benchmark, `CUBETWIN_TIMING=1`). Includes 5 new geometry-basis tests. |
| `npm run test:py` (reference models) | 170 passed |
| `npm run build` (client, SSR, prerender) | succeeds |
| Engine code (`packages/core`) | unchanged |
| Engine values in four browsers | experiment mean bus power 3.840646466580723 W in Chromium, Chrome, Firefox and WebKit |
| `scripts/e2e.mjs` | 11 checks pass (Keynote, reduced motion). It then times out at the no-WebGL lesson check, in the baseline build too: the script waits for `.ctk-lesson-stage`, which the redesigned lesson page no longer has (its fallback is `.l14-fallback`). This is script drift, not an app fault; the lesson page is outside this scope. |
| `scripts/e2e-nav.mjs` | 1666 of 1666 pass (full run, §11) |

## 10. Performance (production builds, `serve-dist`, Chromium with ANGLE/Metal)

Frame rate is vsync-capped at 60 fps in both builds and every scene: p95 16.9–17.7 ms, no scene slower. CPU time and
draw counts show the difference (`evidence/stability/performance-{before,after}.json`, `cpu-play-orbit.json`).

| Scene | Draw calls | Triangles per frame |
| --- | --- | --- |
| Hardware, assembled | 346 → 344 | 277 966 → 276 536 |
| Hardware, EPS MCU (exploded + cutaway) | 141 → 141 | 159 068 → 158 420 |
| Hardware, x-ray + internals + power flow | 361 → 361 | 279 346 → 278 076 |
| Experiment (orbit + charts) | 325 → 323 | 289 756 → 288 326 |
| Lab view (`/platform`) | 351 → 349 | 350 936 → 349 506 |
| Lesson (3D + charts) | 650 → 646 | 579 506 → 576 646 |

The triangle saving is the removed laminate lids. The draw-call saving is the kapton heater film: three.js draws a
transparent double-sided mesh twice (back faces, then front faces), and an opaque one once.

| Hardware Explorer, orbit playing, 10 s window (3 runs each) | Before | After |
| --- | --- | --- |
| Main-thread task time | 3.05 s | **2.19 s (−28 %)** |
| Script time | 2.49 s | 1.99 s (−20 %) |
| Style recalculations | 600 | **0** |
| p95 frame time (flicker probe) | 32.5 ms | 18.6 ms |

## 11. Browser and device validation

Run with [`scripts/check-engines.mjs`](../scripts/check-engines.mjs) against the production build:

- both target pages;
- 1440×900 and 390×844 (phone) viewports;
- checks: WebGL, canvas size, a non-blank stage, the four toolbar groups, the X-ray toggle, horizontal overflow, the engine
  value and console errors.

Results: `evidence/stability/browsers/browsers.json`, with screenshots.

| Engine | Version | /hardware 1440 / 390 | /experiment 1440 / 390 | Console errors |
| --- | --- | --- | --- | --- |
| Chromium (Playwright) | 151.0.7922.34 | pass / pass | pass / pass | 0 |
| Google Chrome (installed) | 158.0.8127.108 | pass / pass | pass / pass | 0 |
| Firefox (Playwright build) | 155.0 | pass / pass | pass / pass | 0 |
| WebKit (Playwright build, **not Safari**) | 26.5 | pass / pass | pass / pass | 0 |

The stage shows 62–65 % lit pixels on `/hardware` and 32–35 % on the orbit view, so no canvas rendered blank. No
viewport has horizontal overflow.

**Not validated:** native Safari (needs Remote Automation enabled), Edge, Windows, iPad and Android hardware. Playwright
WebKit is a different build from Safari.

Navigation regression ([`scripts/e2e-nav.mjs`](../scripts/e2e-nav.mjs), full run, not `--quick`) on the final build:
1666 of 1666 checks pass. The run covers:

- four desktop sizes and a phone;
- mouse, keyboard and touch;
- new tab, back/forward, direct URLs, and leaving full screen.

The result is in `evidence/premium/e2e-nav.json`, which replaces the earlier 268-check quick run.

Two earlier full runs stopped on the test script, not on the app:

- **Race in the script, now fixed.** The nav uses plain links, so clicking the link to the page already open reloads that
  page. The script's URL check passed at once, before the reload had finished, so the next `goto` sometimes collided
  with the reload ("interrupted by another navigation"). The script now waits for that reload's `load` event.
- **One phone menu tap stalled for 30 s.** It did not recur: 27 taps timed separately across the nine pages took
  53–876 ms each, and the third run passed.

## 12. Limitations and reported ambiguities

### Limitations

- No manufacturer CAD is used: the "verified manufacturer geometry" class is empty by design. Package outlines use typical
  family dimensions, not one vendor's drawing.
- The adaptive-quality monitor can step the DPR under sustained load. That is a one-time sharpness change, not flicker,
  and it is left as is.
- `SpacecraftStage` (logarithmic depth) and the Keynote and landing ambient animations are outside this scope and
  unchanged.
- Frame-time comparisons are vsync-capped (60 fps). The gains show as CPU time and stability, not as frame rate.
- Validation is automated and headless on one Mac (Apple GPU through ANGLE/Metal); see §11 for the platforms not covered.

### Ambiguities reported, not resolved by invention

- **A1 · Solar-cell build-up parts.** Coverglass, interconnects and bypass diodes cite the AZUR 3G30 data sheet for their
  existence and order, not for their dimensions. They are classed as approximations. A drawing source for them would
  move them to datasheet-based.
- **A2 · Package-outline provenance.** 273 parts are classed datasheet-based through their package family (C0402,
  DFN8-3.3 …). The registry does not cite the outline standard or a vendor drawing per package. Adding those references
  would make this traceable record by record. None were invented here.
- **A3 · Grouping records.** Six L2 records have no geometry because they are groupings, and they show "Insufficient
  source information". If the owner prefers a separate "grouping" class, it is a one-line rule change. It was not added,
  because the brief fixes the six classes.
- **A4 · Mass.** The engine keeps the 4 kg mission mass (decision HD7). The bottom-up mass of the modelled parts is 1.384 kg.
  This is already disclosed in the inspector and unchanged.

## 13. Files

### Modified

- `packages/three/src/hardware/geometry.ts`, `Board.tsx`, `Assemblies.tsx`, `Structure.tsx`, `materials.ts`: §4.
- `packages/three/src/HardwareStage.tsx`: clip planes.
- `packages/three/src/OrbitStage.tsx`: clip planes, framing on resize, shadow cylinder.
- `packages/three/src/Space.tsx`: star sprites.
- `packages/three/src/CubeSat.tsx`: steady selection border, cutaway hysteresis, no per-frame allocation.
- `packages/experience/src/hardware/HardwareExplorer.tsx`: grouped toolbar, sample-rate clock, time-step clamp.
- `packages/experience/src/hardware/Inspector.tsx`: geometry basis rows, section families.
- `packages/experience/src/hardware/model.ts`: `geometryBasis`, `GEOMETRY_BASIS`.
- `packages/experience/src/hardware/hardware.css`: glow keyframe removed; toolbar groups, families, basis.
- Time-step clamp only:
  - `packages/experience/src/flagship/Flagship.tsx`
  - `packages/experience/src/keynote/slides-a.tsx`
  - `packages/experience/src/lessons/L01WhatIsADigitalTwin.tsx`, `L02ToolsCompared.tsx`, `L03ModellingApproaches.tsx`,
    `L04WhatIsASatellite.tsx`, `L06RequirementsBudgets.tsx`
- `scripts/e2e-nav.mjs`: a click on the current page's own link now waits for that page's reload (§11).
- `documentation/evidence/premium/e2e-nav.json`: the full navigation run (§11).
- Separate requests during this work:
  - `apps/web/src/tutorial/TutorialHero.tsx`: the hero callout's close button now closes the card; also the time-step clamp.
  - `apps/web/src/landing/LandingPage.tsx`, `content.ts`, `landing.css`: the three modelling approaches as a highlighted list.

### Added

- `packages/experience/src/hardware/model.test.ts`
- `scripts/probe-flicker.mjs`
- `scripts/capture-hardware.mjs`
- `scripts/check-engines.mjs`
- `documentation/evidence/stability/` (captures, heat maps, measurements, browser results)
- this report

### Removed

- `@keyframes ctk-hw-glow` and its three uses.
- The laminate top-lid triangles (generated geometry, not a file).
- No file or page was removed.
