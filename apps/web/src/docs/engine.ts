// Numbers quoted in the documentation, computed by the CubeTwin engine itself when the page is
// rendered (at build time for the published HTML), so the text cannot drift from the models.
import {
  applyOverrides, ATTITUDE_MODES, batteryCapacity, circularSpeed, COMPONENTS, criticalBetaDeg, eclipseFraction, J_PER_WH, MODEL_REGISTRY,
  orbitalPeriod, REFERENCE_SCENARIOS, referenceMission, scenarioParameters, semiMajorAxis, simulate, type AttitudeMode, type Metrics,
} from "@cubetwin/core";

export interface ScenarioRun { id: string; name: string; question: string; metrics: Metrics; residualWh: number }

export interface EngineFigures {
  altitudeKm: number;
  inclinationDeg: number;
  periodMin: number;
  speedKmS: number;
  eclipseMinBeta0: number;
  eclipseFractionBeta0: number;
  criticalBetaDeg: number;
  eclipseByBeta: { beta: number; minutes: number }[];
  irradiance: number;
  faceNormalW: number;
  arrayCellAreaM2: number;
  nominalWh: number;
  usableWh: number;
  componentCount: number;
  subsystemCount: number;
  modelCount: number;
  scenarios: ScenarioRun[];
  /** Orbit-average bus power by attitude over one orbit of the reference mission (beta = 0). */
  attitudeBusW: { mode: AttitudeMode; busW: number }[];
}

let cache: EngineFigures | null = null;

export function engineFigures(): EngineFigures {
  if (cache) return cache;
  const p = referenceMission();
  const a = semiMajorAxis(p.orbit.altitude);
  const T = orbitalPeriod(a);
  const S = p.environment.solarIrradiance;
  const cap = batteryCapacity(p);
  const scenarios = REFERENCE_SCENARIOS.map((s) => {
    const r = simulate(scenarioParameters(s.id));
    return { id: s.id, name: s.name, question: s.question, metrics: r.metrics, residualWh: r.ledger.electricalResidualJ / J_PER_WH };
  });
  const attitudeBusW = ATTITUDE_MODES.map((mode) => {
    const r = simulate(applyOverrides(p, { operations: { attitude: mode }, simulation: { duration: T } }));
    return { mode, busW: r.metrics.meanBusW };
  });
  cache = {
    altitudeKm: p.orbit.altitude / 1000,
    inclinationDeg: p.orbit.inclination,
    periodMin: T / 60,
    speedKmS: circularSpeed(a) / 1000,
    eclipseMinBeta0: (eclipseFraction(a, 0) * T) / 60,
    eclipseFractionBeta0: eclipseFraction(a, 0),
    criticalBetaDeg: criticalBetaDeg(a),
    eclipseByBeta: [0, 30, 45, 60].map((beta) => ({ beta, minutes: (eclipseFraction(a, beta) * T) / 60 })),
    irradiance: S,
    faceNormalW: S * p.solar.cellAreaPerLongFace * p.solar.cellEfficiency * p.solar.conversionEfficiency,
    arrayCellAreaM2: 4 * p.solar.cellAreaPerLongFace,
    nominalWh: p.battery.nominalEnergy,
    usableWh: (cap.maxJ - cap.minJ) / J_PER_WH,
    componentCount: COMPONENTS.length,
    subsystemCount: new Set(COMPONENTS.map((c) => c.subsystem)).size,
    modelCount: MODEL_REGISTRY.length,
    scenarios,
    attitudeBusW,
  };
  return cache;
}

/** Fixed-decimal formatting with a real minus sign. */
export const num = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d).replace(/^-/, "−") : "—");

/** Scientific notation with superscript exponent: 9.5e-12 → "9.5 × 10⁻¹²". */
export function sci(x: number, d = 1): string {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const [m, e] = x.toExponential(d).split("e") as [string, string];
  const sup = e.replace(/^\+/, "").replace(/[-0-9]/g, (c) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]!);
  return `${m.replace(/^-/, "−")} × 10${sup}`;
}
