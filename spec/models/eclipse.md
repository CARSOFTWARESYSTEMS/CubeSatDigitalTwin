---
id: environment.eclipse.cylindrical.l1
name: Cylindrical Earth shadow
version: 1.0.0
intended_use: Sunlight/eclipse state for power and thermal models
assumptions: [cylindrical umbra of radius R_E along the Sun line, no penumbra, no atmosphere]
inputs: {r_eci: m, s_hat: unit vector}
outputs: {shadow: 0 | 1, eclipse_fraction: '-'}
parameters: {R_E: 6378137 m, eclipseOverride: s | null}
numerical_method: event location by bisection to 1 ms on the shadow function
operating_range: {altitude_km: [150, 2000]}
limitations: [no penumbra (it lasts of order 10 s per transition in LEO), no atmospheric refraction or extinction]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [closed-form fraction vs located events, beta above critical, override window]}
validation: {status: none}
references: [Rickman2023 pp. 83-117 (beta angle, umbral entry for low circular orbits)]
---

# Cylindrical Earth shadow (L1)

**Test.** The spacecraft is in shadow when `r·ŝ < 0` and `|r − (r·ŝ) ŝ| < R_E`.

**Closed form for a circular orbit** (derivation). Let θ be the orbit angle measured from orbit noon. In the frame (P̂', Q̂, ĥ) with P̂' the in-plane Sun projection, `r = a (cos θ, sin θ, 0)` and `ŝ = (cos β, 0, sin β)`. Then `r·ŝ = a cos θ cos β` and

```
|r − (r·ŝ)ŝ|² = a² − (a cos θ cos β)²
```

The shadow condition `a² − a² cos²θ cos²β < R_E²` with `cos θ < 0` gives `cos θ < −c`, where `c = √(a² − R_E²)/(a cos β)`. That holds for `θ ∈ (π − acos c, π + acos c)`: an arc centred on orbit midnight with half-width `acos c`. With `a² − R_E² = h² + 2 R_E h`, the eclipse fraction is

```
f = acos( √(h² + 2 R_E h) / (a cos β) ) / π
```

There is no eclipse when `c ≥ 1`, i.e. when `|β| ≥ β* = asin(R_E/a)`.

**Event location.** The runtime evaluates the shadow function `g = |r_⊥| − R_E` on the night side (and a positive value on the day side) at sub-step ends. If the sign changes, it bisects to ≤ 1 ms and splits the step there.

**Override.** `eclipseOverride` (seconds per orbit) replaces the geometric test with a window of that length centred on orbit midnight. Results are labelled `eclipseModel: "artificial override"`.

**Verification cases.**
1. Integrated shadow time per orbit from located events equals `f·T` within 2 ms per transition, for β ∈ {0, 30, 45, 60, 66, 70}° at 500 km, and at 300 km and 1000 km.
2. For `|β| > β*` there are no events.
3. A brute-force scan of the geometric test at 0.1 s resolution agrees with the located event times within 0.1 s.
