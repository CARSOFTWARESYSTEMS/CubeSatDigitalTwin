// Mission parameters: loading the provenance-annotated parameter file
// (spec/parameters/*.json), applying scenario overrides, and validating.
import { ATTITUDE_MODES, type AttitudeMode } from "./spacecraft";

/** One annotated value as stored in the parameter file. */
export interface Annotated<T> {
  value: T;
  unit: string;
  source: "assumption" | "cited" | "derived" | "measured";
  ref?: string;
  note?: string;
  component?: string;
}

type Section = Record<string, Annotated<unknown>>;
export interface ParameterFile {
  id: string;
  name: string;
  version: string;
  status: string;
  notice: string;
  epochUtc: string;
  [section: string]: Section | string;
}

/** Plain values used by the models. Units are in the field names. */
export interface MissionParameters {
  id: string;
  version: string;
  epochUtc: string;
  orbit: { altitude: number; inclination: number; raan: number; argumentOfLatitudeAtEpoch: number };
  environment: {
    sunModel: "beta" | "ephemeris";
    /** Degrees; required for sunModel "beta", null for "ephemeris". */
    betaAngle: number | null;
    solarIrradiance: number;
    scaleIrradianceWithDistance: boolean;
    earthInfrared: number;
    albedo: number;
  };
  structure: { dimensions: [number, number, number]; mass: number };
  solar: { cellAreaPerLongFace: number; cellEfficiency: number; conversionEfficiency: number };
  battery: {
    nominalEnergy: number; nominalVoltage: number; socMin: number; socMax: number;
    chargeEfficiency: number; dischargeEfficiency: number; maxChargePower: number; maxDischargePower: number;
  };
  thermal: {
    absorptivity: number; emissivity: number; heatCapacity: number; initialTemperature: number;
    /** Heater load coupling on or off (off in the reference mission, see 13-SCIENTIFIC-CORRECTIONS §13.9). */
    heaterEnabled: boolean;
    heaterPower: number; heaterOnBelow: number; heaterOffAbove: number;
  };
  loads: {
    obc: number; epsOverhead: number; adcsPointing: number; adcsSafe: number; radioReceive: number;
    radioTransmit: number; radioRfFraction: number; safeBeaconDuty: number; payload: number;
  };
  operations: {
    attitude: AttitudeMode; safeAttitude: AttitudeMode; payloadDuty: number; payloadPhase: number;
    passesPerDay: number; passDuration: number; firstPassOffset: number;
    reserveSoc: number; safeEntrySoc: number; recoverySoc: number; recoveryDwell: number;
  };
  initial: { soc: number; soh: number };
  simulation: { duration: number; step: number; eclipseOverride: number | null };
}

export type MissionOverrides = { [K in keyof MissionParameters]?: MissionParameters[K] extends object ? Partial<MissionParameters[K]> : never };

const SECTIONS = ["orbit", "environment", "structure", "solar", "battery", "thermal", "loads", "operations", "initial", "simulation"] as const;

/** Strip the annotations: { value, unit, source } -> value. */
export function loadParameters(file: ParameterFile): MissionParameters {
  const out: Record<string, unknown> = { id: file.id, version: file.version, epochUtc: file.epochUtc };
  for (const s of SECTIONS) {
    const section = file[s];
    if (!section || typeof section !== "object") throw new Error(`Parameter file is missing section "${s}".`);
    out[s] = Object.fromEntries(Object.entries(section).map(([k, a]) => [k, (a as Annotated<unknown>).value]));
  }
  const params = out as unknown as MissionParameters;
  validateParameters(params);
  return params;
}

/** Apply scenario overrides. Unknown sections or keys are rejected, never ignored. */
export function applyOverrides(base: MissionParameters, overrides: MissionOverrides | Record<string, Record<string, unknown>>): MissionParameters {
  const next = structuredClone(base) as unknown as Record<string, Record<string, unknown>>;
  for (const [section, values] of Object.entries(overrides ?? {})) {
    if (!(SECTIONS as readonly string[]).includes(section)) throw new Error(`Unknown parameter section "${section}".`);
    const target = next[section]!;
    for (const [key, value] of Object.entries(values ?? {})) {
      if (!(key in target)) throw new Error(`Unknown parameter "${section}.${key}".`);
      target[key] = value;
    }
  }
  const params = next as unknown as MissionParameters;
  validateParameters(params);
  return params;
}

function check(cond: boolean, message: string) {
  if (!cond) throw new Error(`Invalid parameter: ${message}`);
}
const finite = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const fraction = (x: unknown) => finite(x) && x >= 0 && x <= 1;
const efficiency = (x: unknown) => finite(x) && x > 0 && x <= 1;

export function validateParameters(p: MissionParameters): void {
  check(!Number.isNaN(Date.parse(p.epochUtc)), "epochUtc must be an ISO-8601 instant");
  check(finite(p.orbit.altitude) && p.orbit.altitude >= 150e3 && p.orbit.altitude <= 2000e3, "orbit.altitude must be 150–2000 km (LEO)");
  check(finite(p.orbit.inclination) && p.orbit.inclination >= 0 && p.orbit.inclination <= 180, "orbit.inclination must be 0–180°");
  check(finite(p.orbit.raan) && finite(p.orbit.argumentOfLatitudeAtEpoch), "orbit angles must be finite");
  const env = p.environment;
  check(env.sunModel === "beta" || env.sunModel === "ephemeris", 'environment.sunModel must be "beta" or "ephemeris"');
  if (env.sunModel === "beta") {
    check(finite(env.betaAngle) && env.betaAngle >= -90 && env.betaAngle <= 90, "environment.betaAngle must be −90–90° when sunModel is \"beta\"");
    // The analytical beta experiment holds the Sun fixed; scaling by the date's distance would contradict it.
    check(env.scaleIrradianceWithDistance === false, "scaleIrradianceWithDistance must be false when sunModel is \"beta\" (no date-dependent Sun)");
  } else {
    check(env.betaAngle === null, "environment.betaAngle must be null when sunModel is \"ephemeris\" (beta then follows from the epoch and orbit)");
  }
  check(typeof env.scaleIrradianceWithDistance === "boolean", "scaleIrradianceWithDistance must be true or false");
  check(finite(p.environment.solarIrradiance) && p.environment.solarIrradiance > 0 && p.environment.solarIrradiance < 2000, "environment.solarIrradiance must be 0–2000 W/m²");
  check(finite(p.environment.earthInfrared) && p.environment.earthInfrared >= 0 && p.environment.earthInfrared < 500, "environment.earthInfrared out of range");
  check(fraction(p.environment.albedo), "environment.albedo must be 0–1");
  check(p.structure.dimensions.length === 3 && p.structure.dimensions.every((d) => finite(d) && d > 0 && d < 2), "structure.dimensions must be three positive lengths in metres");
  check(finite(p.structure.mass) && p.structure.mass > 0, "structure.mass must be positive");
  check(finite(p.solar.cellAreaPerLongFace) && p.solar.cellAreaPerLongFace >= 0, "solar.cellAreaPerLongFace must be ≥ 0");
  check(efficiency(p.solar.cellEfficiency) && p.solar.cellEfficiency < 0.5, "solar.cellEfficiency must be 0–0.5");
  check(efficiency(p.solar.conversionEfficiency), "solar.conversionEfficiency must be 0–1");
  const b = p.battery;
  check(finite(b.nominalEnergy) && b.nominalEnergy > 0 && b.nominalEnergy <= 1000, "battery.nominalEnergy must be 0–1000 Wh");
  check(fraction(b.socMin) && fraction(b.socMax) && b.socMin < b.socMax, "battery SOC window must satisfy 0 ≤ min < max ≤ 1");
  check(efficiency(b.chargeEfficiency) && efficiency(b.dischargeEfficiency), "battery efficiencies must be 0–1");
  check(finite(b.maxChargePower) && b.maxChargePower > 0 && finite(b.maxDischargePower) && b.maxDischargePower > 0, "battery power limits must be positive");
  const t = p.thermal;
  check(fraction(t.absorptivity) && efficiency(t.emissivity), "thermal optical properties must be 0–1");
  check(t.absorptivity >= p.solar.cellEfficiency, "absorptivity must be ≥ cell efficiency (cells cannot convert more light than the surface absorbs)");
  check(finite(t.heatCapacity) && t.heatCapacity > 0, "thermal.heatCapacity must be positive");
  check(finite(t.initialTemperature) && t.initialTemperature > -150 && t.initialTemperature < 150, "thermal.initialTemperature must be −150–150 °C");
  check(typeof t.heaterEnabled === "boolean", "thermal.heaterEnabled must be true or false");
  check(finite(t.heaterPower) && t.heaterPower >= 0 && t.heaterOnBelow < t.heaterOffAbove, "heater thermostat must have on < off");
  for (const [k, v] of Object.entries(p.loads)) check(finite(v) && v >= 0 && v <= 100, `loads.${k} must be 0–100`);
  check(fraction(p.loads.radioRfFraction) && fraction(p.loads.safeBeaconDuty), "loads fractions must be 0–1");
  const o = p.operations;
  check(ATTITUDE_MODES.includes(o.attitude) && ATTITUDE_MODES.includes(o.safeAttitude), "operations attitude must be a known mode");
  check(fraction(o.payloadDuty) && fraction(o.payloadPhase), "payload duty and phase must be 0–1");
  check(Number.isInteger(o.passesPerDay) && o.passesPerDay >= 0 && o.passesPerDay <= 24, "passesPerDay must be an integer 0–24");
  check(finite(o.passDuration) && o.passDuration >= 0 && o.passDuration * o.passesPerDay <= 86400, "pass schedule must fit in a day");
  check(finite(o.firstPassOffset) && o.firstPassOffset >= 0, "firstPassOffset must be ≥ 0");
  check(fraction(o.safeEntrySoc) && fraction(o.reserveSoc) && fraction(o.recoverySoc), "SOC thresholds must be 0–1");
  check(o.safeEntrySoc < o.recoverySoc, "safe-mode entry must be below recovery (hysteresis)");
  check(finite(o.recoveryDwell) && o.recoveryDwell >= 0, "recoveryDwell must be ≥ 0");
  check(fraction(p.initial.soc) && p.initial.soc >= b.socMin && p.initial.soc <= b.socMax, "initial.soc must lie in the SOC window");
  check(finite(p.initial.soh) && p.initial.soh > 0 && p.initial.soh <= 1, "initial.soh must be 0–1");
  const s = p.simulation;
  check(finite(s.step) && s.step >= 0.1 && s.step <= 600, "simulation.step must be 0.1–600 s");
  check(finite(s.duration) && s.duration > 0 && s.duration <= 14 * 86400, "simulation.duration must be up to 14 days");
  check(s.duration / s.step <= 500_000, "too many steps (duration / step ≤ 500 000)");
  check(s.eclipseOverride === null || (finite(s.eclipseOverride) && s.eclipseOverride >= 0), "eclipseOverride must be null or ≥ 0 s");
}
