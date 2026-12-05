# 18 · AutonomousEV regression report (R1)

4 December 2026. Repository: `~/Developer/AutonomousEV`, branch `main` at `67a1a01`, with the CubeTwin R1 changes uncommitted. Nothing was committed, pushed or deployed.

## 1. What R1 changes in AutonomousEV

| File | Change |
| --- | --- |
| `src/vendor/cubetwin/**` (69 files) | Vendored snapshot of `packages/{core,three,experience}/src` (tests excluded), `spec/parameters` (including the new schema), `spec/models` and three fixtures, with `MANIFEST.json` (source commit, dirty status, tree digest, per-file SHA-256) |
| `src/vendor/cubetwin-manifest.test.ts` | Fails if any vendored file differs from its manifest checksum |
| `public/cubetwin/earth/*` (3 files) | Earth textures for the 3D stages |
| `src/app/space/cubesat/keynote/page.tsx`, `tutorial/page.tsx`, `tutorial/orientation-energy-autonomy/page.tsx`, `_cubetwin/experience.tsx` | The three public routes and their client wrapper |
| `src/app/space/cubesat/cubetwin-routes.test.tsx` | Route, metadata and access tests |
| `src/config/premiumAuthRoutes.ts` | Three exact public entries for the new routes (D2); `/space/cubesat` unchanged |
| `src/app/space/components/showcase/TutorialShowcase.tsx`, `showcase.module.css` | CubeTwin row: **Explore CubeTwin** and **Keynote** (D17: no repository link) |
| `src/app/space/page.test.tsx` | Expectations for the second CTA on the CubeTwin row |
| `package.json`, `package-lock.json` | `katex` |
| `tsconfig.json`, `vitest.config.mts` | `@cubetwin/*` path aliases |
| `.claude/launch.json` | `cubetwin-web` dev-server entry (local tooling only) |

The vendored snapshot was resynced after the R1 completion pass (`node scripts/sync-to-autonomousev.mjs`). It was resynced again after the landing-page pass (which added two optional props to `SpacecraftStage`). Current vendored tree digest: `d4fe6f26eb42ed4f9f52e396d69b13dab49447fcd3883df654ed291523fe192f`; build, lint, CubeTwin tests, host routes and the e2e suite were re-run on it with the results below.

## 2. Results

| Check | Result | Evidence |
| --- | --- | --- |
| Type check (`npx tsc --noEmit`) | 0 errors | run log |
| Scoped lint (`npx eslint src/vendor/cubetwin src/app/space/cubesat src/app/space/components/showcase`, React Compiler rules) | 79 files, **0 errors, 0 warnings**. The first run found 17 `react-hooks/refs` errors in `SpacecraftStage.tsx` (refs passed inside the props object), and a later run 1 `react-hooks/exhaustive-deps` warning (hero-camera distance); both fixed at source in CubeSatDigitalTwin and resynced | `evidence/autonomousev-r1/lint-scoped.json` |
| CubeTwin-related tests (manifest integrity, routes, `/space` page, legacy `src/lib/cubetwin`) | 5 files, 110 passed | run log |
| Production build (`next build`, Turbopack) | Success; `/space/cubesat`, `/space/cubesat/keynote`, `/space/cubesat/tutorial`, `/space/cubesat/tutorial/orientation-energy-autonomy` prerendered as static. A pre-existing warning about the inferred workspace root (several lockfiles) is unrelated. `next-env.d.ts` restored afterwards | `evidence/autonomousev-r1/next-build.log` |
| Full test suite, baseline (before any R1 change) | 2,515 tests: 2,513 passed, **1 failed** (`satellite-explorer/ui/ui.test.tsx`, "offers EXPLODE…"), 1 skipped | `evidence/autonomousev-baseline/vitest-baseline.json` |
| Full test suite, after R1 (final vendored code) | 2,521 tests (+6 CubeTwin tests): 2,519 passed, **1 failed** (the same EXPLODE assertion as the baseline), 1 skipped. Earlier runs on a loaded machine also showed two `ev-battery-health-diagnostics-toolkit` tests exceeding the 5 s default timeout (5.0–5.3 s); both files pass alone (43/43) and passed in the final run. No failure involves CubeTwin files | `evidence/autonomousev-r1/full-suite-final.json`, `full-suite-under-load.json` |

## 3. Hosts, routes and access (production build, `next start`, real hostnames mapped to 127.0.0.1)

Signed-out visitor (session API stubbed), Google Analytics stubbed, clock advanced past the five-minute optional-login prompt. Script: `scripts/check-autonomousev-routes.mjs`; evidence: `evidence/autonomousev-r1/routes-report.json` and screenshots.

| Host | Routes | Result |
| --- | --- | --- |
| autonomous.ev.engineer | keynote `#1`, `#2.5`, `#8.4`, `#9.4`, `#10.4`; tutorial; lesson | HTTP 200 for all; no login gate and no login prompt after 5 min (public, D2); simulation worker started on every keynote and lesson page; slide 9 live checks 6 pass / 0 fail; lesson checks 4 pass / 0 fail; the lesson's flagship computed (mean bus power 2.2618 W, equal on both hosts); 0 GitHub links; 0 console errors |
| aerospace.stellrspace.com | same | Identical results |
| autonomous.ev.engineer, aerospace.ev.engineer, aerospace.stellrspace.com, aerospace.ishavasyam.org | `/space` CubeTwin row | HTTP 200; **Explore CubeTwin** → `/space/cubesat` and **Keynote** → `/space/cubesat/keynote`; no repository link |
| autonomous.ev.engineer | `/space/cubesat`, signed out | Still shows "Login to view premium content" (existing access rule unchanged) |

The browser e2e suite (14-VERIFICATION-REPORT §4) also passed 18/18 on autonomous.ev.engineer and on aerospace.stellrspace.com, and every flagship value it read there was bit-identical to the engine in Node.

## 4. Preserved behaviour

- `/space/cubesat` (existing CubeTwin page): unchanged code; existing tests pass; still gated for signed-out visitors.
- Other `/space` rows, other hosts' branding, auth configuration other than the three new public entries, `next.config.ts` rewrites: unchanged.
- Login service (Interns2026, `~/Developer/Interns2026` at `2799f9d`), inspected read-only on 4 Dec 2026: it holds **no copy** of AutonomousEV's route table. Gating is decided only by AutonomousEV's `src/config/premiumAuthRoutes.ts` (its `docs/auth/multi-domain-sso.md` describes such pages as a login gate, not access control); the service only receives the return path and a trigger label as display metadata (`src/auth/loginContext.ts`). So the new public routes need no change there, and none was made. (09-AUTONOMOUSEV-INTEGRATION §3 assumed a mirror; this check corrects that.)

## Final run, 5 December 2026

After the last resync (vendored packages identical to the CubeSatDigitalTwin sources) and with the development servers stopped:

| Run | Tests | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| Full suite | 2521 | 2511 | 9 | 1 |
| The 7 failing files rerun alone | 217 | 216 | 1 | — |

Seven full-run failures stalled for about 51 s each, and one more failed in a file where an earlier test had stalled. All of them pass when their files run alone. The only failure that remains in isolation is the satellite-explorer EXPLODE analytics assertion, which also fails on `main` without any CubeTwin change (baseline). No failure involves a CubeTwin file. TypeScript check: clean. Evidence: `evidence/autonomousev-r1/full-suite-2026-12-05.json`.

## Resync to commit `61312bd`, 5 December 2026

The vendored copy committed in AutonomousEV (`653319c`, still based on `2d124ca` plus uncommitted changes) lacked the later UI fixes in `packages/experience` and the new `SpacecraftStage` props. It was regenerated from the clean CubeSatDigitalTwin checkout at `61312bd` (`MANIFEST.json`: base `61312bd`, `workingTree: clean`, tree digest `11ba8543…`). These AutonomousEV changes are **uncommitted**:

- 7 vendored files and `MANIFEST.json` (`experience.css`, `Flagship.tsx`, `Keynote.tsx`, `OrientationLesson.tsx`, `SpacecraftStage.tsx`, `THIRD_PARTY_NOTICES.md`);
- `src/app/space/cubesat/_cubetwin/experience.tsx`: the lesson receives the new `keynoteHref` prop.

| Check | Result |
| --- | --- |
| Vendored files vs source | All 65 files under `packages/` and `spec/` byte-identical to `61312bd`; same file list (tests excluded); `THIRD_PARTY_NOTICES.md` identical. `SpacecraftStage.tsx` includes the optional `heroDistance`, `frameloop` and `interactive` props |
| Type check | 0 errors |
| Scoped lint | 79 files, 0 errors, 0 warnings |
| CubeTwin tests (manifest integrity, routes, `/space` page, legacy `src/lib/cubetwin`) | 5 files, 110 passed |
| Production build | Success (one retry: the first attempt could not fetch Google Fonts, the known `next/font` network issue) |
| Hosts (autonomous.ev.engineer, aerospace.stellrspace.com; keynote `#1`, `#2.5`, `#8.4`, `#9.4`, `#10.4`, tutorial, lesson) | All HTTP 200; no login gate or prompt after 5 min; simulation worker running; slide 9 checks 6/0, lesson checks 4/0; lesson flagship 2.2618 W on both hosts; 0 GitHub links; 0 console errors |
| `/space` CubeTwin row on four hosts | Explore CubeTwin, Keynote and Explore CubeTwin Platform (new tab); no repository link |
| `/space/cubesat` signed out | Still gated |

Evidence: `evidence/autonomousev-r1/resync-61312bd/routes-report.json`. Committing and deploying this resync changes the Keynote and lesson UI on the live `/space/cubesat` routes, so it waits for the owner's decision.
