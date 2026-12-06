# Premium implementation report

The living report of the CubeTwin premium learning-platform work (owner's master brief and the 6 December 2026 mandate: 12 chapters, 36 lessons, every one implemented, verified and accepted). It is updated at every lesson; the per-lesson record is [LESSON_COMPLETION_TRACKER.md](LESSON_COMPLETION_TRACKER.md). Nothing here is reported as done without evidence in the repository.

Last updated: 6 December 2026.

## 1. Executive summary

CubeTwin is one Vite + React application (prerendered pages, client-rendered lessons) over a TypeScript scientific engine (`packages/core`) with a Python twin (`python/`), a three.js rendering package (`packages/three`) and an experience package (`packages/experience`: design system, Learning Engine, lessons, Keynote, Hardware Explorer). The premium phase added one shared navigation, one design system, a reusable Learning Engine (curriculum registry, lesson shell, eight stages, three levels, progress, knowledge checks, deep links) and lessons built on it.

**Status:** 9 of 36 lessons accepted (L01–L08, L14); 27 not started. Chapters 01 and 02 complete. Type check passes; unit tests 349 pass, 1 skipped (pre-existing, see §15). The work continues lesson by lesson (§17).

## 2. Current implementation status

| Area | State | Evidence |
| --- | --- | --- |
| Shared navigation (Phase 1) | Done | `packages/experience/src/design/SiteNav.tsx`, `scripts/e2e-nav.mjs`; last full run 6 Dec 01:39 UTC (1473/1473) predates L04–L08: **re-run pending** |
| Design system (Phase 2) | Done, documentation pending | `design/system.css`, `icons.tsx`, `widgets.tsx`, `Callout3D.tsx`; `DESIGN-SYSTEM.md` to be written |
| Reference lesson L14 (Phase 3) | Accepted | regression evidence run in progress |
| Learning Engine (Phase 4) | Done | `packages/experience/src/learn/*`, `learn.test.ts` |
| Lessons (Phase 5) | 9 / 36 accepted | tracker |
| Tutorial journey, progress (Phase 6) | Done | `apps/web/src/TutorialPage.tsx`; tutorial captures to be refreshed at the end |
| Final verification (Phase 7) | Not started | — |
| Host co-brand (owner request, 6 Dec) | Done | `design/brand.ts`; Gamyaa logo + CubeTwin top left on `cubetwin.gamyaa.in` only; `documentation/evidence/premium/brand/` |

## 3. Original requirements

The master brief (sections 1–20) and the 6 December mandate. Requirement-level traceability: `REQUIREMENTS-TRACEABILITY-MATRIX.md` (to be written; every requirement with implementation files, tests, evidence and acceptance).

## 4. Repository architecture

| Package | Role |
| --- | --- |
| `packages/core` | Scientific engine: orbit, Sun, eclipse, attitude, solar, battery, thermal, mission runtime (L1); EPS L2 (`eps/`: PV single-diode, buck/MPPT, battery ECM, distribution; H2 workstream); hardware registry; lesson-support modules (`fit`, `coverage`, `budgets`, `sensors`, …). No React, no DOM. |
| `packages/three` | Rendering only (CubeSat, HardwareStage, OrbitStage, Earth). Computes no physics. |
| `packages/experience` | Design system, Learning Engine, lessons (`lessons/`), Keynote, Hardware Explorer, simulation worker. |
| `apps/web` | Routes, pages, prerender, SEO. Static assets from `assets/`. |
| `python/` | Reference implementation and fixtures (`spec/fixtures`). |
| `spec/` | Model specifications, parameters, hardware registry JSON. |

Convention: new lesson-support modules in `packages/core/src/` are imported by lessons with a relative path (as `fit`, `coverage`, `budgets`, `sensors`) and are not re-exported from `index.ts`, which the H workstream also edits.

## 5. Baseline findings

The audit at the start of this continuation (6 Dec 2026) found: 8 lessons accepted; L08 written but not registered in `learn/loaders.ts` (not even previewable) and without styles for its classes; the tracker's resume step and `curriculum.ts` pointed to files that did not exist (`PREMIUM-IMPLEMENTATION-REPORT.md`, `PREMIUM-TRACEABILITY.md`, `PREMIUM-NAVIGATION-RCA.md`); `documentation/evidence/premium/` held only "before" captures (1440 and 390 px); the tracker's capability table was stale (PV, MPPT and ECM models had landed in `eps/`); no lint script; the performance, verification and visual reports date from R1 (4 Dec). The original R0 audit is [01-EXISTING-SYSTEM-AUDIT.md](01-EXISTING-SYSTEM-AUDIT.md).

## 6. Navigation defect root-cause analysis

Summary (full analysis: `NAVIGATION-ROOT-CAUSE-ANALYSIS.md`, to be written): before commit `901db24` the platform page offered Keynote, Lesson, Experiment and Tutorial as a `nav.toplinks` row of bare text links (`apps/web/src/app.css`: 13 px text, no padding), so their hit targets were text runs about 15 px tall; other pages did not offer these destinations at all, and full-screen stages hid every link. The fix is the shared `SiteNav` (one destination table, ≥ 40 px targets, a fixed layer above isolated 3D stacking contexts, a pointer-transparent bar, a compact copy inside full screen). **Open:** the claim that nothing overlaid the old links comes from the session that wrote the fix; it will be re-tested by running the pre-fix commit and hit-testing the four links at laptop sizes, and the result recorded either way.

## 7. Design system architecture

Tokens, typography, glass surfaces and semantic colours in `design/system.css` (colour only for meaning: solar, power, charge, discharge, data, eclipse, nominal/warning/fault, always with a word); icons in `icons.tsx`; full screen on every 3D stage (`ui/primitives.tsx` `FullscreenFrame`, icon button bottom right). Documentation: `DESIGN-SYSTEM.md` (to be written).

## 8. Interactive Learning Engine architecture

`learn/curriculum.ts` (registry, stable IDs and slugs, `ACCEPTED_LESSONS`), `learn/loaders.ts` (one lazily loaded chunk per lesson), `learn/LessonShell.tsx` (hero, objectives, level, sticky stage rail, sticky visual chosen by the stage in view, knowledge check, explicit completion, model cards from the model registry, references, previous/next), `learn/progress.ts` (localStorage, furthest stage, answers, completion, reset), `learn/kit.tsx` (readouts with provenance, step-by-step derivations, variable tables, real source excerpts, notes, launchers, sliders), `learn/lab.tsx` (playback clock separate from simulation time). Documentation: `LEARNING-ENGINE-ARCHITECTURE.md` (to be written).

## 9. Curriculum implementation

See the tracker. Each lesson: one module in `packages/experience/src/lessons/`, its own visual experience, engine or lesson-support functions for every number, tests in `learn.test.ts` and the module's own test file.

## 10. Scientific model architecture

One engine; lessons call it, never re-implement it. Model inventory and per-lesson capability state: tracker §"Engine capabilities per lesson"; full inventory `SCIENTIFIC-MODEL-INVENTORY.md` (to be written, extending [04-SCIENTIFIC-MODELS.md](04-SCIENTIFIC-MODELS.md)). Maturity statement unchanged: internal M2 (integrated simulation), not validated against a physical spacecraft.

## 11. Responsive UI strategy

Journey layout: sticky visual beside the narrative above 1000 px, sticky visual on top (≈ 40 vh) below. Lesson visuals adapt to their box (e.g. L08's signal chain: wide, tall or one stage-relevant panel on phones). Every lesson is checked at 1280×800, 1366×768, 1440×900, 1920×1080, 834×1194, 1194×834, 390×844 and 360×780.

## 12. Accessibility strategy

Keyboard-reachable controls with visible focus, radio/tab semantics for segmented controls, charts with titles and optional data tables, SVG figures with title and description, reduced-motion respected (no autoplay, no SMIL pulse), 3D fallbacks that keep the content. Findings per lesson in the tracker.

## 13. Performance strategy

Route- and lesson-level code splitting, 3D stages render only while in view, simulation in a worker, playback clock store to avoid page re-renders. Measurements: `PERFORMANCE-REPORT.md` (to be re-measured on the finished build; [16-PERFORMANCE-REPORT.md](16-PERFORMANCE-REPORT.md) is R1).

## 14. Verification approach

Per lesson: engine/unit tests for every calculation the lesson shows, `learn.test.ts` assertions of the lesson's claims, `scripts/accept-lesson.mjs` in Chromium with WebGL (eight viewports, overflow, console errors, levels, every control, full screen, knowledge check, completion persistence, deep link, previous/next), contact sheets inspected by eye. Site-wide: `scripts/e2e-nav.mjs`, type check, unit tests, production build. Verification ≠ validation: no model is compared with measurements from a physical spacecraft.

## 15. Acceptance results

| Check | Result (6 Dec 2026) |
| --- | --- |
| Type check (`tsc --noEmit`) | pass |
| Unit tests (`vitest run`) | 349 pass, 1 skipped (the skipped test is pre-existing; justification recorded in the verification report) |
| Lessons accepted | 9 / 36 |
| L08 browser acceptance | 57 / 57 checks, 36 captures |
| Navigation e2e | stale (pre-L04); re-run pending |
| Production build, lint | not yet run in this continuation |

## 16. Known limitations

No flight firmware or flight software exists in CubeTwin; lessons model behaviour and say so. The hardware registry assigns no bus addresses. All validation is numerical verification only (M2).

## 17. Remaining work

1. L09–L13, L15–L36 in curriculum order, each through the gate.
2. Engine capabilities in the tracker marked "Missing", each before its lesson.
3. Regression evidence for L01–L07 and L14 (in progress).
4. Documents: `REQUIREMENTS-TRACEABILITY-MATRIX.md`, `DESIGN-SYSTEM.md`, `LEARNING-ENGINE-ARCHITECTURE.md`, `SCIENTIFIC-MODEL-INVENTORY.md`, `SCIENTIFIC-VERIFICATION-REPORT.md`, `VISUAL-REVIEW-REPORT.md` (with the screenshot manifest), `PERFORMANCE-REPORT.md`, `NAVIGATION-ROOT-CAUSE-ANALYSIS.md`, `FINAL-ACCEPTANCE-REPORT.md`; the tracker is `LESSON_COMPLETION_TRACKER.md`.
5. Final: navigation e2e (full), production build into an isolated directory, lint or documented alternative, performance measurements.

## 18. Local testing instructions

```sh
npm install
npx vite --config apps/web/vite.config.ts apps/web --port 5191 --host 127.0.0.1   # dev server
npx tsc --noEmit -p tsconfig.json                                                   # type check
npx vitest run                                                                      # unit tests
node scripts/accept-lesson.mjs http://127.0.0.1:5191 <lesson-slug> [--preview]      # one lesson's acceptance run
node scripts/e2e-nav.mjs http://127.0.0.1:5191 [--quick]                            # navigation regression
node scripts/capture-brand.mjs documentation/evidence/premium/brand                  # co-brand check (dev ?brand= override)
```

An unaccepted lesson opens on the dev server with `?preview=1`. The Gamyaa co-brand appears only on `cubetwin.gamyaa.in`; on the dev server, `?brand=gamyaa` previews it for the tab.
