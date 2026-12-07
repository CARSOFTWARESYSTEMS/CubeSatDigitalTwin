import { describe, expect, test } from "vitest";
import { advance, apoapsisAfterBurn, apsides, eccentricFromTrue, elementsToState, keplerPeriod, meanFromEccentric, orbitPath, solveKepler, stateToElements, trueFromEccentric, visViva, wrap2pi, type Elements } from "./kepler";
import { angularMomentum, propagateTwoBody, specificEnergy } from "./orbit";
import { MU_EARTH, R_EARTH } from "./constants";
import { norm, sub } from "./vec";

const D = Math.PI / 180;
const angDiff = (a: number, b: number) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);

describe("Keplerian motion (lesson 10)", () => {
  test("Kepler's equation: residual at machine precision for e up to 0.99", () => {
    for (const e of [0, 0.01, 0.3, 0.7, 0.9, 0.99]) for (let k = 0; k < 64; k++) {
      const M = (k / 64) * 2 * Math.PI;
      const { E, iterations } = solveKepler(M, e);
      expect(Math.abs(wrap2pi(E - e * Math.sin(E)) - wrap2pi(M)) % (2 * Math.PI)).toBeLessThan(1e-12);
      expect(iterations).toBeLessThan(30);
    }
  });
  test("anomaly conversions are mutual inverses", () => {
    for (const e of [0, 0.2, 0.8]) for (const nu of [0.1, 1, 2.5, 3.5, 6]) {
      expect(angDiff(trueFromEccentric(eccentricFromTrue(nu, e), e), nu)).toBeLessThan(1e-12);
      const E = eccentricFromTrue(nu, e);
      expect(angDiff(trueFromEccentric(solveKepler(meanFromEccentric(E, e), e).E, e), nu)).toBeLessThan(1e-11);
    }
  });
  test("elements → state → elements round trip (general, circular and equatorial cases)", () => {
    const cases: Elements[] = [
      { a: 7000e3, e: 0.1, i: 51.6 * D, raan: 40 * D, argp: 70 * D, nu: 200 * D },
      { a: 26560e3, e: 0.7, i: 63.4 * D, raan: 300 * D, argp: 270 * D, nu: 10 * D },
      { a: 6878e3, e: 0.001, i: 97.4 * D, raan: 10 * D, argp: 90 * D, nu: 45 * D },
    ];
    for (const c of cases) {
      const back = stateToElements(elementsToState(c));
      expect(Math.abs(back.a - c.a) / c.a).toBeLessThan(1e-12);
      expect(Math.abs(back.e - c.e)).toBeLessThan(1e-12);
      for (const k of ["i", "raan", "argp", "nu"] as const) expect(angDiff(back[k], c[k]), k).toBeLessThan(1e-9);
      const s1 = elementsToState(back), s0 = elementsToState(c);
      expect(norm(sub(s1.r, s0.r))).toBeLessThan(1e-5);
    }
    // circular: ν becomes the argument of latitude; equatorial: Ω = 0, ω becomes the longitude of periapsis
    const circ = stateToElements(elementsToState({ a: 7000e3, e: 0, i: 30 * D, raan: 20 * D, argp: 0, nu: 50 * D }));
    expect(circ.e).toBe(0); expect(angDiff(circ.nu, 50 * D)).toBeLessThan(1e-9);
    const eq = stateToElements(elementsToState({ a: 7000e3, e: 0.2, i: 0, raan: 0, argp: 120 * D, nu: 30 * D }));
    expect(eq.raan).toBe(0); expect(angDiff(eq.argp, 120 * D)).toBeLessThan(1e-9);
  });
  test("vis-viva, energy and angular momentum agree with the state vectors", () => {
    const el: Elements = { a: 8000e3, e: 0.15, i: 0.5, raan: 1, argp: 2, nu: 2.2 };
    const s = elementsToState(el);
    expect(norm(s.v)).toBeCloseTo(visViva(norm(s.r), el.a), 6);
    expect(specificEnergy(s)).toBeCloseTo(-MU_EARTH / (2 * el.a), 3);
    expect(norm(angularMomentum(s))).toBeCloseTo(apsides(el).hM2s, 1);
  });
  test("500 km circular: T = 94.6 min; RK4 (10 s) agrees with Kepler after 10 orbits to < 1 m", () => {
    const a = R_EARTH + 500e3;
    expect(keplerPeriod(a) / 60).toBeCloseTo(94.62, 1);
    const el: Elements = { a: 7200e3, e: 0.05, i: 51.6 * D, raan: 0.3, argp: 1.1, nu: 0 };
    const T = keplerPeriod(el.a);
    const num = propagateTwoBody(elementsToState(el), 10 * T, 10);
    const ana = elementsToState(advance(el, 10 * T));
    expect(norm(sub(num.r, ana.r))).toBeLessThan(1);
    // and a coarse step is visibly worse (the lesson's experiment)
    const coarse = propagateTwoBody(elementsToState(el), 10 * T, 120);
    expect(norm(sub(coarse.r, ana.r))).toBeGreaterThan(10 * norm(sub(num.r, ana.r)));
  });
  test("Kepler's second law: equal areas in equal times", () => {
    const el: Elements = { a: 12000e3, e: 0.5, i: 0, raan: 0, argp: 0, nu: 0 };
    const T = keplerPeriod(el.a), h = apsides(el).hM2s;
    // area swept in Δt is h Δt / 2 regardless of where on the orbit
    for (const t0 of [0, T / 4, T / 2]) {
      const n = 2000, dt = T / 20;
      let area = 0;
      for (let k = 0; k < n; k++) {
        const r1 = elementsToState(advance(el, t0 + (k * dt) / n)).r, r2 = elementsToState(advance(el, t0 + ((k + 1) * dt) / n)).r;
        area += 0.5 * Math.abs(r1[0] * r2[1] - r1[1] * r2[0]);
      }
      expect(Math.abs(area - (h * dt) / 2) / ((h * dt) / 2)).toBeLessThan(1e-4);
    }
  });
  test("orbit path closes; a tangential perigee burn raises apogee as vis-viva predicts", () => {
    const el: Elements = { a: 6878e3, e: 0, i: 0.9, raan: 0, argp: 0, nu: 0 };
    const p = orbitPath(el, 64);
    expect(norm(sub(p[0]!, p[64]!))).toBeLessThan(1e-6);
    const b = apoapsisAfterBurn(el, 100);
    expect(b.raM).toBeGreaterThan(el.a);
    // check against vis-viva directly
    const vp = visViva(el.a, el.a) + 100;
    expect(1 / (2 / el.a - vp * vp / MU_EARTH)).toBeCloseTo(b.a, 3);
    expect(apoapsisAfterBurn(el, 0).raM).toBeCloseTo(el.a, 3);
  });
});
