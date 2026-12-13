# CubeTwin — Battery Digital Twin

CubeTwin — Battery Digital Twin is a physics-, mathematics- and data-driven satellite battery engineering simulation
and educational platform. This standalone package enables students, educators and academic researchers to explore,
understand and build satellite battery digital twins through interactive simulations, realistic hardware visualisation
and step-by-step engineering guidance.

**For Educational Use Only · Commercial Use Prohibited.** This software is provided exclusively for non-commercial
educational and academic learning purposes, under the CubeTwin Educational Use Licence (Non-Commercial), version 1.0
(`LICENSE`). That licence is a draft pending the copyright holder's approval; `LICENSE-NOTICE.md` says what applies
until then. It is source-available, not an open-source licence.

The package is the battery digital twin of the CT-REF-3U reference CubeSat, as an application you build and run on your
own computer:

- **Battery Digital Twin** (`/subsystems/battery`): the Hardware workspace (the pack's registry geometry in 3D, its
  component tree and Engineering Inspector) and the Operate workspace (discharge, CC/CV charge and pulse experiments
  on one pack, or one to four packs in parallel on a virtual laboratory bench), with charts, events, an energy ledger
  and CSV/JSON export.
- **How to build Battery Digital Twin for Satellite** (`/subsystems/battery/build`): the engineering guide, 39 lessons
  in six stages (Understand, Explore, Model, Build, Experiment, Validate), each with an experiment that runs the same
  engine as the twin.
- **About / Contact Us** (`/about`): the company, the project, the researcher and the contact page, with their web
  addresses, and the licence.
- **Licence** (`/licence`): the licence, the engineering disclaimer, the third-party notices, the copyright record and
  the trademark notice, bundled with the app so they open offline.
- The engine's tests, sample datasets with their provenance, and the documentation of the battery model.

Everything runs in your browser on your computer. No account, no cloud service, no analytics and no network connection
are needed once the dependencies are installed. Python is needed only for the optional PyBaMM experiment.

**Simulation only.** No physical battery, sensor or telemetry link is connected. The models are numerically verified,
not experimentally validated (see `docs/VALIDATION-AND-LIMITATIONS.md`).

## What you need

- A desktop or laptop computer running macOS, Windows or Linux. A phone or tablet cannot build or run the package.
- **Node.js 22 LTS** (22.12 or later) with the npm it includes; check with `node -v`. The dependencies also accept
  Node.js 24 or later, which was not tested for this release. Node.js 23 is not supported (Vitest excludes it).
- A current desktop browser with WebGL (Chrome, Edge, Firefox or Safari) for the 3D views; everything else works
  without WebGL.
- About 250 MB of disk space after installing the dependencies (`node_modules` is about 240 MB).

Where this release was actually installed, tested and built from a clean folder is recorded next to the download, in
`battery-twin-release.json` (`verified`), and shown in the twin's Download dialog.

## 1. Check the download

Compare the file's SHA-256 with the value shown next to the download (and in `battery-twin-release.json`):

| System | Command |
| --- | --- |
| macOS | `shasum -a 256 CubeTwin-Battery-Digital-Twin-v1.1.0.zip` |
| Linux | `sha256sum CubeTwin-Battery-Digital-Twin-v1.1.0.zip` |
| Windows (PowerShell) | `Get-FileHash .\CubeTwin-Battery-Digital-Twin-v1.1.0.zip -Algorithm SHA256` |

`RELEASE-MANIFEST.json` inside the package lists the SHA-256 of every file it contains.

## 2. Unzip and install

| System | Unzip | Then |
| --- | --- | --- |
| macOS | double-click the ZIP, or `unzip CubeTwin-Battery-Digital-Twin-v1.1.0.zip` | `cd CubeTwin-Battery-Digital-Twin-v1.1.0` |
| Linux | `unzip CubeTwin-Battery-Digital-Twin-v1.1.0.zip` | `cd CubeTwin-Battery-Digital-Twin-v1.1.0` |
| Windows | right-click → Extract All, or `Expand-Archive .\CubeTwin-Battery-Digital-Twin-v1.1.0.zip -DestinationPath .` | `cd .\CubeTwin-Battery-Digital-Twin-v1.1.0` |

Install the exact dependency versions recorded in `package-lock.json` (this step needs the internet once):

```
npm ci
```

On Windows, if PowerShell refuses to run `npm` ("running scripts is disabled"), use `npm.cmd ci` (and `npm.cmd` for the
commands below), or run them from Command Prompt.

## 3. Run

```
npm run dev
```

Open <http://localhost:5173>. If that port is busy, Vite picks the next free one and prints it. Stop with Ctrl+C.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with the twin, the guide, About / Contact Us and the licence, http://localhost:5173 |
| `npm test` | The engine's tests, the guide's integrity tests and the examples (`src/examples.test.ts`) |
| `npm run typecheck` | TypeScript check of every source file in the package |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves `dist/` at http://localhost:4173 |
| `npm run check` | typecheck, test and build in one go |

The build in `dist/` is static: any static web server that falls back to `index.html` for unknown paths can serve it.

## Optional: the PyBaMM reference-cell experiment

The Operate workspace and lesson 17 can compare the twin's equivalent-circuit model with PyBaMM's ECM, SPM, SPMe and
DFN models of a published reference cell (Chen2020), from a small service on your own computer. It needs Python 3.12.

macOS and Linux:

```
python3.12 -m venv python/.venv-solvers
python/.venv-solvers/bin/pip install -r python/battery_service/requirements.txt
npm run research:battery
```

Windows (PowerShell):

```
py -3.12 -m venv python\.venv-solvers
python\.venv-solvers\Scripts\pip install -r python\battery_service\requirements.txt
cd python; $env:PYBAMM_DISABLE_TELEMETRY = "true"; .venv-solvers\Scripts\python -m battery_service
```

The service listens on http://127.0.0.1:8765 only (loopback) and answers pages served from localhost ports 5173 and
4173. PyBaMM's usage telemetry is switched off by `PYBAMM_DISABLE_TELEMETRY`. The reference cell is **not** the
CT-REF-3U cell; results are labelled REFERENCE-CELL MODEL.

## What is in the package

| Path | Contents |
| --- | --- |
| `src/` | The package's entry (`main.tsx`), its About / Contact Us page (`About.tsx`), licence page (`Licence.tsx`) and footer (`Footer.tsx`), its sample-dataset generators and the examples |
| `packages/core/src/` | The engine: cell ECM and BMS (`eps/battery-ecm.ts`), pack twin, parallel network, circuit, export, ageing, estimation, fitting, orbit and eclipse, and the hardware registry |
| `packages/experience/src/` | The user interface: `battery-twin/` (the twin), `battery-guide/` (the guide), and the shared hardware tree, inspector, charts and design system |
| `packages/three/src/` | The 3D views (registry geometry, bench) |
| `packages/analytics/src/` | The site's analytics helpers, unchanged; inert here (they send nothing without the hosted site's analytics script, which is not included) |
| `spec/` | Parameter sets the engine reads |
| `datasets/` | Sample datasets with provenance (`datasets/README.md`) |
| `documentation/` | The battery model's audits, assumptions, parameter provenance and implementation reports |
| `docs/` | This package's validation and limitations statement |
| `python/battery_service/` | The optional PyBaMM research service and its pinned requirements |
| `RELEASE-MANIFEST.json` | Version, licence status, source commit, dependency versions, verification record and the SHA-256 of every file |
| `LICENSE`, `LICENSE-NOTICE.md` | The educational licence (draft) and its status, with what applies until it takes effect |
| `DISCLAIMER.md`, `COPYRIGHT.md`, `TRADEMARKS.md` | The engineering disclaimer, the copyright record with its open points, the trademark notice |
| `THIRD_PARTY_NOTICES.md` | The licences of the npm packages and Python libraries the package installs, and the provenance of its data |
| `CITATION.cff`, `RELEASE-NOTES.md` | How to cite the package; what changed in each version |
| `licenses/REPOSITORY-LICENSE-MIT.txt` | The CubeTwin repository's licence, unchanged |

The files under `packages/`, `spec/`, `documentation/` and `python/` are the CubeTwin repository's files at the same
paths, unchanged, with two exceptions generated for this package: `packages/core/src/index.ts` and
`packages/three/src/index.ts` re-export only what the package uses (the full barrels also name the other
subsystems, which are not included). `scripts/build-battery-release.mjs` is the script that assembled the package; it
runs in the CubeTwin repository, not inside the package.

## Use your own battery

- **Your own measurements**: lesson 36 imports a CSV with a time column (s), a pack current column (A, positive in
  discharge) and a pack voltage column (V), with optional `# key: value` provenance lines, and compares it with the
  model. Files stay in your browser.
- **Your own cell**: lesson 39 takes your cell's capacity, resistances, time constant and an OCV shift, compares it with
  the reference cell, and saves the parameters as JSON. The engine's parameters are in
  `packages/core/src/eps/parameters.ts` and `spec/parameters/`.
- **Calibration**: lesson 37 fits R0, R1 and τ to a recording, with standard errors and a hold-out check.

## Troubleshooting

- `npm ci` says the lockfile is out of date: you edited `package.json`; restore it, or run `npm install` instead.
- `node -v` shows a version below 22.12, or 23: install Node.js 22 LTS.
- The 3D view says WebGL is off: enable hardware acceleration in the browser settings; the rest of the page works without it.
- Port 5173 is busy: Vite chooses another port and prints it; or stop the other server.

## About / Contact Us

| | |
| --- | --- |
| Company | Gamyaa Aero Systems Private Limited, Bangalore, India · <https://www.gamyaa.in/> |
| Project | CubeTwin — Battery Digital Twin · <https://cubetwin.gamyaa.in/hardware#battery> |
| Researcher | Sudarshana Karkala, Co-Founder, CTO, Gamyaa Aero Systems Private Limited · [EV.ENGINEER™](https://ev.engineer/) · [Profile](https://aerospace.gamyaa.in/about/sudarshana-karkala) |
| Contact Us | <https://cubetwin.gamyaa.in/contact> |

The same links are on the package's About / Contact Us page (`/about`). The package itself never contacts them.

## Licence

CubeTwin Educational Use Licence (Non-Commercial), version 1.0, in `LICENSE`: for educational use only; commercial use
prohibited. Source code is provided exclusively for non-commercial educational and academic learning purposes, subject
to the applicable licence. **Status: draft, not in force**; until the copyright holder approves it, `LICENSE-NOTICE.md`
sets out the terms that apply, and nothing in this package withdraws rights already granted under the repository's MIT
licence or the hardware design's CERN-OHL-P-2.0 licence. Third-party components keep their own licences
(`THIRD_PARTY_NOTICES.md`). The engineering disclaimer is in `DISCLAIMER.md`; how to cite the package is in
`CITATION.cff`. Commercial enquiries: <https://cubetwin.gamyaa.in/contact>.

In the running app the same documents are on the Licence page (`/licence`, also reached from About / Contact Us → View
Licence), which works offline.
