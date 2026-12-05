---
id: solar.body-mounted.l1
name: Body-mounted solar array, cosine model
version: 1.0.0
intended_use: Teaching and preliminary energy-balance studies of CT-REF-3U; not array sizing for flight
assumptions: [direct beam only, uniform illumination per face, constant cell efficiency (no temperature, spectrum or degradation effects), no self-shadowing (convex body), MPPT-equivalent conversion efficiency]
inputs: {s_hat: unit, R_body_to_eci: 3x3, shadow: 0 | 1, S: W/m^2}
outputs: {cos_k: per face, P_pv_k: W per face, P_pv: W, P_bus: W, H_conv: W}
parameters: {cellAreaPerLongFace: m^2, cellEfficiency: '-', conversionEfficiency: '-'}
numerical_method: algebraic
operating_range: {cellEfficiency: [0, 0.5]}
limitations: [no albedo onto cells, no temperature coefficient (L2), no I-V curve (L3), no partial shading]
verification: {status: G2 verified 2026-12-04 (TypeScript and Python test suites), cases: [normal incidence, cosine law, sun behind face, shadow, orbit-average by quadrature, tumbling average]}
validation: {status: none}
references: [KoppLean2011, SST-SoA (cell efficiency context)]
---

# Body-mounted solar array (L1)

For each face k, with outward normal `n̂_k = R · n̂_k,body`:

```
c_k     = max(0, n̂_k · ŝ)                       (tumbling: c_k = 1/4)
P_pv,k  = S · A_cell,k · η_cell · c_k · (1 − shadow)
P_pv    = Σ_k P_pv,k              PV electrical output before conversion
P_bus   = η_conv · P_pv           power delivered to the bus
H_conv  = P_pv − P_bus            converter heat
```

The incidence angle of face k is `θ_k = acos(n̂_k · ŝ)`; a face with `θ_k > 90°` faces away from the Sun and produces nothing.

**Reference values** (CT-REF-3U): `A_cell = 0.018 m²` on each long face, 0 on the end caps; `η_cell = 0.28` (assumption, below the 30 % nominal reported by NASA SST-SoA 2026); `η_conv = 0.90`.

**Verification cases (independent fixtures).**
1. A face normal to the Sun gives `S·A·η_cell` (relative 1e-12).
2. `P(θ)/P(0) = cos θ` for θ = 0…90° (absolute 1e-12 W), and 0 W for θ > 90°.
3. Shadow gives 0 W for every face.
4. Orbit-average bus power over one orbit, per attitude mode and β ∈ {0, 30, 60}°, computed by the generator with 2×10⁵-point midpoint quadrature in the orbit-plane formulation; the engine's integrated energy over one orbit divided by T must agree within relative 1e-6.
5. Tumbling: orbit average equals `(1 − f)·η_conv·S·η_cell·Σ A_cell,k / 4` (relative 1e-9).
