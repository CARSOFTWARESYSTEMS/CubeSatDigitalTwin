---
id: pv.single-diode.l2
name: Photovoltaic cell and series string (single diode, bypass diodes)
version: 1.0.0
intended_use: Cell and string I–V and P–V curves, maximum power points, partial shading and bypass behaviour, per-cell dissipation; input to the MPPT converter (H2) and the L2 power path
assumptions: [single-diode equivalent of the triple-junction cell, one effective ideality factor, Rs and Rsh independent of irradiance and temperature, Villalva temperature law with the published BOL coefficients, photocurrent proportional to effective irradiance (cos θ and any mask applied by the caller), antiparallel Shockley bypass diode per cell without series resistance or temperature dependence, no reverse breakdown, BOL (no radiation degradation)]
inputs: {G_k: W/m2 per cell, T_k: degC per cell, I or V: string current (A) or terminal voltage (V)}
outputs: {I–V and P–V curves, local and global maximum power points, per-cell voltage, cell and bypass currents, power and bypass dissipation}
parameters: {pvCell: spec/parameters/eps-l2.json, bypassDiode: spec/parameters/eps-l2.json, string.cellsInSeries: 6}
numerical_method: five-parameter fit by damped Newton in (Rs, ln Rsh); explicit Lambert-W I(V) and V(I) through the Wright omega function (Fritsch–Shafer–Crowley iteration); cell with bypass by safeguarded Newton on a guaranteed bracket; string current at a voltage by safeguarded Newton on the monotone V(I); curves sampled by current with longest-segment refinement; maxima refined by golden section in current
operating_range: {G: [0, 1367] W/m2 (above is extrapolation), T: [-40, 100] degC as a working range for the linear BOL coefficients (outside is extrapolation), I: '>= 0'}
limitations: [no EOL/radiation degradation, no angle-of-incidence loss beyond cos θ (none cited), no reverse breakdown of a cell without bypass, no spectral or junction current-mismatch model of the three junctions, no blocking diode, Vmp and Imp temperature slopes are compared with the data sheet but not fitted]
verification: {status: G2 verified 2026-12-06 (TypeScript and Python test suites against independent SciPy fixtures), cases: [fit parameters, explicit I(V) at stated parameters, cell with bypass in forward and reverse bias, cell MPP over irradiance and temperature, six 6S string cases with local maxima, data sheet points, temperature slopes, string identities, cross-runtime agreement]}
validation: {status: none}
references: [AZUR-3G30-4x8, VILLALVA2009]
---

# Photovoltaic cell and string (L2)

Implements [H0-BEHAVIORAL-MODEL-STRATEGY §4.1](../../documentation/H0-BEHAVIORAL-MODEL-STRATEGY.md). TypeScript `packages/core/src/eps/pv.ts`; Python `python/cubesat_twin/eps/pv.py`; parameters `spec/parameters/eps-l2.json` (published from `packages/core/src/eps/parameters.ts`).

## Cell

```
I = I_ph − I_0 [exp((V + I R_s)/a) − 1] − (V + I R_s)/R_sh,      a = n k T / q
```

Explicit forms with the Wright omega function ω(x) (the w > 0 solving w + ln w = x, i.e. W₀(eˣ), which avoids forming large exponentials):

```
I(V) = (R_sh (I_ph + I_0) − V)/(R_s + R_sh) − (a/R_s) ω( ln(R_s R_sh I_0 / (a (R_s + R_sh))) + R_sh (R_s (I_ph + I_0) + V)/(a (R_s + R_sh)) )
V(I) = (I_ph + I_0 − I) R_sh − I R_s − a ω( ln(I_0 R_sh / a) + R_sh (I_ph + I_0 − I)/a )
dI/dV = −g/(1 + g R_s),   g = I_0/a · exp((V + I R_s)/a) + 1/R_sh   (the exponential taken from the cell equation, so it cannot overflow)
```

## Fit

Published BOL points at AM0 1367 W/m² and 28 °C [AZUR-3G30-4x8]: Voc 2.700 V, Isc 0.520 A, Vmp 2.411 V, Imp 0.504 A. For a stated n, I_ph and I_0 follow exactly from the short-circuit and open-circuit equations; R_s and R_sh solve the two remaining conditions (the MPP lies on the curve; dP/dV = 0 there, i.e. g/(1 + g R_s) = Imp/Vmp), after [VILLALVA2009]. Voc and Isc are therefore exact by construction and the maximum lies on the published point.

**Choice of n.** The four points and the MPP condition leave a one-parameter family in n. A solution with positive R_s and finite R_sh exists for n from about 1.2 to 2.93 (R_sh → ∞ at the upper end; the fit throws beyond it). Within that range the knee changes noticeably: between n = 1.5 and n = 2.9 the current differs by up to 74 mA at 2.62 V (between Vmp and Voc), and the temperature behaviour of the maximum changes too:

| n | R_s (Ω) | R_sh (Ω) | dVmp/dT (mV/K) | dImp/dT (mA/K) |
| --- | --- | --- | --- | --- |
| 1.5 | 0.257 | 320 | −6.57 | +0.322 |
| 2.0 | 0.179 | 498 | −6.60 | +0.297 |
| 2.5 | 0.107 | 1102 | −6.62 | +0.273 |
| **2.9** | **0.0527** | **25 225** | **−6.64** | **+0.255** |
| Data sheet | | | −6.7 | +0.24 |

n = 2.9 (on a 0.1 grid) is the feasible value closest to the published MPP coefficients and is consistent with three series junctions of ideality near 1. No published I–V curve is used, so the knee between Vmp and Voc is a model result, not a reproduced measurement. Labelled `derived` in the parameter file. The remaining differences (−0.9 % on dVmp/dT, +6 % on dImp/dT) are model error of a single-diode equivalent, reported here and pinned by a test, not hidden.

## Operating condition

Per cell, with effective irradiance G (the caller applies cos θ and any shading mask) and temperature T, ΔT = T − T_ref:

```
I_ph(G, T) = (I_ph,ref + K_I ΔT) · G / G_ref
I_0(T)     = I_0,ref · F(T)/F(T_ref),   F(T) = (Isc + K_I ΔT) / (exp((Voc + K_V ΔT)/a(T)) − 1)        [VILLALVA2009]
```

K_I = +0.36 mA/K and K_V = −6.2 mV/K (BOL) [AZUR-3G30-4x8]. The normalisation makes T = T_ref reproduce the fitted I_0 exactly. Resulting slopes at 28 °C: dVoc/dT = −6.200 mV/K and dIsc/dT = +0.360 mA/K (the shunt term moves them by less than 0.01 %).

## Bypass diode and string

Each cell has an antiparallel bypass diode, I_bp(V) = I_s (exp(−V/(n_d V_t)) − 1), with I_s set so that the forward voltage is V_f = 0.8 V at 0.62 A (the published upper bound for the assembly diode [AZUR-3G30-4x8]) and n_d = 1.5 (assumption), evaluated at 28 °C. At string current I ≥ 0 the cell voltage is the root of I_cell(V) + I_bp(V) = I, which is strictly decreasing in V; the bracket [−n_d V_t ln(1 + (I + 1)/I_s), max(Voc, 0) + 1 µV] is guaranteed by construction.

The six cells of a face (HD2, 6S1P) share the current: V_string(I) = Σ V_k(I). Per cell the result carries V_k, the cell and bypass currents, the delivered power V_k·I (negative when the cell absorbs power) and the bypass dissipation −V_k·I_bp.

**Curves.** Sampled by current from I = 0 (V = Voc) to the string's short-circuit current (V = 0, a root solve): a uniform start grid is refined by splitting the longest segment, lengths normalised by Voc and Isc, until the requested number of points exists. Each sample costs one string evaluation; plateaus, knees and bypass steps all receive points. Local maxima of P on the samples are refined by golden section on P(I) = I·V(I) between their neighbours and returned in descending power; the first is the global maximum. Measured on the development machine: about 2.5 ms for a 161-point curve and 0.5–3 ms for the maxima (TypeScript, Node 22, Apple M1).

**Operating point at a voltage** (for the converter): `stringCurrent(V, guess)`, safeguarded Newton with dV/dI = Σ 1/(I_cell′ + I_bp′), warm-started from the previous step.

## Verification

| Case | Source | Tolerance |
| --- | --- | --- |
| Fit parameters R_s, R_sh, I_ph, I_0 at n = 2.9 | `spec/fixtures/pv.json` (SciPy fsolve) | 1e-7 relative |
| I(V) at stated single-diode parameters, 18 points (reference, half sun at 80 °C, dark; −0.5 V to beyond Voc) | SciPy `wrightomega` | 1e-13 A absolute |
| Cell with bypass at 0, 0.3 and 0.5 A, lit, 20 % and dark | SciPy `brentq` | 1e-10 V |
| Cell MPP, Voc, Isc at five irradiance/temperature points (−20 °C to 80 °C, 10 % to 100 % sun) | `brentq` + bounded minimisation | location 1e-6, power 1e-10 relative |
| Six 6S strings (uniform, two cells at half sun, one at 20 %, staircase 100 → 0 %, 60° incidence, mixed temperatures): Voc, Isc and every local maximum | 4001-point grid + bounded minimisation | location 1e-6, power 1e-9 relative |
| Published Voc and Isc reproduced | data sheet | 1e-12 relative |
| Published Vmp and Imp reproduced | data sheet | 0.5 % (actual ~1e-9) |
| dVoc/dT and dIsc/dT | data sheet | 5 % |
| Uniform string P_mp = 6 × cell P_mp | identity | 1e-10 without bypass; 1e-8 with bypass (leakage I_s ≈ 0.7 nA per diode) |
| Partial shading: two maxima; shaded cells reverse biased below −0.5 V with the bypass carrying > 0.2 A; Σ cell power = string power; current split closes | property | 1e-12 |
| Without bypass diodes a shaded cell caps the string current | property | — |
| Wright omega: w + ln w = x for x from −700 to 1e8; ω(0) = Ω | identity | 4e-16·max(1, abs(x)) |
| TypeScript ↔ Python: fit, five strings (Voc, Isc, maxima, V at the curve's currents, per-cell state) | `spec/fixtures/crossruntime-eps.json` (agreement, not independent) | 1e-9 relative; maxima locations 1e-6 |

Regenerate: `python/.venv-solvers/bin/python -I scripts/generate_eps_fixtures.py` (SciPy, local solver environment) and `CUBETWIN_WRITE_CROSSRUNTIME=1 npx vitest run scripts/crossruntime.test.ts`.

## Credibility card

- **Level:** B3 (component) for the cell and string; B4 once coupled to the converter and the mission (H2 later steps).
- **Verification:** G2 (code against independent fixtures and identities, two runtimes).
- **Validation:** none. The data sheet points are fitting targets, not validation; no measured I–V curve of an identified cell is used.
- **Use:** education and design exploration. Not for flight power budgets without EOL degradation, measured curves and a qualified model.
