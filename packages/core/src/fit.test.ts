// Least squares by Householder QR and the feature maps (lessons 02, 03).
import { describe, expect, test } from "vitest";
import { fourierFeatures, leastSquares, polyFeatures, predictLinear, rms } from "./fit";

describe("leastSquares", () => {
  test("recovers an exact polynomial to rounding", () => {
    const xs = Array.from({ length: 41 }, (_, i) => i * 2); // 0 … 80
    const truth = (x: number) => 3 - 0.02 * x + 0.0004 * x * x - 2e-6 * x ** 3;
    const A = xs.map((x) => polyFeatures(x, 3, 0, 80));
    const fit = leastSquares(A, xs.map(truth));
    for (const x of [0, 13, 57, 80]) expect(Math.abs(predictLinear(fit.coef, polyFeatures(x, 3, 0, 80)) - truth(x))).toBeLessThan(1e-12);
    expect(fit.rms).toBeLessThan(1e-13);
  });
  test("is the orthogonal projection: residuals are orthogonal to every feature", () => {
    const xs = Array.from({ length: 25 }, (_, i) => i / 3);
    const y = xs.map((x) => Math.sin(x) + 0.1 * x);
    const A = xs.map((x) => polyFeatures(x, 2, 0, 8));
    const { residuals } = leastSquares(A, y);
    for (let j = 0; j < 3; j++) expect(Math.abs(A.reduce((s, r, i) => s + r[j]! * residuals[i]!, 0))).toBeLessThan(1e-12);
  });
  test("fits a Fourier series at a known frequency", () => {
    const w = (2 * Math.PI) / 5677;
    const ts = Array.from({ length: 200 }, (_, i) => i * 60);
    const truth = (t: number) => 0.7 + 0.05 * Math.cos(w * t) - 0.02 * Math.sin(2 * w * t);
    const fit = leastSquares(ts.map((t) => fourierFeatures(t, w, 2)), ts.map(truth));
    [0.7, 0.05, 0, 0, -0.02].forEach((c, j) => expect(Math.abs(fit.coef[j]! - c)).toBeLessThan(1e-12));
  });
  test("refuses ill-posed problems instead of returning nonsense", () => {
    expect(() => leastSquares([[1, 2]], [1])).toThrow(/at least as many samples/);
    expect(() => leastSquares([[1, 2], [2, 4], [3, 6]], [1, 2, 3])).toThrow(/rank deficient|linearly dependent/);
    expect(() => leastSquares([[0, 1], [0, 2]], [1, 2])).toThrow(/zero on every sample/);
  });
  test("rms helper", () => { expect(rms([3, 4])).toBeCloseTo(Math.sqrt(12.5), 14); expect(rms([])).toBe(0); });
});
