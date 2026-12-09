# Model specifications

Each file is the single authoritative specification of one L1 model (or, from workstream H2, one L2 model): equations, symbols, units, assumptions, validity, numerical method, verification cases and its **credibility card**. The TypeScript (`packages/core/src`) and Python (`python/cubesat_twin`) implementations follow these files; the independent fixtures in `spec/fixtures` are generated from them by `scripts/generate_fixtures.py` (L1, standard library) and `scripts/generate_eps_fixtures.py` (L2 EPS, SciPy in the local solver environment), `scripts/generate_ngspice_fixtures.py` (ngspice 47 reference circuits, netlists in `spec/ngspice/`) and `scripts/generate_battery_fixtures.py` (PyBaMM 26.11: the HD11 OCV table and a Thevenin-model reference run), none of which imports an implementation.

| Spec | Model ID | Version | Verification | Validation |
| --- | --- | --- | --- | --- |
| [orbit.md](orbit.md) | `orbit.circular.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [sun.md](sun.md) | `environment.sun.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [eclipse.md](eclipse.md) | `environment.eclipse.cylindrical.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [attitude.md](attitude.md) | `attitude.kinematic.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [solar.md](solar.md) | `solar.body-mounted.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [battery.md](battery.md) | `battery.energy.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [eps.md](eps.md) | `eps.balance-modes.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [thermal.md](thermal.md) | `thermal.one-node.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [runtime.md](runtime.md) | `runtime.hybrid.l1` | 1.0.0 | G2 verified (4 Dec 2026) | none |
| [pv.md](pv.md) | `pv.single-diode.l2` (H2) | 1.0.0 | G2 verified (6 Dec 2026) | none |
| [buck-mppt.md](buck-mppt.md) | `buck-mppt.l2` (H2) | 1.0.0 | G2 verified (6 Dec 2026) | none |
| [battery-ecm.md](battery-ecm.md) | `battery.thevenin.l2` (H2) | 1.0.0 | G2 verified (6 Dec 2026) | none |
| [battery-quantities.md](battery-quantities.md) | `battery.quantities` (workstream B, B1) | 1.0.0 | Tested (8 Dec 2026): canonical definitions, not a model | none |
| [battery-subsystem.md](battery-subsystem.md) | `battery.subsystem` (workstream B, B1) | 1.0.0 | Tested (8 Dec 2026): interface contract v1 | none |
| [battery-network.md](battery-network.md) | `battery.network.l2` (workstream B, B2) | 1.0.0 | Tested (9 Dec 2026): KCL/KVL ≤ 10⁻⁹, independent references | none |
| [distribution.md](distribution.md) | `eps.distribution.l2` (H2) | 1.0.0 | G2 verified (6 Dec 2026) | none |

Status values come from test evidence recorded in `documentation/12-R1-IMPLEMENTATION-REPORT.md`. **Validation: none** for every model, because no measured data from an identified asset exists (M2, not M3).

Units: SI internally (m, s, kg, W, J, K). Angles in radians internally; degrees only in parameter files and displays.
