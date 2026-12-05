# CubeTwin Lab 01 · Why does spacecraft orientation determine energy autonomy?

An independent, offline research package from **CubeTwin — Digital Twin Research Platform**. It studies how the attitude of a body-mounted-panel 3U CubeSat (the fictional teaching spacecraft CT-REF-3U) sets its orbit-average power, and why surviving one eclipse is not the same as sustainable operation over fifty orbits.

**Status:** R1 local package, generated from an uncommitted development snapshot (see `MANIFEST.json`). It has not been published on GitHub or as a release. Educational and research software; all data are **SIMULATED**; not flight software; numerically verified, not physically validated.

## Contents

| Path | What |
| --- | --- |
| `MODEL.md`, `spec/models/` | Mathematical model specifications with credibility cards |
| `spec/parameters/` | Versioned reference mission parameters, each with unit and source, and their JSON Schema (`reference-3u.schema.json`, draft 2020-12) |
| `spec/fixtures/` | Independent verification fixtures and the TypeScript cross-runtime reference |
| `python/cubesat_twin/` | Python reference implementation (standard library only) |
| `python/tests/` | Verification tests: independent fixtures, conservation, properties, cross-runtime agreement |
| `lab01_orientation_energy.ipynb` | Jupyter notebook for the lab |
| `scenarios/lab01.json` | The lab's scenarios |
| `data/sample_soc_fifty_orbits.csv` | Sample dataset (SIMULATED, produced by the package's own engine) |
| `expected/expected_results.json` | Expected results and where each comes from |
| `web/` | The interactive browser experiment (static build of the CubeTwin app: lesson, flagship experiment, Keynote) |
| `VALIDATION.md`, `REFERENCES.md` | Verification evidence, validation status, references |
| `LICENSE`, `THIRD_PARTY_NOTICES.md`, `CITATION.cff`, `MANIFEST.json` | Licensing, provenance, citation, checksums |

## Run it

Requirements: Python 3.10 or newer. Optional: [uv](https://docs.astral.sh/uv/). Any modern browser with WebGL for the 3D view.

```bash
# Python verification tests (plain pip)
python3 -m venv .venv
.venv/bin/pip install -r python/requirements.txt
.venv/bin/python -m pytest python/tests -q

# or with uv
cd python && uv sync --all-groups && uv run pytest -q && cd ..

# Notebook (writes results/)
.venv/bin/jupyter-execute lab01_orientation_energy.ipynb   # or open it in Jupyter

# Interactive browser experiment (offline)
python3 -m http.server --directory web 8000
# then open http://localhost:8000/lesson/orientation-energy-autonomy/
# or the flagship experiment: http://localhost:8000/experiment/eclipse-survival/
```

The experiment page exports each run as CSV (one row per engine sample) and JSON (configuration, parameters, metrics, energy ledger, events), and imports a configuration file after checking every field.

On Windows use `.venv\Scripts\python` in place of `.venv/bin/python`.

## Expected results

See `expected/expected_results.json`. Orbit-average bus power for each attitude and β comes from the independent fixtures. The fifty-orbit outcomes come from the TypeScript engine (cross-runtime agreement, relative tolerance 1e-9).

## Known limitations

L1 models: circular two-body orbit (no J2, drag or eccentricity), cylindrical shadow (no penumbra), kinematic attitude, constant cell and conversion efficiency, energy-only battery, and one-node thermal model with heater coupling off by default. Parameters are educational assumptions or cited typical values (`spec/parameters/reference-3u.json`).
