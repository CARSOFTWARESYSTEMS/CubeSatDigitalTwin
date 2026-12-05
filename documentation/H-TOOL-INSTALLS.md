# H · Tool installs (E6, decision D20)

5 December 2026. Installed for workstream H on the reference machine (Apple M1, macOS 26), project-local where possible, as approved in D20. Nothing here is redistributed; the tools run locally only (licences in [H0-3D-ASSET-PIPELINE §6](H0-3D-ASSET-PIPELINE.md)).

| Tool | Version | Where | How | Used for |
| --- | --- | --- | --- | --- |
| PyBaMM | 26.11.0.1 | `python/.venv-solvers/` (git-ignored) | `python3.12 -m venv python/.venv-solvers` then `pip install pybamm` | OCV–SOC curve and reference discharge fixtures for the H2 battery model (HD11) |
| NumPy / SciPy / CasADi | 2.5.5 / 1.18.1 / 3.8.1 | same venv (PyBaMM dependencies) | as above | — |
| ngspice | 47 (KLU solver) | Homebrew formula (`/opt/homebrew`) | `brew install ngspice` | Cross-check fixtures for the H2 circuit models (HD8) |
| KiCad (kicad-cli) | 10.0.8 | `.tools/KiCad.app` (git-ignored, 4.8 GB) | Copied from the Homebrew-downloaded disk image | Board export spike (H1), schematics and layouts (H2+) |

Notes:

- The engine's test venv (`python/.venv`, created by uv, no pip) is unchanged; the solvers have their own venv so the standard-library engine and its tests are not affected.
- `brew install --cask kicad` stopped at a step that needs an administrator password (`sudo mkdir /Library/Application Support/kicad`). Instead the application bundle was copied from the cask's own cached disk image into `.tools/`, which needs no system-wide change. To install system-wide later, run `brew install --cask kicad` in a terminal.
- Re-create the solver venv: `/opt/homebrew/opt/python@3.12/bin/python3.12 -m venv python/.venv-solvers && python/.venv-solvers/bin/python -m pip install pybamm`.
- Run kicad-cli: `.tools/KiCad.app/Contents/MacOS/kicad-cli version`.
