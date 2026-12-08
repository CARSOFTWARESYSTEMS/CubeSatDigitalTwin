# B0 · Existing functionality regression baseline

Workstream B (Battery Digital Twin), phase B0 · 8 December 2026 · Status: baseline recorded. Every number below was observed in this phase; nothing is carried over from earlier reports without saying so.

Companion documents: [B0-SUMMARY](B0-SUMMARY.md) · [B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md) · existing verification: [14-VERIFICATION-REPORT](14-VERIFICATION-REPORT.md), [19-ENGINEERING-FIDELITY-AND-RENDERING-STABILITY](19-ENGINEERING-FIDELITY-AND-RENDERING-STABILITY.md)

## 1. Environment

| Item | Value |
| --- | --- |
| Commit | `6ee75511c0a9ce219e48f9eff0979453382b7c2a` ("Fixed configuration issues"), clean working tree |
| Date | 2026-12-08, 10:16 UTC onwards |
| Machine | arm64 laptop with integrated GPU, macOS 26.6.2; other desktop applications open (load average 2–3.5) |
| Node / npm | 22.22.2 / 10.9.7 |
| Python | 3.12.12; engine tests in `python/.venv` (pytest 9.2.0); solver venv `python/.venv-solvers` (PyBaMM 26.11.0.1) |
| Browsers (Playwright) | Chromium 151.0.7922.34, WebKit 26.5, Firefox 155.0 |

## 2. Results

| Check (CI step where one exists) | Command | Result |
| --- | --- | --- |
| Typecheck | `npm run typecheck` | **Pass** (exit 0, 15 s) |
| TypeScript tests | `npx vitest run` | **521 passed, 1 skipped, 0 failed** (39 files). Skipped by design: `scripts/time-simulation.test.ts` runs only with `CUBETWIN_TIMING=1`. Report: [evidence/b0/vitest-baseline.json](evidence/b0/vitest-baseline.json) |
| Python tests | `python -m pytest -q` in `python/` | **170 passed** (14.7 s). Report: [evidence/b0/pytest-baseline.xml](evidence/b0/pytest-baseline.xml). CI uses `uv sync --locked`; B0 used the existing local venv |
| Production build | `npm run build` | **Pass**, 0 warnings, 49 prerendered files, `apps/web/dist` 34 MB |
| Lab ZIP built twice | `node scripts/build-labs.mjs` ×2 | **Byte-identical**, SHA-256 `60a8a9ae…cbf9f5c` |
| Lab package tests | CI: fresh venv + hashed requirements | **Substitute:** the unzipped package's tests run with the local venv (no network install): **170 passed**. Not equivalent to the clean-environment install |
| Browser e2e (Chromium) | `node scripts/e2e.mjs http://localhost:4173 --tag=b0` against `vite preview` | **Fails (pre-existing, PF-02):** 11 checks pass, then the run aborts; no evidence file written |
| Browser and device support | `node scripts/check-browsers.mjs` | **6 of 8 profiles clean on all 10 pages; Android phone and tablet 9/10** (PF-03). Installable as an app: yes (Android, desktop Chromium). Output: [evidence/b0/browsers-baseline.txt](evidence/b0/browsers-baseline.txt) |
| Rendering performance | `node scripts/measure-performance.mjs` | 19 scenes at 60 fps (§5). [evidence/b0/performance-baseline.json](evidence/b0/performance-baseline.json) |
| Flicker | `node scripts/probe-flicker.mjs … --only hardware` | Matches doc 19's post-fix values (§5). [evidence/b0/flicker-baseline.json](evidence/b0/flicker-baseline.json) |
| Battery deep links | `/hardware#battery`, `#battery%3AB1`, `#battery%3AU1` | Select `battery`, `battery:B1`, `battery:U1`; no page errors (desktop and phone) |
| Remote CI | `.github/workflows/ci.yml`, last 8 runs | **Failing since at least 2026-12-06** (PF-01); e2e job skipped as a consequence |

## 3. Pre-existing failures and defects (not introduced by workstream B)

| ID | What | Evidence | Since | Cause (status) | Effect on workstream B |
| --- | --- | --- | --- | --- | --- |
| PF-01 | CI `test (windows-latest)` fails 2 tests: "spec/parameters/eps-l2.json is current" and "spec/hardware/ct-ref-3u.hardware.json matches the committed file". Linux and macOS pass. | CI runs 48037295243 (HEAD), 47969070358, 47621004862 | ≥ 2026-12-06 | The tests compare raw file text; the repository has no `.gitattributes`, so a Windows checkout gets CRLF line endings (**probable, not reproduced on Windows**) | Both files are battery inputs; CI cannot gate battery changes on Windows until fixed. Because the e2e job depends on `test`, **the browser e2e has not run in CI since** |
| PF-02 | `scripts/e2e.mjs` waits for `.ctk-lesson-stage` on `/research/orientation-energy-autonomy`; the route now renders `L14OrientationEnergy`, and only the unused `OrientationLesson.tsx` has that class | Local run (11 PASS, then timeout at `scripts/e2e.mjs:195`) | Commit `901db24` (2026-12-06) | Stale selector (**confirmed by code**) | The e2e flagship and traceability checks do not run; the committed traceability records (2026-12-05) still pass in `scripts/e2e-trace.test.ts` |
| PF-03 | On Android Chromium profiles (Pixel 7, Galaxy Tab S4) the Keynote's presentation toolbar (`.ctk-tools`) covers the compact site-navigation menu button; taps on the menu are intercepted. On a 412 px phone the toolbar row and the navigation row overlap visibly | `check-browsers` (9/10); targeted probe 3 runs per brand; screenshot | Pre-existing: reproduced with the plain CubeTwin logo too | Keynote layout at narrow widths (**confirmed**). The EV.ENGINEER™ default logo (decision D25, 8 Dec) is wider and moves the menu button onto the toolbar's Overview button, **making the overlap worse**; the D25 layout check covered the navigation's own parts only | None for the battery; Keynote fix tracked separately |
| PF-04 | The Platform page shows a "Live" chip beside simulated engine values that include battery SOC (`apps/web/src/App.tsx:145`) | Code | Existing | Wording | Conflicts with brief §14 ("never use the label LIVE … when the data is simulated"); the twin never uses it; changing the Platform page needs the owner's decision (BD-06) |
| PF-05 | On a phone the floating WhatsApp button covers part of the Keynote's next-slide button | Screenshot (Pixel 7 emulation) | Existing | Layout | None for the battery |

## 4. Browser and device baseline

| Profile | Engine | Pages clean (of 10) | Note |
| --- | --- | --- | --- |
| iPhone 15 | WebKit 26.5 | 10 | |
| iPad Pro 11 portrait | WebKit 26.5 | 10 | |
| iPad Pro 11 landscape | WebKit 26.5 | 10 | |
| Pixel 7 | Chromium 151 | 9 | `/keynote` menu tap (PF-03); installable |
| Galaxy Tab S4 | Chromium 151 | 9 | `/keynote` menu tap (PF-03) |
| Desktop Chrome / Edge | Chromium 151 | 10 | installable |
| Desktop Safari | WebKit 26.5 | 10 | |
| Desktop Firefox | Firefox 155 | 10 | |

Pages: `/`, `/platform`, `/hardware`, `/keynote`, `/research`, `/research/orientation-energy-autonomy`, `/experiment/eclipse-survival`, `/docs/battery`, `/about`, `/contact`. Checks per page: HTTP 200, no script errors, no sideways scrolling, navigation and logo present, menu opens on touch, WebGL canvas on 3D pages. These are Playwright engine builds with device emulation, not physical devices.

## 5. Rendering baseline (desktop)

Chromium 151 headless with the GPU, production build served by `scripts/serve-dist.mjs`, DPR 1 unless stated. All 19 scenes held ≈ 60 fps; hardware-page rows:

| Scene | fps | p95 frame | Draw calls | Triangles | JS heap |
| --- | --- | --- | --- | --- | --- |
| Hardware Explorer, assembled | 60.1 | 16.9 ms | 344 | 276 536 | 28 MB |
| Hardware Explorer, EPS MCU selected (exploded + cutaway) | 60.0 | 17.3 ms | 141 | 158 420 | 30 MB |
| Hardware Explorer, X-ray + internals + power flow | 60.1 | 17.0 ms | 361 | 278 076 | 30 MB |

Flicker (reversing pixels, ppm; worst frame): assembled static 0, assembled turntable 13 (32), exploded turntable 26 (64), X-ray + internals 43 (87), cinematic 53 (103), EPS cutaway 172 (253), resize 0, orbit play with power flow 0; flashes 0 and blank frames 0 everywhere.

**Not measured:** mobile frame rate (no physical device in B0). The brief's mobile target (≈ 30 fps) stays unverified until a reference device is chosen (B3).

## 6. Numerical baseline that must not change

**Eclipse Survival and the mission engine** are pinned by `spec/fixtures/crossruntime-reference.json` (TypeScript and Python agree on every sample) and by the e2e traceability records in `documentation/evidence/e2e/`. Battery outputs of the eight pinned scenarios:

| Scenario | Min SOC | Final SOC | Mean orbit balance (Wh) | Unmet (Wh) | Samples |
| --- | --- | --- | --- | --- | --- |
| nominal-24h | 0.800000 | 1.000000 | 2.488267 | 0 | 8716 |
| nadir-science-24h | 0.300000 | 0.533924 | −0.187225 | 0 | 8706 |
| degraded-battery-24h | 0.274207 | 0.568341 | −0.058384 | 0 | 8713 |
| reduced-load-24h | 0.798646 | 0.999948 | 0.939063 | 0 | 8683 |
| sun-edge-beta45 | 0.800000 | 1.000000 | 5.715830 | 0 | 2180 |
| tumbling-ephemeris | 0.800000 | 0.986010 | 2.443257 | 0 | 2178 |
| heater-illustration | 0.274159 | 0.306571 | −2.376969 | 0 | 2177 |
| override-30min | 0.800000 | 1.000000 | 3.035835 | 0 | 2180 |

**Battery models** are pinned by `spec/fixtures/battery.json` (L1) and `spec/fixtures/battery-ecm.json` (L2 against PyBaMM's Thevenin model).

## 7. Battery regression net (existing tests)

Dedicated files: `eps/battery-ecm.test.ts` 15, `survival.test.ts` 6, `thermal-coupled.test.ts` 6, `battery-ageing.test.ts` 5, `battery-lab.test.ts` 4, `ecm-estimation.test.ts` 4 (40 tests); Python `tests/test_battery_ecm.py` 8. Battery cases inside other files (by name): `learn.test.ts` 13, `e2e-trace.test.ts` 6, `verification.test.ts` 4, `estimation.test.ts` 4, `distribution.test.ts` 3, `parameters-schema.test.ts` 2, `power-chain.test.ts` 2, `properties.test.ts` 1, and the hardware registry tests. About 78 TypeScript tests touch the battery by name.

## 8. Visual references

Reference images for later comparison (Chromium, 1440 × 900 and iPhone 15 emulation): [evidence/b0/visual/](evidence/b0/visual/) — `hardware-battery-desktop`, `hardware-battery-exploded-internals-desktop`, `hardware-cell-b1-desktop`, `hardware-bms-u1-desktop`, `hardware-battery-phone`, `eclipse-survival-desktop`, `eclipse-survival-phone`.

## 9. Regression protocol for B1 onwards

A gate is not complete unless:

1. Typecheck passes; the TypeScript test count only grows and nothing previously passing fails; the Python suite likewise.
2. `crossruntime-reference.json`, `battery.json`, `battery-ecm.json` are byte-identical unless a decision approves a versioned change with regenerated fixtures and a written explanation.
3. The e2e traceability test passes, and (once PF-02 is fixed) the e2e suite passes.
4. The battery deep links in §2 still select the same records; no existing URL changes.
5. The browser baseline (§4) is no worse per profile; new battery pages are added to it.
6. Hardware-scene frame rate and flicker stay within the §5 values (± measurement noise, reported as measured).
7. Visual references (§8) are compared and any intended change is documented.
8. Pre-existing failures are reported separately and never counted as new.
