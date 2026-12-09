---
id: battery.network
name: Multi-pack bench network (parallel, one to four packs)
version: 1.0.0
intended_use: Engineering study of one to four complete CT-REF-3U packs operated in parallel on a virtual laboratory bench (Battery Digital Twin gate B2)
implementation: packages/core/src/battery-twin/network.ts (+ network-export.ts)
verification: {status: tested 2026-12-09, tests: [packages/core/src/battery-twin/network.test.ts, packages/core/src/battery-twin/network-export.test.ts]}
decision: D28 (BD-07), D29
---

# Multi-pack bench network

One to four **complete packs** (two cells in series, one BMS each) connected in **parallel** to one common bus. P1 is the CT-REF-3U pack; P2 to P4 are further instances of the same reference design placed on a **virtual laboratory bench**, not in the spacecraft. The bench is a study configuration, not an approved wiring design.

Every pack keeps the single-pack physics of `battery.thevenin.l2` (spec/models/battery-ecm.md) unchanged: `cellStep` (exact constant-current step of the Thevenin 1-RC cell), `bmsEvaluate` (faults with hysteresis, FETs, mode), the balancing rule and the constant-voltage rule of `runPack`. With one pack the bench reproduces the single-pack runner bit for bit (test "single-pack regression"); the interface keeps running the single-pack runner for one pack.

Sign convention: current and power positive in discharge (out of a pack into the bus; from the bus into the load).

## 1. Unknowns and equations

Per solver step of length h each connected pack k carries a branch current I_k that is **held constant over the step** (the zero-order hold the single-pack runner already uses for the pack current and the balancing bleed). The unknowns are I_k and the bus voltage V_bus.

- **KCL**: Σ_k I_k = I_bus, the bus current requested by the protocol (current mode), or the bench charger's constant-voltage condition (§3).
- **KVL**: V̄_k(I_k) = V_bus for every connected pack, where V̄_k(I) = (1/h) Σ_cells ∫ V_cell dt is the **step-average terminal voltage** of pack k over the step at branch current I. Cell currents are I plus the cell's held balancing bleed (`runPack`'s rule, unchanged).

V̄_k accounts for each cell's SOC trajectory through the piecewise-linear OCV, its R0 drop and the exact evolution of its RC polarisation state from the state at the step start. Total current is never divided by the number of packs and voltages are never averaged across packs: identical packs share equally only because the equations give that answer.

Because KVL holds for the step average, pack k's terminal energy over the step, I_k ∫V_k dt = I_k V̄_k h, equals I_k V_bus h. Summed over the packs, Σ_k I_k V_bus h = V_bus I_bus h: the bus balances exactly.

**Evaluation of V̄_k.** The solver evaluates V̄ in a cancellation-free form of the same closed-form expression: mean OCV over the SOC interval piece by piece across table nodes (exact for the piecewise-linear table), minus I R0, minus the closed-form mean of v1. `cellStep`'s ∫V dt computes the mean OCV as (U(s0) − U(s1))/I, which loses digits at small currents (about 2·10⁻¹¹/(I h) V); both agree to 10⁻⁹ V in the tested range (test "step-average cell voltage"). State updates and ledgers always use `cellStep`.

## 2. Bench assumptions (recorded in every run as `assumptions`)

1. Virtual laboratory bench; P2–P4 are not in the spacecraft; not an approved wiring design.
2. Parallel only; one common bus with **zero interconnect resistance** (not specified). Series connection is rejected with a message (`validateNetworkConfig`).
3. **Isolation.** A pack is connected while both protection FETs are closed. With either FET open it carries **no current in either direction**. The circuit (battery circuit v1) leaves FET ratings, body-diode characteristics and direction-specific protection behaviour unspecified; conducting through an open FET would invent them, so the bench limits the model instead. (The single-pack runner gates the current by direction; that behaviour is kept for one pack and not extended to the bench.)
4. **Reconnection** only when the pack's own BMS state machine releases every fault (threshold hysteresis). The under-voltage fault releases only under charge current, which an isolated pack never receives: an under-voltage-isolated pack stays isolated for the rest of the run. Over-current faults latch. Temperatures are constant inputs, so temperature faults never release. No contactor, precharge circuit, isolation device or ideal-diode controller is modelled.
5. **Bench charger** (CC/CV request): constant current of 1.4 A × connected packs; constant voltage holding the highest cell of any connected pack at 4.2 V at the start of every 1 s sub-step; ends when the bus charge current falls below 0.14 A × connected packs. With one pack these are exactly the single-pack runner's rules.
6. **Per-cell temperature.** Each pack's BMS compares over-temperature with its hottest cell and cold-charge blocking with its coldest cell (thermistor placement not specified). The model is isothermal: temperature is an input, never computed; heat generation is reported separately (W, J).
7. **Balancing** follows the bench request as in the single-pack model: none during a bench discharge; an isolated pack may balance.
8. Protection thresholds are a research configuration (spec/parameters/eps-l2.json `bms`), not values of a specific BMS IC.
9. **Seeds.** Pack n's cell spread uses seed 20261206 + (n − 1); P1's cells are therefore the single-pack twin's. `identical` uses no spread.
10. Per-cell overrides (capacity, R0, initial SOC, temperature) are **user-defined research inputs**, recorded as such; no state of health or degradation is inferred.

## 3. Algorithm and update order (one step)

1. **Request.** Read the protocol at t. A CC/CV request starts the charger (`charge-start`); any other request ends a charge. A bench discharge disables balancing (rule 7). Bleed currents of every pack are fixed from the step-start state.
2. **Isolated packs.** Each pack isolated at the step start evaluates its BMS at zero current; a release reconnects it from this step (`reconnected`).
3. **CV termination** (constant-voltage phase only, before the BMS as in the single-pack runner): solve the bus; if the bus charge current is below the termination limit, end the charge (`charge-terminated`) and use the full solver step.
4. **Solve and protect.** Solve the bus for the connected set. Evaluate every connected pack's BMS **on its own branch current** and its cell voltages under its cell currents, in pack order. Packs that opened a FET are isolated (`isolated`), the bus is **re-solved** and the currents redistributed; repeat until no further pack opens (at most one pass per pack, so it always terminates). If no pack remains: `all-packs-isolated`; the requested current is reported as unserved.
5. **Crossings.** If within the step a connected pack's highest cell reaches 4.2 V in CC (`cv-reached`), a charging cell reaches the over-voltage threshold, or a discharging cell reaches the under-voltage threshold, the crossing is located by **bisection to 1 µs with the bus re-solved at every trial length**, and the step is shortened to it.
6. **Step.** Every cell of every pack advances with `cellStep` at its held current. Pack ledgers accumulate exactly as in the single-pack runner; the bus ledger accumulates per step (§5).
7. **After a crossing.** `cv-reached` starts the CV phase; otherwise every connected pack's BMS evaluates its end-of-step voltages (events at the crossing time). Redistribution follows in step 4 of the next step, at the same instant.

**Simultaneous events** are deterministic: packs are always evaluated in index order, all events at one instant carry the same time stamp and appear in pack order; identical inputs give byte-identical runs.

**Constant voltage with several packs.** For each connected pack the single-pack CV current I_k^cv (holds its highest cell at 4.2 V under its own current) and the bus voltage at which it would carry it, V_k* = V̄_k(I_k^cv), are computed. The bench bus voltage is V_bus = min_k V_k*: the binding pack carries exactly I_k^cv, every other pack solves V̄_j(I_j) = V_bus with I_j ≥ I_j^cv, so no cell exceeds 4.2 V at a sub-step start. A pack may discharge into the bus during CV if its voltage is above the others'.

## 4. Solver and convergence

Newton iteration on the branch equations with an exact linear network solve per iteration: linearise V̄_k ≈ c_k + s_k I (s_k < 0, analytic slope), then V_bus = (I_bus + Σ c_k/s_k) / Σ 1/s_k and I_k = (V_bus − c_k)/s_k (voltage mode: V_bus given). **KCL holds by construction in every iteration.** Converged when max_k |V̄_k(I_k) − V_bus| ≤ 10⁻¹² V; a stalled iteration (no halving of the residual in three iterations) is accepted only at or below 10⁻⁹ V; otherwise the run stops with status `solver-failure` and the message. Maximum 50 iterations. One connected pack in current mode needs no iteration (I = I_bus).

Measured on the test cases: at most 3–5 iterations; KCL residual ≤ 1.3·10⁻¹³ A; KVL residual ≤ 10⁻¹² V. **Acceptance: KCL and KVL residuals ≤ 10⁻⁹ (A, V), checked on every step of every test run.** Units: KCL residual |Σ I_k − I_bus| in A; KVL residual max_k |V̄_k − V_bus| in V.

**Zero-order hold.** Branch currents are constant within a step, so KVL holds for step averages; the instantaneous pack voltages at a sample deviate from the bus voltage by the voltage drift within one step (`maxInstantDeviationV`, about 5 mV at 5 s steps in transients, larger in the OCV knee). The discretisation error is first order in h: against the continuous-time reference (instantaneous KVL, RK4 at 5 ms) the branch-current error is 1.1·10⁻³ A at h = 5 s, 2.2·10⁻⁴ A at 1 s and 5.4·10⁻⁵ A at 0.25 s; the SOC error is below 10⁻⁷.

**Connection estimate (pre-run warning, `connectionInrush`).** Packs that start at different open-circuit voltages circulate current as soon as they share the bus. Before a run, each branch is taken as its open-circuit voltage E_k behind ΣR0 of its cells (RC branches relaxed at t = 0), with the first step's bus current I_0 applied: V = (Σ E_k/R_k − I_0) / Σ 1/R_k, I_k = (E_k − V)/R_k. If a branch exceeds its over-current threshold in its direction (4 A discharge, 2 A charge), the interface warns that packs trip at t = 0, naming the pack furthest beyond its threshold; otherwise a circulation above 0.5 A at no load is reported as an internal transfer. This is an estimate for the warning only; the run uses the step-average solution above, in which the RC branches begin to charge within the first step. The bench has no precharge or current limiting (none is specified), so a large initial imbalance trips the packs, as the run then shows (tested: the warning and the run agree for a tripping and a non-tripping case).

## 5. Energy and SOC

**Per pack** (identical to the single-pack ledger): chemical = terminal + R0 heat + R1 heat + RC stored + balancing, closed to rounding.

**Bus** (per step, from the packs' exact terminal energies e_k = I_k ∫V_k dt):

| Quantity | Definition |
| --- | --- |
| `packOutJ`, `packInJ` | Σ over steps of Σ_k max(e_k, 0) and Σ_k max(−e_k, 0) |
| `internalTransferJ` | Σ over steps of min(out, in): energy moved pack to pack, never external |
| `deliveredJ`, `receivedJ` | Σ over steps of max(±V_bus I_bus h, 0): to the external load, from the bench charger |

Identities checked in every test: Σ_k terminal = delivered − received (bus closure); out = delivered + internal; in = received + internal. Resistive losses are counted once, inside the pack ledgers (the bus has no resistance). Aggregate = sum of the pack ledgers.

**SOC quantities.** The L2 pack SOC (lowest cell, charge-based) is kept per pack (`socLimiting`). Bench quantities are named separately and never replace it:

| ID | Name | Definition |
| --- | --- | --- |
| `socBench` | Bench charge SOC | Σ_k (charge pack k can deliver before its first cell is empty) ÷ Σ_k (its smallest cell capacity) |
| `socLowest` | Lowest pack SOC | min_k of the L2 pack SOC |
| `energySocBench` | Bench energy SOC | open-circuit energy content of all packs ÷ their full open-circuit content |
| `storedWh`, `connectedStoredWh` | Stored energy | open-circuit energy content of all packs, of the connected packs |

The three canonical energies stay distinct (spec/models/battery-quantities.md): 20 Wh mission budget, 20.16 Wh nameplate, 20.844 Wh full open-circuit content per pack.

## 6. Verification (network.test.ts)

Independent references: closed-form linear networks (affine branches, both modes); the closed-form step-average split for a resistance mismatch within one OCV segment; a continuous-time reference (instantaneous KVL, algebraic branch currents, RK4) for SOC, resistance and capacity mismatch under load and at rest; the unchanged single-pack runner for one pack (bit-identical: discharge, CC/CV, under-voltage, pulse profile, identical cells with 39 Ω) and for N identical packs (I_k = I_bus/N to 10⁻¹²; each pack's energy equals the single pack's at I_bus/N). Protection: under-voltage isolation and redistribution; redistribution cascading into over-current at the same instant in pack order; all packs isolated with the request unserved; simultaneous protection of identical packs; per-cell over- and under-temperature; no automatic reconnection after under-voltage. Charging: bench CC/CV sequence, highest cell ≤ 4.2 V (+1 mV within a sub-step), CC split between unequal packs, charge over-current of an emptier pack. Energy: every ledger identity above on every run. Connection estimate: closed-form KCL split with and without bus current; warning agrees with the run. Reproducibility: byte-identical runs; configuration-only run identifier; the JSON export's configuration reproduces the run byte for byte (network-export.test.ts). Browser to Node: the values the page exports (events, ledgers, residuals, sampled states) agree with a Node run of the exported configuration within 10⁻⁹ relative or 10⁻¹² absolute, most of them bit-identical (scripts/e2e-trace.test.ts; the JavaScript engines may differ in the last bits of `Math.exp`/`Math.expm1`).

## 7. Limitations

- Ideal bus, no interconnect or connector resistance; no bus capacitance; no precharge or current limiting at connection (the pre-run estimate warns of a trip; the run shows it); no inrush model on reconnection.
- No direction-specific conduction of a single open FET; no FET on-resistance (ideal switches, as in the single-pack model).
- Isothermal; no thermal coupling between packs or cells; no hot spots.
- One RC pair per cell; no ageing; overrides are not measured data.
- Numerically verified only; not compared with measurements of a real bench.
