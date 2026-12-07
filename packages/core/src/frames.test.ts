import { describe, expect, test } from "vitest";
import { bodyAxes, earthRotationAngle, ecefToEci, ecefToGeodetic, eciToEcef, geodeticToEcef, groundTrack, OMEGA_EARTH, rswAxes, STELLAR_DAY_S, toRsw } from "./frames";
import { integrate, INTEGRATORS } from "./integrators";
import { elementsToState, keplerPeriod, advance } from "./kepler";
import { SIDEREAL_DAY_S } from "./coverage";
import { JD_J2000, MU_EARTH, R_EARTH } from "./constants";
import { cross, dot, norm, sub, type Vec3 } from "./vec";

describe("reference frames (lesson 11)", () => {
  test("Earth Rotation Angle: IERS value at J2000, one turn per stellar day (not per sidereal day)", () => {
    expect(earthRotationAngle(JD_J2000) / (2 * Math.PI)).toBeCloseTo(0.779057273264, 12);
    const jd = 2461380.25; // 2026-12-06 18:00 UTC
    const d = earthRotationAngle(jd + STELLAR_DAY_S / 86400) - earthRotationAngle(jd);
    expect(Math.abs(Math.sin(d))).toBeLessThan(5e-9); // back to the same angle (mod 2π); a JD in a double resolves ≈ 40 µs ≈ 3e-9 rad
    // the sidereal day is 8.4 ms shorter: the ERA has not quite completed the turn
    const ds = earthRotationAngle(jd + SIDEREAL_DAY_S / 86400) - earthRotationAngle(jd);
    expect(Math.abs(Math.sin(ds))).toBeCloseTo((STELLAR_DAY_S - SIDEREAL_DAY_S) * OMEGA_EARTH, 8);
    // ERA rate equals ω⊕ (7.292115e-5 rad/s) to the precision of ω⊕'s published value
    const rate = (earthRotationAngle(jd + 1000 / 86400) - earthRotationAngle(jd)) / 1000; // 1000 s window: JD rounding ≈ 40 µs
    expect(Math.abs(rate - OMEGA_EARTH) / OMEGA_EARTH).toBeLessThan(1e-6);
  });
  test("ECI ↔ ECEF round trip for position and velocity", () => {
    const r: Vec3 = [4.2e6, -3.1e6, 4.9e6], v: Vec3 = [3100, 5200, -2900];
    for (const th of [0, 0.7, 3.9]) {
      const e = eciToEcef(r, v, th), b = ecefToEci(e.r, e.v, th);
      expect(norm(sub(b.r, r))).toBeLessThan(1e-8);
      expect(norm(sub(b.v!, v))).toBeLessThan(1e-11);
    }
  });
  test("a geostationary spacecraft stands still in ECEF", () => {
    const a = Math.cbrt(MU_EARTH * (SIDEREAL_DAY_S / (2 * Math.PI)) ** 2);
    const s = elementsToState({ a, e: 0, i: 0, raan: 0, argp: 0, nu: 0.3 });
    const e = eciToEcef(s.r, s.v, 1.1);
    expect(norm(e.v!)).toBeLessThan(0.5); // m/s; ω⊕ and the sidereal day are both rounded published values
  });
  test("geodetic ↔ ECEF round trip on WGS 84, including the poles and orbit altitudes", () => {
    for (const g of [{ latDeg: 0, lonDeg: 0, altM: 0 }, { latDeg: 12.97, lonDeg: 77.59, altM: 920 }, { latDeg: -33.9, lonDeg: 151.2, altM: 500e3 }, { latDeg: 89.9999, lonDeg: -60, altM: 35786e3 }, { latDeg: 51.5, lonDeg: -0.1, altM: -50 }]) {
      const b = ecefToGeodetic(geodeticToEcef(g));
      expect(Math.abs(b.latDeg - g.latDeg)).toBeLessThan(1e-9);
      expect(Math.abs(((b.lonDeg - g.lonDeg + 540) % 360) - 180)).toBeLessThan(1e-9);
      expect(Math.abs(b.altM - g.altM)).toBeLessThan(1e-4);
    }
    expect(ecefToGeodetic([0, 0, 7e6]).latDeg).toBe(90);
    // polar radius from the ellipsoid: 6 356 752.314 m
    expect(norm(geodeticToEcef({ latDeg: 90, lonDeg: 0, altM: 0 }))).toBeCloseTo(6356752.314, 2);
  });
  test("RSW and body axes are orthonormal, right-handed; RSW components of r and v", () => {
    const s = elementsToState({ a: 6878e3, e: 0.01, i: 1.2, raan: 0.4, argp: 0.3, nu: 1 });
    const ax = rswAxes(s.r, s.v);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(dot(ax[i]!, ax[j]!)).toBeCloseTo(i === j ? 1 : 0, 12);
    expect(dot(cross(ax[0], ax[1]), ax[2])).toBeCloseTo(1, 12);
    const rr = toRsw(s.r, ax);
    expect(rr[0]).toBeCloseTo(norm(s.r), 4); expect(Math.abs(rr[1])).toBeLessThan(1e-6); expect(Math.abs(rr[2])).toBeLessThan(1e-6);
    expect(Math.abs(toRsw(s.v, ax)[2])).toBeLessThan(1e-9); // velocity has no cross-track component
    const q = [0.1, -0.3, 0.5, Math.sqrt(1 - 0.01 - 0.09 - 0.25)];
    const b = bodyAxes(q);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(dot(b[i]!, b[j]!)).toBeCloseTo(i === j ? 1 : 0, 12);
    expect(dot(cross(b[0], b[1]), b[2])).toBeCloseTo(1, 12);
  });
  test("ground track: an equatorial prograde orbit stays at latitude 0 and drifts west relative to Earth", () => {
    const el = { a: R_EARTH + 500e3, e: 0, i: 0, raan: 0, argp: 0, nu: 0 };
    const pts = Array.from({ length: 10 }, (_, k) => ({ t: k * 60, r: elementsToState(advance(el, k * 60)).r }));
    const g = groundTrack(JD_J2000, pts);
    for (const p of g) expect(Math.abs(p.latDeg)).toBeLessThan(1e-6);
    expect(((g[1]!.lonDeg - g[0]!.lonDeg + 540) % 360) - 180).toBeGreaterThan(0); // moves east, slower than inertially
  });
});

describe("integrators (lesson 11)", () => {
  const el = { a: 7000e3, e: 0.1, i: 0.9, raan: 0.3, argp: 1, nu: 0 };
  const s0 = elementsToState(el), T = keplerPeriod(el.a);
  test("orders of accuracy: halving the step divides the one-orbit error by about 2^order", () => {
    const D = 0.37 * T; // an arbitrary phase: over exactly one period symplectic Euler's phase errors cancel and it looks second order
    const truth = elementsToState(advance(el, D)).r;
    for (const m of INTEGRATORS) {
      const err = (h: number) => norm(sub(integrate(m.id, s0, D, h, 4).states.at(-1)!.r, truth));
      const h = m.order >= 4 ? 40 : m.order === 2 ? 5 : 0.5;
      const p = Math.log2(err(h) / err(h / 2));
      expect(p, m.id).toBeGreaterThan(m.order - 0.4);
      expect(p, m.id).toBeLessThan(m.order + 0.6);
    }
  }, 120_000);
  test("long runs: symplectic Verlet keeps the energy error bounded, explicit Euler drifts", () => {
    // compare the peak error in the first and second halves of a 20-orbit run (the error oscillates within each orbit)
    const halves = (x: number[]) => { const m = Math.floor(x.length / 2); return [Math.max(...x.slice(1, m)), Math.max(...x.slice(m))] as const; };
    const [v1, v2] = halves(integrate("verlet", s0, 20 * T, 20, 2000).energyError);
    const [e1, e2] = halves(integrate("euler", s0, 20 * T, 0.5, 2000).energyError);
    expect(v2).toBeLessThan(v1 * 1.3); // bounded, no secular growth
    expect(e2).toBeGreaterThan(e1 * 1.6); // grows roughly linearly with time
  }, 120_000);
});
