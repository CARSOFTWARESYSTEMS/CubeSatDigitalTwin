// L2 EPS parameters (workstream H2). Same convention as spec/parameters/reference-3u.json:
// every value carries a unit, a source class and a note; cited values name a reference key
// from HARDWARE_REFERENCES or documentation/H0-HARDWARE-FIDELITY-AUDIT.md.
// Published to spec/parameters/eps-l2.json (regenerate: UPDATE_EPS_SPEC=1 npx vitest run packages/core/src/eps).

export type ParameterSource = "assumption" | "cited" | "derived" | "measured";

export interface Parameter {
  value: number;
  unit: string;
  source: ParameterSource;
  ref?: string;
  note: string;
}

const cited = (value: number, unit: string, ref: string, note: string): Parameter => ({ value, unit, source: "cited", ref, note });
const assumed = (value: number, unit: string, note: string): Parameter => ({ value, unit, source: "assumption", note });
const derived = (value: number, unit: string, note: string, ref?: string): Parameter => ({ value, unit, source: "derived", ...(ref ? { ref } : {}), note });

export const EPS_L2_PARAMETERS = {
  id: "ct-ref-3u.eps-l2",
  name: "CubeTwin reference 3U: EPS level-2 parameters",
  version: "1.0.0",
  notice: "Educational reference values. Published data sheet points are cited facts; every other value is an assumption or derived as stated. Not flight data.",
  pvCell: {
    openCircuitVoltage: cited(2.7, "V", "AZUR-3G30-4x8", "BOL, AM0 1367 W/m², 28 °C."),
    shortCircuitCurrent: cited(0.52, "A", "AZUR-3G30-4x8", "BOL, AM0 1367 W/m², 28 °C."),
    maxPowerVoltage: cited(2.411, "V", "AZUR-3G30-4x8", "BOL, AM0 1367 W/m², 28 °C."),
    maxPowerCurrent: cited(0.504, "A", "AZUR-3G30-4x8", "BOL, AM0 1367 W/m², 28 °C."),
    referenceTemperature: cited(28, "degC", "AZUR-3G30-4x8", "Test condition of the published electrical points."),
    referenceIrradiance: cited(1367, "W/m2", "AZUR-3G30-4x8", "AM0 test condition of the published electrical points."),
    iscTemperatureCoefficient: cited(0.36e-3, "A/K", "AZUR-3G30-4x8", "BOL ΔIsc/ΔT, +0.36 mA/°C."),
    vocTemperatureCoefficient: cited(-6.2e-3, "V/K", "AZUR-3G30-4x8", "BOL ΔVoc/ΔT, −6.2 mV/°C."),
    vmpTemperatureCoefficient: cited(-6.7e-3, "V/K", "AZUR-3G30-4x8", "BOL ΔVmp/ΔT, −6.7 mV/°C. Used only to choose the ideality factor and as a reported comparison, not as a fit target."),
    impTemperatureCoefficient: cited(0.24e-3, "A/K", "AZUR-3G30-4x8", "BOL ΔImp/ΔT, +0.24 mA/°C. Used only to choose the ideality factor and as a reported comparison, not as a fit target."),
    cellArea: cited(30.18e-4, "m2", "AZUR-3G30-4x8", "Bare cell area 30.18 cm²."),
    idealityFactor: derived(
      2.9,
      "-",
      "Effective ideality of the single-diode equivalent of the three series junctions. The four published points and dP/dV = 0 leave a one-parameter family in n; a solution with finite positive Rs and Rsh exists for n from about 1.2 to 2.93. n = 2.9 (0.1 grid) is the feasible value closest to the published ΔVmp/ΔT and ΔImp/ΔT (−6.64 mV/K and +0.255 mA/K against −6.7 and +0.24). spec/models/pv.md §Fit.",
    ),
  },
  bypassDiode: {
    forwardVoltage: cited(0.8, "V", "AZUR-3G30-4x8", "Published upper bound of the assembly's silicon bypass diode forward voltage, used as the model's Vf at the stated current."),
    forwardCurrent: cited(0.62, "A", "AZUR-3G30-4x8", "Current at which the forward-voltage bound is stated."),
    idealityFactor: assumed(1.5, "-", "Silicon power diode; sets the slope of the clamp. Shockley equation without series resistance, evaluated at the reference temperature (no temperature dependence)."),
  },
  mppt: {
    switchingFrequency: assumed(500e3, "Hz", "H0-REFERENCE-HARDWARE-ARCHITECTURE §5.2 (representative)."),
    inductance: derived(22e-6, "H", "L = V_in·D(1 − D)/(ΔI_L·f_sw) ≈ 20 µH for V_in 14.5 V, ΔI_L 0.36 A at D = 0.5 → 22 µH standard value (architecture §5.2; registry L101)."),
    inductorResistance: assumed(0.1, "ohm", "DC resistance of a 6 × 6 mm-class shielded 22 µH inductor; core loss not modelled."),
    inductorSaturationCurrent: assumed(2.0, "A", "Limit flag only (no nonlinear core model)."),
    outputCapacitance: derived(20e-6, "F", "2 × 10 µF X7R (registry C103, C104). Nominal value: DC-bias derating is not applied (no cited curve)."),
    outputCapacitorEsr: assumed(0.005, "ohm", "Two ceramic capacitors in parallel."),
    inputCapacitance: derived(20e-6, "F", "2 × 10 µF X7R (registry C101, C102); nominal value."),
    highSideOnResistance: assumed(0.02, "ohm", "30 V N-channel MOSFET in a 3.3 × 3.3 mm package (registry Q101); representative class value."),
    lowSideOnResistance: assumed(0.02, "ohm", "Synchronous rectifier MOSFET (registry Q102); representative class value."),
    riseTime: assumed(10e-9, "s", "High-side switching transition used in the overlap loss ½·V·I·(t_r + t_f)·f_sw."),
    fallTime: assumed(10e-9, "s", "As for the rise time."),
    gateCharge: assumed(8e-9, "C", "Total gate charge per MOSFET; gate-drive power Q_g·V_g·f_sw per switch, drawn from the auxiliary rail."),
    gateDriveVoltage: assumed(5, "V", "Gate driver supply (registry U101)."),
    deadTime: assumed(20e-9, "s", "Per transition; the low-side body diode conducts during it."),
    bodyDiodeForwardVoltage: assumed(0.7, "V", "MOSFET body diode, constant forward drop during dead time."),
    outputPathResistance: derived(0.04, "ohm", "Current-sense shunt 20 mΩ (registry R101) plus an ORing MOSFET of 20 mΩ (registry Q103) between the converter output and VBAT."),
    perturbStep: assumed(0.1, "V", "Perturb-and-observe step at the string input."),
    perturbPeriod: assumed(0.01, "s", "Perturb-and-observe update period; much longer than the input settling time of the voltage loop."),
  },
  battery: {
    nominalVoltage: derived(7.2, "V", "2S Li-ion (HD3), as in reference-3u.json battery.nominalVoltage."),
    minimumVoltage: derived(6.0, "V", "2S × 3.0 V (architecture §5.2 sizing case)."),
    maximumVoltage: derived(8.4, "V", "2S × 4.2 V."),
  },
  batteryCell: {
    capacity: derived(2.8, "Ah", "HD3: generic 18650 Li-ion cell, 2.8 Ah rated (2S1P pack, 20.2 Wh)."),
    nominalVoltage: derived(3.6, "V", "Generic Li-ion nominal; 2 × 3.6 V = 7.2 V pack."),
    seriesResistance: assumed(0.04, "ohm", "R0 of the Thevenin model; representative for a 2.8 Ah 18650 at room temperature (range considered 0.02–0.08 Ω). No temperature or SOC dependence in H2."),
    rcResistance: assumed(0.02, "ohm", "R1 of the single RC element (polarisation)."),
    rcCapacitance: assumed(1500, "F", "C1 of the single RC element; τ = R1·C1 = 30 s."),
    ocvTable: derived(0, "-", "OCV(SOC) from spec/parameters/ocv-lgm50-chen2020.json (HD11): PyBaMM Chen2020 electrode potentials, representative shape, piecewise linear. Value unused (pointer)."),
  },
  pack: {
    cellsInSeries: derived(2, "-", "HD3: 2S1P, two cells in series."),
    capacitySpread: assumed(0.02, "-", "Cell-to-cell capacity spread: each cell's capacity is Q·(1 + s·u), u uniform in [−1, 1] from the seeded generator."),
    resistanceSpread: assumed(0.05, "-", "Cell-to-cell R0 spread, same form."),
    socSpread: assumed(0.01, "-", "Initial SOC spread, same form (absolute)."),
    seed: assumed(20261206, "-", "Seed of the xoshiro128** generator for the spreads (deterministic)."),
    balancingResistance: assumed(47, "ohm", "Passive bleed resistor per cell (about 85 mA at 4 V)."),
    balancingThreshold: assumed(0.01, "V", "A cell bleeds while its rest voltage (OCV − v1) exceeds the lowest cell's by more than this."),
    balancingMinimumVoltage: assumed(3.9, "V", "Balancing only above this rest voltage and never during discharge."),
  },
  bms: {
    overVoltage: assumed(4.25, "V", "Per-cell over-voltage trip (charge FET off)."),
    overVoltageRelease: assumed(4.15, "V", "Per-cell release of the over-voltage fault."),
    underVoltage: assumed(2.8, "V", "Per-cell under-voltage trip (discharge FET off)."),
    underVoltageRelease: assumed(3.0, "V", "Per-cell release of the under-voltage fault."),
    overCurrentDischarge: assumed(4.0, "A", "Discharge over-current trip; latched until reset."),
    overCurrentCharge: assumed(2.0, "A", "Charge over-current trip; latched until reset."),
    overTemperature: assumed(60, "degC", "Over-temperature trip (both FETs off)."),
    overTemperatureRelease: assumed(50, "degC", "Release of the over-temperature fault."),
    underTemperatureCharge: assumed(0, "degC", "Charging blocked below this cell temperature."),
    underTemperatureChargeRelease: assumed(3, "degC", "Charging allowed again above this temperature."),
    chargeVoltage: assumed(4.2, "V", "Per-cell constant-voltage limit of the CC/CV profile."),
    chargeCurrent: assumed(1.4, "A", "Constant-current phase, 0.5 C."),
    terminationCurrent: assumed(0.14, "A", "Charge ends when the CV current falls below C/20."),
  },
  regulators: {
    switchingFrequency: assumed(1e6, "Hz", "5 V and 3.3 V rails: integrated synchronous buck class, forced PWM at 1 MHz."),
    inductance: assumed(4.7e-6, "H", "About 0.43 A ripple at 8.4 V in for either rail (≈ 30 % of the rating)."),
    inductorResistance: assumed(0.05, "ohm", "Shielded 4.7 µH power inductor, DC resistance."),
    outputCapacitance: assumed(44e-6, "F", "2 × 22 µF ceramic at the output (nominal, no DC-bias derating)."),
    outputEsr: assumed(0.003, "ohm", "Combined ESR of the output capacitors."),
    inputCapacitance: assumed(20e-6, "F", "Input ceramics (the VBAT source is treated as ideal in the averaged model)."),
    highSideResistance: assumed(0.1, "ohm", "Integrated high-side switch on-resistance."),
    lowSideResistance: assumed(0.06, "ohm", "Integrated low-side switch on-resistance."),
    riseTime: assumed(8e-9, "s", "Switch-node rise time (overlap loss model)."),
    fallTime: assumed(8e-9, "s", "Switch-node fall time."),
    gateCharge: assumed(3e-9, "C", "Gate charge per integrated switch."),
    gateDriveVoltage: assumed(5, "V", "Internal gate-drive supply."),
    deadTime: assumed(10e-9, "s", "Dead time per transition."),
    bodyDiodeDrop: assumed(0.7, "V", "Low-side body diode forward drop during dead time."),
    quiescentCurrent: assumed(0.5e-3, "A", "Controller quiescent current drawn from VBAT while enabled."),
    rail5VOutput: derived(5.0, "V", "HD4: regulated 5 V rail (architecture §5.1)."),
    rail3V3Output: derived(3.3, "V", "HD4: regulated 3.3 V rail (architecture §5.1)."),
    ratedCurrent: assumed(1.5, "A", "Output current rating of each regulator."),
  },
  loadSwitches: {
    onResistance: assumed(0.08, "ohm", "Load-switch on-resistance (integrated current-limited switch class)."),
    faultDelay: assumed(8e-3, "s", "Time in current limit before the switch turns off (over-current blanking); the fault flag asserts at the turn-off."),
    retryPeriod: assumed(0.25, "s", "Off time of an auto-retry channel before it switches on again."),
    softStartTime: assumed(1e-3, "s", "Output voltage ramp time at turn-on (linear ramp: inrush = C·V/t_ss + load current)."),
    loadCapacitance: assumed(47e-6, "F", "Bulk capacitance at each electronic load's input (inrush model)."),
    heaterLoadCapacitance: assumed(1e-6, "F", "Decoupling at the heater channel (a resistive film heater has no bulk capacitance)."),
    lsw1Limit: assumed(0.5, "A", "LSW1 (OBC, 3.3 V; nominal 0.12 A): current limit."),
    lsw2Limit: assumed(0.5, "A", "LSW2 (ADCS, 5 V; nominal 0.16 A pointing): current limit."),
    lsw3Limit: assumed(0.8, "A", "LSW3 (payload, 5 V; nominal 0.30 A): current limit."),
    lsw4Limit: assumed(1.2, "A", "LSW4 (UHF transceiver, VBAT; 0.56 A transmitting at 7.2 V): current limit; also inhibit INH-4."),
    lsw5Limit: assumed(0.4, "A", "LSW5 (battery heater, VBAT; 0.14 A at 7.2 V): current limit."),
    lsw6Limit: assumed(0.3, "A", "LSW6 (sensors and thermistor bias, 3.3 V): current limit."),
  },
  safety: {
    deployableHoldoff: cited(1800, "s", "CDS14.1", "§2.4.4: deployables wait at least 30 minutes after the deployment switches are activated during dispenser ejection."),
    transmitHoldoff: cited(2700, "s", "CDS14.1", "§2.4.5: no signal generated or transmitted earlier than 45 minutes after on-orbit deployment."),
    requiredInhibits: cited(3, "-", "CDS14.1", "§2.3.7 (RF transmission) and §2.3.8 (deployables): at least three independent inhibits; a timer is not an inhibit (§2.3.7.2)."),
  },
  string: {
    cellsInSeries: derived(6, "-", "HD2: six 4 × 8 cm cells per long face in one series string (6S1P), 6 × 30.18 cm² = 0.018108 m².", "AZUR-3G30-4x8"),
  },
} as const;

export type EpsL2Parameters = typeof EPS_L2_PARAMETERS;
