---
id: attitude.kinematic.l1
name: Kinematic attitude modes
version: 1.0.0
intended_use: Orientation of the body for solar power, thermal absorption and rendering
assumptions: [attitude prescribed by mode, instantaneous slews between modes, no torques or dynamics]
inputs: {r_eci: m, v_eci: m/s, s_hat: unit, h_hat: unit, mode: enum}
outputs: {R_body_to_eci: 3x3, q_body_to_eci: [x,y,z,w], statistical: bool}
parameters: {attitude: mode, safeAttitude: mode}
numerical_method: closed form
operating_range: all geometries; sun-face/sun-edge use a fallback roll when the Sun is within 1e-6 rad of the orbit normal
limitations: [no pointing error, no slew time, no reaction-wheel saturation; tumbling is an orientation average, not a trajectory]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [orthonormality and det +1, sun-face +X = s_hat, nadir +X = -r_hat and +Y = h_hat, sun-edge 45 deg, tumbling Cauchy average by Monte Carlo]}
validation: {status: none}
references: []
---

# Kinematic attitude (L1)

**Body frame.** Origin at the geometric centre. +Z along the 340.5 mm long axis, towards the end cap with the UHF antenna; +X and +Y are the outward normals of two adjacent long faces; right-handed. Faces: ±X, ±Y (long faces with cells), ±Z (end caps, no cells).

`R` (body → ECI) has the body axes as its columns. With `perp(a, h) = unit(h − (h·a) a)`:

| Mode | +X | +Z | +Y |
| --- | --- | --- | --- |
| `sun-face` | `ŝ` | `perp(ŝ, ĥ)` | `Z × X` |
| `sun-edge` | `(ŝ − b)/√2`, with `b = Z × ŝ` | `perp(ŝ, ĥ)` | `(ŝ + b)/√2` |
| `nadir` | `−r̂` | `perp(X, v)` | `Z × X` (= ĥ for a circular orbit) |
| `inertial` | `[1,0,0]` | `[0,0,1]` | `[0,1,0]` |
| `tumbling` | statistical | statistical | statistical |

*Fallback:* when `|ĥ·ŝ| > 1 − 10⁻¹²`, `perp` uses the ECI axis least aligned with ŝ.

**Roll conventions.** In `sun-face` and `sun-edge`, roll about the Sun line is fixed by putting the long axis as close to the orbit normal as possible. In `nadir`, roll about the nadir line is fixed by putting the long axis along the velocity.

**Tumbling.** This is a *statistical approximation, not a rigid-body rotation*. For a convex body with uniformly random orientation, the mean projected area seen from any direction is a quarter of its total surface area (Cauchy's surface-area formula). The direct-sun factor of each face is therefore 1/4, for power and for absorbed sunlight. Albedo and Earth IR use the body-averaged view factor in every mode. The renderer shows an illustrative rotation about the body axis [1, 2, 3]/√14 at 2°/s, labelled "illustrative rotation; power uses the orientation average", and the trajectory carries `statistical: true`.

**One attitude state.** The trajectory stores the quaternion of `R` at every sample; solar power, thermal absorption and rendering all use it. The renderer does not compute attitude.

**Verification cases.** `RᵀR = I` and `det R = +1` (absolute 1e-12); the per-mode axis definitions above (absolute 1e-12); in `sun-edge`, `X·ŝ = Y·ŝ = 1/√2`; a Monte Carlo over 10⁶ seeded uniform random orientations gives a mean of `Σ_k A_k max(0, n̂_k·ŝ)` equal to `A_tot/4` within 3 standard errors.
