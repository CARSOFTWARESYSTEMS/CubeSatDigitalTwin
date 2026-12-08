# B0 · Battery software architecture audit

Workstream B (Battery Digital Twin), phase B0 · 8 December 2026 · Status: audit for review. No code was changed.

Companion documents: [B0-SUMMARY](B0-SUMMARY.md) · [B0-BATTERY-PHYSICS-AUDIT](B0-BATTERY-PHYSICS-AUDIT.md) · [B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN](B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md) · existing architecture: [03-ARCHITECTURE](03-ARCHITECTURE.md)

## 1. Layers as they exist

```text
spec/                    parameters (with units and provenance), model specs, fixtures, hardware registry JSON
   │                     (single source of truth; generated files guarded by "is current" tests)
   ├── packages/core     TypeScript engine, zero runtime dependencies: L1 mission engine, EPS L2 (incl.
   │                     battery-ecm), thermal networks, survival, estimation, hardware registry generator
   └── python/cubesat_twin   independent Python reference (standard library), same specs and fixtures
packages/three           rendering only (React Three Fiber): CubeSat, HardwareStage, Assemblies (BatteryPack),
                         Board (layout-generated PCBs); reads state, computes no physics
packages/experience      UI: Hardware Explorer (tree, inspector, schematic), lessons, Keynote, Eclipse Survival
                         (flagship), design system; runs the engine in a Web Worker
apps/web                 Vite app, prerendered routes, static output (apps/web/dist)
apps/mac                 Mac app that bundles the static output and serves it on 127.0.0.1
                         (apps/windows: the same for Windows, deferred and unbuilt, D27)
release / host           static hosting with routing rules in vercel.json; embedded snapshot in the
                         separate EV.ENGINEER host repository (scripts/sync-to-autonomousev.mjs)
```

There is **no server, no API, no database, no job queue and no authentication** in this repository. Every computation runs in the browser (Web Worker) or in local scripts. The embedding host has its own login gate for its route; the standalone site and the desktop apps are open.

## 2. How battery state flows today

**Mission engine path (L1).** `useSimulation(params)` posts the mission parameters to a pool of module Web Workers (`packages/experience/src/useSimulation.ts` → `simulation.worker.ts`), which run `simulate()` and return the whole trajectory (`SimulationResult`: samples with `soc`, `energyJ`, flows, mode, temperature, events, ledger, metrics). Charts, the inspector's ENGINE telemetry (`engineTelemetry()` in `hardware/model.ts`) and the 3D power flow (`flowsAt()` in `SpacecraftStage.tsx`) all read the same trajectory at a time `t`. This is already the brief's "single authoritative state" pattern (brief §11) for one run: physics computed once, independently of frame rate; rendering and charts sample it.

**Lesson path (L2).** Lessons call `battery-ecm.ts` functions directly (synchronously, small runs) and hold their own state. There is no shared L2 state between pages and none between the lessons and the mission engine.

**Clock.** `packages/experience/src/learn/lab.ts` provides `usePlaybackClock` and `ClockTimeline` (play, pause, scrub over a precomputed trajectory, eclipse bands). There is no stepping solver clock (start/pause/resume against a running solver), no wall-clock versus simulation-time display and no solver-progress reporting: brief §11 gaps.

## 3. Reuse candidates (brief §2.2 order)

| Need (brief) | Existing implementation | Reuse verdict |
| --- | --- | --- |
| Hardware registry, IDs, hierarchy | `packages/core/src/hardware/registry.ts` → `spec/hardware/ct-ref-3u.hardware.json`; Python loader `python/cubesat_twin/hardware.py` | **Reuse**; add model links and completed nets through the generator, never by hand |
| 3D battery geometry | `BatteryPack` (`packages/three/src/hardware/Assemblies.tsx`), battery board via `Board.tsx`, layout constants `BATTERY_CELLS` | **Reuse unchanged**; multi-pack test bench instantiates the same components |
| Views: explode, local explode, X-ray, cutaway, internals, isolate, power flow, thermal tint | `CubeSat` props (`explode`, `localExplode`, `xray`, `cutaway`, `revealInternals`, `isolate`, `flows`, `uniformColor`) with cached material variants | **Reuse**; battery overlays added as optional props, never by rebuilding the scene |
| Engineering Inspector | `packages/experience/src/hardware/Inspector.tsx` (15 tabs in 4 groups) | **Reuse; no second inspector**. Battery-specific content enters through registry fields and a telemetry provider |
| Hardware tree, search, selection bus, deep link | `HardwareTree.tsx`, `model.ts` (`useHardwareSelection`), URL hash in `HardwareExplorer.tsx` | **Reuse**; deep links `#battery…` must keep working on `/hardware` |
| Schematic view | `Schematic.tsx` (generated from nets) | Reuse after the netlist is completed (inventory §6) |
| Charts | `LineChart` in `ui/primitives.tsx`; flagship charts | Reuse; add cursor, zoom and pan where missing |
| Playback clock and timeline | `learn/lab.ts` | Reuse for replay; extend for live solver progress |
| Value provenance chips | `V`, `Badge` with `Source = "ENGINE" \| "SPEC" \| "SYNTHETIC" \| "MEASURED" \| "ILLUSTRATIVE"` | **Extend**, mapping to the brief's SIMULATED / EMULATED / MEASURED / ESTIMATED / REPLAYED (plan §3.6) |
| Virtual sensors | `sensors.ts` (NTC → divider → ADC chain with stated parameters), sensor noise and bias in `ecm-estimation.ts` | Reuse for battery thermistors and shunt |
| SOC estimation | `ecm-estimation.ts` (Coulomb, OCV inversion, EKF) | Reuse in emulation and connected modes |
| Configuration import and export | `flagship/config.ts`: `validateImport()` (JSON), `samplesCsv()` (CSV) | Reuse the patterns (validation, provenance header) for the battery dataset schema |
| Fixtures with solver versions | `scripts/generate_battery_fixtures.py`, `spec/fixtures/battery-ecm.json` | Reuse the pattern for PyBaMM-backed fixtures |
| Engine coupling hooks | `simulate()` options `coupling.pvFactor`, `coupling.batteryExtraOhm` (used by lesson 24) | The natural seam for a versioned battery adapter in Eclipse Survival (plan B5) |
| Model versions | `simulate.ts` model map (`"battery.energy.l1": "1.0.0"`), model spec front matter | Reuse; every battery model gets an ID and version |
| Seeded randomness | `prng.ts` (xoshiro128**) | Reuse for deterministic emulation faults |
| Packaging and hosting | static build; desktop apps serve it locally; `app.config.json` + `scripts/package.mjs` | Constrains where a Python service can run (§5) |

## 4. Gaps against the brief's architecture (§19)

| Brief boundary | Exists? | Note |
| --- | --- | --- |
| Hardware registry | Yes | See inventory |
| Parameter registry | Partly | Parameter files with provenance exist; no registry of **parameter sets** (chemistry, source, version, valid ranges, calibration status, supported models) |
| Battery configuration | No | Pack fixed at 2S1P, one pack |
| Physics model adapters | Partly | L1 and L2 in TypeScript and Python; PyBaMM offline only |
| Pack topology, circuit solver | Partly | 2S series only (`runPack`); no parallel, no pack-of-packs |
| Thermal model | Yes (spacecraft), partly (battery) | Battery node exists in lesson 24 only |
| BMS state machine | Partly | Modes idle / charging-CC / charging-CV / discharging / fault; no initialization, standby, balancing-as-state, isolated, recovery states |
| Virtual sensor layer | Partly | NTC chain, noise and bias exist; no shunt quantisation, no sampling, delays or dropouts |
| Simulation clock | Partly | Playback of precomputed runs only |
| Experiment execution | Partly | Fixed lesson procedures and the flagship; no experiment definitions |
| Telemetry streaming | No | Whole trajectories only |
| Data import/export | Partly | Configuration JSON and samples CSV for the flagship; no measured-dataset import |
| State estimation | Yes (lesson scope) | EKF exists |
| Model calibration | Partly | `fit.ts` (linear least squares by Householder QR, for data-driven and hybrid lessons) and the lesson-level model identification exist; no calibration/validation workflow with separated datasets |
| Spacecraft integration | Yes (L1) | No versioned subsystem contract |
| Physical connectivity | No | Correctly absent |
| Python service, API, jobs | **No** | New tier; see §5 |
| Experiment ownership, dataset access, rate limits, audit log | No | Needed only once a service exists (brief §23) |

## 5. Deployment constraint: there is nowhere to run Python today

The brief asks for "a dedicated Python service" with PyBaMM. Everything that ships today is static: the hosted site, the embedded host snapshot and the two desktop apps. Introducing a service changes the deployment architecture (brief §2.1: "Existing deployment architecture" is to be preserved). Options, for decision BD-01:

| Option | What runs where | Pros | Cons |
| --- | --- | --- | --- |
| A. Local research service (recommended first) | PyBaMM service runs on the researcher's machine (or a lab server) and the browser or desktop app connects to it by URL; everything else unchanged | No change to hosting; no public compute; data stays local; works with the desktop apps | Each researcher installs Python and PyBaMM (pinned); the hosted site shows high-fidelity models as "not connected" |
| B. Hosted service | A server behind the hosted site | One URL for everyone | New infrastructure, authentication, ownership, quotas, cost, security review (brief §23); changes the deployment architecture |
| C. No service; fixtures only | PyBaMM runs offline to produce versioned result sets; the browser replays them | No new tier at all | No user-defined high-fidelity runs |

In every option the **browser keeps the L2 ECM as the interactive, real-time model** (it already runs in microseconds per step), so the Digital Twin works offline and in the desktop apps; PyBaMM adds fidelity when available and is disclosed when not.

## 6. Rendering stability (brief §21)

The 3D layer already follows the brief's rendering rules: cached material variants for X-ray and cutaway (`CubeSat.tsx`), geometry built once in `useMemo` and disposed on unmount (`BatteryPack`), instanced repeated parts (welds, pins), camera near/far sized to the largest exploded layout (`HardwareStage.tsx`), adaptive DPR and economy shading, transparent heater film with `depthWrite: false`. The flicker root causes and fixes are documented in [19-ENGINEERING-FIDELITY-AND-RENDERING-STABILITY](19-ENGINEERING-FIDELITY-AND-RENDERING-STABILITY.md) §5.

B0 re-ran the flicker probe on the hardware scenes ([evidence/b0/flicker-baseline.json](evidence/b0/flicker-baseline.json)): assembled 0 ppm static / 13 ppm turntable, exploded 26 ppm, X-ray + internals 43 ppm, cinematic 53 ppm, EPS cutaway 172 ppm, resize 0, play orbit with power flow 0; no flashes and no blank frames. These match the post-fix values of doc 19 (13 / 26 / 43 / 54 / 174 / 0 / 0), so the hardware view is stable at its documented state. The probe has no battery-selected scene; one is added in B3 before any battery overlay ships.

Rules the Digital Twin must keep: telemetry updates change uniforms, transforms or overlay materials only; no scene rebuild per update; React UI state separate from the per-frame state; stable keys for pack instances (pack index, not array position); the same `BatteryPack` geometry in the Explorer and the twin.

## 7. Responsive behaviour

Breakpoints in use: Hardware Explorer `max-width: 1100px` (the three-column workspace becomes one scrolling column: the 3D stage at 58 vh, the toolbar scrolls sideways, the tree and inspector switch in one panel) and `520px`; design system `640`, `760`, `1040`, `1180`, `1360`, `1400px`, `hover: none`, `forced-colors`, `prefers-reduced-motion`. The battery views pass the B0 browser baseline on iPhone, iPad, Android phone and tablet and desktop engines ([B0-REGRESSION-BASELINE](B0-REGRESSION-BASELINE.md) §4). The twin's workspace reuses these breakpoints rather than adding new ones.

## 8. Conventions the twin must follow

- Parameters: one JSON file per scope with `value`, `unit`, `source` (`assumption | cited | derived | measured`) and `note`; generated files guarded by an "is current" test.
- Models: a spec in `spec/models/<id>.md` with front matter (id, version, assumptions, inputs, outputs, numerical method, limitations, verification status, validation status, references); TypeScript and Python implementations agree through shared fixtures.
- IDs: kebab-case assemblies, `<board>:<refdes>` parts, `<id>#<feature>` internal construction, `phen:` phenomena, `sys:` subsystems ([H0-COMPONENT-REGISTRY](H0-COMPONENT-REGISTRY.md) §3).
- Evidence under `documentation/evidence/<phase>/`; phase documents prefixed by workstream and phase (here `B0-`).
- No new runtime dependency in `packages/core` (zero-dependency rule); UI dependencies only when a verified gap exists.
