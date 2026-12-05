// Engine facts behind every number in the Keynote. Nothing here is typed by hand:
// each value is computed by @cubetwin/core from the reference mission, or checked
// against spec/fixtures values that were derived independently of the engine.
import {
  applyOverrides, boxFaces, circularSpeed, COMPONENTS, eclipseFraction, J_PER_WH, kalmanSoc, orbitalPeriod, R_EARTH, referenceMission,
  scenarioParameters, semiMajorAxis, simulate, solarArray, syntheticSoc, type SimulationResult,
} from "@cubetwin/core";
import orbitFx from "../../../../spec/fixtures/orbit.json";
import eclipseFx from "../../../../spec/fixtures/eclipse.json";
import solarFx from "../../../../spec/fixtures/solar.json";
import type { KeynoteFacts } from "./content";

export interface Check { name: string; expected: number; computed: number; tol: number; unit: string; basis: string }

/** Live verification checks: engine values against independently derived fixtures (chapter 9). */
export function liveChecks(nominal: SimulationResult): Check[] {
  const orbit500 = (orbitFx.cases as { name: string; inputs: { altitudeM?: number }; expected: { periodS?: number } }[]).find((c) => c.inputs.altitudeM === 500e3 && c.expected.periodS)!;
  const ecl = (eclipseFx.cases as { inputs: { altitudeM: number; betaDeg?: number }; expected: { fraction?: number } }[]).find((c) => c.inputs.altitudeM === 500e3 && c.inputs.betaDeg === 0)!;
  const sun = (solarFx.cases as { name: string; expected: { orbitAverageBusW?: number } }[]).find((c) => c.name === "orbit-average bus power sun-face beta=0")!;
  const T = orbitalPeriod(semiMajorAxis(500e3));
  const first = nominal.orbits[0]!;
  const a = simulate(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: 1200 } }));
  const b = simulate(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: 1200 } }));
  const same = JSON.stringify(a.samples) === JSON.stringify(b.samples) ? 0 : 1;
  return [
    { name: "Orbital period, 500 km", expected: orbit500.expected.periodS!, computed: T, tol: 1e-12 * orbit500.expected.periodS!, unit: "s", basis: "closed form T = 2π√(a³/μ)" },
    { name: "Eclipse fraction, β = 0°", expected: ecl.expected.fraction!, computed: eclipseFraction(semiMajorAxis(500e3), 0, R_EARTH), tol: 1e-12, unit: "", basis: "cylindrical-shadow closed form" },
    { name: "Eclipse time in orbit 1 (located events)", expected: ecl.expected.fraction! * T, computed: first.eclipseS, tol: 0.004, unit: "s", basis: "closed form vs bisection-located events" },
    { name: "Orbit-average power, Sun-pointing", expected: sun.expected.orbitAverageBusW!, computed: (first.generatedWh * J_PER_WH) / (first.endS - first.startS), tol: 1e-5 * sun.expected.orbitAverageBusW!, unit: "W", basis: "independent orbit-plane quadrature" },
    { name: "Energy closure over the run", expected: 0, computed: nominal.ledger.electricalResidualJ / J_PER_WH, tol: 1e-9, unit: "Wh", basis: "conservation of energy" },
    { name: "Deterministic replay", expected: 0, computed: same, tol: 0, unit: "", basis: "two runs, byte-identical" },
  ];
}

export const checkPasses = (c: Check) => Math.abs(c.computed - c.expected) <= c.tol;

/** Synthetic SOC measurements and the one-state Kalman estimate (chapter 7): engine SOC + Gaussian noise, seeded. */
export function realityData(nadir: SimulationResult) {
  const z = syntheticSoc(nadir, { periodS: 240, sigma: 0.02, seed: 20261204 });
  const k = kalmanSoc(nadir, z, { x0: 0.6, p0: 0.04, q: 2e-9, r: 0.02 });
  return { z, k };
}

export function computeFacts(nominal: SimulationResult, nadir: SimulationResult): KeynoteFacts {
  const p = referenceMission();
  const a = semiMajorAxis(p.orbit.altitude);
  const faces = boxFaces(p.structure.dimensions, p.solar.cellAreaPerLongFace);
  const one = solarArray(faces, [1, 0, 0, 0, 0, 0], false, { irradianceWm2: p.environment.solarIrradiance, cellEfficiency: p.solar.cellEfficiency, conversionEfficiency: p.solar.conversionEfficiency });
  const o1 = nominal.orbits[0]!, n1 = nadir.orbits[0]!;
  let drop = 0, inside = false;
  for (const s of nominal.samples) { if (s.shadow) { inside = true; drop += -Math.min(0, s.storedW) * s.dt; } else if (inside) break; }
  const { k } = realityData(nadir);
  const last = k[k.length - 1]!;
  const checks = liveChecks(nominal);
  return {
    altitudeKm: p.orbit.altitude / 1000, periodMin: orbitalPeriod(a) / 60, speedKmS: circularSpeed(a) / 1000, eclipseMin: o1.eclipseS / 60,
    betaDeg: nominal.samples[0]!.betaDeg, faceW: one.busW,
    sunFaceAvgW: (o1.generatedWh * J_PER_WH) / (o1.endS - o1.startS), nadirAvgW: (n1.generatedWh * J_PER_WH) / (n1.endS - n1.startS),
    loadAvgW: nominal.metrics.meanServedW, eclipseDod: drop / (p.battery.nominalEnergy * J_PER_WH * p.initial.soh), batteryWh: p.battery.nominalEnergy,
    irradianceWm2: p.environment.solarIrradiance, dimsCm: p.structure.dimensions.map((d) => d * 100) as [number, number, number],
    residualWh: nominal.ledger.electricalResidualJ / J_PER_WH, runHours: nominal.params.simulation.duration / 3600, runOrbits: nominal.orbits.length,
    componentCount: COMPONENTS.length, subsystemCount: new Set(COMPONENTS.map((c) => c.subsystem)).size,
    kalmanTwoSigmaPct: 2 * last.sigma * 100, kalmanHours: last.t / 3600,
    checksPassed: checks.filter(checkPasses).length, checksTotal: checks.length,
  };
}
