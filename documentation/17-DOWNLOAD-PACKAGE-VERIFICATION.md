# 17 · Download package verification (R1)

4 December 2026. Package: **Lab 01 · Why does spacecraft orientation determine energy autonomy?**

| | |
| --- | --- |
| Built by | `node scripts/build-labs.mjs` |
| Location | `dist/labs/cubetwin-lab-01-orientation-energy.zip`, copied with its `.sha256` to `assets/downloads/` (served by the standalone app at `/downloads/…`) |
| Size | 6,160,463 bytes, 155 files including `MANIFEST.json` (current build, 5 Dec 2026, from commit `61312bd`; it now also carries the images of the docs and SEO pages added in that commit) |
| SHA-256 | `9ff6c3c4d9ec7e727a22fbac49acd21b783cb5d0705247596bc93ad53b8cff54` (earlier builds: `1a7d37cb…` on 4 Dec, `e174d63c…` and `8f527c67…` on 5 Dec from uncommitted trees) |
| Status | **Local package, not released.** Built from the committed and pushed commit `61312bd`; `MANIFEST.json` still says `workingTree: dirty` because an untracked `.claude/launch.json` (local tool settings, not packaged) was present. There is no GitHub release and no public download link: the hosted site returns 404 for the ZIP by design, and the AutonomousEV website labels source download as planned with the public release. |

## Checks

| Check | Result | Evidence |
| --- | --- | --- |
| Determinism | Two consecutive builds produced byte-identical ZIPs (same SHA-256). Fixed timestamps, sorted entries, no extra attributes, Python run with `-I -B` so no bytecode caches enter the package. | `evidence/package-verification.json` |
| Contents (brief §13) | README, model specifications (`MODEL.md`, `spec/models`), parameters with JSON Schema, independent fixtures, Python implementation, static browser implementation (`web/`), Jupyter notebook, scenario file, SIMULATED sample data, verification tests, expected results, references, `uv.lock` and hashed `requirements.txt`, LICENSE, third-party notices, `CITATION.cff`, `VALIDATION.md` (verification status; validation: none), known limitations, `MANIFEST.json` with per-file SHA-256 | package listing |
| Clean environment | Unzipped into an empty folder; new venv with the system Python 3.10; `pip install --require-hashes -r python/requirements.txt`; **pytest: 89 passed** | `evidence/package-verification.json` |
| Notebook | `jupyter-execute lab01_orientation_energy.ipynb`: exit 0; wrote `results/orbit_average_vs_beta.png`, `soc_fifty_orbits.csv`, `soc_fifty_orbits.png` | same |
| Offline browser experiment | `python3 -m http.server --directory web`; Chromium with every non-localhost request blocked: `/`, `/platform/`, `/lesson/orientation-energy-autonomy/`, `/keynote/#8`, `/tutorial/`, `/experiment/eclipse-survival/` all rendered, 0 console errors, 0 blocked external requests | `evidence/package-offline-check.json` |
| Download link in the standalone app | HTTP 200, a ZIP signature, SHA-256 equal to the published `.sha256` (e2e) | `evidence/e2e/e2e-results.json` |
| No self-links or GitHub links in the packaged UI | The package build sets `VITE_CUBETWIN_PACKAGE=1`, which hides the package's own download link; repository metadata appears only in `CITATION.cff` and `MANIFEST.json` (non-UI files) | build script |

## Caveats

- As decision D18 specifies, inside the package `/` opens the lab view and the landing page is not included: no landing images are packaged, and the packaged web build contains neither the repository URL nor the researcher image reference (checked by searching the build). Confirmed in the offline check, where the package's `/` rendered the 3D lab view.
- `CITATION.cff` names the intended repository URL. That repository has no release yet.
- Windows: the package's Python part runs on Windows (`.venv\Scripts\python`), but building the package needs `zip` and `python3` and was tested on macOS only.

## Re-verification, 5 December 2026

The package was rebuilt after the landing page (decision D18) and the provenance update in `THIRD_PARTY_NOTICES.md`.

| Check | Result |
| --- | --- |
| Determinism | Two consecutive builds: identical SHA-256 `e174d63c…` (5,072,574 bytes); the copy in `assets/downloads/` and its `.sha256` match |
| Contents | `web/platform/index.html` route folder present; no `landing` files (portrait and project images stay out of the MIT package); updated notices included |
| Python tests from the extracted package | 89 passed (`python -I -B -m pytest python/tests`, run with the repository's project-local environment rather than a fresh one, because the Python sources did not change since the clean-environment run of 4 Dec) |
| Offline web (`python -m http.server` on the extracted `web/`, all non-local requests blocked) | `/`, `/platform/`, `/keynote/#8`, `/tutorial/`, the lesson and the experiment render; 0 blocked requests; 0 console errors; inside the package `/` opens the platform — `evidence/package-offline-check-2026-12-05.json` |

## Rebuild from commit `61312bd`, 5 December 2026

| Check | Result |
| --- | --- |
| Determinism | Two consecutive builds: identical SHA-256 `9ff6c3c4…` (6,160,463 bytes); the copy in `assets/downloads/` and its `.sha256` match |
| Landing page excluded | No landing files; the packaged web build contains no repository URL, researcher image or `/landing/` reference; `/` opens the platform (D18) |
| Clean environment | Fresh venv, `pip install --require-hashes -r python/requirements.txt`, **89 passed**; notebook executed (exit 0) with its three result files |
| Offline web | `/`, `/platform/`, the lesson, `/keynote/#8`, `/tutorial/`, the experiment: rendered with every non-local request blocked; 0 blocked requests; 0 console errors |

Evidence: `evidence/package-verification-61312bd.json`, `evidence/package-offline-check-61312bd.json`.
