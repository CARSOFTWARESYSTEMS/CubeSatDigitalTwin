# CubeSatDigitalTwin landing page

4 December 2026 · Implemented locally, not committed or deployed.

## Routes (standalone app, `npm run dev` → http://localhost:5173)

| URL | Page | Change |
| --- | --- | --- |
| http://localhost:5173/ | Landing page | New |
| http://localhost:5173/platform | Interactive engineering platform (the former `/`) | Moved; unchanged otherwise |
| http://localhost:5173/keynote | 10-slide Keynote | Unchanged |
| http://localhost:5173/tutorial, /lesson/orientation-energy-autonomy, /experiment/eclipse-survival | Tutorial, lesson, experiment | Unchanged (the experiment's "Spacecraft platform" link now points to `/platform`) |

Inside a downloaded lab package, `/` opens the platform (`/platform` also works) and the landing images are not included (decision D18).

## Content and sources

| Section | Content | Source |
| --- | --- | --- |
| 01 Project | Eyebrow, title, subtitle, three-paragraph description (the name shown as **CubeSat Digital Twin** in bold), foundation row Physics · Mathematics · Data · Quantum AI · Cybersecurity ("Quantum AI" replaced "AI" and "Research" was removed on request, 14 Dec 2026, when the Quantum Lab research page was added; "Cybersecurity" replaced "Engineering" on request, 7 Dec 2026), Explore Platform and Keynote | Product owner's brief; owner's requests of 5 Dec 2026 |
| Hero visual | The platform's own CT-REF-3U model and Earth, posed by the engine's reference trajectory (Sun-pointing, 850–1350 s after epoch, replayed at 5×), slow camera drift; poster image for loading and non-WebGL browsers | `@cubetwin/three` `SpacecraftStage`, `@cubetwin/core` engine |
| 02 Research | Seven projects with their existing labels, titles, one-line descriptions and URLs; CubeTwin itself and APEX Rocket Systems (listed under the ecosystem) are left out. The five projects that animate on the Space page play that animation as a seamless loop (WebM/MP4, recorded frame by frame from aerospace.ev.engineer/space); Model Rocketry and Satellite Energy Academy are still on the Space page and stay still here. Each frame has a thin travelling-light border (static under reduced motion) | autonomous.ev.engineer/space, read 4 Dec 2026; loops 5 Dec 2026 |
| 03 Ecosystem | iTelematics® as the operator of EV.ENGINEER™ (added at the owner's request on 5 Dec 2026), then the nine organisations; every entry links to the organisation's site from the owner's list of 5 Dec 2026 (EV.ENGINEER™ as https://ev.engineer/), with the relationship labels and descriptions shown on the partners page, the "External" marker, and a note that a listing is not a partnership with CubeSatDigitalTwin; no logos (no logo permission on record) | www.ev.engineer/partners, read 4 Dec 2026 |
| 04 Researcher (last, before the footer) | Name; **EV.ENGINEER™** in bold, slightly larger, linked to https://EV.ENGINEER; designation; profile link; a smaller portrait (300 px) from the researcher's own profile page | Brief; owner's requests of 5 Dec 2026; AutonomousEV `public/SudarshanaKarkala.jpg` |
| Footer | Name, tagline, EV.ENGINEER™, disclosure, maturity statement (M2, no physical spacecraft connected). No repository link (decision D17; a GitHub link from the brief was removed at the owner's request on 5 Dec 2026) | Brief; D17 |

## Implementation

- `apps/web/src/landing/` — `LandingPage.tsx`, `HeroStage.tsx` (lazy), `content.ts` (all text and sources), `landing.css`.
- The hero is a picture, not a control (`SpacecraftStage interactive={false}`): no camera controls and no pointer or touch handling, so wheel and swipe gestures scroll the page. (Before this fix the hero's camera controls captured the wheel and the page could not be scrolled by gesture.) `scripts/capture-landing.mjs` checks a real wheel gesture over the hero.
- Header: the link of the section in view is marked (`aria-current`); a thin animated line at the bottom of the hero leads to the introduction (hidden on phones and tablets).
- `scripts/capture-project-loops.mjs` and `scripts/encode-project-loops.py` reproduce the project loops.
- `apps/web/src/main.tsx` — routes; per-route titles; route-level code splitting (the landing entry is 211 kB / 67 kB gzip; three.js loads only with the hero or another 3D page).
- `packages/three/src/SpacecraftStage.tsx` — two optional props: `frameloop` (the hero stops rendering when scrolled out of view) and `heroDistance` (camera distance of the default framing). Defaults unchanged.
- `scripts/build-labs.mjs` — adds the `platform` route folder and excludes `assets/landing/` from lab packages.
- `scripts/capture-landing.mjs` — review captures at three sizes with overflow and console checks.
- Tablet and phone layout: on two-column partner grids an odd last organisation spans the row, so its hairline runs the full width; on phones (≤ 640 px) the six foundation words form a 3 × 2 grid instead of a ragged wrap.
- Hosting: `vercel.json` serves `apps/web/dist` with rewrites for the app's routes and builds with `VITE_CUBETWIN_HOSTED=1`, which removes the unreleased lab ZIP link (README, "Deploy (Vercel)").

No engine, model, scenario, parameter, test, Keynote, tutorial or AutonomousEV file was changed for the landing page.

## Verification (4 Dec 2026, Chromium/ANGLE Metal on an Apple M1, dev server)

| Check | Result |
| --- | --- |
| Desktop 1440 × 900, tablet 768 × 1024, phone 390 × 844 | Captures in `evidence/landing/`; no horizontal overflow; no console errors; every reveal ran |
| Mobile menu | Opens, closes (button, Escape, link) — `phone-390-menu.png` |
| No WebGL (`--disable-webgl`) | Poster shown, no canvas, no errors — `desktop-1440-no-webgl.png` |
| Reduced motion | No replay, no drift, no scroll animations; 60.0 fps |
| Frame rate | 60.0 fps at 1440 × 900 DPR 2 (canvas 2160 × 1350), DPR 1 and the emulated phone; p95 frame 16.8 ms (`evidence/landing/performance.json`) — after moving trajectory updates to 15 Hz; before: 54–58 fps |
| Routes | `/platform`, `/keynote`, `/tutorial`, the lesson and the experiment render; Explore Platform → `/platform` → brand → `/`; Keynote CTA → `/keynote` |
| Tests | TypeScript 157 passed, 1 skipped; Python 89 passed; production build passes |
| Re-check 5 Dec 2026 (after loops, partner links, layout fixes) | Wheel gesture over the hero scrolls 600 px at all three sizes; no overflow, no console errors, no GitHub link; in view the featured loop plays and loops below the fold stay paused; all pause when scrolled away and under reduced motion |
| Hosted build (5 Dec 2026) | Clean copy without `.git` or ignored files, Node 22, `npm ci` + `VITE_CUBETWIN_HOSTED=1 npm run build` → `apps/web/dist`; served with the `vercel.json` rules: all six routes 200 with no errors, Keynote slide 10 shows "Download planned with the public release", the ZIP path and unknown paths 404. Not yet deployed on Vercel |

## Known limitations

- Performance and visuals were checked in Chromium only; native Safari and real phones were not tested. Phone figures come from viewport emulation on the M1.
- External links (profile, projects, ecosystem) need the internet; the page itself and the platform run offline.
- Five project visuals are seamless loops and two (Satellite Energy Academy, Model Rocketry) are still frames, all captured from the live projects' scenes, so they will drift from those pages if the projects change; re-capture with `scripts/capture-project-loops.mjs` and `scripts/encode-project-loops.py`.
- Fonts are system fonts (no font files are shipped), so letterforms differ slightly between macOS, Windows and Linux.
