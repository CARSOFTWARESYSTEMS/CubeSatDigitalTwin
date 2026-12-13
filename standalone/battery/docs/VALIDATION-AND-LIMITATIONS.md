# Verification, validation and limitations

## What is verified (does the code solve its equations correctly?)

`npm test` runs the battery engine's own tests and the guide's integrity tests. Among them:

- **Cell step**: the exact first-order RC update against its closed-form pulse response; one long step equals many
  short ones to 1e-12; the OCV integral is exact for the tabulated curve.
- **Energy ledger**: chemical energy released = energy at the terminals + heat in R0 and R1 + energy stored in the RC
  pairs + balancing losses, closed to numerical precision for discharge, CC/CV charge and pulse runs.
- **BMS**: over- and under-voltage, over-current and temperature limits with their hysteresis and latching; the
  under-voltage cut-off located within 1e-6 s; CC/CV charge to 4.2 V terminating at C/20; balancing never while
  discharging.
- **Parallel network**: Kirchhoff's current law at the bus and equal terminal voltage (KVL) for every connected pack,
  against closed-form linear networks and stated tolerances; isolation of a protected pack and redistribution of its
  current; deterministic ordering of simultaneous protection events.
- **Circuit**: current flows only on conducting branches; documented, inferred and unspecified connections are kept apart.
- **Export**: CSV and JSON round-trips carry the run record (model, parameters, protocol, solver).
- **Estimation, ageing and fitting**: the extended Kalman filter converges from a wrong start and is consistent (NEES);
  the ageing laws reproduce their stated reference values; least squares recovers exact polynomials and refuses
  ill-posed problems.
- **Guide**: every lesson exists, its source files exist, its citations resolve, its code excerpts are the current
  source, and the numbers its text quotes (eclipse fraction, time constants, BMS thresholds) come from the engine.
- **Datasets**: each sample dataset is regenerated and compared with the shipped file.

Lesson 35 runs seven comparable checks live in the browser.

## What is not validated (are they the right equations for a real battery?)

**Nothing in this package is experimentally validated.** No measurement of the CT-REF-3U battery exists: the cells,
their parameters and the pack are a reference design's assumptions (documented in `documentation/` and in
`packages/core/src/eps/parameters.ts`). The open-circuit voltage curve is a representative Li-ion shape computed from
a published parameter set (Chen2020), not the curve of the reference cell. Validation needs measured data from an
identified battery, a documented test procedure, calibrated instruments and acceptance criteria agreed in advance
(lessons 36–38).

## Limitations of the models

- One RC pair per cell, isothermal: temperature is an input that sets only the BMS limits (lesson 16's heating
  estimate is an educational first-order calculation).
- R0, R1 and C1 are constant in the twin (lesson 18's aged and cold cell is a separate parameter adjustment); no
  hysteresis of the open-circuit voltage, no self-discharge, no entropic heat.
- Ageing (lesson 18) is an empirical capacity-fade law with representative coefficients, not a fitted model.
- The multi-pack bench is virtual: P2–P4 are further instances of the same design on an ideal bus; no wiring,
  connector resistance or approved parallel configuration of the spacecraft is implied.
- FET body diodes, the fuse curve and strip resistances are not modelled.
- The PyBaMM experiment uses a published reference cell, not the CT-REF-3U cell.
- No physical battery, sensor, BMS firmware or telemetry link is connected; the telemetry contract (lesson 23) is a
  draft, and nothing in the package can command a battery.

The full list, with the reasoning behind each assumption, is in `documentation/B0-ASSUMPTIONS-AND-LIMITATIONS.md`.
