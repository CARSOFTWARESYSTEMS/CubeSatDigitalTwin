# Model specifications

Each file is the single authoritative specification of one L1 model: equations, symbols, units, assumptions, validity, numerical method, verification cases and its **credibility card**. The TypeScript (`packages/core/src`) and Python (`python/cubesat_twin`) implementations follow these files; the independent fixtures in `spec/fixtures` are generated from them by `scripts/generate_fixtures.py`, which imports neither implementation.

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

Status values come from test evidence recorded in `documentation/12-R1-IMPLEMENTATION-REPORT.md`. **Validation: none** for every model, because no measured data from an identified asset exists (M2, not M3).

Units: SI internally (m, s, kg, W, J, K). Angles in radians internally; degrees only in parameter files and displays.
