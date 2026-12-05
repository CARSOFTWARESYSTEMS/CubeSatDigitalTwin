# CubeSatDigitalTwin

**CubeTwin — Interactive Spacecraft Engineering & Digital Twin Research Laboratory.**
*From First Principles to Digital Twins.*

An open, reproducible environment for understanding a CubeSat from first principles: derive the physics, implement the models in TypeScript and Python, verify them against independent benchmarks, and, later, connect them to measured data.

## Status

**Release R1 (December 2026), local and unreleased.** The R1 work lives in this working tree on top of the initial commit; it has not been committed, pushed, tagged or released. R1 contains:

- `packages/core`: the L1 scientific engine in TypeScript (orbit, Sun and β modes, cylindrical eclipse, attitude, body-mounted solar array, battery energy reservoir, EPS modes, one-node thermal ledger, event handling).
- `python/cubesat_twin`: an independent Python reference implementation of the same specifications (standard library only).
- `packages/three` and `packages/experience`: the CT-REF-3U 3D model, orbit view, Keynote (10 chapters of short sub-slides), the flagship lesson and the flagship experiment *"Will the spacecraft survive its next eclipse — and the next fifty?"*.
- `apps/web`: the standalone Vite app, offline after installation.
- `labs/` and `scripts/build-labs.mjs`: Lab 01 as a deterministic, independently runnable ZIP.
- `spec/`: model specifications, the versioned parameter file and its JSON Schema, and independent verification fixtures.

CubeTwin is a Digital Twin Research Platform at internal maturity **M2 (integrated simulation)**. The models are numerically verified; none is physically validated, because no measured data from an identified spacecraft exists yet. The reference spacecraft CT-REF-3U is fictional, all data are simulated, and this is not flight software. Nothing here implies affiliation with or endorsement by any space agency or company. Start with [documentation/12-R1-IMPLEMENTATION-REPORT.md](documentation/12-R1-IMPLEMENTATION-REPORT.md).

## Requirements

| Tool | Version | Used for |
| --- | --- | --- |
| Node.js | 22 (see `.nvmrc`) with npm 10 | engine tests, the web app, build scripts |
| Python | 3.10 or newer | the Python reference implementation and its tests |
| uv (optional) | 0.13 or newer (0.13.12 wrote `uv.lock`) | reproducible Python environment from `python/uv.lock` |
| A browser with WebGL | current Chrome, Edge, Firefox or Safari | the 3D views (every page also works without WebGL, with schematics) |
| `zip` (lab package only) | any | `scripts/build-labs.mjs` on macOS or Linux |

No paid services, API keys or cloud accounts are needed.

## Install and run

### macOS and Linux

```bash
# JavaScript dependencies, exactly as locked in package-lock.json
npm ci

# Standalone app (development server on http://localhost:5173)
npm run dev

# Production build and local preview (http://localhost:4173)
npm run build
npm run preview
```

Python, with uv:

```bash
cd python
uv sync --all-groups --locked
uv run pytest -q
```

Python, with plain pip (hashed requirements exported from `uv.lock`):

```bash
python3 -m venv python/.venv
python/.venv/bin/pip install --require-hashes -r python/requirements.txt
cd python && .venv/bin/python -m pytest -q
```

### Windows (PowerShell)

```powershell
npm ci
npm run dev

cd python
uv sync --all-groups --locked
uv run pytest -q
# or: py -3 -m venv .venv; .venv\Scripts\pip install --require-hashes -r requirements.txt; .venv\Scripts\python -m pytest -q
```

`npm run test:py` assumes the macOS/Linux venv layout (`python/.venv/bin/python`); on Windows run pytest as above. Building the lab ZIP uses the `zip` and `python3` commands, so run `scripts/build-labs.mjs` on macOS, Linux or WSL.

## Pages of the standalone app

| Path | Content |
| --- | --- |
| `/` | Landing page |
| `/platform` | 3D lab view: assembled, exploded, x-ray, guided assembly, power flow, camera presets, face normals with cos θ, one-node thermal view, orbit stage |
| `/keynote` | The Keynote: 10 chapters, each a short sequence of sub-slides with at most three items on screen (keyboard, click, touch, deep links `#n` and `#n.s`, captions, transcript, optional narration and autoplay, Scientific Details, presenter view with speaker notes) |
| `/tutorial` | Curriculum map: 12 chapters, 36 lessons, with an honest available/planned status |
| `/lesson/orientation-energy-autonomy` | The flagship lesson (Concept, Engineering and Research levels) |
| `/experiment/eclipse-survival` | The flagship experiment: 1 orbit to 14 days, attitude and scenario comparison, orbit view, per-face power, mode timeline, CSV/JSON export and validated JSON import |

## Verify

```bash
npm run typecheck                 # TypeScript
npx vitest run                    # engine, properties, schema, flagship, cross-runtime reference, traceability
(cd python && uv run pytest -q)   # Python: fixtures, properties, cross-runtime agreement, schema consistency

# Browser end-to-end checks (needs `npm run build` and `npm run preview` running)
node scripts/e2e.mjs http://localhost:4173
npx vitest run scripts/e2e-trace.test.ts   # values shown in the browser vs the engine in Node

# Visual review and performance (same preview server)
node scripts/capture-model.mjs http://localhost:4173
node scripts/measure-performance.mjs http://localhost:4173 documentation/evidence/performance.json
```

The parameter file `spec/parameters/reference-3u.json` is described by `spec/parameters/reference-3u.schema.json` (JSON Schema 2020-12, `urn:cubetwin:schema:mission-parameters:1.0.0`). Editors that understand `$schema` validate it as you type.

## Build the lab package

```bash
node scripts/build-labs.mjs
```

This writes `dist/labs/cubetwin-lab-01-orientation-energy.zip` (byte-identical for identical inputs) and copies it, with its SHA-256, to `assets/downloads/` for the standalone app. The package runs offline: Python tests, notebook and the static web experiment. See `labs/lab-01-orientation-energy/README.md`.

## Continuous integration

`.github/workflows/ci.yml` runs on Ubuntu, macOS and Windows (typecheck, Vitest, uv and pip test runs, web build, a determinism check of the lab ZIP, a clean-environment test of the package) plus a Chromium job with the browser e2e checks. The e2e job builds the lab ZIP before the web build, because the Keynote links to it.

## Deploy (Vercel)

`vercel.json` configures a static deployment: `npm ci`, then `VITE_CUBETWIN_HOSTED=1 npm run build`, serving `apps/web/dist` (the app is an npm workspace, so its build output is not the repository-root `dist`). Rewrites serve `index.html` for `/platform`, `/keynote`, `/tutorial`, `/lesson/*` and `/experiment/*`; any other unknown path is a real 404. `VITE_CUBETWIN_HOSTED=1` removes the lab ZIP link, because the package is local and unreleased: the Keynote's closing sub-slide offers the lesson and the experiment instead, and the lesson hides its download button. Offering the ZIP on a hosted site would publish it, which needs the owner's decision.

### Search and social metadata

`apps/web/src/seo.ts` holds each route's title and description; the browser uses it for page titles and the build (a plugin in `apps/web/vite.config.ts`) writes the head tags: description, Open Graph and Twitter card with the share image `assets/og/cubetwin-og.jpg` (1200 × 630), and JSON-LD (`WebSite`, `SoftwareApplication`) on the landing page. Each route also gets its own HTML file (`platform/index.html`, `keynote/index.html`, …), because link previews do not run JavaScript; `vercel.json` serves those files. Canonical URLs, `og:url`, absolute image URLs and `sitemap.xml` need the public origin: `SITE_URL` if set, otherwise Vercel's `VERCEL_PROJECT_PRODUCTION_URL`. Local builds emit relative URLs and no sitemap. `robots.txt` allows everything. Re-create the share image and icons with `node scripts/build-seo-images.mjs`.

## Repository layout

```
packages/core        scientific engine (TypeScript)
packages/three       rendering only: reads engine state, computes no physics
packages/experience  Keynote, lesson, flagship experiment, shared UI
apps/web             standalone Vite app
python/              Python reference implementation and tests
spec/                model specifications, parameters + schema, fixtures
labs/                lab package sources
scripts/             fixtures, packaging, sync, browser checks
documentation/       R0/R1 design, decisions, reports and evidence
```

## Licence

MIT. See [LICENSE](LICENSE). Third-party assets and their licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
