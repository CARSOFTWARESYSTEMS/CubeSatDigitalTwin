---
id: buck-mppt.l2
name: Synchronous buck MPPT converter (switching and averaged) with perturb-and-observe tracking
version: 1.0.0
intended_use: Converter waveforms, ripple, loss breakdown and efficiency of one solar-face MPPT channel; input-voltage operating point for the L2 power path; perturb-and-observe tracking studies
assumptions: [continuous conduction with synchronous rectification (the inductor current may reverse at light load), MOSFETs as R_DS(on) switches with constant-drop body diodes during dead time, linear inductor without core loss, nominal capacitances without DC-bias derating, output capacitor ESR only, input capacitor ideal, high-side hard-switching loss ½·v_in·i_L·t at each edge (overlap approximation), low-side edges lossless (zero-voltage), gate drive from the auxiliary rail, load is a Thevenin source (battery EMF and resistance, or a resistor), voltage loop settles within one P&O period (quasi-static tracking)]
inputs: {source: ideal or Thevenin voltage, or a PV string (pv.single-diode.l2), duty: '-', load: {V_L: V, R_L: ohm}}
outputs: {waveforms (i_L, v_sw, v_out, v_in), means, ripple, loss breakdown per part, efficiency, energy ledger per period, operating point at a commanded input voltage, P&O trace and tracking efficiency}
parameters: {mppt: spec/parameters/eps-l2.json, battery: spec/parameters/eps-l2.json}
numerical_method: switching model integrated with RK4 (32 sub-steps per conduction interval, 4 per dead time) with the energies as extra states; periodic steady state by shooting (Newton on x0 − Φ(x0), finite-difference Jacobian); averaged steady state by damped Newton; operating point at an input voltage by bisection on the inductor current
operating_range: {f_sw: 500 kHz design point, duty: (0, 1 − 2 t_d f_sw), i_L: up to the 2 A saturation flag (not enforced)}
limitations: [no core loss or inductor saturation, no DC-bias capacitance derating, no reverse recovery, no gate-driver or controller dynamics (the voltage loop is ideal), no thermal coupling of losses yet (L2 thermal, H4), P&O is quasi-static]
verification: {status: G2 verified 2026-12-06 (TypeScript and Python test suites against ngspice 47 reference circuits and analytic CCM results), cases: [ngspice conduction-loss buck at three operating points, analytic inductor and capacitor ripple, averaged vs switching means, per-period energy closure for ideal, Thevenin and PV sources, MPP operating point power balance, P&O oscillation and tracking efficiency, P&O local trap under partial shading, tracking vs irradiance ramp rate, cross-runtime agreement]}
validation: {status: none}
references: [UPSAT, ISIS-ICEPS2, NGSPICE]
---

# Synchronous buck MPPT converter (L2)

Implements [H0-BEHAVIORAL-MODEL-STRATEGY §4.2](../../documentation/H0-BEHAVIORAL-MODEL-STRATEGY.md) for one face channel of the EPS board (registry parts: input capacitors C101/C102, high-side Q101, low-side Q102, gate driver U101, inductor L101, output capacitors C103/C104, shunt R101, ORing switch Q103). TypeScript `packages/core/src/eps/buck.ts`; Python `python/cubesat_twin/eps/buck.py`; parameters in `spec/parameters/eps-l2.json` (`mppt`), sized in [H0-REFERENCE-HARDWARE-ARCHITECTURE §5.2](../../documentation/H0-REFERENCE-HARDWARE-ARCHITECTURE.md).

## Circuit and states

State x = [v_in, i_L, v_C]. The output node is v_o = v_C + ESR·i_C; the load sees v_o through the output path R_out (shunt 20 mΩ + ORing 20 mΩ) and is a Thevenin source (V_L, R_L): a battery, or a resistor with V_L = 0.

| Interval (in order) | Length | v_sw | Current from C_in |
| --- | --- | --- | --- |
| High side on | D·T | v_in − i_L R_hs | i_L |
| Dead time | t_d | −V_bd if i_L ≥ 0, else v_in + V_bd | 0, or i_L if i_L < 0 |
| Low side on | (1 − D)·T − 2 t_d | −i_L R_ls | 0 |
| Dead time | t_d | as above | as above |

```
L di_L/dt   = v_sw − i_L R_dcr − v_o
C_out dv_C/dt = i_L − i_load,           i_load = (v_o − V_L)/(R_out + R_L)
C_in dv_in/dt = i_src(v_in) − i_hs      (ideal source: v_in fixed)
```

High-side edges cost ½·v_in·max(i_L, 0)·t_r at turn-on and ½·v_in·max(i_L, 0)·t_f at turn-off; the energy is removed from C_in (from the source when it is ideal), so the ledger closes. Gate drive 2·Q_g·V_g per period comes from the auxiliary rail and enters the efficiency η = P_out/(P_in + P_gate).

## Switching model

Each interval is integrated with RK4 (32 sub-steps per conduction interval, 4 per dead time) on the extended state [x, E_src, E_load, E_hs, E_ls, E_body, E_dcr, E_esr, E_out]; with a PV source, i_src(v_in) is the string current at v_in (warm-started Newton, `pv.single-diode.l2`). **Ledger per period:** E_src − E_load − ΣE_loss − ΔE_stored = residual, with E_stored = ½C_in v_in² + ½L i_L² + ½C_out v_C².

**Periodic steady state** by shooting: Newton on g(x₀) = x₀ − Φ(x₀), where Φ is the one-period map, with a finite-difference Jacobian (2 or 3 states) and a fallback to plain iteration; it converges in a few iterations from the averaged steady state. The underdamped output LC (f₀ ≈ 7.6 kHz, decay time ≈ 2L/R ≈ 0.3 ms) would otherwise need thousands of periods.

## Averaged model

```
⟨v_sw⟩ = D v_in − i_L (D R_hs + d_ls R_ls) + d_dt v_body,   d_dt = 2 t_d f_sw, d_ls = 1 − D − d_dt
ΔI_L   = (v_in − i_L (R_hs + R_dcr) − v_o) D T / L
I_rms² = i_L² + ΔI_L²/12
losses: HS D·I_rms²·R_hs; LS d_ls·I_rms²·R_ls; body d_dt·V_bd·|i_L|; inductor I_rms²·R_dcr; ESR ΔI_L²/12·ESR;
        output path i_load²·R_out; edges ½ v_in [(i_L − ΔI/2)⁺ t_r + (i_L + ΔI/2)⁺ t_f] f_sw; gate 2 Q_g V_g f_sw
input current: ⟨i_hs⟩ = D i_L (+ d_dt i_L when i_L < 0) + (ripple parts of conduction + ESR + edges)/v_in
```

The ripple and edge terms are drawn from the input so P_in = P_out + losses holds exactly at steady state (test: 1e-9). **Operating point at an input voltage** (the MPPT voltage loop holds v_in): for a candidate i_L the duty follows from the inductor balance and the input current from the expression above; bisection on i_L matches the source current.

Analytic CCM checks: ΔI_L = V_in D(1 − D)/(L f_sw), ΔV_C = ΔI_L/(8 f_sw C_out) (+ ESR term), CCM/DCM boundary I_out = ΔI_L/2 (reported; the synchronous converter stays in forced CCM).

## Perturb and observe

The classic hill-climbing tracker, as used in software in UPSat [UPSAT] and in a commercial benchmark EPS [ISIS-ICEPS2] (paraphrased; no design data copied). Every `perturbPeriod` (10 ms) the controller reads P = v·I at the commanded string voltage, reverses the perturbation direction when P fell, and steps the command by `perturbStep` (0.1 V). The voltage loop is assumed to settle within the period (quasi-static). Tracking efficiency = Σ P_pv / Σ P_mpp. P&O is a local search: from the high-voltage side under partial shading it settles on the nearest local maximum, which the tests show and the lab will display.

## Results at the design point (reference parameters, BOL string at 1367 W/m², 28 °C, battery 7.4 V)

| Quantity | Value |
| --- | --- |
| String MPP | 14.466 V, 0.504 A, 7.291 W |
| Duty at the MPP | 0.523 |
| Converter efficiency (incl. gate drive and output path) | 96.3 % |
| Largest losses | inductor DCR, edges, output path, gate drive |
| P&O tracking efficiency (steady sun, 0.1 V step, 2 s from 15.5 V) | 99.7 % |

## Verification

| Case | Reference | Bound | Achieved |
| --- | --- | --- | --- |
| Conduction-loss buck, 14.5 V / D 0.52 / 7.4 V; 16 V / 0.40 / 6.2 V; 12 V / 0.70 / 8.2 V: mean i_L, mean v_out, i_L ripple, v_out ripple, efficiency (switching and averaged) | ngspice 47 transient of the same circuit (`spec/ngspice/buck-*.cir`, ideal switches, Gear-2, 1 ns step limit, 4 ms) | means 0.5 %, ripple 2 %, efficiency 1 pp | means ≤ 2e-5, i_L ripple ≤ 1e-6, v_out ripple ≤ 5e-4, efficiency ≤ 0.002 pp |
| PV string I–V (uniform, two half-shaded, hot staircase) | ngspice DC sweep of the equivalent circuit (`spec/ngspice/pv-string-*.cir`) | 2 µA | ≤ 1 µA |
| Inductor and capacitor ripple, three operating points, ESR 0, resistive load | analytic CCM | 2 % | — |
| Averaged vs switching means (v_in, i_L, v_out) with all losses, ideal and PV sources | identity of the two models | 0.5 %; efficiency 0.5 pp | — |
| Energy closure per period, ideal, Thevenin and PV sources | ledger | 1e-6 relative | ~1e-11 |
| MPP operating point: input current = string current; P_in = P_out + losses | identity | 1e-9 | — |
| P&O settles to ≤ 3 levels within 0.2 V of Vmp, tracking ≥ 99 % | property | — | — |
| P&O from 15.8 V under two half-shaded cells settles on the local maximum (tracking < 96 %) | property | — | — |
| Tracking efficiency lower for a 0.5 /s than a 0.05 /s irradiance ramp | property | — | — |
| TypeScript ↔ Python: switching steady state, averaged points (ideal, PV, at the MPP), P&O trace | `spec/fixtures/crossruntime-eps.json` | 1e-9 relative | — |

ngspice evaluates V_t with its own constants (k/q = 8.6173311e-5 V/K against 8.6173333e-5 for SI 2019, measured by the generator); the netlists scale the emission coefficients by the ratio so that n·k·T/q matches. Regenerate: `python3 -I scripts/generate_ngspice_fixtures.py` (needs ngspice on PATH; about 25 s).

## Credibility card

- **Level:** B3 (component and subsystem); B4 through the L2 power path (H2 step 6).
- **Verification:** G2 (two runtimes; ngspice and analytic references).
- **Validation:** none. The component values are representative class values (assumptions in the parameter file), not a measured board.
- **Use:** teaching the converter physics and design exploration. Not a design tool for a flight converter (no parasitics, layout, control-loop or EMI model).
