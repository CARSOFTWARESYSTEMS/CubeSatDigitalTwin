# Engineering disclaimer

CubeTwin — Battery Digital Twin is provided exclusively for educational and non-commercial academic learning
purposes. The software, hardware representations, mathematical models, simulations and generated results are
provided ‘AS IS’, without warranties of any kind, to the extent permitted by applicable law.

The software is not represented as flight-qualified, flight-certified or independently validated for safety-critical
engineering applications. It must not be used for spacecraft flight operations, mission-critical decision-making,
production battery management, safety certification or commercial engineering validation.

The CT-REF-3U CubeSat is a fictional reference design intended for educational exploration. Representative battery
parameters and simulation results do not constitute manufacturer-certified battery specifications or actual flight
telemetry.

## What the models are, and are not

- **Simulation only.** No physical battery, sensor or telemetry link is connected.
- **Numerically verified, not experimentally validated.** The tests check the implementation against conservation
  laws, closed forms and independent solvers. No measurement of the CT-REF-3U battery exists, so no result is
  labelled experimentally validated. `docs/VALIDATION-AND-LIMITATIONS.md` lists what is checked and what is not.
- **Representative parameters.** Cell parameters and the open-circuit-voltage curve describe a generic 18650 Li-ion
  cell and published reference data, not a qualified flight cell.

## Limitation of liability

To the extent permitted by applicable law, the licensor, the authors and the contributors are not liable for any
direct, indirect, incidental, special, consequential or exemplary damages, or for any loss of data, profits, revenue,
equipment or mission, arising out of or in connection with the software, its models or its results. Where the law
does not allow a limitation or exclusion of liability, it applies to the greatest extent the law allows. The licence
(`LICENSE`, sections 8–10) governs.
