import { describe, expect, test } from "vitest";
import { STEFAN_BOLTZMANN as SIGMA } from "./constants";
import { spectralIrradiance, T_SUN, TSI } from "./solar-spectrum";
import {
  BAND_CUT_M, FINISHES, WIEN_B, balance, blackbodyFraction, bodyAreas, isothermAlpha, planckExitance, twoBandAlpha, twoBandEpsilon, twoBandOf,
} from "./thermal-optics";

/** ∫ f(λ) dλ over [a, b] by composite Simpson in ln λ. */
function integrate(f: (l: number) => number, a: number, b: number, n = 20000): number {
  const la = Math.log(a), lb = Math.log(b), h = (lb - la) / n;
  let s = 0;
  for (let k = 0; k <= n; k++) { const l = Math.exp(la + k * h); s += (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * f(l) * l; }
  return (s * h) / 3;
}

describe("thermal-optics.ts (lesson 22)", () => {
  test("Planck's law integrates to σT⁴ (Stefan–Boltzmann) for a cold surface and for the Sun", () => {
    for (const T of [150, 300, 400, 5772]) {
      const total = integrate((l) => planckExitance(l, T), 1e-8, 1e-1);
      expect(Math.abs(total / (SIGMA * T ** 4) - 1)).toBeLessThan(1e-6);
    }
  });

  test("the blackbody band fraction: both series agree with direct integration, tabulated values and each other", () => {
    for (const T of [300, 5772]) for (const lT of [400, 800, 1000, 2000, 2898, 5000, 1e4, 1.4388e4, 2e4, 5e4, 1e5]) {
      const lam = (lT * 1e-6) / T;
      const direct = integrate((l) => planckExitance(l, T), 1e-9 / T, lam) / (SIGMA * T ** 4);
      expect(Math.abs(blackbodyFraction(lam, T) - direct)).toBeLessThan(1e-8);
    }
    // tabulated F(0→λT): 1000 µm K → 0.000321, Wien peak → 0.2501, 5000 → 0.6337, 10000 → 0.9142 (e.g. Incropera, Table 12.1)
    expect(blackbodyFraction(1000e-6, 1)).toBeCloseTo(0.000321, 6);
    expect(blackbodyFraction(WIEN_B, 1)).toBeCloseTo(0.2501, 4);
    expect(blackbodyFraction(5000e-6, 1)).toBeCloseTo(0.6337, 4);
    expect(blackbodyFraction(10000e-6, 1)).toBeCloseTo(0.9142, 4);
    // continuity where the code changes series (x = c₂/(λT) = 1)
    const c2 = 1.438776877e-2;
    expect(Math.abs(blackbodyFraction(c2 / (1 - 1e-12), 1) - blackbodyFraction(c2 / (1 + 1e-12), 1))).toBeLessThan(1e-11);
  });

  test("Wien's law: the emission peak is at b/T (b = 2897.77 µm K)", () => {
    expect(WIEN_B).toBeCloseTo(2.897771955e-3, 12);
    for (const T of [300, 5772]) {
      let lo = 0.2 * WIEN_B / T, hi = 5 * WIEN_B / T;
      for (let i = 0; i < 200; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (planckExitance(m1, T) < planckExitance(m2, T)) lo = m1; else hi = m2; }
      expect(Math.abs((lo + hi) / 2 / (WIEN_B / T) - 1)).toBeLessThan(1e-7);
    }
  });

  test("Kirchhoff, two bands: the Sun and a 300 K surface barely overlap at 4 µm, and every finish's ε(λ) reproduces its α and ε", () => {
    expect(blackbodyFraction(BAND_CUT_M, T_SUN)).toBeGreaterThan(0.98);
    expect(blackbodyFraction(BAND_CUT_M, 300)).toBeLessThan(0.003); // 0.21 %
    for (const f of FINISHES) {
      const b = twoBandOf(f);
      expect(b.short).toBeGreaterThanOrEqual(0); expect(b.short).toBeLessThanOrEqual(1);
      expect(b.long).toBeGreaterThanOrEqual(0); expect(b.long).toBeLessThanOrEqual(1);
      expect(Math.abs(twoBandAlpha(b) - f.alpha)).toBeLessThan(1e-12);
      expect(Math.abs(twoBandEpsilon(b, 300) - f.epsilon)).toBeLessThan(1e-12);
      // the same α from first principles: ε(λ) weighted by the Sun's spectrum, numerically
      const alphaNum = (b.short * integrate(spectralIrradiance, 1e-8, b.cutM, 8000) + b.long * integrate(spectralIrradiance, b.cutM, 1e-1, 8000)) / TSI;
      expect(Math.abs(alphaNum - f.alpha)).toBeLessThan(1e-9);
      // within each class's stated range
      expect(f.alpha).toBeGreaterThanOrEqual(f.alphaRange[0]); expect(f.alpha).toBeLessThanOrEqual(f.alphaRange[1]);
      expect(f.epsilon).toBeGreaterThanOrEqual(f.epsilonRange[0]); expect(f.epsilon).toBeLessThanOrEqual(f.epsilonRange[1]);
    }
  });

  test("radiative balance: the black sphere at 1 AU, plates, and isotherms that are straight lines in the α–ε plane", () => {
    // a black (or grey, α = ε) sphere at 1 AU: T = (S / 4σ)^¼ ≈ 278.6 K
    const r = 0.5, sphere = balance({ alpha: 0.6, epsilon: 0.6, sunAreaM2: Math.PI * r * r, radiatingAreaM2: 4 * Math.PI * r * r });
    expect(sphere.tK).toBeCloseTo((TSI / (4 * SIGMA)) ** 0.25, 9);
    expect(sphere.tK).toBeGreaterThan(278); expect(sphere.tK).toBeLessThan(279);
    // a plate, insulated back, square to the Sun: T = (α S / (ε σ))^¼
    const plate = balance({ alpha: 0.18, epsilon: 0.9, sunAreaM2: 1, radiatingAreaM2: 1 });
    expect(plate.tK).toBeCloseTo(((0.18 * TSI) / (0.9 * SIGMA)) ** 0.25, 9);
    // isotherms: any (ε, α) on the line runs at T, with Earth IR and internal power too
    const geom = { sunAreaM2: 0.034, radiatingAreaM2: 0.156, internalW: 2, earthIrWm2: 236, earthViewFactor: 0.31 };
    for (const T of [230, 273.15, 320]) for (const e of [0.2, 0.5, 0.9]) {
      const a = isothermAlpha(e, T, geom);
      expect(balance({ ...geom, alpha: a, epsilon: e }).tK).toBeCloseTo(T, 9);
    }
    // without Earth and internal power the isotherm is a ray: α/ε fixes T
    const bare = { sunAreaM2: 0.034, radiatingAreaM2: 0.156 };
    expect(isothermAlpha(0.8, 260, bare) / 0.8).toBeCloseTo(isothermAlpha(0.2, 260, bare) / 0.2, 12);
    expect(isothermAlpha(0, 260, bare)).toBe(0);
  });

  test("the 3U body: tumbling sees A/4 (Cauchy); three lit faces the most; a long face less", () => {
    const dims = [0.1, 0.1, 0.3405] as const;
    const t = bodyAreas(dims, "tumbling"), c = bodyAreas(dims, "most-area"), l = bodyAreas(dims, "long-face"), e = bodyAreas(dims, "end-face");
    expect(t.totalAreaM2).toBeCloseTo(4 * 0.03405 + 2 * 0.01, 12);
    // Monte Carlo over directions: the mean projected area is A/4; nothing exceeds the corner value
    const faces = [[1, 0, 0, 0.03405], [0, 1, 0, 0.03405], [0, 0, 1, 0.01]] as const;
    let seed = 7, sum = 0, max = 0;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const N = 200000;
    for (let i = 0; i < N; i++) {
      const z = 2 * rnd() - 1, ph = 2 * Math.PI * rnd(), s = Math.sqrt(1 - z * z);
      const d = [s * Math.cos(ph), s * Math.sin(ph), z];
      const proj = faces.reduce((acc, f) => acc + Math.abs(f[0] * d[0]! + f[1] * d[1]! + f[2] * d[2]!) * f[3], 0);
      sum += proj; max = Math.max(max, proj);
    }
    expect(Math.abs(sum / N / t.sunAreaM2 - 1)).toBeLessThan(0.005);
    expect(max).toBeLessThanOrEqual(c.sunAreaM2 * (1 + 1e-12));
    expect(max).toBeGreaterThan(c.sunAreaM2 * 0.999); // and it is reached
    expect(e.sunAreaM2).toBeLessThan(l.sunAreaM2);
    expect(l.sunAreaM2).toBeLessThan(t.sunAreaM2);
  });
});
