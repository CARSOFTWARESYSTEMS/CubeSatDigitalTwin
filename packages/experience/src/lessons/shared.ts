// Engine helpers shared by several lessons (no React, no physics of their own: they configure
// engine runs and read engine results).
import { applyOverrides, orbitalPeriod, scenarioParameters, semiMajorAxis, type AttitudeMode, type SimulationResult } from "@cubetwin/core";

export const ATTITUDE_LABEL: Record<AttitudeMode, string> = {
  "sun-face": "Sun-pointing face", "sun-edge": "Sun-pointing edge", nadir: "Nadir-pointing", inertial: "Inertial", tumbling: "Tumbling",
};

/** Reference orbital period (s) of the nominal scenario. */
export const REF_PERIOD = orbitalPeriod(semiMajorAxis(scenarioParameters("nominal").orbit.altitude));

/** One orbit of the nominal scenario with the given attitude and β (β mode). */
export function oneOrbit(attitude: AttitudeMode, beta: number, extra: Record<string, Record<string, unknown>> = {}) {
  return applyOverrides(applyOverrides(scenarioParameters("nominal"), { operations: { attitude }, environment: { sunModel: "beta", betaAngle: beta }, simulation: { duration: REF_PERIOD } }), extra);
}

/** Orbit-average bus power of a run (W). */
export const orbitAverageBus = (r: SimulationResult) => r.ledger.busJ / r.params.simulation.duration;
