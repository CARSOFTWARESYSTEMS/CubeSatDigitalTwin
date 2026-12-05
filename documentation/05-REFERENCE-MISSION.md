# 05 · Reference mission specification (draft)

Release R0 · 4 December 2026 · Version 0.1.0-draft · Status: for review at gate G0

> **R1 update.** The machine-readable source of truth is now [`spec/parameters/reference-3u.json`](../spec/parameters/reference-3u.json) (v0.2.0), with a unit, source and note on every value, and [`reference-3u.scenarios.json`](../spec/parameters/reference-3u.scenarios.json). Changes from the table below: Earth IR is 236 W/m² and albedo 0.30, both cited to NASA TFAWS 2023 (Rickman); the 3U typical maximum mass of 6.00 kg is verified against CDS Rev. 14.1 Table 1; a Sun model is added (`beta` or `ephemeris`, 13-SCIENTIFIC-CORRECTIONS §13.5), and the reference scenarios use β = 0°; payload windows, passes and thresholds are parameters with units. Where this document and the JSON differ, the JSON wins.

**Every value below is an educational assumption** chosen to be physically plausible and internally consistent. None is a manufacturer specification, a qualification value or a flight limit. R1 turns this table into `spec/parameters/reference-3u.json`: each value with a unit, a provenance (`assumption`, `derived`, `cited: <ref>`) and a review status. Values marked *to verify* must be checked against the cited document before publication.

## 1. Mission

| Item | Draft |
| --- | --- |
| Name | CubeTwin Reference 3U (CT-REF-3U), a fictional teaching spacecraft |
| Objective | Study spacecraft energy autonomy and health monitoring: predict the energy reserve, detect degradation, choose operating modes |
| Payload | Health-monitoring payload: a small instrument computer sampling bus voltages, currents and temperatures at a higher rate than housekeeping telemetry (generic, illustrative) |
| Duration of reference scenarios | 24 h (≈15 orbits) standard; 7 days for degradation studies |
| Out of scope | Propulsion, deployable arrays (later configuration), real launch or deployer |

## 2. Orbit and environment

| Parameter | Draft value | Note |
| --- | --- | --- |
| Orbit | Circular, altitude 500 km | from the brief |
| Inclination | 51.6° | continuity with the existing CubeTwin scenario; β then varies over the year, which teaches seasonal eclipse change. An SSO alternative would be 97.40° at 500 km (computed) |
| Earth radius | 6378.137 km (WGS-84 equatorial) | decision D4 |
| μ | 398600.4418 km³/s² | |
| Period | 94.62 min (derived) | |
| Eclipse | derived from β: 35.75 min at β = 0°, none above β = 68.02° | the flagship also allows an explicit override, labelled as such |
| Solar irradiance | 1361 W/m² at 1 AU | Kopp & Lean (2011), *to verify citation details* |
| Epoch for reference scenarios | 2027-03-20T00:00:00Z (near equinox) and 2027-06-21T00:00:00Z (near solstice) | gives two contrasting β cases |

## 3. Mechanical

| Item | Draft value | Note |
| --- | --- | --- |
| Envelope | 100.0 × 100.0 × 340.5 mm | CubeSat Design Specification 3U envelope, *to verify against CDS Rev. 14.1* |
| Mass | 4.0 kg (allocation) | below the 3U limit in the CDS, *to verify the current limit* |
| Mass properties | box approximation, I = m(b² + c²)/12 per axis → Ixx = Iyy ≈ 0.0420, Izz ≈ 0.0067 kg·m² | derived; replaced by a component roll-up in R3 |
| Structure | four rails, aluminium-alloy frame (generic) | |
| Components and stable IDs | `structure`, `solar-px`, `solar-mx`, `solar-py`, `solar-my`, `eps`, `battery`, `obc`, `adcs-sun-sensors`, `adcs-magnetorquers`, `adcs-reaction-wheels`, `radio-uhf`, `antenna-uhf`, `payload-hm`, `thermal-heater-battery`, `thermal-sensors`, `harness` | IDs are the join key between the 3D model, specs, telemetry and lessons |

## 4. Electrical

| Item | Draft value | Note |
| --- | --- | --- |
| Array | body-mounted on the four long faces; no cells on the ends | |
| Active cell area per long face | 0.018 m² | assumption, plausible for a 100 × 340 mm face |
| Cell efficiency | 0.28 at reference temperature | generic triple-junction, *range to verify against NASA SST State of the Art (Power)* |
| Temperature coefficient (L2) | to be cited; not used in L1 | |
| Array-to-bus conversion incl. MPPT | 0.90 | assumption |
| One face at normal incidence, after conversion | 6.17 W | derived |
| Battery | Li-ion, 20 Wh nominal (2S configuration, ≈7.2 V nominal) | from the brief; cell model generic |
| SOC limits (usable window) | 10 % – 100 % | assumption, teaching value |
| Charge / discharge efficiency | 0.95 / 0.95 | assumption |
| Max charge / discharge power | 10 W / 20 W | assumption |
| Initial SOC | 80 % | |
| Initial SOH | 100 % (scenario variable) | |
| Thresholds | reserve 40 %, safe-mode entry 30 %, recovery 50 % with 10 min dwell | teaching values |

## 5. Loads and operating modes (draft power budget)

| Load (ID) | Power, W | Nominal | Payload | Downlink | Safe |
| --- | --- | --- | --- | --- | --- |
| OBC (`obc`) | 0.4 | on | on | on | on |
| EPS overhead (`eps`) | 0.2 | on | on | on | on |
| ADCS, pointing (`adcs-*`) | 0.8 | on | on | on | 0.3 (magnetic only) |
| Radio receive (`radio-uhf`) | 0.3 | on | on | on | on |
| Radio transmit (`radio-uhf`) | 4.0 | – | – | on (≈10 min per pass) | beacon only, 1 % duty |
| Payload (`payload-hm`) | 1.5 | – | on | – | off |
| Battery heater (`thermal-heater-battery`) | 1.0 | thermostat < 5 °C | thermostat | thermostat | thermostat |

Draft orbit-average load: 2.6 W (baseline 1.7 W + payload 30 % duty + four 10-minute passes per day + heater share). Draft eclipse load: 2.2 W. These two numbers drive §6 and are the first values to firm up in G0.

## 6. Derived energy budget (from `r0/derived_values.py`)

| Attitude, β = 0° | Orbit-average generation | Margin vs 2.6 W |
| --- | --- | --- |
| Sun-pointing, edge (two faces at 45°) | 5.43 W | +2.83 W |
| Sun-pointing, one face | 3.84 W | +1.24 W |
| Tumbling (orientation-averaged) | 3.84 W | +1.24 W |
| Nadir-pointing (long axis along track) | 2.11 W | **−0.49 W** |

Worst-case eclipse discharge: 1.38 Wh, a 6.9 % depth of discharge. Data budget, link budget and thermal budget are R3 items.

## 7. Scenarios for the flagship experiment

| ID | Change from nominal | Teaching point |
| --- | --- | --- |
| `nominal` | sun-pointing face, payload 30 %, SOH 100 % | positive per-orbit margin, SOC returns to full each orbit |
| `nadir-science` | nadir attitude for imaging, payload 60 % | negative margin, SOC ratchets down, reserve reached after N orbits (computed, not stated in advance) |
| `degraded-battery` | SOH 60 %, cold start (heater active) | same loads, smaller usable reserve, earlier safe mode |
| `reduced-load` | payload off, downlink only on passes, ADCS magnetic | recovery from the `nadir-science` end state |

## 8. Environmental assumptions and limits

No atmosphere, no drag, no J2 (L1); no albedo or Earth IR on the array (L1); one thermal node (L1); no radiation degradation; no single-event effects. Each limitation is listed again in the model card that it affects.

## 9. Verification requirements (initial)

Each derived value in §2, §4 and §6 becomes a fixture with tolerances from 04-SCIENTIFIC-MODELS §4. The reference mission is versioned: any parameter change bumps the version and regenerates the fixtures, so lesson text that quotes a number is checked against it by test.
