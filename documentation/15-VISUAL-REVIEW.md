# 15 · Visual review report (R1)

4 December 2026. Every screenshot below was taken from the running application, not drawn from source code.

> **Update, 5 December 2026:** the Keynote was redesigned as ten chapters of sub-slides (see [KEYNOTE-REDESIGN.md](KEYNOTE-REDESIGN.md)). `evidence/keynote/` now holds per-chapter contact sheets of the new design at three sizes. The 73 captures of the ten-slide Keynote described below remain in git history at commit `61312bd`. Browser: Playwright Chromium (headless, Apple M1 GPU through ANGLE/Metal) unless stated. Device scale factor 1.

## 1. What was captured

| Surface | Sizes | Script | Evidence |
| --- | --- | --- | --- |
| CT-REF-3U model in the lab view (`/platform`): assembled, exploded, x-ray, x-ray + exploded, top (+Z), side (+X), front (+Y), face normals with cos θ, one-node thermal view, orbit stage, plus a full-page layout shot | 1440×900, 768×1024, 390×844 | `scripts/capture-model.mjs` | `evidence/visual/` (33 JPEGs, `capture-report.json`) |
| Keynote, every slide and every build at 1440×900; last build of every slide at 390×844; slide 8 at 1280×800 and 768×1024; automated overlap and clipped-text audit | as listed | `scripts/capture-keynote.mjs` | `evidence/keynote/` (73 captures, **0 audit issues**, `report.json`) |
| Flagship lesson, all eight stages | 1440×900, 390×844 | `scripts/capture-lesson.mjs` | `evidence/lesson/` (16 captures, 0 console errors) |
| AutonomousEV routes on two hosts, CubeTwin row of `/space` on four hosts | 1440×900 (and 390 for the row) | `scripts/check-autonomousev-routes.mjs` | `evidence/autonomousev-r1/routes-*.jpg`, `routes-report.json` |
| Playwright WebKit 26.5 smoke check (not native Safari) | 1440×900 | `scripts/smoke-webkit.mjs` | `evidence/e2e/webkit-*.jpg`, `webkit-smoke.json` |

Console errors during the model captures: 0 (`capture-report.json`). Horizontal overflow: 0 px at all three sizes after the fix in §3.

## 2. Review against §15 of the R1 authorization

| Check | Result |
| --- | --- |
| Large 3D viewport | Lab view: the stage takes the centre column (≈ 840 px at 1440 wide) and 55 vh on tablet and phone. Lesson: sticky stage on the left half; full-screen control on every stage. |
| Typography, progressive disclosure | Unchanged from R1 review; the experiment page adds four-question cards, compact KPI tiles and collapsible ledger details. |
| Synchronized charts | Flagship: SOC chart, per-orbit balance bars, power during the scrubbed orbit with a time cursor, mode strip (click to jump) and the orbit view all follow one time scrubber. Charts measure their container, so text keeps its size at any width (fixed while reviewing: text had scaled up to 2× on wide screens). |
| Full-screen experiments | `FullscreenFrame` on the lesson stage, the lab stage and the flagship orbit view (Fullscreen API, with a pinned fallback where the API is missing, e.g. iPhone Safari). Keynote: F key and button. Verified in Chromium by the e2e run. |
| Component-level inspection | Lab view inspector (18 components with physics, models, interfaces, failure modes) unchanged; camera presets added so a reviewer can look down the long axis and along each face normal. |
| Accessible alternatives | Every 3D stage has an accessible label; without WebGL, the keynote, lesson and experiment show schematics (orbit-plane SVG for the experiment) with the same engine values (e2e check). |
| Text and label overlap, clipping | Keynote audit in `evidence/keynote/report.json`. Fixed during this review: slide 2 state card covered the spacecraft (moved to the bottom edge, camera pulled back); lesson full-screen button was stretched by a stage height rule. |
| Mobile readability | Fixed during this review: the lab page header did not wrap at 390 px (page 539 px wide) and the side panels overlapped below the stage; the page now stacks and scrolls (0 px overflow). |
| Scientific consistency | Orbit view at true scale (Earth and a 500 km orbit; the spacecraft enlarged ≈ 2 million times, stated on screen). Face-normal arrows gold when cos θ > 0 in sunlight, slate otherwise; labels read the engine's cos θ; tumbling shows ⟨cos θ⟩ and says the 3D attitude is illustrative. Thermal view paints the whole spacecraft one colour and says it is the L1 one-node temperature, not a temperature map. |

## 3. Findings fixed in this pass

1. Orbit view framing: an oblique camera hid the night-side arc behind Earth (a 500 km orbit is only 8 % wider than Earth). The view now looks almost straight down the orbit normal (4° tilt towards the Sun) and backs off on narrow screens; a ring marks the spacecraft.
2. Keynote slide 1: the establishing shot was too close (Earth filled the frame). Camera pulled back to show Earth, terminator, orbit ring and spacecraft together.
3. Keynote slide 2: the spacecraft overlapped the caption, then the state card covered the spacecraft. Final layout: spacecraft left of centre and slightly low, state card at the bottom edge.
4. Lab page on phones: header wrap and panel stacking (see §2).
5. Lesson stage: the full-screen button was stretched to the stage height.

## 4. Known visual limitations (not fixed in R1)

- The CT-REF-3U geometry is procedural and parametric. Boards, battery, wheels and connectors are recognisable but simplified; they are not derived from a schematic, PCB layout or CAD model. The product owner's hardware-fidelity brief (H0) addresses this separately; its audit lives in `documentation/H0-*` and is not part of R1.
- Earth texture: the 4K day map is soft at the close-up stage's true scale.
- In the side view along +X in Sun-pointing attitude the Sun-vector arrowhead points at the camera and covers part of the panel (physically correct, visually busy).
- Native Safari was not tested (see 14-VERIFICATION-REPORT §6). Playwright WebKit is a separate build and is reported as such.
