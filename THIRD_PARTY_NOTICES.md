# Third-party notices and provenance register

Last checked: 5 December 2026. CubeSatDigitalTwin is MIT-licensed (see `LICENSE`). This file lists everything in the repository, or in its builds and lab packages, that did not originate in this repository, with its licence and provenance. Decision D1 applies: no code, documentation, data or assets from the private Gamyaa Satellite Digital Twin are included, and no AutonomousEV CubeTwin code is included (the R1 engine was written independently from the specifications in `spec/models`).

## Assets in this repository

| Path | What | Source and provenance | Licence / rights | Status |
| --- | --- | --- | --- | --- |
| `assets/earth/earth-day-2k.jpg`, `earth-day-4k.jpg` | Earth surface (day), equirectangular 2048 × 1024 and 4096 × 2048 | Copied from the AutonomousEV repository (`public/space/satellite-explorer/`), whose documentation states NASA Visible Earth "Blue Marble" imagery. No source metadata is embedded in the files. NASA's Blue Marble collection (science.nasa.gov/earth/earth-observatory/collections/blue-marble, read 4 Dec 2026) publishes equirectangular land/ocean/ice products, including 2048-pixel files in the 2002 release (`land_ocean_ice_2048.jpg`) and larger Blue Marble: Next Generation files. The exact source file is not recorded. | NASA: material "generally [is] not subject to copyright in the United States"; "NASA should be acknowledged as the source" (nasa.gov/nasa-brand-center/images-and-media, read 4 Dec 2026). Credit used: "Earth imagery: NASA" (shown on the landing page). | **Matched 5 Dec 2026** to Blue Marble: Next Generation, topography and bathymetry, January 2004 (`world.topo.bathy.200401.3x5400x2700.jpg`, assets.science.nasa.gov): luma correlation 0.991, mean error 3.5–3.9 of 255 after resizing; the August file scores 16 of 255. The residual fits resampling from a different-resolution master; byte identity is not claimed. Credit: "Blue Marble: Next Generation was produced by Reto Stöckli, NASA Earth Observatory (NASA Goddard Space Flight Center)". Evidence: `documentation/evidence/earth-texture-match.json` |
| `assets/earth/earth-night-2k.jpg` | Earth city lights at night, 2048 × 1024 | As above; documented in AutonomousEV as NASA imagery. NASA's Blue Marble (2002) 1 km page links its city-lights composite to Visible Earth "Earth's City Lights" (id 55167; DMSP data); that page now redirects and could not be read | As above | **Matched 5 Dec 2026** to NASA image record 55167 "Earth's City Lights" (`earth_lights_lrg.jpg`, 2400 × 1200, assets.science.nasa.gov) resized to 2048 × 1024: luma correlation 0.995, mean error 1.4 of 255. Same evidence file |
| `assets/earth/earth-clouds-2k.jpg` | Cloud layer, 2048 × 1024 | As above. File metadata: Adobe Photoshop 7.0, 2002-09-04 — consistent with the Blue Marble (2002) cloud layer `cloud_combined_2048.jpg` listed on NASA's page "The Blue Marble (2002): True-color global imagery at 1km resolution" (credits: NASA Goddard Space Flight Center; image by Reto Stöckli; enhancements by Robert Simmon; MODIS teams) | As above; that page states the images "are freely available to educators, scientists, museums, and the public" | **Matched 5 Dec 2026** to `cloud_combined_2048.jpg` (Blue Marble 2002, assets.science.nasa.gov): same size, luma correlation 0.9996, mean error 1.3 of 255 (JPEG re-encoding). Credit: "NASA Goddard Space Flight Center Image by Reto Stöckli (land surface, shallow water, clouds)". Same evidence file |
| `assets/earth/presentation/earth-day-viirs-*.webp`, `earth-region-viirs-*.webp`, `ground-*.webp` | Earth with its real clouds for the `/presentation` scenes: the globe, 50–95° E / 5° S–40° N, and eight close-ups at about 0.45 km per pixel | NASA EOSDIS Global Imagery Browse Services (GIBS), layer `VIIRS_NOAA20_CorrectedReflectance_TrueColor`, 14 January 2023 and, for the northern latitudes and the Siberia, steppe and Mongolia close-ups, 21 March 2023. Land and sea mask and the polar gaps: Blue Marble Next Generation, November 2004 (NASA Visible Earth). Built by `scripts/build-presentation-earth.py`, which also removes the instrument's Sun-glint streaks over open ocean | NASA imagery; free to use with credit, no NASA endorsement. Credit: "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS)." | Downloaded and built 13–14 December 2026. Hosted site only; not in lab packages |
| `assets/earth/presentation/earth-night-2k.webp`, `earth-region-night.webp` | City lights at night for the same scenes | NASA Earth Observatory, Black Marble 2016 (3 km), by the same script | NASA imagery; credit NASA Earth Observatory | As above |

All other visuals (the spacecraft geometry, star field, Sun glow, and the board, cell, cable, heater and machined-aluminium textures) are generated procedurally by code in `packages/three`. Since H1 the board textures are drawn from the registry's own layout (copper, mask, silkscreen); the earlier random-trace PCB and speckle cell textures are removed. Package outlines use generic typical dimensions. No KiCad library footprint or 3D model is in the repository: the H1 route spike used them locally (`.tools/spike`, git-ignored; CC BY-SA 4.0 with the KiCad design exception).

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

Reference solvers for the L2 fixtures (workstream H2), run locally by the maintainer and never redistributed or needed by the app, the tests or the lab packages: NumPy and SciPy (BSD-3-Clause) and PyBaMM 26.11 (BSD-3-Clause, with its CasADi dependency, LGPL-3.0-or-later) in `python/.venv-solvers`; ngspice 47 (Modified BSD licence, with the exceptions listed in its COPYING file) on the maintainer's PATH. Only their numerical outputs are stored, with the solver versions.

## Data and references

The independent fixtures in `spec/fixtures` are generated by scripts in this repository (`generate_fixtures.py`, `generate_eps_fixtures.py`, `generate_ngspice_fixtures.py`, `generate_battery_fixtures.py`); the ngspice netlists in `spec/ngspice/` are written by `generate_ngspice_fixtures.py` from this repository's own parameters (ours, MIT). External values used as parameters (solar irradiance, Earth infrared, albedo, CubeSat Design Specification limits, solar-cell data-sheet values) are cited, not copied, and their verification status is in `documentation/11-REFERENCES.md` and `documentation/H0-HARDWARE-FIDELITY-AUDIT.md`.

| Path | What | Source and provenance | Licence / rights |
| --- | --- | --- | --- |
| `spec/parameters/ocv-lgm50-chen2020.json` | Full-cell open-circuit voltage at 201 states of charge (decision HD11), labelled as a representative Li-ion shape, not data of the reference design's cell | Computed by `scripts/generate_battery_fixtures.py` from PyBaMM's `Chen2020` parameter set: the electrode open-circuit potential functions `nmc_LGM50_ocp_Chen2020` and `graphite_LGM50_ocp_Chen2020`, combined over the stoichiometry window PyBaMM's electrode-SOH solver finds for 2.5–4.2 V. Provenance (PyBaMM version, window, method) is stored in the file | Derived numerical output of PyBaMM (BSD-3-Clause). The underlying fits are from Chen et al., J. Electrochem. Soc. 167 080534 (2020), cited [CHEN2020]; the article (CC BY-NC-ND 4.0) is cited only, none of its text or figures is reproduced |

## Fonts

The standalone app uses system fonts (no font files are shipped). Inside AutonomousEV, the host's existing fonts apply.
