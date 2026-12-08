# B1 · Battery Digital Twin implementation report

Workstream B, gate B1 (single-pack physics foundation) · 8 December 2026 · Status: **implemented and verified locally; submitted for review. B2 has not started** (directive §18).

CubeTwin — Battery Digital Twin: a physics-based battery engineering subsystem of the existing CT-REF-3U pack. **Prototype with verified numerical capabilities: not experimentally validated, not physically connected.**

Companion documents: [B0.1-REMEDIATION-REPORT](B0.1-REMEDIATION-REPORT.md) · [B1-ELECTRICAL-CONNECTIVITY](B1-ELECTRICAL-CONNECTIVITY.md) · [B1-BATTERY-MODEL-COMPARISON](B1-BATTERY-MODEL-COMPARISON.md) · [battery quantities](../spec/models/battery-quantities.md) · [B1-PARAMETER-PROVENANCE-AND-DISCREPANCIES](B1-PARAMETER-PROVENANCE-AND-DISCREPANCIES.md) · [battery subsystem interface](../spec/models/battery-subsystem.md) · [B1-PYBAMM-RESEARCH-SERVICE](B1-PYBAMM-RESEARCH-SERVICE.md) · [B1-MODEL-CAPABILITY-MATRIX](B1-MODEL-CAPABILITY-MATRIX.md) · decisions D28 in [10-RISKS-AND-DECISIONS](10-RISKS-AND-DECISIONS.md)

## 1. Status by capability (directive §19 categories)

| Capability | Status |
| --- | --- |
| B0.1 remediation (CI line endings, e2e, "Live" wording, Keynote phone layout) | **Fully implemented**; Windows CI **unverified** until a CI run |
| Corrected electrical connectivity (classified, five layers) | **Fully implemented, tested** |
| Status labels (cells B3, BMS B2, pack B3; "Planned" text replaced; L2 model links) | **Fully implemented** |
| Model comparison, canonical quantities, discrepancy register (BP-01 to BP-04) | **Fully implemented, tested** |
| Battery subsystem contract v1, L1 adapter, L2 single-pack runner | **Fully implemented, numerically verified** |
| PyBaMM local research service (ECM, SPM, SPMe, DFN on reference cells) | **Fully implemented, tested**; one cell only |
| Battery Digital Twin UI: Hardware and Operate workspaces, CTA, export | **Fully implemented** |
| Result export (CSV, JSON) and dataset contracts | Export **implemented**; import, replay, calibration: **not implemented** (B4) |
| State-driven 3D overlays (current, temperature, balancing on the model) | **Not implemented** (B3); the 2D circuit view shows the current path |
| Emulation, connected mode | **Not implemented** (B3, B6); "Physical battery: not connected" is shown |
| Multi-pack (1–4 packs, parallel only) | **Not implemented** (B2, awaiting review) |
| Thermal model of the battery in the twin | **Not implemented**: isothermal input; PyBaMM lumped thermal disabled (convective default) |
| Experimental validation | **Not achieved**: no measured data exists |

## 2. What was built (product)

- **Route** `/subsystems/battery` (prerendered client route, no-JavaScript summary, routing rule in `vercel.json`; existing URLs unchanged). **CTA** "Launch Battery Digital Twin" in the Engineering Inspector for the Battery Pack and its parts; the deep link opens the twin's Hardware workspace with the same component selected. Mac app: Go → Battery Digital Twin (⌘7).
- **Hardware workspace**: the existing hardware tree, the existing 3D pack (registry geometry; other assemblies hidden through a new opt-in `isolateMode="hide"`), the existing Engineering Inspector, an **Operating state** panel per component (cells, BMS, FETs, shunt, fuse, strips, balancing parts, thermistors, heater; unmodelled behaviour stated) and the shared timeline.
- **Operate workspace**: protocol (constant-current discharge with rest, CC/CV charge, pulse load), initial conditions (per-cell SOC, cell temperature input), model configuration (seeded cell spread or identical cells; balancing resistor 47 Ω model value or 39 Ω hardware record), validation and warnings, a stale-results indicator; results: SOC gauge and stat tiles, the corrected pack circuit with the current path at time t, timeline, four charts (cell voltages with BMS thresholds, pack current, SOC, pack power); run record, exact energy ledger, events (click to seek), CSV/JSON export; the PyBaMM reference-cell panel; canonical quantities and the "not specified" list.
- **Single authoritative state**: one run; every view reads the same sample at the same time t; the physics runs once (milliseconds), independently of rendering; playback only samples it.

## 3. Verification results (8 December 2026, this machine)

| Check | B0 baseline | B1 result |
| --- | --- | --- |
| Typecheck | pass | **pass** |
| TypeScript tests | 521 passed, 1 skipped | **553 passed, 1 skipped** (+32: connectivity 11, twin 14, export 3, research client 4) |
| Python engine tests | 170 passed | **170 passed** |
| Research service tests (solver venv, unittest) | — | **10 passed** (all four model levels run; invalid and unsupported requests refused; reproducible; forced solver failure reported; loopback, Host and Origin guards) |
| Production build | pass, 49 prerendered files | **pass, 50** (the twin route), 0 warnings |
| Lab ZIP built twice | byte-identical | **byte-identical** (`5f9e8155…`; the content changed with the repository, the determinism holds); package tests 170 passed (local venv substitute, as in B0) |
| Browser e2e (Chromium, vite preview) | failed after 11 checks (PF-02) | **21/21** (20 restored + the Battery Digital Twin check); trace test 16/16 |
| Browser and device matrix | 6 of 8 profiles clean on 10 pages | **8 of 8 clean on 11 pages** (twin page added); installable on Android and desktop |
| Keynote layout (12 profiles) | — (8 of 12 fail before the fix) | **12/12** |
| Rendering performance (20 scenes) | 19 scenes ≈ 60 fps | **all ≥ 60.0 fps**, worst p95 17.7 ms; twin hardware view 60.1 fps, 44 draw calls, 18 MB heap; Explorer scenes unchanged (344 / 141 / 361 draw calls) |
| Flicker (reversing pixels, ppm) | hardware scenes 0–174 | Hardware scenes unchanged (0, 13, 26, 173, 43, 53, 0, 0); **twin static 0, twin orbit drag 30** (741 before the opt-in hide mode replaced the translucent ghosting) |
| Console errors | — | none on any page (e2e) and none in the twin screenshots |

Evidence: [documentation/evidence/b1/](evidence/b1/) (`vitest-b1.json`, `e2e-results-b1.json`, `traceability-b1.json`, `browsers-b1.txt`, `keynote-layout-b1.txt`, `performance-b1.json`, `flicker-b1.json`, screenshots including a DFN reference-cell run through the UI).

**Regression classification.** Existing failures: PF-01 to PF-05 (B0). Repaired: PF-02, PF-03, PF-04, PF-05 (verified), PF-01 (verified in a simulated Windows checkout; real Windows unverified). Newly introduced failures: **none known.** Intentional behaviour changes: the Platform chip text ("Simulated"), the Keynote toolbar position on narrow screens, three strip records gained nets, battery status labels and behavioural levels corrected, a CTA in the Inspector for battery parts.

## 4. How to test the Battery Digital Twin

```bash
npm run typecheck && npx vitest run packages/core/src/battery-twin   # contract, connectivity, single pack, export, client
npm run test:battery-service                                       # PyBaMM service (solver venv)
npm run package -- mac --open                                      # Mac app → Go → Battery Digital Twin (⌘7)
npm run research:battery                                           # optional: PyBaMM service, then Connect in Operate
```

In the app: Hardware Explorer → Battery Pack → **Launch Battery Digital Twin** → Hardware workspace (select B1, U1, Q1, R1; scrub the timeline) → **Operate**: run a discharge, a CC/CV charge (BMS events "charge terminated"), a 5 A discharge (over-current latch), a low-SOC discharge (under-voltage), switch the balancing resistor (warning), export CSV and JSON.

## 5. Changed files (since the B0 baseline commit `6ee7551`)

**Product: Battery Digital Twin** — `packages/core/src/battery-twin/` (`circuit.ts`, `contract.ts`, `quantities.ts`, `pack-twin.ts`, `export.ts`, `research-client.ts`, `index.ts` and their tests) · `packages/core/src/index.ts` (export) · `packages/experience/src/battery-twin/` (`BatteryTwin.tsx`, `CircuitView.tsx`, `battery-twin.css`) · `packages/experience/src/index.ts` · `packages/experience/src/hardware/Inspector.tsx` (CTA) · `packages/three/src/CubeSat.tsx` (opt-in `isolateMode`; default unchanged) · `apps/web/src/BatteryTwinPage.tsx`, `main.tsx`, `seo/routes.ts`, `docs/pages/AppSummaries.tsx` · `vercel.json` (rewrite) · `apps/mac/Sources/MainMenu.swift` (Go menu) · `python/battery_service/` (service, tests, pinned requirements) · `spec/datasets/battery-run.schema.json`, `battery-dataset.schema.json` · `spec/parameters/battery-discrepancies.json` · `spec/models/battery-quantities.md`, `battery-subsystem.md` · `package.json` (`research:battery`, `test:battery-service`).

**Engineering corrections** — `packages/core/src/hardware/registry.ts` (strip nets, status levels, model links) → `spec/hardware/ct-ref-3u.hardware.json` (regenerated) · `packages/core/src/hardware/catalog.ts` (cell and BMS behaviour text, levels) · `packages/core/src/components.ts` (model links) · `spec/hardware/ct-ref-3u.battery-circuit.json` (new, generated).

**Maintenance (B0.1)** — `.gitattributes` · `scripts/e2e.mjs` (current research-study markup; twin check) · `apps/web/src/App.tsx` ("Simulated") · `packages/experience/src/keynote/Keynote.tsx`, `packages/experience/src/experience.css` (Keynote narrow-screen layout) · `scripts/check-keynote-layout.mjs` (new).

**Verification tooling** — `scripts/check-browsers.mjs` (twin page), `scripts/probe-flicker.mjs` (two twin scenes), `scripts/measure-performance.mjs` (twin scene), `documentation/b0/pybamm_capability_probe.py`.

**Documentation** — B0 set (8 documents), `B0.1-REMEDIATION-REPORT`, the B1 documents listed above, `10-RISKS-AND-DECISIONS` (D27, D28), README, `documentation/evidence/b0/`, `b01/`, `b1/`.

## 6. Known limitations

The circuit and BMS model is isothermal (temperature is an input), uses one RC pair with constant parameters and a representative OCV of another cell, and treats FETs as ideal switches; BMS thresholds are a research configuration. PyBaMM runs on published reference cells only, isothermal, one cell, locally. No measured data, no calibration, no validation, no physical connection, no emulation interface, no 3D state overlays, no multi-pack. Windows CI and physical-device browser behaviour are unverified (Playwright engines with emulation were used). Mobile frame rate is unmeasured. Open decisions: BD-05 (external names in existing content), BD-09 (route confirmation).

## 7. B2 readiness assessment

Ready: the contract, the single-pack runner and its ledger, the corrected connectivity (with switch-state continuity), the test-bench rule set from D28 (parallel only), the twin UI structure. Needed before or during B2: a network solver for parallel strings (KCL/KVL, per-pack BMS isolation, current redistribution); compatibility checks for parallel packs (all assumptions stated: matched voltage window, independent protection); a test-bench 3D layout instancing the same `BatteryPack` geometry without resizing; a liionpack evaluation (not installed; licence and model support to check). Series packs stay disabled until FET ratings, isolation and BMS architecture are specified. **B2 starts only after this report is reviewed.**
