# H1 · Review gate: detailed spacecraft anatomy

5 December 2026. The H1 gate from [H0-IMPLEMENTATION-PLAN §3](H0-IMPLEMENTATION-PLAN.md): screenshots at three sizes, the measured performance table, the full test report and the updated fidelity table, plus deviations from the plan. CT-REF-3U HW-A is an educational reference design: not flight hardware, not manufacturing-ready, not physically validated.

## 1. What H1 delivered

| Plan deliverable | Delivered | Where |
| --- | --- | --- |
| Hardware registry + JSON Schema + TypeScript and Python loaders | 518 records (L0 1, L1 8, L2 20, L3 361, L4 114, L5 14 phenomena), 36 interfaces; schema 2020-12 `urn:cubetwin:schema:hardware-registry:1.0.0`; template fields stored once | `packages/core/src/hardware/`, `spec/hardware/`, `python/cubesat_twin/hardware.py` |
| Registry tests | 26 TypeScript tests (IDs, links, R1 IDs, interfaces, board rules, CDS envelope, mass and CoM, inertia, fidelity caps, schema, round trip, file current) and 9 Python tests | `hardware.registry.test.ts`, `python/tests/test_hardware_registry.py` |
| Structure | CDS rails, side frames, ribs, end plates, stack rods, spacers, nuts, fasteners (instanced), two deployment switches, two separation springs, RBF pin (ground configuration) | `packages/three/src/hardware/Structure.tsx` |
| Stack | Six PC/104-outline boards (the EPS has 131 placed parts) plus the square antenna deployer board, stack-through headers, extenders across the battery's double slot | `layout.ts`, `Board.tsx`, `Assemblies.tsx` |
| Interaction | Explode, local "lift parts" per assembly, guided assembly sequence, camera-facing cutaway, x-ray, isolate, internals reveal, ground configuration, damped focus (instant under reduced motion), framing between the HUD and the toolbar | `CubeSat.tsx`, `HardwareStage.tsx`, `HardwareExplorer.tsx` |
| Component Engineering Inspector | All 15 tabs; physical and functional breadcrumbs; V/B fidelity meter; empty tabs say why | `Inspector.tsx`, `Schematic.tsx` |
| Selection sync bus | One store shared by tree, 3D, inspector, schematic and the URL hash (`/hardware#eps:U801`) | `model.ts` |
| Harness | Routes generated from the interface table, each cable an `IF-*` record | `Harness.tsx` |
| Mass properties | Bottom-up mass, CoM and inertia tensor, tested against CDS 3U limits | `massProperties()` |
| Textures | Random-trace `pcbTexture()` and speckle `solarCellTexture()` removed with the R1 material module; boards draw their own copper, mask and silkscreen from the layout; cells show a labelled representative grid | `packages/three/src/hardware/textures.ts` |
| Spike | KiCad GLB vs procedural, measured; procedural kept for every board class | [H1-PCB-ROUTE-SPIKE](H1-PCB-ROUTE-SPIKE.md) |

The Hardware Explorer is a new route, `/hardware`. `/platform`, the Keynote and the lesson render the same HW-A model.

## 2. Screenshots (production build, three sizes)

`documentation/evidence/h1/`: for each of 1440 × 900, 768 × 1024 and 390 × 844, the assembled spacecraft, fully exploded, x-ray with internals, and the EPS microcontroller selected by deep link (auto-explode and camera-facing cutaway). No console errors at any size.

## 3. Performance

Apple M1, Chromium 151 headless with ANGLE Metal, 1440 × 900, production build served by `scripts/serve-dist.mjs`. Load average 7–18 during the runs (desktop Chrome, VS Code and other sessions active), so these are not quiet-machine numbers. Evidence: [performance-h1.json](evidence/performance-h1.json).

| Scene | DPR | Effective DPR | FPS | Mean frame (ms) | p95 frame (ms) | Draw calls / frame | Triangles / frame | JS heap (MB) | Canvases |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Lab view, assembled (/platform) | 1 | 1.00 | 60.1 | 16.63 | 17.60 | 351 | 350,936 | 36 | 1 |
| Lab view, orbit stage | 1 | 1.00 | 60.1 | 16.65 | 17.60 | 325 | 289,750 | 36 | 1 |
| Lab view, normals + thermal | 1 | 1.00 | 57.1 | 17.52 | 32.30 | 280 | 350,816 | 33 | 1 |
| Hardware Explorer, assembled (/hardware) | 1 | 1.00 | 59.9 | 16.69 | 17.70 | 346 | 277,966 | 33 | 1 |
| Hardware Explorer, EPS MCU selected (exploded + cutaway) | 1 | 1.00 | 60.1 | 16.63 | 17.60 | 142 | 160,268 | 38 | 1 |
| Hardware Explorer, x-ray + internals + power flow | 1 | 1.00 | 60.1 | 16.64 | 17.70 | 361 | 279,346 | 36 | 1 |
| Keynote slide 1 orbit opening | 1 | 1.00 | 59.5 | 16.80 | 17.70 | 324 | 289,622 | 54 | 1 |
| Keynote slide 1 close-up (true-scale Earth) | 1 | 1.00 | 60.1 | 16.63 | 17.60 | 324 | 289,622 | 73 | 1 |
| Keynote slide 1 close-up, DPR 2 | 2 | 1.50 | 58.7 | 17.02 | 17.70 | 324 | 289,622 | 73 | 1 |
| Keynote slide 2 simulator state (animated) | 1 | 1.00 | 60.1 | 16.63 | 17.70 | 270 | 350,766 | 43 | 1 |
| Keynote slide 2 emulator state (x-ray) | 1 | 1.00 | 60.1 | 16.65 | 17.70 | 351 | 350,936 | 54 | 1 |
| Keynote slide 4 exploded + power flow | 1 | 1.00 | 49.9 | 20.03 | 33.50 | 318 | 308,590 | 40 | 1 |
| Keynote slide 4, after a 14 s warm-up | 1 | 1.00 | 58.6 | 17.07 | 17.70 | 318 | 308,590 | 43 | 1 |
| Keynote slide 5 assembly | 1 | 1.00 | 60.1 | 16.63 | 17.70 | 38 | 95,896 | 61 | 1 |
| Lesson (3D stage + orbit view + charts) | 1 | 1.00 | 54.8 | 18.26 | 33.30 | 684 | 640,726 | 78 | 2 |
| Lesson, after a 14 s warm-up | 1 | 1.00 | 60.3 | 16.60 | 17.70 | 684 | 640,726 | 65 | 2 |
| Experiment (orbit view + charts) | 1 | 1.00 | 60.1 | 16.64 | 17.60 | 325 | 289,756 | 32 | 1 |

Notes:

- **Budget:** every canvas stays within ≤ 400 draw calls and ≤ 1.5 M triangles (the lesson has two canvases, 342 each).
- **What it costs:** compared with R1 (270 draw calls and 140k triangles on `/platform`, [16-PERFORMANCE-REPORT](16-PERFORMANCE-REPORT.md)), the detailed hardware adds about 80 draw calls and 210k triangles.
- **Adaptive quality:** on a loaded GPU the scene is fill-bound, not CPU-bound. The `/platform` main thread was 82 % idle, and the same view ran 44.8 fps at 840 × 854 canvas pixels and 56.7 fps at 960 × 330. The most expensive fragment feature is the cells' thin-film iridescence: an A/B on the dev server measured 48.6–52.5 fps with it and 59.6–59.7 fps without it. The stages therefore step the pixel ratio down to 1 first and then switch to economy shading (no iridescence) for the rest of the session (`packages/three/src/adaptive.ts`). The 5 s warm-up rows above can catch that step part-way; the 14 s rows show the settled rate.
- The kapton heater film was changed from `transmission` to plain transparency: transmission adds a render pass and had doubled the draw calls (684 → 351 on `/platform`).

## 4. Test report

Run on 5 December 2026 after the last H1 change:

| Suite | Result |
| --- | --- |
| `npm run typecheck` | Clean |
| `npm test` (Vitest) | 210 passed, 1 skipped, in 10 files |
| `npm run test:py` (pytest) | 98 passed |
| `scripts/seo-check.mjs` (build with `SITE_URL` and `VITE_CUBETWIN_HOSTED=1`) | 51 of 51 checks passed, `/hardware` included: sitemap, canonical, crawler user agents, no console errors and no horizontal overflow at 1440, 768 and 390 px, h1 and text without JavaScript. Evidence: `docs/seo/evidence/seo-check.json` |

## 5. Fidelity table (HW-A, from the registry)

Visual: V0 placeholder · V1 recognisable · V2 detailed dimensional · V3 CAD/PCB-derived (from the registry layout) · V4 verified as-built (never claimed). Behaviour: B0 geometry only · B1 descriptive · B2 analytical · B3 dynamic physics · B4 coupled subsystem · B5 experimentally validated (never claimed; a test enforces it).

| Subsystem | Records (L2–L5) | Visual now V0 / V1 / V2 / V3 | Behaviour now B0 / B1 / B2 / B3 / B4 | Behaviour target ≥ B2 | Target phase H2 / H3 / H4 |
| --- | --- | --- | --- | --- | --- |
| Attitude determination and control | 51 | 0 / 0 / 22 / 29 | 51 / 0 / 0 / 0 / 0 | 41 | 10 / 34 / 0 |
| Avionics | 31 | 0 / 0 / 0 / 31 | 30 / 0 / 1 / 0 / 0 | 27 | 19 / 7 / 0 |
| Communications | 36 | 0 / 0 / 5 / 31 | 35 / 0 / 1 / 0 / 0 | 31 | 2 / 2 / 27 |
| Interconnect | 28 | 0 / 0 / 28 / 0 | 4 / 24 / 0 / 0 / 0 | 28 | 2 / 0 / 1 |
| Payload | 16 | 0 / 0 / 1 / 15 | 15 / 0 / 1 / 0 / 0 | 14 | 9 / 3 / 2 |
| Power | 293 | 0 / 0 / 138 / 155 | 178 / 83 / 32 / 0 / 0 | 205 | 267 / 2 / 0 |
| Structure | 31 | 0 / 0 / 31 / 0 | 31 / 0 / 0 / 0 / 0 | 16 | 3 / 0 / 0 |
| Thermal control | 9 | 0 / 0 / 5 / 4 | 6 / 1 / 2 / 0 / 0 | 9 | 0 / 0 / 9 |
| **All** | **495** | **0 / 0 / 230 / 265** | **350 / 108 / 37 / 0 / 0** | **371** | **312 / 48 / 39** |

Every L2–L5 record is now labelled V2 or better. Behaviour is still mostly B0–B1: most analytical (B2) records are power parts the L1 engine already models. The jump to B3 is H2's work (EPS: MPPT, regulators, battery ECM). Provenance: 278 layout-generated and 173 parametric geometries, 39 conceptual (internal features drawn for teaching), 28 without geometry. Masses: 24 published, 32 computed from geometry and density, 305 typical-class estimates, 21 roll-ups. Telemetry: 81 channels, all from the L1 engine.

## 6. Deviations and open points

| # | Deviation | Reason / status |
| --- | --- | --- |
| 1 | Mass: the Overview shows 1432.1 g (roll-up) and 1.384 kg (mass properties) | The roll-up includes 48 g of harness cabling and coax with no single position; the CoM and inertia use positioned parts and board laminates only. Both are labelled. The L1 engine keeps its 4 kg mission mass until HD7's switch (H2); the reserved 1.6U payload volume is empty |
| 2 | Board-part dimensions in the registry were in the panel's own frame for panel-mounted parts and antenna elements | Fixed in H1: `geometry.dimensionsMm` is now always body-frame extents (the schema says so); the envelope test caught it |
| 3 | The antenna elements are modelled deployed | The stowed state is not modelled in HW-A; a test checks they are the only parts outside the envelope and that each is marked deployed. Deployment switches and separation springs stand proud of the rail ends by 3–4 mm (released plunger), as allowed |
| 4 | Schematic tab | A connection view generated from nets and interfaces, labelled as not a manufacturing schematic. Real schematics come with H2 (EPS) |
| 5 | Connectors are simplified bodies with pins | The KiCad library models are better shapes but cost far too much per frame (spike). Dimensioning procedural bodies from them is open |
| 6 | Iridescence is dropped under load | Economy shading is a measured trade (§3); fast GPUs keep the full look |
| 7 | Native Safari | Not tested |
| 8 | Vendored AutonomousEV copy | Still the pre-H snapshot; `/space/cubesat` changes only after a resync, which needs the owner's go-ahead |
