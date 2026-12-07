import { describe, expect, test } from "vitest";
import { j2Acceleration, j2SecularRates, perturbationBudget, rk4J2, sunSynchronousInclination, J2 } from "./perturbations";
import { sunlitFraction, R_SUN } from "./shadow";
import { elementsToState, stateToElements } from "./kepler";
import { eclipseFraction } from "./eclipse";
import { MU_EARTH, R_EARTH } from "./constants";
import type { Vec3 } from "./vec";

const D = Math.PI / 180;
const AU = 1.495978707e11;

describe("J2 perturbation (lesson 12)", () => {
  test("sun-synchronous inclination at 500 km is 97.4°; at 800 km 98.6°", () => {
    expect(sunSynchronousInclination(R_EARTH + 500e3) / D).toBeCloseTo(97.40, 1);
    expect(sunSynchronousInclination(R_EARTH + 800e3) / D).toBeCloseTo(98.60, 1);
  });
  test("ISS-like orbit: the node regresses about 5° per day; polar orbits do not regress", () => {
    const iss = j2SecularRates(R_EARTH + 420e3, 0, 51.6 * D);
    expect((iss.raanDot * 86400) / D).toBeLessThan(-4.9);
    expect((iss.raanDot * 86400) / D).toBeGreaterThan(-5.2);
    expect(Math.abs(j2SecularRates(R_EARTH + 500e3, 0, 90 * D).raanDot)).toBeLessThan(1e-20);
    // critical inclination 63.43°: argument of perigee frozen
    expect(Math.abs(j2SecularRates(R_EARTH + 800e3, 0.1, Math.acos(Math.sqrt(1 / 5))).argpDot)).toBeLessThan(1e-18);
  });
  test("numerical RK4 with the J2 acceleration reproduces the secular node rate over one day (≤ 2 %)", () => {
    const el = { a: R_EARTH + 500e3, e: 0.001, i: 51.6 * D, raan: 0.5, argp: 0, nu: 0 };
    let s = elementsToState(el);
    const nodes: { t: number; raan: number }[] = [];
    let prevZ = s.r[2];
    for (let t = 0; t < 86400; t += 10) {
      s = rk4J2(s, 10);
      if (prevZ < 0 && s.r[2] >= 0) nodes.push({ t: t + 10, raan: stateToElements(s).raan });
      prevZ = s.r[2];
    }
    const unwrap = nodes.map((n) => n.raan);
    for (let k = 1; k < unwrap.length; k++) while (unwrap[k]! - unwrap[k - 1]! > Math.PI) unwrap[k]! -= 2 * Math.PI;
    const slope = (unwrap.at(-1)! - unwrap[0]!) / (nodes.at(-1)!.t - nodes[0]!.t);
    const secular = j2SecularRates(el.a, el.e, el.i).raanDot;
    expect(Math.abs(slope - secular) / Math.abs(secular)).toBeLessThan(0.02);
  });
  test("J2 acceleration: equatorial magnitude and its ratio to gravity", () => {
    const r: Vec3 = [R_EARTH + 500e3, 0, 0];
    const a = Math.hypot(...j2Acceleration(r));
    expect(a).toBeCloseTo((1.5 * J2 * MU_EARTH * R_EARTH ** 2) / r[0] ** 4, 12);
    const b = perturbationBudget({ altitudeM: 500e3, densityKgM3: 5e-13, dragCoefficient: 2.2, areaToMass: 0.03 / 4, reflectivity: 1.3 });
    const g = b.find((x) => x.id === "central")!.accel, j = b.find((x) => x.id === "j2")!.accel;
    expect(j / g).toBeGreaterThan(1e-3); expect(j / g).toBeLessThan(2e-3);
    for (const x of b.filter((x) => x.id !== "central" && x.id !== "j2")) expect(x.accel, x.id).toBeLessThan(j / 100);
  });
});

describe("conical shadow (lesson 12)", () => {
  const sun: Vec3 = [AU, 0, 0];
  test("full light, umbra and a continuous penumbra", () => {
    expect(sunlitFraction([0, R_EARTH + 500e3, 0], sun)).toBe(1);
    expect(sunlitFraction([-(R_EARTH + 500e3), 0, 0], sun)).toBe(0);
    const a = R_EARTH + 500e3;
    let prev = 1;
    for (let k = 0; k <= 20000; k++) { // sweep across the shadow entry (penumbra ≈ 0.01 rad of orbit wide)
      const ang = Math.PI / 2 + (k / 20000) * 0.4;
      const f = sunlitFraction([a * Math.cos(ang), a * Math.sin(ang), 0], sun);
      expect(f).toBeLessThanOrEqual(prev + 1e-12);
      expect(Math.abs(f - prev)).toBeLessThan(0.02);
      prev = f;
    }
  });
  test("at 500 km, β = 0: penumbra lasts ≈ 8–10 s; the conical half-light eclipse matches the cylinder within 10 s", () => {
    const a = R_EARTH + 500e3, n = Math.sqrt(MU_EARTH / a ** 3), T = (2 * Math.PI) / n;
    let pen = 0, dark = 0;
    for (let t = 0; t < T; t += 0.1) {
      const f = sunlitFraction([a * Math.cos(n * t), a * Math.sin(n * t), 0], sun);
      if (f > 1e-6 && f < 1 - 1e-6) pen += 0.1;
      if (f < 0.5) dark += 0.1;
    }
    expect(pen / 2).toBeGreaterThan(7); expect(pen / 2).toBeLessThan(11);
    expect(Math.abs(dark - eclipseFraction(a, 0) * T)).toBeLessThan(10);
    expect(R_SUN).toBeGreaterThan(6.9e8);
  });
});
