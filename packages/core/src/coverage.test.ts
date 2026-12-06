// Coverage geometry: closed forms against independent constructions.
import { describe, expect, test } from "vitest";
import { R_EARTH } from "./constants";
import { coverage, groundTrackSpeed } from "./coverage";

describe("coverage", () => {
  test("horizon: tangent line from the satellite (Pythagoras) and λ₀ = acos(R/(R+h))", () => {
    for (const h of [400e3, 500e3, 20200e3, 35786e3]) {
      const c = coverage(h, 0);
      const r = R_EARTH + h;
      expect(Math.abs(c.slantRangeM - Math.sqrt(r * r - R_EARTH * R_EARTH))).toBeLessThan(1e-6);
      expect(Math.abs(c.centralAngleDeg - (Math.acos(R_EARTH / r) * 180) / Math.PI)).toBeLessThan(1e-12);
      // At the horizon the nadir angle and central angle are complementary.
      expect(Math.abs(c.nadirAngleDeg + c.centralAngleDeg - 90)).toBeLessThan(1e-12);
    }
  });
  test("the triangle closes: law of cosines with the elevation angle", () => {
    for (const [h, e] of [[500e3, 10], [500e3, 30], [35786e3, 5]] as const) {
      const c = coverage(h, e);
      const r = R_EARTH + h, lam = (c.centralAngleDeg * Math.PI) / 180;
      // ρ² = R² + r² − 2 R r cos λ
      expect(Math.abs(c.slantRangeM ** 2 - (R_EARTH ** 2 + r * r - 2 * R_EARTH * r * Math.cos(lam))) / c.slantRangeM ** 2).toBeLessThan(1e-12);
      // the elevation at the ground point: angle between the local vertical and the line of sight is 90° − ε
      const cosZen = (r * Math.cos(lam) - R_EARTH) / c.slantRangeM;
      expect(Math.abs(Math.acos(cosZen) * 180 / Math.PI - (90 - e))).toBeLessThan(1e-9);
    }
  });
  test("area fraction: a spherical cap; GEO sees about 42 % of Earth at the horizon", () => {
    const geo = coverage(35786e3, 0);
    expect(geo.areaFraction).toBeGreaterThan(0.42);
    expect(geo.areaFraction).toBeLessThan(0.43);
    expect(coverage(500e3, 10).areaFraction).toBeLessThan(coverage(500e3, 0).areaFraction);
  });
  test("ground-track speed scales by R/(R+h)", () => {
    expect(groundTrackSpeed(7612, 500e3)).toBeCloseTo((7612 * R_EARTH) / (R_EARTH + 500e3), 9);
  });
  test("refuses impossible inputs", () => {
    expect(() => coverage(-1)).toThrow();
    expect(() => coverage(500e3, 90)).toThrow();
  });
});
