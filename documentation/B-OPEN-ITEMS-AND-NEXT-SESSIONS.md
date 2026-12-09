# Battery Digital Twin · open items and plan for the next sessions

Workstream B · state at 9 December 2026 · **A living document: update it at the end of every session and at every gate.** It lists what is open, what closes each item, and how to resume work.

## 1. State at hand-over

| | |
| --- | --- |
| On `main` | B0 audit, B0.1 baseline remediation, B1 single-pack twin, B2 multi-pack virtual laboratory bench, B2.1 follow-up fixes, merged (fast-forward to `68f9b50`) and pushed at the owner's instruction of 9 December 2026. Later the same day: the contact-number change, the WhatsApp demo-access wording, and the merge of the site analytics work (`14c9867`; see the row below) |
| Branches | `battery-digital-twin-b1` and `battery-digital-twin-b2` were deleted locally and on GitHub after everything on them was in `main` (owner's instruction, 9 December 2026). Work for the next gate starts on a new branch from `main`. `cubetwin-sign-in` belongs to another workstream and was left alone |
| Site analytics (another workstream) | The analytics work that had been uncommitted in the main checkout was committed on B1 (`365cccd`) and merged into `main` at the owner's instruction. In `BatteryTwin.tsx` the B2 version was kept and the analytics calls re-applied; the B2 controls were annotated with `scripts/instrument-analytics.mjs --write`. Collection stays off in production until `ANALYTICS_GTM_REVIEWED=1` (see `documentation/analytics/GTM_CONFIGURATION_GUIDE.md`) |
| Gate | **B3 has not started.** It starts only on the owner's explicit go-ahead after the B2 review (directive: "Do not proceed to B3 until B2 is reviewed"). The merge into `main` is not by itself that go-ahead |
| Reports | [B2-IMPLEMENTATION-REPORT](B2-IMPLEMENTATION-REPORT.md) · [B2.1-REMEDIATION-REPORT](B2.1-REMEDIATION-REPORT.md) · [B1-IMPLEMENTATION-REPORT](B1-IMPLEMENTATION-REPORT.md) · [B0.1-REMEDIATION-REPORT](B0.1-REMEDIATION-REPORT.md) · [B0 plan](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md) (gates B3–B6 in §4) |
| Local verification, final build | Typecheck and build pass; TypeScript tests 593 passed, 1 skipped; e2e 25/25; traceability 15/15; Keynote layout 12/12; 24 rendering scenes at 60 fps; no flicker in static scenes; GPU objects released; lab ZIP deterministic, 170 package tests ([B2.1 report](B2.1-REMEDIATION-REPORT.md)) |
| CI on `main` | **Passed** on the merge push (commit `68f9b50`, run 48244698244) and on `b8fa3c0` (run 48246724585): test jobs on Linux, macOS and Windows, and the browser e2e job |

## 2. Open items

### 2.1 Verification gaps (no defect known; evidence missing)

| ID | Item | To close it | Needs |
| --- | --- | --- | --- |
| OI-01 | **Physical phones and tablets.** Only browser engines with device emulation were tested (8 profiles, 13 pages); emulation is not the shipped browsers | Run the 13 pages of `scripts/check-browsers.mjs` by hand on at least one phone and one tablet per engine (WebKit, Chromium): page loads, navigation and menu, 3D stage, full screen, the corner controls, no sideways scrolling; record device, OS and browser versions in `documentation/evidence/` | The owner's devices |
| OI-02 | **Mobile frame rate** unmeasured | Frame time for one pack and the 4-pack bench on named reference devices (a B3 deliverable in the plan) | The owner's devices |
| OI-03 | ~~Windows CI unverified for B1 and B2~~ | **Closed**: the Windows test job passed on the merge push (run 48244698244), as it did for B0.1 on 8 December 2026. The lab ZIP steps do not run on Windows (the runner lacks `zip` and `python3` under those names); they run on Linux and macOS | — |
| OI-04 | ~~Keynote layout check environment-limited~~ | **Closed in B2.1**: 12/12 with GPU rendering | — |

### 2.2 Model scope: documented limitations, not defects

Each is stated in the B2 report §19 and the network specification. None may be "fixed" by inventing hardware or unsupported behaviour (directive constraints, §4 below).

| Limitation | Where it can be addressed | Precondition |
| --- | --- | --- |
| Isothermal: cell temperature is an input; heat generation is computed and shown separately; no thermal coupling | Not assigned to a gate; B3 may show the input temperature per cell as a uniform value, never as a hotspot | Owner decision on a lumped thermal model and its parameters |
| One RC pair per cell, constant parameters, representative OCV of another cell, no ageing | B4 (calibration against measured data) | Measured data from a real cell |
| FETs as ideal switches; a pack with one open FET is isolated in both directions; no FET ratings | — | Specified parts (body-diode conduction, ratings) |
| No precharge, interconnect or connector resistance, bus capacitance or reconnection inrush | — | Specified hardware; never invented |
| Series packs disabled (D28, BD-07) | — | FET ratings, isolation and BMS architecture specified |
| Zero-order hold: KVL holds for step averages; instantaneous pack voltages deviate from the bus by about 5 mV at 5 s steps (more in the OCV knee) | Revisit in B3 if overlays need instantaneous values (smaller step or sub-stepping), verified against the continuous-time reference | — |
| No measured data, calibration or validation | B4 (import, metrics, calibration and validation datasets); B6 (physical twin) | Measured datasets; a physical battery for B6 |
| No 3D state overlays, BMS v2 states, virtual sensors or emulation interface | B3 | B3 go-ahead |
| PyBaMM: one cell, published reference parameter sets, local service only | B4 | A characterised cell |

### 2.3 Decisions for the owner

| # | Decision | Notes |
| --- | --- | --- |
| 1 | **B3 go-ahead** and scope confirmation (plan §4: overlays, BMS v2 states, virtual sensors, emulation interface, mobile frame rate on named devices) | Nothing of B3 is started |
| 2 | How physical-device checks are done (OI-01, OI-02) | Devices on hand or another arrangement; no external service is used without authorization |
| 3 | Thermal model scope | Keep isothermal, or a lumped model with cited parameters |
| 4 | ~~Whether the merged branches `battery-digital-twin-b1` and `battery-digital-twin-b2` are deleted on the remote~~ | Decided 9 December 2026: both deleted, locally and on GitHub |

### 2.4 Housekeeping

- The header comment of the CI workflow (`ci.yml`) still says the workflow has never run; it has run on every push to `main` since 8 December 2026. Correct the comment when that file is next changed.
- The B2 battery bench's 3D view uses plain orbit controls, not the analytics `TrackedOrbitControls` that the other 3D views use (the analytics work was written before B2). Tracking it needs a new model name in the analytics vocabulary and in the tag configuration draft: a decision for the analytics workstream, not changed here.
- The lab ZIP's SHA-256 changes whenever the web build changes (the package carries the web build); determinism is checked by building it twice, locally and in CI.

## 3. Plan for the next sessions

1. **Owner review** of the B2 report and the B2.1 report; decision 1 above.
2. **OI-01 and OI-02** on physical devices (independent of B3; can run at any time).
3. **B3 — operational hardware behaviour**, only after the go-ahead, as planned in [B0 plan §4](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md): completed netlist and generated schematic; optional state overlays with legends and units on the existing geometry (current direction and magnitude, per-cell voltage and SOC, balancing, protection state; temperature only as a uniform input value); a labelled conceptual cell section; BMS v2 states; virtual sensors; a generic, labelled emulation interface (no register map). Acceptance from the plan: overlay updates change uniforms or overlay materials only (draw-call and allocation counts), flicker within the hardware baseline, deterministic emulation for a seed, BMS transitions located to the event tolerance, overlays off equal the baseline visuals.
4. **B4 to B6** in order, each behind its own review (plan §4).

Start every gate with the numerical or logical foundation, verified independently, before the interface; finish with a report, measured evidence under `documentation/evidence/<gate>/`, and actual screenshots.

## 4. How to resume

**Read first:** this document; the B2 report (§3–§8 for the network model, §19 limitations, §20 B3 readiness); [spec/models/battery-network.md](../spec/models/battery-network.md); decisions D28 and D29 in [10-RISKS-AND-DECISIONS](10-RISKS-AND-DECISIONS.md).

**Constraints that carry forward** (owner's directives, verbatim):

- "Do not redesign CubeTwin. Do not create imaginary hardware. Do not introduce unsupported scientific behaviour."
- "Do not introduce Next.js, a mandatory cloud backend, a database or a new application framework."
- "Do not create a mandatory dependency on Python for ordinary B2 operation."
- "Do not invent contactors, precharge circuits, isolation devices or ideal-diode controllers."
- "Do not automatically reconnect isolated packs unless supported by the documented state machine."
- "Do not represent browser emulation as physical-device verification"
- "Do not mention any external company name, space agency name, country name or imply any external endorsement, certification or affiliation anywhere in the product UI, metadata, documentation or marketing content." (D29: existing citations, source identifiers and licensing notices stay.)
- "Do not modify unrelated Windows executable or Go installation work."
- No merge into `main`, push or deployment without the owner's explicit authorization for that step.

**Working practice.** Work on a branch per gate (in a separate worktree if the main checkout holds other work in progress); stage only the files of the task; never use a bare `git stash` (the stash is shared between worktrees). The floating contact button never moves (owner's decision, 7 December 2026): stages keep their corner controls clear of it (`--ct-fab-zone`). Every 3D view keeps an icon-only full-screen button at its bottom right.

**Commands.**

```bash
npm ci && npm run typecheck && npx vitest run              # TypeScript tests (engine, network, export, traceability)
cd python && uv sync --all-groups --locked && uv run pytest -q   # Python engine; research service: npm run test:battery-service
npm run build && node scripts/serve-dist.mjs apps/web/dist 4180
node scripts/e2e.mjs http://127.0.0.1:4180 && npx vitest run scripts/e2e-trace.test.ts
node scripts/check-browsers.mjs http://127.0.0.1:4180      # 8 profiles, 13 pages
node scripts/check-keynote-layout.mjs http://127.0.0.1:4180
node scripts/measure-performance.mjs http://127.0.0.1:4180 artifacts/performance.json
node scripts/probe-flicker.mjs http://127.0.0.1:4180 artifacts/flicker run
node scripts/measure-battery-bench.mjs http://127.0.0.1:4180 artifacts/battery-bench-cleanup.json 6
node scripts/capture-battery-bench.mjs http://127.0.0.1:4180 # screenshots into documentation/evidence/b2
node scripts/build-labs.mjs                                 # lab ZIP; build twice and compare SHA-256
```

Timing and GPU measurements are only meaningful on a quiet machine (load average below about 6); record the load with the result.
