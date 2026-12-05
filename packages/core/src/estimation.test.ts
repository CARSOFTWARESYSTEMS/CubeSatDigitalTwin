import { describe, expect, test } from "vitest";
import { gaussian, kalmanSoc, scenarioParameters, simulate, syntheticSoc } from "./index";

describe("synthetic measurements and the SOC Kalman filter (method demonstration)", () => {
  const r = simulate(scenarioParameters("nadir-science"));
  test("gaussian deviates have mean ~0 and variance ~1 (seeded, 4 standard errors)", () => {
    const g = gaussian(99);
    const n = 200000;
    let s = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const x = g(); s += x; s2 += x * x; }
    const mean = s / n, v = s2 / n - mean * mean;
    expect(Math.abs(mean)).toBeLessThan(4 / Math.sqrt(n));
    expect(Math.abs(v - 1)).toBeLessThan(4 * Math.sqrt(2 / n));
  });
  test("synthetic points are labelled SYNTHETIC and are reproducible", () => {
    const a = syntheticSoc(r, { periodS: 300, sigma: 0.02, seed: 7 });
    const b = syntheticSoc(r, { periodS: 300, sigma: 0.02, seed: 7 });
    expect(a.every((p) => p.origin === "SYNTHETIC")).toBe(true);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  test("with zero noise the filter reproduces the truth exactly", () => {
    const z = syntheticSoc(r, { periodS: 300, sigma: 0, seed: 1 });
    const k = kalmanSoc(r, z, { x0: z[0]!.value, p0: 1e-4, q: 1e-8, r: 1e-3 });
    for (const p of k) expect(Math.abs(p.estimate - (z.find((m) => m.t === p.t)!.truth))).toBeLessThan(1e-12);
  });
  test("with noisy measurements and a wrong start, the estimate error is below the measurement error", () => {
    const z = syntheticSoc(r, { periodS: 120, sigma: 0.03, seed: 11 });
    const k = kalmanSoc(r, z, { x0: 0.5, p0: 0.05, q: 1e-9, r: 0.03 });
    const tail = k.slice(Math.floor(k.length / 3));
    const rms = (xs: number[]) => Math.sqrt(xs.reduce((a, x) => a + x * x, 0) / xs.length);
    const est = rms(tail.map((p) => p.estimate - z.find((m) => m.t === p.t)!.truth));
    const meas = rms(tail.map((p) => p.measurement! - z.find((m) => m.t === p.t)!.truth));
    expect(est).toBeLessThan(meas / 3);
    expect(tail.every((p) => p.sigma > 0)).toBe(true);
  });
});
