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
| 01 Project | Eyebrow, title, subtitle, three-paragraph description, foundation row, Explore Platform and Keynote | Product owner's brief, verbatim |
| Hero visual | The platform's own CT-REF-3U model and Earth, posed by the engine's reference trajectory (Sun-pointing, 850–1350 s after epoch, replayed at 5×), slow camera drift; poster image for loading and non-WebGL browsers | `@cubetwin/three` `SpacecraftStage`, `@cubetwin/core` engine |
| 02 Researcher | Name, designation and profile link as given; portrait from the researcher's own profile page | Brief; AutonomousEV `public/SudarshanaKarkala.jpg` |
| 03 Research | Seven projects with their existing labels, titles, one-line descriptions, URLs and visuals; CubeTwin itself and APEX Rocket Systems (listed under the ecosystem) are left out | autonomous.ev.engineer/space, read 4 Dec 2026 |
| 04 Ecosystem | Nine organisations with the relationship labels and descriptions shown on the partners page, the "External" marker, and a note that a listing is not a partnership with CubeSatDigitalTwin; no logos (no logo permission on record) | www.ev.engineer/partners, read 4 Dec 2026 |
| Footer | Name, tagline, EV.ENGINEER™, GitHub link, disclosure, maturity statement (M2, no physical spacecraft connected) | Brief; decision D17 amended |

## Implementation

- `apps/web/src/landing/` — `LandingPage.tsx`, `HeroStage.tsx` (lazy), `content.ts` (all text and sources), `landing.css`.
- `apps/web/src/main.tsx` — routes; per-route titles; route-level code splitting (the landing entry is 211 kB / 67 kB gzip; three.js loads only with the hero or another 3D page).
- `packages/three/src/SpacecraftStage.tsx` — two optional props: `frameloop` (the hero stops rendering when scrolled out of view) and `heroDistance` (camera distance of the default framing). Defaults unchanged.
- `scripts/build-labs.mjs` — adds the `platform` route folder and excludes `assets/landing/` from lab packages.
- `scripts/capture-landing.mjs` — review captures at three sizes with overflow and console checks.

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

## Known limitations

- Performance and visuals were checked in Chromium only; native Safari and real phones were not tested. Phone figures come from viewport emulation on the M1.
- External links (profile, projects, ecosystem, GitHub) need the internet; the page itself and the platform run offline.
- The project visuals are still frames of the live projects' scenes, so they will drift from those pages if the projects change; re-capture with the method in this document.
- Fonts are system fonts (no font files are shipped), so letterforms differ slightly between macOS, Windows and Linux.
