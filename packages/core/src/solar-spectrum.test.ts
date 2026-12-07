import { describe, expect, test } from "vitest";
import { bandPower, BLACKBODY_TSI, irradianceAt, junctionStack, spectralIrradiance, TSI, ultimateEfficiency, wavelengthFromEv } from "./solar-spectrum";
import { AU } from "./constants";

describe("solar spectrum (lesson 13)", () => {
  test("the nominal-Sun blackbody gives ≈ 1361 W/m² at 1 AU; the scaled spectrum integrates to exactly S", () => {
    expect(BLACKBODY_TSI).toBeGreaterThan(1360); expect(BLACKBODY_TSI).toBeLessThan(1363);
    expect(Math.abs(bandPower(100e-9, 100e-6) - TSI) / TSI).toBeLessThan(2e-4); // tails beyond 100 nm…100 µm hold < 0.02 %
  });
  test("Wien's law: the spectral peak sits at b/T = 502 nm", () => {
    let best = 0, at = 0;
    for (let l = 300e-9; l < 800e-9; l += 0.1e-9) { const e = spectralIrradiance(l); if (e > best) { best = e; at = l; } }
    expect(at * 1e9).toBeCloseTo(2.897771955e-3 / 5772 * 1e9, 0);
  });
  test("single-junction ultimate efficiency peaks near 44 % around 1.1 eV (blackbody Sun)", () => {
    let best = 0, eg = 0;
    for (let e = 0.6; e <= 2.0; e += 0.01) { const u = ultimateEfficiency(e); if (u > best) { best = u; eg = e; } }
    expect(best).toBeGreaterThan(0.43); expect(best).toBeLessThan(0.45);
    expect(eg).toBeGreaterThan(1.0); expect(eg).toBeLessThan(1.2);
  });
  test("triple junction: shares add up, the stack is limited by its weakest junction", () => {
    const s = junctionStack([1.9, 1.4, 0.67]);
    const total = junctionStack([0.67]).junctions[0]!.currentAm2;
    expect(s.junctions.reduce((a, j) => a + j.currentAm2, 0)).toBeCloseTo(total, 6);
    expect(s.stackCurrentAm2).toBe(Math.min(...s.junctions.map((j) => j.currentAm2)));
    expect(s.idealEfficiency).toBeGreaterThan(ultimateEfficiency(1.4)); // stacking beats one gap
    expect(wavelengthFromEv(1.4) * 1e9).toBeCloseTo(885.6, 0);
  });
  test("1/d²: perihelion and aphelion irradiance ±3.4 %", () => {
    expect(irradianceAt(0.98329 * AU) / TSI).toBeCloseTo(1.0343, 3);
    expect(irradianceAt(1.01671 * AU) / TSI).toBeCloseTo(0.9674, 3);
  });
});
