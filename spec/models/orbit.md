---
id: orbit.circular.l1
name: Circular two-body orbit
version: 1.0.0
intended_use: Teaching and preliminary energy studies of a LEO CubeSat; geometry for sunlight, eclipse, attitude and albedo
assumptions: [point-mass spherical Earth, two-body gravity, circular orbit, no J2/drag/third bodies, orbit plane fixed in inertial space]
inputs: {t: s}
outputs: {r_eci: m, v_eci: m/s, u: rad}
parameters: {altitude: m, inclination: deg, raan: deg, argumentOfLatitudeAtEpoch: deg, mu: 3.986004418e14 m^3/s^2, R_E: 6378137 m}
numerical_method: closed form; an RK4 two-body propagator exists only to verify integrator order
operating_range: {altitude_km: [150, 2000]}
limitations: [no nodal regression, so beta drifts unrealistically over multi-day ephemeris runs; no eccentricity; spherical Earth]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [period closed form, energy/momentum conservation, RK4 order 4 over one orbit against the circular solution]}
validation: {status: none}
references: [WGS84 (a, GM; partly verified)]
---

# Circular two-body orbit (L1)

**Frame.** Educational ECI: Z towards the north pole, X towards the mean equinox of date, right-handed. Earth is a sphere of radius `R_E = 6378.137 km`, the WGS-84 equatorial semi-major axis used inside a **spherical** model (decision D4); this is not the WGS-84 ellipsoid.

**Equations.** With `a = R_E + h`, mean motion `n = √(μ/a³)`, period `T = 2π/n`, speed `v = √(μ/a)` and argument of latitude `u(t) = u₀ + n·t`:

```
r = a · [ cosΩ cos u − sinΩ sin u cos i,  sinΩ cos u + cosΩ sin u cos i,  sin u sin i ]
v = v · [ −cosΩ sin u − sinΩ cos u cos i, −sinΩ sin u + cosΩ cos u cos i, cos u sin i ]
ĥ = [ sinΩ sin i, −cosΩ sin i, cos i ]
```

**Verification cases.**
1. `T` equals `2π√(a³/μ)` (relative 1e-12) and `|r| = a`, `r·v = 0` for all t (relative 1e-12).
2. Specific energy `v²/2 − μ/r = −μ/(2a)` and `|r × v| = √(μ a)` (relative 1e-12).
3. RK4 two-body propagation from the circular state: position error after **one orbit** at Δt = 10, 5, 2.5 s decreases with observed order 4 ± 0.2, and the error after 15 orbits at Δt = 10 s is below 1 m.

   *Revision note (R1):* the first version of this case measured the order over 15 orbits at Δt = 40, 20, 10 s and observed 4.73 and 4.57. Finer steps showed the order falling towards 4 (4.40, 4.25), and round-off dominating below 2.5 s. Over 15 orbits the growing along-track phase error keeps those steps pre-asymptotic. Over one orbit the measured orders are 4.04 and 4.02. The tolerance was not changed; the measurement was moved into the asymptotic range.
