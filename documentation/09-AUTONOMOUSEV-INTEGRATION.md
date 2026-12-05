# 09 · AutonomousEV integration plan

> **R1 as built (4 Dec 2026):** the CubeTwin row shows **Explore CubeTwin** and **Keynote**. The planned *Source Code* button was removed at the product owner's request (decision D17: no GitHub link in the UI). The routes, access rules and vendoring described below are implemented; see 12-R1-IMPLEMENTATION-REPORT.

Release R0 · 4 December 2026 · Status: proposal for review. Nothing in AutonomousEV has been changed in R0.

## 1. The `/space` CTA change (R1)

- Location: `src/app/space/components/showcase/TutorialShowcase.tsx`, item `key: "cubetwin"`, inside the "Learn by building mission-ready thinking" section (`src/app/space/SpaceLanding.tsx:461`).
- Today `Item.cta` is a single action. Add an optional `secondary` list to `Item` and render it beside the primary CTA, reusing the row's `styles.cta` system in its outline variant. Only the CubeTwin item gets it:
  - **Explore CubeTwin** → `/space/cubesat` (unchanged, primary)
  - **Keynote** → `/space/cubesat/keynote`
  - **Source Code** → `https://github.com/CARSOFTWARESYSTEMS/CubeSatDigitalTwin` (opens in a new tab, ↗ icon, visually-hidden "(opens in a new tab)", the same pattern as the APEX row)
- Analytics through the existing `data-track-event` attributes: `space_project_card_click` with `data-track-project` = `cubetwin_keynote` / `cubetwin_source_code`.
- Every other row, the section heading and the layout stay unchanged. Before and after screenshots plus a DOM diff prove it.
- The same component renders on the hosts that serve `/space` (autonomous.ev.engineer, aerospace.ev.engineer, aerospace.ishavasyam.org via `/ishavasyam-space`, aerospace.stellrspace.com via its own copy). Whether the buttons appear on every host is decision D3.

## 2. Routes

The brief proposes seven routes. R1 adds only what has content, following "do not introduce unnecessary routes":

| Route | Release | Content |
| --- | --- | --- |
| `/space/cubesat` | exists | unchanged in R1; migrates to `core` in R2 after parity |
| `/space/cubesat/keynote` | **R1** | the 10-slide keynote |
| `/space/cubesat/tutorial` | **R1** | curriculum map: 12 chapters and 36 lessons with an honest status per lesson (available / planned), linking only to available ones |
| `/space/cubesat/tutorial/[lesson]` | **R1** (one lesson) | `why-orientation-matters`; `generateStaticParams` lists only implemented lessons |
| `/space/cubesat/research/[experiment]` | R2 (flagship lab), R5 (others) | |
| `/space/cubesat/downloads` | R2 | when the first lab ZIP exists |
| `/space/cubesat/explorer` | not proposed | the keynote's slide 4 and the lesson inspector cover it; Satellite Explorer already exists for the 6U |
| `/space/cubesat/references` | not proposed | references live per lesson and in the tutorial index |

- `/space/*` is already "self-contained" in `src/components/ChromeGate.tsx`, so the keynote renders without the site Navbar and Footer automatically.
- Next.js 16.2.3 in this repo has breaking changes (`AGENTS.md`): the guides in `node_modules/next/dist/docs/` are read before writing any route code.
- 3D code loads as a lazy client chunk (the Satellite Explorer pattern); the server renders the slide text and a poster, so the keynote is indexable and the first paint does not wait for three.js.

## 3. Access control

Route matching in `src/config/premiumAuthRoutes.ts` is exact, so new routes default to `optional-login` (a soft prompt after five minutes). `/space/cubesat` is `required-login` with a public preview. For the keynote and tutorial: decision D2. The rule is changed only as decided; nothing else in the table changes. The login service (Interns2026) mirrors this table, so a change there may be needed too. That check is part of the R1 task. **R1 result (4 Dec 2026):** the login service holds no copy of this table (it only receives the return path and a trigger label), so no change there is needed; see 18-AUTONOMOUSEV-REGRESSION-REPORT §4.

## 4. How the code arrives

`CubeSatDigitalTwin/scripts/sync-to-autonomousev` copies `packages/{core,three,experience}/src` to `AutonomousEV/src/vendor/cubetwin/` and writes `MANIFEST.json` (source commit, versions, SHA-256 per file). A Vitest test in AutonomousEV fails if a vendored file differs from its manifest checksum, so the copy cannot be edited by accident. A `@cubetwin/*` path alias in `tsconfig.json` points at the vendored source. Peer dependencies (React 19, three 0.186, R3F 9, drei 10) are already in AutonomousEV at compatible versions; the packages declare the same ranges.

## 5. Preservation checklist (R1)

- `/space/cubesat` renders identically signed in and signed out (screenshot comparison).
- Existing CubeTwin tests (`src/lib/cubetwin/engine.test.ts`, `src/app/space/cubesat/seo.test.tsx`, `scripts/test-cubetwin.cjs`) pass unchanged.
- `/space` tests (`page.test.tsx`, `initiative.test.ts`, which counts "EV Society" mentions in `SpaceLanding.tsx`, `layout.test.ts`, `stellrspace-routing.test.ts`) pass.
- No change to auth, other hosts, other pages, `next.config.ts` rewrites, or the sitemap beyond adding the new routes (and only if they are public).
- Owner credits ("Founder · ISHAVASYAM.ORG") and host branding behave as on every other Space page.
