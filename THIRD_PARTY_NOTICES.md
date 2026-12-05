# Third-party notices and provenance register

Last checked: 4 December 2026. CubeSatDigitalTwin is MIT-licensed (see `LICENSE`). This file lists everything in the repository, or in its builds and lab packages, that did not originate in this repository, with its licence and provenance. Decision D1 applies: no code, documentation, data or assets from the private Gamyaa Satellite Digital Twin are included, and no AutonomousEV CubeTwin code is included (the R1 engine was written independently from the specifications in `spec/models`).

## Assets in this repository

| Path | What | Source and provenance | Licence / rights | Status |
| --- | --- | --- | --- | --- |
| `assets/earth/earth-day-2k.jpg`, `earth-day-4k.jpg` | Earth surface (day), equirectangular 2048 × 1024 and 4096 × 2048 | Copied from the AutonomousEV repository (`public/space/satellite-explorer/`), whose documentation states NASA Visible Earth "Blue Marble" imagery. No source metadata is embedded in the files. NASA's Blue Marble collection (science.nasa.gov/earth/earth-observatory/collections/blue-marble, read 4 Dec 2026) publishes equirectangular land/ocean/ice products, including 2048-pixel files in the 2002 release (`land_ocean_ice_2048.jpg`) and larger Blue Marble: Next Generation files. The exact source file is not recorded. | NASA: material "generally [is] not subject to copyright in the United States"; "NASA should be acknowledged as the source" (nasa.gov/nasa-brand-center/images-and-media, read 4 Dec 2026). Credit used: "Earth imagery: NASA" (shown on the landing page). | Source family identified (NASA Blue Marble); exact file **not pixel-matched** (that needs a download of NASA's originals for comparison) |
| `assets/earth/earth-night-2k.jpg` | Earth city lights at night, 2048 × 1024 | As above; documented in AutonomousEV as NASA imagery. NASA's Blue Marble (2002) 1 km page links its city-lights composite to Visible Earth "Earth's City Lights" (id 55167; DMSP data); that page now redirects and could not be read | As above | Source family identified; exact file **not pixel-matched** |
| `assets/earth/earth-clouds-2k.jpg` | Cloud layer, 2048 × 1024 | As above. File metadata: Adobe Photoshop 7.0, 2002-09-04 — consistent with the Blue Marble (2002) cloud layer `cloud_combined_2048.jpg` listed on NASA's page "The Blue Marble (2002): True-color global imagery at 1km resolution" (credits: NASA Goddard Space Flight Center; image by Reto Stöckli; enhancements by Robert Simmon; MODIS teams) | As above; that page states the images "are freely available to educators, scientists, museums, and the public" | Matches the published file name, size and date pattern; **not pixel-matched** |

All other visuals (solar-cell, PCB and machined-aluminium textures, the spacecraft geometry, star field, Sun glow) are generated procedurally by code in `packages/three`.

## Landing page images (standalone app only; not in the lab packages, not MIT)

These files are used on the standalone app's landing page (`/`) with the product owner's permission. They are **not** covered by this repository's MIT licence, and `scripts/build-labs.mjs` excludes `assets/landing/` from every lab package.

| File | Source | Rights |
| --- | --- | --- |
| `assets/landing/researcher/sudarshana-karkala.webp` | Portrait from the researcher's own profile (AutonomousEV `public/SudarshanaKarkala.jpg`, shown at aerospace.ishavasyam.org/about/sudarshana-karkala); cropped to 4:5, resized, metadata removed | © Sudarshana Karkala; used with the owner's permission. Not for reuse. |
| `assets/landing/projects/*.webp` (7 files) | Frames of each project's own visual on autonomous.ev.engineer/space ("Learn by building mission-ready thinking"), captured 4 Dec 2026; for the five animated projects, the poster is the first frame of its loop (5 Dec 2026) | © EV.ENGINEER™ (the projects' own renderings); used with the owner's permission. Not for reuse. |
| `assets/landing/projects/*.webm`, `*.mp4` (5 + 5 files) | Recordings of the Space page's own animations (aerospace.ev.engineer/space), captured frame by frame with a stepped page clock on 5 Dec 2026 (`scripts/capture-project-loops.mjs`) and encoded as seamless loops (`scripts/encode-project-loops.py`). No AutonomousEV code is copied. | © EV.ENGINEER™; used with the owner's permission. Not for reuse. |
| `assets/landing/hero-poster.webp` | Rendered from this repository's own CT-REF-3U stage with the NASA Earth imagery above | Our rendering (MIT); the Earth imagery is NASA's (credit NASA, as above) |
| `assets/og/cubetwin-og.jpg` | Social share image (1200 × 630) composed by `scripts/build-seo-images.mjs` from `hero-poster.webp` with the site title; credits "Earth imagery: NASA" in the image | Our composition (MIT); the Earth imagery is NASA's. Hosted site only; not in lab packages |
| `assets/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-512.png` | 3U CubeSat glyph drawn for this repository (`scripts/build-seo-images.mjs`) | Ours (MIT); unlike the rest of this section, also included in lab packages |
| `assets/images/seo/*` (6 files: cover, satellite subsystems, exploded view, engineering platform, logo, Open Graph image) | Captured from the running CubeTwin app and laid out by `scripts/capture-seo-images.mjs`: CT-REF-3U renders (normal, exploded, x-ray), a platform screenshot, and compositions in the site's own type and colours. No stock or AI-generated imagery | Ours (MIT); the Earth imagery in the renders is NASA's (credit NASA, as above). Also included in lab packages |
| `assets/images/docs/*` (4 files) | Screenshots of the platform's face-normals, thermal and orbit views and of the eclipse-survival experiment, by the same script | Ours (MIT); the Earth imagery is NASA's (credit NASA, as above). Also included in lab packages |

Project names, one-line descriptions and URLs on the landing page are quoted from autonomous.ev.engineer/space; organisation names, relationship labels and descriptions are quoted from www.ev.engineer/partners (both read 4 Dec 2026). No third-party logos are used.

## JavaScript runtime dependencies bundled into the standalone app and lab packages

| Package | Version | Licence |
| --- | --- | --- |
| react, react-dom, scheduler | 19.2.4, 19.2.4, 0.28.0 | MIT |
| three (incl. `examples/jsm/environments/RoomEnvironment`) | 0.186.1 | MIT |
| @react-three/fiber | 9.8.2 | MIT |
| @react-three/drei (OrbitControls, PerformanceMonitor and Line; Line uses three's `Line2` from `examples/jsm/lines`) | 10.7.9 | MIT |
| its-fine, suspend-react, react-use-measure, zustand (transitive) | 2.1.1, 0.1.3, 2.1.7, 5.1.0 | MIT |
| katex (renderer, CSS and fonts) | 0.16.47 | MIT. The package's `LICENSE` (MIT, Khan Academy and contributors) covers the distributed files, including `dist/fonts/KaTeX_*`; the fonts are generated by KaTeX's own `katex-fonts` scripts, also MIT (github.com/KaTeX/katex-fonts, read 4 Dec 2026). KaTeX states no separate font licence and no font-family origin. |

Development-only tools (not redistributed): TypeScript, Vite, @vitejs/plugin-react, Vitest, jsdom, Testing Library, fast-check, Playwright, Ajv 8 (JSON Schema validation in tests, MIT).

## Python dependencies

The engine (`python/cubesat_twin`) uses the Python standard library only. Test and notebook groups (installed by the user, not redistributed): pytest, Hypothesis, nbclient, nbformat, jupyter-client, ipykernel, matplotlib and their dependencies, as resolved in `python/uv.lock`.

## Data and references

No third-party datasets are included. The independent fixtures in `spec/fixtures` are generated by `scripts/generate_fixtures.py` in this repository. External values used as parameters (solar irradiance, Earth infrared, albedo, CubeSat Design Specification limits) are cited, not copied, and their verification status is in `documentation/11-REFERENCES.md`.

## Fonts

The standalone app uses system fonts (no font files are shipped). Inside AutonomousEV, the host's existing fonts apply.
