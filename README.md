# CubeSatDigitalTwin

**CubeTwin — Interactive Spacecraft Engineering & Digital Twin Research Laboratory.**
*From First Principles to Digital Twins.*

An open, reproducible environment for understanding a CubeSat from first principles: derive the physics, implement the models in TypeScript and Python, verify them against independent benchmarks, and, later, connect them to measured data.

## Status

**Release R1 (December 2026), local and unreleased.** The R1 work lives in this working tree on top of the initial commit; it has not been committed, pushed, tagged or released. R1 contains:

- `packages/core`: the L1 scientific engine in TypeScript (orbit, Sun and β modes, cylindrical eclipse, attitude, body-mounted solar array, battery energy reservoir, EPS modes, one-node thermal ledger, event handling).
- `python/cubesat_twin`: an independent Python reference implementation of the same specifications (standard library only).
- `packages/three` and `packages/experience`: the CT-REF-3U 3D model, orbit view, Keynote (10 chapters of short sub-slides), the Research Framework (12 Research Modules, 36 Research Studies, of which the published ones are listed on `/research`) and the flagship engineering experiment *"Will the spacecraft survive its next eclipse — and the next fifty?"*.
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

## Apps and packaging

One web build runs as a Mac app and in the browser, both packaged by one command from one configuration file, [`app.config.json`](app.config.json). A Windows app is written but **deferred**: it is disabled in the configuration and has not been built or tested.

| Target | What you get | Runs on | Built with |
| --- | --- | --- | --- |
| **Mac** (`apps/mac`) | `CubeTwin.app`, `.dmg` and `.zip`, Apple silicon and Intel | macOS 13 or later | Swift + WebKit (the engine Safari uses); needs macOS with the Xcode command line tools |
| **Windows** (`apps/windows`), *deferred* | one portable `.exe` per architecture (x64, arm64) | Windows 10 and 11 | Go + WebView2. Disabled (`targets.windows.enabled: false`); not yet compiled or tested. Enable it once Go 1.24 or later is installed |
| **Web** | the static site (`release/web`) and a `.zip` of it | current Chrome, Edge, Safari and Firefox on Mac and Windows; Safari and other browsers on iPhone and iPad; Chrome and other browsers on Android phones and tablets | `npm run build` |

```bash
npm run package                 # every target the configuration enables (Mac and web) → release/
npm run package:mac             # one target: package:mac, package:web
npm run package -- mac --open   # …and launch the Mac app (--install copies it to ~/Applications)
node scripts/package.mjs web --config my.config.json   # another configuration, e.g. another brand
```

The configuration sets the name, identifier, version (default: `apps/web/package.json`), publisher, copyright, the navigation's default logo (`brand`), icons, start page, local port, window size and colour, whether right-click → Inspect is available, and per target the architectures and package formats. [`scripts/app.config.schema.json`](scripts/app.config.schema.json) documents every field and gives editors autocomplete. The packager rejects an invalid configuration before it builds anything, and `npm test` checks `app.config.json` too. Packages and a `SHA256SUMS.txt` are written to `release/` (ignored by git). Add `--skip-web-build` to reuse an existing `apps/web/dist`.

**How the apps work.** Each app carries the web build and serves it itself on `127.0.0.1` (port 47180 by default) with the routing rules of `vercel.json`. Once built, an app needs no Node.js, network or browser. Keep the port fixed: research progress is saved per origin. Pages of the site stay in the app. Links to other sites open in the default browser. Downloads, file pickers and full screen work as in a browser. The Mac app adds menus: **Go** (⌘1–⌘6) jumps to the main pages.

**Browsers, phones and tablets.** The site is responsive and installable as an app: **Add to Home Screen** on iPhone, iPad and Android, **Install** in Chrome and Edge. It then opens in its own window, without the browser's toolbar. Publish `release/web` on any static host that applies the routing rules in its `vercel.json` (Vercel does: `vercel deploy release/web`), or use the regular Vercel deployment below.

**Checks.** With a build served (`node scripts/serve-dist.mjs release/web 4180`), `node scripts/check-browsers.mjs http://127.0.0.1:4180` loads the main pages on iPhone, iPad, Android phone and tablet, and desktop Chrome/Edge, Safari and Firefox engines, and reports whether the site is installable. `node scripts/check-app-server.mjs <app URL> <site folder>` checks that an app's built-in server answers like `scripts/serve-dist.mjs`.

**Signing.** The Mac app is signed ad hoc for the Mac that built it. On another Mac, open it the first time with right-click → **Open**, or sign it with a Developer ID.

## Battery Digital Twin (workstream B)

`/subsystems/battery` turns the existing CT-REF-3U Battery Pack (two 18650-format cells in series and their BMS, as in the Hardware Explorer) into the first Digital Twin subsystem. Open it from the Hardware Explorer (**Launch Battery Digital Twin** on the Battery Pack or any of its parts) or, in the Mac app, **Go → Battery Digital Twin** (⌘7).

- **Hardware**: the pack's registry geometry, hierarchy and Engineering Inspector, with each component's simulated operating state over time.
- **Operate**: discharge, CC/CV charge and pulse-load experiments on one pack with the circuit and BMS model: per-cell voltage and state of charge, BMS state and events, the corrected pack circuit with its current path, an exact energy ledger, CSV and JSON export. All data is labelled SIMULATED; no physical battery is connected.
- **Virtual laboratory bench** (B2): **Packs 1–4** runs one to four complete packs in parallel on a common virtual bus (P1 is the spacecraft pack; P2–P4 are further instances of the same design on the bench, not an approved wiring design; series is disabled). A network solver (Kirchhoff's current and voltage laws, residuals ≤ 10⁻⁹) computes each pack's branch current, its own BMS isolates it when it trips and the others take its current; aggregate and per-pack energy ledgers keep pack-to-pack transfers apart from energy delivered to the load. Per-cell research inputs (capacity, R0, SOC, temperature), a 3D bench of the same pack model, instance deep links (`#battery:B1@P2`), and a versioned bench export whose configuration reproduces the run.
- **PyBaMM reference cell** (optional): equivalent circuit, single particle, single particle with electrolyte and Doyle–Fuller–Newman experiments on a published reference cell, from a local research service: `npm run research:battery`, then *Connect* in Operate (locally served pages only; the hosted site never contacts your machine). Tests: `npm run test:battery-service`.

Documents: [B0-SUMMARY](documentation/B0-SUMMARY.md) (audit), [B0.1-REMEDIATION-REPORT](documentation/B0.1-REMEDIATION-REPORT.md), [B1-IMPLEMENTATION-REPORT](documentation/B1-IMPLEMENTATION-REPORT.md) (what is implemented, verified and not), [B1-PYBAMM-RESEARCH-SERVICE](documentation/B1-PYBAMM-RESEARCH-SERVICE.md), [B2-IMPLEMENTATION-REPORT](documentation/B2-IMPLEMENTATION-REPORT.md) (multi-pack bench), [B2.1-REMEDIATION-REPORT](documentation/B2.1-REMEDIATION-REPORT.md), [network model](spec/models/battery-network.md); open items and the plan for the next sessions: [B-OPEN-ITEMS-AND-NEXT-SESSIONS](documentation/B-OPEN-ITEMS-AND-NEXT-SESSIONS.md).

## Pages of the standalone app

| Path | Content |
| --- | --- |
| `/` | Landing page |
| `/platform` | 3D lab view: assembled, exploded, x-ray, guided assembly, power flow, camera presets, face normals with cos θ, one-node thermal view, orbit stage |
| `/keynote` | The Keynote: 10 chapters, each a short sequence of sub-slides with at most three items on screen (keyboard, click, touch, deep links `#n` and `#n.s`, captions, transcript, optional narration and autoplay, Scientific Details, presenter view with speaker notes) |
| `/hardware` | Every modelled part of CT-REF-3U in 3D |
| `/research` | The Research Framework: 12 Research Modules and 36 Research Studies, each with its real status (available or planned) and the evidence level of the work (simulation-based, numerically verified; nothing experimentally validated or hardware-connected) |
| `/research/<slug>` | One Research Study: 8 stages (research question to open questions) at 3 depth levels; the reference study is `/research/orientation-energy-autonomy`. A planned study's address shows its place in the framework |
| `/experiment/eclipse-survival` | The flagship engineering experiment: 1 orbit to 14 days, attitude and scenario comparison, orbit view, per-face power, mode timeline, CSV/JSON export and validated JSON import |
| `/docs`, `/docs/<page>`, `/about`, `/contact` | Documentation (models, equations, verification, references), about the researcher, and contact; static HTML without JavaScript |

The former addresses `/tutorial`, `/lesson` and `/lesson/<slug>` redirect permanently (308) to `/research` and `/research/<slug>`, keeping the query string and the `#` fragment, so old bookmarks and links still open the same page.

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

`vercel.json` configures a static deployment: `npm ci`, then `VITE_CUBETWIN_HOSTED=1 npm run build`, serving `apps/web/dist` (the app is an npm workspace, so its build output is not the repository-root `dist`). Rewrites serve each route's prerendered `index.html` (`/platform`, `/hardware`, `/keynote`, `/research`, `/research/*`, `/experiment/*`, `/docs`, `/docs/*`, `/about`, `/contact`); permanent redirects move `/tutorial`, `/lesson` and `/lesson/*` to `/research`; any other unknown path is a real 404. `scripts/serve-dist.mjs` applies the same rules locally. `VITE_CUBETWIN_HOSTED=1` removes the lab ZIP link, because the package is local and unreleased: the Keynote's closing sub-slide offers the reference Research Study and the experiment instead, and the study hides its download button. Offering the ZIP on a hosted site would publish it, which needs the owner's decision.

### Search and social metadata

`apps/web/src/seo/` holds each route's title and description (`routes.ts`), the head tags (`head.ts`), the JSON-LD graph (`schema.ts`) and `sitemap.xml`, `robots.txt` and `llms.txt` (`files.ts`); the browser uses it for page titles and `apps/web/prerender.mjs` writes each route's HTML file (`platform/index.html`, `research/<slug>/index.html`, …) with description, Open Graph and Twitter card (share image `assets/og/cubetwin-og.jpg`, 1200 × 630) and JSON-LD, because link previews and crawlers do not run JavaScript; `vercel.json` serves those files. `node scripts/seo-check.mjs <base>` checks a running build. Canonical URLs, `og:url`, absolute image URLs and `sitemap.xml` need the public origin: `SITE_URL` if set, otherwise Vercel's `VERCEL_PROJECT_PRODUCTION_URL`. Local builds emit relative URLs and no sitemap. `robots.txt` allows everything. Re-create the share image and icons with `node scripts/build-seo-images.mjs`.

## Repository layout

```
packages/core        scientific engine (TypeScript)
packages/three       rendering only: reads engine state, computes no physics
packages/experience  Keynote, Research Studies, flagship experiment, shared UI
apps/web             standalone Vite app
apps/mac             native macOS app around the standalone build (Swift, WebKit)
apps/windows         native Windows app around the standalone build (Go, WebView2); deferred, not yet built
app.config.json      packaging configuration for scripts/package.mjs (Mac and web; Windows disabled)
python/              Python reference implementation and tests
spec/                model specifications, parameters + schema, fixtures
labs/                lab package sources
scripts/             fixtures, packaging, sync, browser checks
documentation/       R0/R1 design, decisions, reports and evidence
```

## Licence

MIT. See [LICENSE](LICENSE). Third-party assets and their licences: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
