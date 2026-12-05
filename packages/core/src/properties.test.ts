// Property-based tests: invariants that must hold for ANY valid mission.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyOverrides, norm, orbitalPeriod, referenceMission, semiMajorAxis, simulate, ATTITUDE_MODES } from "./index";

const mission = fc.record({
  altitude: fc.double({ min: 300e3, max: 1200e3, noNaN: true }),
  inclination: fc.double({ min: 0, max: 180, noNaN: true }),
  raan: fc.double({ min: 0, max: 360, noNaN: true }),
  beta: fc.double({ min: -85, max: 85, noNaN: true }),
  attitude: fc.constantFrom(...ATTITUDE_MODES),
  payloadDuty: fc.double({ min: 0, max: 1, noNaN: true }),
  soh: fc.double({ min: 0.3, max: 1, noNaN: true }),
  soc: fc.double({ min: 0.12, max: 0.99, noNaN: true }),
  nominalEnergy: fc.double({ min: 5, max: 80, noNaN: true }),
  payload: fc.double({ min: 0, max: 8, noNaN: true }),
  ephemeris: fc.boolean(),
  orbits: fc.double({ min: 0.3, max: 3, noNaN: true }),
});

describe("invariants over random valid missions", () => {
  test("SOC stays in the window, flows are non-negative, ledger closes, identity holds, events converge", () => {
    fc.assert(
      fc.property(mission, (m) => {
        const T = orbitalPeriod(semiMajorAxis(m.altitude));
        const p = applyOverrides(referenceMission(), {
          orbit: { altitude: m.altitude, inclination: m.inclination, raan: m.raan },
          environment: m.ephemeris ? { sunModel: "ephemeris", betaAngle: null } : { sunModel: "beta", betaAngle: m.beta },
          operations: { attitude: m.attitude, payloadDuty: m.payloadDuty },
          battery: { nominalEnergy: m.nominalEnergy },
          initial: { soh: m.soh, soc: m.soc },
          loads: { payload: m.payload },
          simulation: { duration: m.orbits * T },
        });
        const r = simulate(p);
        expect(Math.abs(r.ledger.electricalResidualJ)).toBeLessThan(1e-9 * 3600);
        expect(r.ledger.heatIdentityMaxRelError).toBeLessThan(1e-12);
        expect(r.diagnostics.unconvergedEventSteps).toBe(0);
        expect(r.diagnostics.missedThresholdCorrections).toBe(0);
        for (const s of r.samples) {
          expect(s.soc).toBeGreaterThanOrEqual(p.battery.socMin - 1e-12);
          expect(s.soc).toBeLessThanOrEqual(p.battery.socMax + 1e-12);
          expect(Math.abs(norm(s.sunDir) - 1)).toBeLessThan(1e-12);
          expect(Math.abs(Math.hypot(...s.quaternion) - 1)).toBeLessThan(1e-12);
          for (const v of [s.pvW, s.busW, s.chargeW, s.dischargeW, s.curtailedW, s.unmetW, s.batteryHeatW, s.rfW, s.radiatedW, s.incidentW]) expect(v).toBeGreaterThanOrEqual(-1e-12);
          expect(s.temperatureK).toBeGreaterThan(0);
          if (s.shadow) expect(s.pvW).toBe(0);
        }
        // Time is strictly increasing and covers the duration exactly.
        for (let i = 1; i < r.samples.length; i++) expect(r.samples[i]!.t).toBeGreaterThan(r.samples[i - 1]!.t);
        expect(Math.abs(r.samples.at(-1)!.t - p.simulation.duration)).toBeLessThan(1e-6);
      }),
      { numRuns: 60, seed: 20261204 },
    );
  }, 120_000); // generous wall-clock timeout: 60 full simulations, slower when the machine is busy
});
