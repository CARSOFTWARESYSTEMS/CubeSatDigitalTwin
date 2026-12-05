# CubeTwin · Release R0 summary

*From First Principles to Digital Twins.* Architecture, scientific requirements and competitive analysis.
4 December 2026 · Status: **for review before R1**. Nothing has been committed, pushed or deployed. AutonomousEV is unchanged.

## What R0 found

1. **The science already exists in five places, and the copies disagree.** The CubeTwin engine, Satellite Explorer, the Space Academy eclipse mission and the Energy Academy (all TypeScript in AutonomousEV), and the Gamyaa satellite twin (Python), each model orbit, eclipse and power with their own parameters. Their conventions differ: Earth radius 6371 vs equatorial; Satellite Explorer's physics works in three.js Y-up; capacity loss clamps energy in TS but preserves SOC in Python; minimum SOC 0 % vs a configured floor. This is the main architectural problem R1 solves (01 §3.1).
2. **The existing CubeTwin engine is a good base for energy bookkeeping and a weak one for geometry.** Event-split integration, an energy ledger with a closure test, truth/sensed/observed separation and seeded replay are all solid (43 tests pass). But eclipse is a typed-in number of minutes, solar incidence is a fixed angle unconnected to attitude, and terminal voltage does not satisfy P = V·I (01 §2.3).
3. **For a 3U with body-mounted panels, attitude matters more than eclipse length.** With the draft parameters, a 20 Wh battery loses only 6.9 % in the worst-case 35.75-minute eclipse. Pointing at Earth (nadir) instead of the Sun cuts orbit-average power from 3.84 W to 2.11 W, below the 2.6 W load, so SOC falls a little every orbit. The flagship question becomes *"Will it survive the next eclipse, and the next fifty?"* (04 §3; computed by `r0/derived_values.py`).
4. **Strong local assets exist.** Satellite Explorer (≈13k lines, semantic component IDs, explode/X-ray, label projector, quality tiers, an interface designed for CubeTwin to drive), the Gamyaa keynote controller, the iTelematics staged-playback twin, and a Python twin with 993 passing tests and real KOYO Hex20 telemetry. Reusing them is mainly a **licensing decision** (D1): CubeSatDigitalTwin is public MIT, the others are unlicensed and one is private.
5. **What was not inspected:** the live CubeTwin full page (login wall; audited from source), Blueprint beyond its landing page, and every cited standard (all marked to verify).

## What R0 recommends

- **One spec, two implementations, shared fixtures.** Specs and golden fixtures in `spec/`; a zero-dependency TypeScript `core` for the browser; a Python `cubesat_twin` for notebooks and research; both must pass the same fixtures (03, 04).
- **Three TS packages, not eight:** `core`, `three`, `experience`. A Vite standalone app for offline use; AutonomousEV receives a **vendored, checksummed snapshot** (no registry, no Vercel tokens) (03 §2–3).
- **Physics → state → pixels.** Fixed-step simulation with event location; the worker returns the whole trajectory so scrubbing is exact; one physics frame (Z-up ECI) and one render conversion (03 §4–5).
- **A procedural, parametric 3U model** generated from the mission spec, rather than an authored GLB (03 §10).
- **Move the L1 power engine into R1**, because slides 3, 6, 8 and 9 need live values and hard-coding is forbidden (08 §1).
- **Honest maturity:** R1–R3 aim for M2 (integrated simulation). "Operational Digital Twin" needs a physical demonstrator (M3, D14).

## Decisions needed (full list: 10-RISKS-AND-DECISIONS)

D1 reuse and licensing · D2 keynote/tutorial access (recommend public) · D3 hosts (recommend buttons everywhere, no STELLR copy) · D4 Earth radius (recommend 6378.137 km) · D5 battery 20 Wh · D6 L1 engine into R1.

## Documents

| File | Contents |
| --- | --- |
| [01-EXISTING-SYSTEM-AUDIT](01-EXISTING-SYSTEM-AUDIT.md) | Repos, CubeTwin inventory and scientific review, reusable components, duplicated models, tests run |
| [02-REFERENCE-ANALYSIS](02-REFERENCE-ANALYSIS.md) | Things Workshop, Blueprint, iTelematics, Gamyaa Keynote: adopt / avoid |
| [03-ARCHITECTURE](03-ARCHITECTURE.md) | Repo layout, integration with AutonomousEV, runtime, frames, telemetry provenance, maturity, alternatives |
| [04-SCIENTIFIC-MODELS](04-SCIENTIFIC-MODELS.md) | Fidelity ladder, L1 equations, analytical benchmarks with tolerances, credibility card, gates |
| [05-REFERENCE-MISSION](05-REFERENCE-MISSION.md) | Draft CT-REF-3U specification and scenarios |
| [06-KEYNOTE-AND-LESSON-DESIGN](06-KEYNOTE-AND-LESSON-DESIGN.md) | 10-slide storyboard, flagship solar lesson, UI/UX plan |
| [07-VERIFICATION-STRATEGY](07-VERIFICATION-STRATEGY.md) | Test layers, tolerances, reporting, AutonomousEV regression protocol |
| [08-ROADMAP-AND-R1-ACCEPTANCE](08-ROADMAP-AND-R1-ACCEPTANCE.md) | R1–R6, R1 acceptance criteria, reuse/improve/new/postpone, ordered backlog |
| [09-AUTONOMOUSEV-INTEGRATION](09-AUTONOMOUSEV-INTEGRATION.md) | CTA change, routes, access, vendoring, preservation checklist |
| [10-RISKS-AND-DECISIONS](10-RISKS-AND-DECISIONS.md) | 16 decisions with recommendations, 15 risks |
| [11-REFERENCES](11-REFERENCES.md) | Reference register, every item marked to verify |
| [r0/derived_values.py](r0/derived_values.py) | Reproducible derivation of the numbers above (standard library only) |
