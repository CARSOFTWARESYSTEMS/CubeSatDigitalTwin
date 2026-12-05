# Keynote redesign: chapters and sub-slides

5 December 2026 · `/keynote` · `packages/experience/src/keynote/`

The owner asked for a keynote that an audience can read and remember. Their words: "Do not add so many content in a screen. Highlight only max 3 points, in a bigger font size, so everyone can read and remember this. Keep existing animated images as it is, but change text content; can have many sub-slides, so the user will not see more content in a single page."

The ten owner-approved slide titles (R1 authorization §11) are now ten chapter openers. Each chapter is a short sequence of sub-slides: 75 in all. The engine-rendered visuals (3D orbit and spacecraft, diagrams, charts, the experiment chart, live checks) are unchanged in behaviour. The words on screen are new and short. The detail that used to be on the slides is now in the Presenter view's speaker notes, with links into `/docs`.

The owner approved the outline below before the conversion. Owner feedback during the work (also applied):

1. "increase text size little more … add enough spaces in between lines": larger type and line height.
2. "Physics / Mathematics / Data … all are in different lines": a title made of short sentences is set one sentence per line ("Physics." / "Mathematics." / "Data."; "Build." / "Experiment." / "Reproduce."). The title text itself is unchanged.
3. "missing background animated images": every opener, number, statement and list keeps an animated visual behind the words, dimmed. Where a chapter has no visual of its own at that point, the animated true-scale orbit from chapter 1 is used.

## 1. Outline

How to read the list:

- `#n` is the chapter opener and `#n.s` is sub-slide *s*. Both are deep links.
- *dim* means the visual stays animated behind the words at reduced brightness.
- *Orbit backdrop* is the chapter 1 orbit view, always dimmed.
- Numbers are computed by the engine at load time. The values below are from the reference runs (nominal and nadir-science scenarios) when this report was written.

### 1. Can we understand a spacecraft without touching it? (8 sub-slides)

- `#1` opener over the true-scale orbit (dim)
- `#1.2` caption over the orbit: 500 km above Earth. Out of reach.
- `#1.3` hero (orbit, dim): **94.6 minutes** · One lap around Earth, at 7.61 km/s.
- `#1.4` caption over the spacecraft: Nobody can open it, measure it or plug in a probe.
- `#1.5–1.7` three points over the x-ray, one per sub-slide: Physical laws. · Mathematical models. · The data it sends home.
- `#1.8` statement (x-ray, dim): That is what a Digital Twin has to work from.

### 2. A Digital Twin is more than a simulation. (10)

- `#2` opener over the digital model (dim)
- `#2.2–2.6` one term per sub-slide over the spacecraft in that state:
  - **Digital model**: Describes the spacecraft. Nothing flows.
  - **Simulator**: Moves the model through time, from physical laws.
  - **Emulator**: Imitates an interface, so real software can run. *(Concept illustration)*
  - **Digital shadow**: Data flows one way, from one real spacecraft. *(Illustration)*
  - **Digital twin**: Data flows both ways, validated for a purpose. *(Illustration)*
- `#2.7` statement (dim): CubeTwin today is an integrated simulation. Not yet a twin.
- `#2.8–2.10` three points (dim): A real, identified spacecraft. · Data synchronized both ways. · Validation for a stated purpose.

### 3. Physics. Mathematics. Data. (9)

- `#3` opener, one sentence per line (orbit backdrop)
- `#3.2` hero (orbit backdrop): **1361 W/m²** · Sunlight arriving at the spacecraft.
- `#3.3` caption over the incidence diagram with its angle slider (interactive): Physics: tilt the face, and the power follows the cosine.
- `#3.4` caption over the equation with the live result: Mathematics: one line, computed live.
- `#3.5` caption over bus power for one orbit: The model predicts every minute of the orbit.
- `#3.6` caption plus synthetic points: Measurements scatter around the prediction. *(Synthetic data)*
- `#3.7–3.9` three points (chart, dim): Calibrate on one dataset. · Validate on another. · Let AI learn what physics leaves out.

### 4. Inside a CubeSat. (5)

- `#4` opener over the closed spacecraft (dim)
- `#4.2` caption: A 3U CubeSat: 10 × 10 × 34.1 cm.
- `#4.3` hero (exploded, dim): **18 parts** · In 7 subsystems, each with a purpose.
- `#4.4` caption over the x-ray with power flow: Power flows from the panels, through the battery, to every load.
- `#4.5` caption (interactive: select a part, or Browse parts; the inspector opens): Select any part to see what it does.

### 5. How do we build it? (5)

- `#5` opener over the guided assembly (dim)
- `#5.2–5.5` one term per life-cycle phase. The assembly advances, and a thin ten-stage life-cycle bar fills:
  - **Concept**: Mission concept and requirements come first.
  - **Hardware**: Architecture becomes structure, boards and battery.
  - **Software**: Firmware, flight and ground software bring it to life.
  - **Integration**: Integration, verification and validation close the loop.

### 6. From physical laws to executable models. (7)

- `#6` opener (orbit backdrop)
- `#6.2–6.4` captions as the model graph builds, with live node values:
  - Orbit, Sun and shadow come first.
  - Attitude turns the faces. Light becomes power.
  - The power system and battery balance every joule.
- `#6.5` hero (graph, dim): **9.5 × 10⁻¹² Wh** · Energy unaccounted for after 24 hours.
- `#6.6` caption: Temperature and operating modes close the loop.
- `#6.7` caption (interactive: a node opens its equations and TypeScript/Python code): Select a model to see its equation and its code.

### 7. Connect the model to reality. (7)

- `#7` opener (orbit backdrop)
- `#7.2` caption over the concept pipeline: A lab demonstrator would send measurements through ground software. *(Concept · No hardware connected)*
- `#7.3–7.5` captions over the state-of-charge chart, which gains a series each step:
  - The model predicts the state of charge.
  - Measurements arrive noisy and late. *(Synthetic data)*
  - An estimator blends both, and states its uncertainty.
- `#7.6` hero (chart, dim): **±0.7 % SOC** · The estimate's uncertainty (2σ) after 24 hours.
- `#7.7` statement (dim): Every point here is synthetic. No hardware is connected yet.

### 8. Will it survive the next eclipse — and the next fifty? (12)

- `#8` opener (orbit backdrop)
- `#8.2` hero (orbit backdrop): **35.8 minutes** · In Earth's shadow, every orbit.
- `#8.3` hero (orbit backdrop): **5.3 %** · Of a 20 Wh battery, spent in one eclipse.
- `#8.4` caption over one orbit of SOC: One orbit: charge in sunlight, spend in shadow.
- `#8.5` hero (orbit backdrop): **Sun-pointing 3.84 W** vs **Earth-pointing 2.11 W** · Where the cells point decides the power.
- `#8.6–8.8` captions over the experiment chart:
  - Fifteen orbits. Four ways to point.
  - Over fifty orbits, a small deficit decides the mission.
  - An aged battery reaches its reserve sooner.
- `#8.9` caption with two controls, Attitude and Battery health (interactive): Change the plan. The engine recomputes every orbit.
- `#8.10–8.12` three points (dim): Fifty orbits show what one orbit hides. · A reduced-power plan can restore the balance. · A positive balance is not flight readiness.

### 9. How do we know the model is credible? (7)

- `#9` opener (orbit backdrop)
- `#9.2` term (orbit backdrop): **Verification** · Does the code solve the equations?
- `#9.3` hero: **6/6 checks pass** · Live in this browser, against independent values. A *Show the checks* button opens the table (interactive).
- `#9.4` term (orbit backdrop): **Validation** · Do the equations represent reality? That needs measurements.
- `#9.5` caption over residuals: Synthetic observations expose a hidden model error. *(Synthetic data)*
- `#9.6` caption over the M0–M5 strip, M2 highlighted: CubeTwin is at M2. M3 needs data from a real asset.
- `#9.7` statement (dim): Higher fidelity is not higher accuracy. Evidence decides.

### 10. Build. Experiment. Reproduce. (5)

- `#10` opener, one sentence per line (orbit backdrop)
- `#10.2–10.4` three points: A tutorial from first principles. · Experiments you can run and change. · The same equations in TypeScript and Python.
- `#10.5` closing: From First Principles to Digital Twins.

The closing has up to three buttons, from the links the host provides, in this order:

- **Start the lesson**
- **Run the experiment**
- **Download the lab package**: local builds only. Hosted builds (`VITE_CUBETWIN_HOSTED=1`) and the package itself have no package link.
- **Explore the tutorial**: used when one of the first three is missing.

## 2. Rules applied

| Rule | How it is enforced |
| --- | --- |
| At most three text items per screen | The content model allows one text block per scene. A list (`points`) has at most three items, revealed one per sub-slide. The capture audit counts visible text items on every sub-slide and fails above three. |
| No paragraphs; big type | Each item is one sentence. Desktop sizes: opener up to 136 px, caption 28–56 px, points 30–66 px, hero numbers up to 232 px. The line height was increased after owner feedback. The audit fails any slide text under 28 px at 1440 × 900. |
| Exemptions from the 28 px rule | Chrome (toolbar, progress, honesty note), the small source tags (e.g. *Synthetic data*), chart axes and legends, and the closing buttons (17–21 px). |
| One accent colour, dark stage | Cyan on black. Gold appears only where the visuals already used it (synthetic data, illustrations, the Sun rays). |
| Visuals unchanged in behaviour | The same engine-driven components: `OrbitStage`, `SpacecraftStage`, model graph, `LineChart`, the flagship experiment (`Flagship`, new `stage` prop with two controls), live checks. A chapter's visual stays mounted across its sub-slides, so animations continue between them. |
| Highlights | Subtle animated borders (the current list item's cyan rule, *Browse parts*, *Show the checks*, the selectable graph nodes, M2). There are no filled green pills: the PASS marks in the checks table are outlined. |
| Every number from the engine or `spec/fixtures` | Every value on screen is a function of `KeynoteFacts`, computed by `computeFacts()` in `facts.ts` from the nominal and nadir-science runs. Nothing is typed in. The checks compare against `spec/fixtures`. |
| Honesty | "Simulated data · Educational" stays on every screen. Synthetic series and concept illustrations are labelled on the slide itself. Validation and maturity are stated plainly (M2; no hardware connected). |
| No GitHub link, no affiliation claims | Unchanged (e2e check). No launch-event branding, typefaces or catchphrases were copied. |

## 3. What moved off the screen

Everything removed from the screens is in the Presenter view (P, or More → Presenter view). For the current sub-slide it shows:

- what is on screen;
- that sub-slide's speaker notes, with the chapter notes below;
- *Go deeper* links to the documentation pages (`/docs/…`). They are not shown inside the lab package, which has no docs pages;
- what comes next.

Main moves:

| Before (ten slides) | Now |
| --- | --- |
| Build sentences of 15–30 words, e.g. "One eclipse: 35.8 minutes in shadow costs 5.3 % of a 20 Wh battery" | Split into separate sub-slides: two hero numbers plus a caption. The full sentence and how each number is computed are in the notes. |
| Source badges beside every value (ENGINE, SPEC, SYNTHETIC) | Kept in the Scientific Details overlay (D) and the notes. On screen, only *Synthetic data* and *Illustration* tags remain. |
| Classification references (Kritzinger et al. 2018; National Academies 2024), NASA-STD-7009B, NASA/SP-2016-6105 | Chapter notes and Scientific Details |
| Chapter 8 control panel (every parameter) and KPI tiles | Left the keynote, as approved in the outline. Two controls (Attitude, Battery health) remain on `#8.9`. The full experiment is one click away (closing button, notes). |
| Chapter 9 checks table always visible | Behind *Show the checks* on `#9.3`. The hero shows the live count. |
| Model graph edge labels on every edge | Shown only for the selected node (`#6.7`) |
| Lifecycle list of ten named stages (ch. 5) | A thin ten-segment bar; the stage names are in the notes and accessible labels. |
| "Download planned with the public release" (hosted closing slide) | Removed from the screen, as approved. Hosted builds show the lesson and experiment buttons. The chapter notes say the download is planned with the public release. |

## 4. Navigation and accessibility

- **Keys:** → ↓ PageDown Space next; ← ↑ PageUp previous; Home and End; 1–9 and 0 jump to a chapter; F full screen; O overview, which shows each chapter's part count; D details; T transcript; C captions; N narration; K autoplay; P presenter; ? help; Esc closes.
- **Click and swipe:** a click on empty space advances. Controls, drags and the visual of an interactive sub-slide are ignored. A horizontal swipe moves on touch screens.
- **Progress:** one thin segment per chapter, which fills with the sub-slides. Segments are clickable.
- **Deep links and presenter sync:** `#n` and `#n.s` are deep links. The hash is the single source of truth, and the presenter window stays in sync through `BroadcastChannel`.
- **Screen readers:**
  - Every sub-slide has `aria-label` "Chapter n of 10: title Part s of N.". The title is an `h1` on every sub-slide, visually hidden except on the opener.
  - A polite live region announces each sub-slide's words.
  - Dimmed and backdrop visuals are `inert`, so they are not in the focus order.
- **Transcript:** lists every chapter and every point.
- **Reduced motion:** short fades only; the orbit clock and the auto-rotation stop.
- **Autoplay:** pauses on any interaction with a visual (slider, part, node, control, checks).

## 5. Other changes made with the redesign

- **Lesson stage controls** (parent-session request for the AutonomousEV host): `.ctk-stage-controls select` gets `min-width: 0; width: 100%; max-width: 100%`, and its `label` gets `min-width: 0`. The selects can no longer force their grid column wider than the stage. On the standalone lesson I compared before and after element screenshots and bounding boxes at 1440, 1024 and 390 px wide: they were identical.
- **Presenter window:** it now receives the theme variables (`.ctk-presenter` added to the variable selector). Before, it rendered without them.
- **New and removed code:**
  - `facts.ts` (new): `computeFacts`, `liveChecks`, `realityData`, shared by the deck.
  - `useMedia` (new) in `ui/capabilities.ts`.
  - The old ten-slide content and slide components were deleted; they remain in git history at `61312bd`.
  - CSS rules used only by the old slides were removed (about 7 KB).
- **Host links:** `KeynotePage.tsx` passes `lesson`, `experiment` and `docs` links to the Keynote. `docs` is omitted inside the lab package.
- **Wording:**
  - The README describes the Keynote as ten chapters of sub-slides, and its hosted-build sentence matches the new closing.
  - The docs summary (`/docs/app/keynote`) and the SEO descriptions say "ten-chapter".
- **Tooling:**
  - `scripts/capture-keynote.mjs` was rewritten for chapters: it captures every sub-slide, audits it, and writes per-chapter contact sheets.
  - `scripts/e2e.mjs` was updated for the chapter and sub-slide hash, labels and the closing buttons.

## 6. Verification

All runs on 5 December 2026, macOS, Playwright Chromium (GPU via ANGLE/Metal), device scale factor 1.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passes |
| `npm test` (Vitest) | 184 passed, 1 skipped (the same as before the redesign) |
| Visual audit, `node scripts/capture-keynote.mjs` (dev server) | 225 captures: 75 sub-slides × 1440 × 900, 820 × 1180 and 390 × 844. **0 issues.** The audit looks for overflow, words outside the viewport or clipped, words over the navigation or toolbar, words over an undimmed chart, panels outside the viewport, and more than three text items. Maximum text items on one screen: 3. Smallest slide text: 43 px on desktop, 34 px on tablet, 27 px on phone. **0 console errors** at all three sizes. One issue found on the way and fixed: the 9.5 × 10⁻¹² Wh hero ran 11 px past a 390 px screen, so long values now step down a size. |
| Evidence | `documentation/evidence/keynote/`: 30 contact sheets (`{desktop-1440,tablet-820,phone-390}-chapter-NN.jpg`, every sub-slide of a chapter on one image) and `report.json` (the audit per sub-slide). 4.8 MB, replacing 74 files and 21 MB. Full-size captures go to `artifacts/keynote/` (not committed). |
| Interaction smoke test (1440 and 390 wide) | All work, and the slide does not advance while they are used: parts inspector (`#4.5`); model card with code (`#6.7`); the experiment's Attitude control, recomputed (`#8.9`); 6/6 checks, with the sheet inside the viewport, focus on its close button and Escape closing it (`#9.3`); angle slider at 60° gives 3.09 W, 6.17 W × cos 60° (`#3.3`). Closing buttons: Start the lesson, Run the experiment, Download the lab package. `#3` opener: three lines; its `aria-label` is "Chapter 3 of 10: Physics. Mathematics. Data. Part 1 of 9.". Presenter window: follows the main window and drives it. 0 console errors. |
| Browser e2e, `node scripts/e2e.mjs http://localhost:4173` (production build, standalone) | **20 passed, 0 failed**, including every keynote check, the lab ZIP link (200, ZIP, published SHA-256), no GitHub links, reduced motion and the no-WebGL fallback. `documentation/evidence/e2e/e2e-results.json` was refreshed by this run. |
| `npx vitest run scripts/e2e-trace.test.ts` | 12 passed (values shown in the browser match the engine run in Node) |
| Lab package, `node scripts/build-labs.mjs` | Rebuilt: 155 files, 6 168 397 bytes, SHA-256 `c21f603b27dce92b58e4e4552b395441815398b373d415196117c124e9ae0672`. Its `web/` build contains the new Keynote, with no `/docs` links and no package link. `MANIFEST.json` records a dirty working tree, because the redesign is not committed. |
| Hosted build (`VITE_CUBETWIN_HOSTED=1`) | Not run in a browser in this session. No package link by construction: `KeynotePage.tsx` passes no `localPackage` when hosted, so the closing shows Start the lesson, Run the experiment and Explore the tutorial. |

## 7. Not done, and follow-ups

- **Commits:** most of the redesign was committed by the owner during the work as `8e0c12a` ("Fixed keynote issues"). The rest is uncommitted in the working tree. That covers:
  - the animated backdrops;
  - the panel CSS and the long-value fix;
  - this report and the docs, SEO and host-comment wording;
  - the new evidence, and the removal of the old screenshots.

- **AutonomousEV:** not resynced and not checked; that host was not touched, as instructed. The parent session resyncs it.
  - Until then, AutonomousEV still serves the previous Keynote build.
  - Its host page could also pass `lesson`, `experiment` and `docs` links. Without them, the closing shows only the links it already passes.
- **`documentation/15-VISUAL-REVIEW.md`** describes the R1 ten-slide captures. Those images were replaced by the contact sheets in `evidence/keynote/`; the originals are in git history at `61312bd`.
- **Fonts:** no font files were added. The deck uses the existing sans-serif stack.
