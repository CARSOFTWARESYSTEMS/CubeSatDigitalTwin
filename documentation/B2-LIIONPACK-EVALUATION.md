# B2 · liionpack evaluation

**Decision: not installed, not adopted in B2.** The browser circuit-and-BMS model stays authoritative for the multi-pack bench (spec/models/battery-network.md). Evaluated 9 Dec 2026 from the package's published metadata and documentation; liionpack was **not installed or run**, so nothing below is a measured result.

## Sources read

- PyPI metadata, `https://pypi.org/pypi/liionpack/json` (read 9 Dec 2026).
- Project README (`github.com/pybamm-team/liionpack`), documentation landing page (`liionpack.readthedocs.io/en/latest/`), CHANGELOG (develop branch). The install page linked from the README returned HTTP 404.

## Findings against the directive's criteria

| Criterion | Finding | Source |
| --- | --- | --- |
| Licence | MIT ("License :: OSI Approved :: MIT License") | PyPI classifiers, README |
| Maintenance | README: the repository is in "maintenance mode" and "no longer actively developed"; only fixes to keep it working with new PyBaMM releases. Latest release 0.4.0, 20 Jan 2025; latest changelog entry v0.3.11, 18 Oct 2024 ("Update PyBaMM version") | README, PyPI, CHANGELOG |
| Compatibility with the pinned PyBaMM 26.11.0.1 | Declares `pybamm>=24.9`, no upper bound; Python `>=3.10,<3.13` (the research environment is 3.12.12, inside the range). No release or changelog entry since January 2025, so it has not been tested against PyBaMM 25.x or 26.x. **Unverified**, and verifying it would mean installing it into the pinned research environment or a second one | PyPI |
| Dependencies | ipython, ipywidgets, lcapy, matplotlib, networkx, numpy, openpyxl, pandas, plotly, pybamm, **ray**, **redis**, scikit-spatial, scipy, textwrapper, tqdm; LaTeX for circuit drawings. The research service pins 25 packages today | PyPI `requires_dist`, README |
| Models | "Takes a 1D PyBaMM model and makes it into a pack"; examples use the bundled Chen2020 parameter set. Which of ECM, SPM, SPMe, DFN are supported is not stated | README |
| Series and parallel | Cells in a pack described as NpNs (for example 16p2s) with busbar and connection resistances, or a SPICE-style netlist | README, CHANGELOG |
| Protocols | PyBaMM `Experiment` steps (current, power-controlled cycling); steps with terminations. CC/CV and per-cell termination not stated | README, CHANGELOG |
| BMS interaction | **Not stated**: no per-pack protection FETs, isolation of a string, over- or under-voltage or over-current state machine, or balancing described | README, docs |
| Events | Experiment-step terminations; no per-pack protection events described | CHANGELOG |
| Unequal cells | "Cell variability with input parameters", statistical distributions of parameters, per-cell heat transfer coefficients | CHANGELOG, docs |
| Convergence | Coupling and convergence criteria not stated in the pages read | — |
| Energy accounting | Not stated (examples report heating, temperature, concentrations) | README |
| Deployment | `pip install liionpack`; Ray as parallel manager | README, CHANGELOG |

## Assessment

1. **No engineering benefit for B2's required behaviour.** B2 needs per-pack BMS state machines, isolation with redistribution, all-packs-isolated handling, deterministic simultaneous events and an exact energy ledger with internal transfers. None of these is described for liionpack; they would have to be built around it, which is what the browser solver already does with verified KCL/KVL residuals below 10⁻⁹.
2. **Wrong cells for the bench.** liionpack runs PyBaMM cell models with PyBaMM parameter sets. The bench packs are CT-REF-3U packs (the circuit model's cells). Decision D28 (BD-08) allows PyBaMM parameter sets only as disclosed reference cells, with no rescaling; a liionpack pack would describe a reference-cell pack, not the CT-REF-3U bench.
3. **Unverified compatibility and a heavy dependency set.** Adopting it would add Ray, Redis, Lcapy and about fifteen other packages to the research environment, against a project in maintenance mode that has not been released for the pinned PyBaMM version.
4. **No mandatory Python.** B2 runs entirely in the browser; the optional research service is unchanged.

## When to revisit

As an optional research comparison (not before B3): a parallel string of a disclosed PyBaMM reference cell, in a separate pinned environment, accepted only after its compatibility with the pinned PyBaMM version is shown, its results are compared with the browser network solver on a shared reference-cell case, and its energy balance is checked. Until then the research service keeps its B1 scope (single reference cells: ECM, SPM, SPMe, DFN).
