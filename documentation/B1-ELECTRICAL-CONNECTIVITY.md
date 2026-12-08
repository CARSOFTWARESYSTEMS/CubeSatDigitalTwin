# B1 · Electrical connectivity correction report

Workstream B, gate B1 · 8 December 2026 · Status: implemented and tested. Correction C-01 of the B0 plan, authorized by decision D28 (BD-03).

Source of truth: [packages/core/src/battery-twin/circuit.ts](../packages/core/src/battery-twin/circuit.ts), published to [spec/hardware/ct-ref-3u.battery-circuit.json](../spec/hardware/ct-ref-3u.battery-circuit.json) (freshness-tested). Tests: `packages/core/src/battery-twin/circuit.test.ts` (11).

## 1. What was wrong (B0 inventory §6)

The registry's nets did not close the pack's power path: the nickel strips carried no nets (so the two cells were electrically separate), the fuse input (`CELL2_P`) never met cell B2's positive (`CELL2`), the cell stack never reached the shunt and protection FETs, and the FET gate nets existed only on U1.

## 2. What changed

1. **Registry** (`registry.ts` → regenerated `ct-ref-3u.hardware.json`; only the three strip records changed): `battery/strip-1` nets `CELL1, CELL2_N` (documented by its name "Series link B1+ → B2−"); `battery/strip-2` nets `CELL1_N, BMS_SNS` and `battery/strip-3` nets `CELL2, CELL2_P`, whose board ends are **inferred** and say so in their role text. No part, value, net name or ID was added or changed.
2. **Battery circuit v1**: a separate, classified description with five layers kept apart: **power** (16 two-terminal branches), **control** and **sense** (12 signal links), **thermal** (4 links), **mechanical** (6 links), plus the list of what is **unspecified** (8 items).

## 3. Connection classes

| Class | Meaning | Count |
| --- | --- | --- |
| documented | Stated by the reference design: registry nets, documented interfaces, a part's name or role | power 14, signals 7, thermal 3, mechanical 6 |
| inferred | Deduced from the reference design; each carries its evidence | power 2 (strip-2 and strip-3 board ends), signals 5 (U1 stack-bottom sense on `BMS_SNS`; U1 → Q1 via `CHG_G`; U1 → Q2 via `DSG_G`; U1 → Q3, Q4 balancing gates, no net named), thermal 1 (heater over B2) |
| unspecified | Not documented; never used for current flow | U1 part and pins · Q1/Q2 ratings and body diodes · Q3/Q4 gate nets · **flight sensing path of RT1/RT2** (they reach only the ground-test connector J1) · thermistor reference node · strip and weld resistance · fuse characteristics beyond 5 A · which FET blocks which direction when one is open |

## 4. The main loop

Pack negative to pack positive, derived by search over conducting branches (never listed by hand):

`GND —Q2— Q_MID —Q1— PACK_N —R1— BMS_SNS —strip-2— CELL1_N —B1— CELL1 —strip-1— CELL2_N —B2— CELL2 —strip-3— CELL2_P —F1— VBAT`, closed by the EPS through stack header J901 (`IF-PWR-005`).

Balancing bleeds across each cell only (R2 + Q3 across B1, R3 + Q4 across B2). The heater is a separate EPS-supplied circuit (`LSW5` → HTR1 → GND). The decoupling capacitor C1 is not a DC path.

## 5. Verified properties (tests)

- Only existing registry records and existing net names are used; documented power branches match their part's registry nets exactly.
- Every documented or inferred connection states its evidence; no unspecified connection is used.
- With both protection FETs on and the fuse intact, the loop is closed through both cells and the path is a chain from GND to VBAT.
- Opening Q1 (charge FET), opening Q2 (discharge FET) or a blown fuse each interrupts the path.
- The capacitor and the balancing bleed are not treated as a pack path; a bleed is active only with its switch on, across its own cell.
- The heater is not part of the pack loop.

## 6. Use in the product

The Battery Digital Twin's circuit view draws current only on branches that `currentPath()` and `balancingPaths()` report as conducting in the run's FET and balancing state at the selected time; open switches are drawn open, inferred connections dashed, signal links never as current. Overlays on the 3D model (brief §7, §13) remain a B3 item and will use the same functions.
