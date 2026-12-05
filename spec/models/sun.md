---
id: environment.sun.l1
name: Sun direction and irradiance
version: 1.0.0
intended_use: Sun direction for solar power, eclipse, albedo and thermal loads
assumptions: [USNO approximate solar coordinates, ecliptic latitude zero, UTC in place of TT, mean equator and equinox of date treated as ECI, constant or 1/r^2 irradiance]
inputs: {t: s, epoch: ISO-8601 UTC}
outputs: {s_hat_eci: unit vector, irradiance: W/m^2, beta: rad}
parameters: {sunModel: beta | ephemeris, betaAngle: deg | null, S: 1361 W/m^2, scaleIrradianceWithDistance: bool}
numerical_method: closed form
operating_range: {years: [1800, 2200]}
limitations: [about 1 arcminute accuracy (USNO); no light-time, nutation or parallax; in beta mode the Sun is fixed]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [USNO equinox and solstice instants, unit norm, beta-mode construction]}
validation: {status: none}
references: [USNO-Sun, USNO-Seasons, KoppLean2011]
---

# Sun direction (L1)

Two **mutually exclusive** modes (`environment.sunModel`); the validator rejects contradictory parameters.

## `ephemeris`

USNO *Computing Approximate Solar Coordinates*, with `D = JD − 2451545.0`:

```
g = 357.529 + 0.98560028 D          (deg, mean anomaly)
q = 280.459 + 0.98564736 D          (deg, mean longitude)
L = q + 1.915 sin g + 0.020 sin 2g  (deg, apparent ecliptic longitude)
R = 1.00014 − 0.01671 cos g − 0.00014 cos 2g   (AU)
e = 23.439 − 0.00000036 D           (deg, obliquity)
ŝ = [ cos L, cos e sin L, sin e sin L ]
```

Irradiance is `S` or, when `scaleIrradianceWithDistance` is true, `S / R²`. `betaAngle` must be `null`; β follows from `sin β = ŝ·ĥ`.

## `beta`

An analytical experiment. With the ascending-node direction `P̂ = [cos Ω, sin Ω, 0]` and `Q̂ = ĥ × P̂`:

```
ŝ = cos β · P̂ + sin β · ĥ      (constant in time)
```

so the projection of the Sun on the orbit plane lies along `u = 0` (orbit noon at `u = 0`, midnight at `u = π`). Irradiance is constant; `scaleIrradianceWithDistance` must be `false`.

## Verification cases

1. Ecliptic longitude at USNO instants: 2024-03-20 03:06 UT → 0°; 2027-03-20 20:25 UT → 0°; 2027-06-21 14:11 UT → 90°. Tolerance 0.03° (the USNO accuracy of about 1 arcminute plus the ±30 s rounding of the published minute, during which the Sun moves about 0.0002°).
2. `|ŝ| = 1` (relative 1e-12) in both modes.
3. Beta mode: `asin(ŝ·ĥ) = β` (absolute 1e-12 rad) and `ŝ·Q̂ = 0`.
