// Data-driven building blocks (lessons 02, 03, 29, 30, 33): linear least squares by Householder QR
// and the feature maps used for data-driven and hybrid models. Pure functions, no randomness.
//
//   min_c || A c - y ||_2     solved as  A = Q R,  R c = Qᵀ y   (no normal equations: their
//   condition number is the square of A's, which matters for polynomial and Fourier features).
//
// Inputs are scaled by the caller where needed (polyFeatures maps x to [-1, 1] first).

export interface LeastSquaresResult {
  /** Coefficients, one per column of A. */
  coef: number[];
  /** Root-mean-square residual on the fitted data. */
  rms: number;
  /** Residuals y - A c. */
  residuals: number[];
}

/** Solve min ||A c - y|| for a tall matrix A (rows = samples, columns = features). */
// #region excerpt:lstsq
export function leastSquares(A: readonly (readonly number[])[], y: readonly number[]): LeastSquaresResult {
  const m = A.length;
  const n = A[0]?.length ?? 0;
  if (m === 0 || n === 0) throw new Error("Least squares needs at least one sample and one feature.");
  if (y.length !== m) throw new Error("One target value per row is required.");
  if (m < n) throw new Error("Least squares needs at least as many samples as features.");
  const R = A.map((r) => { if (r.length !== n) throw new Error("All rows must have the same length."); return [...r]; });
  const b = [...y];
  for (let k = 0; k < n; k++) {
    // Householder reflector zeroing R[k+1.., k].
    let norm = 0;
    for (let i = k; i < m; i++) norm += R[i]![k]! ** 2;
    norm = Math.sqrt(norm);
    if (norm === 0) throw new Error(`Feature ${k} is zero on every sample: the problem is rank deficient.`);
    const alpha = R[k]![k]! > 0 ? -norm : norm;
    const v = new Array<number>(m).fill(0);
    v[k] = R[k]![k]! - alpha;
    for (let i = k + 1; i < m; i++) v[i] = R[i]![k]!;
    let vv = 0;
    for (let i = k; i < m; i++) vv += v[i]! ** 2;
    if (vv === 0) continue;
    for (let j = k; j < n; j++) {
      let s = 0;
      for (let i = k; i < m; i++) s += v[i]! * R[i]![j]!;
      const f = (2 * s) / vv;
      for (let i = k; i < m; i++) R[i]![j] = R[i]![j]! - f * v[i]!;
    }
    let s = 0;
    for (let i = k; i < m; i++) s += v[i]! * b[i]!;
    const f = (2 * s) / vv;
    for (let i = k; i < m; i++) b[i] = b[i]! - f * v[i]!;
  }
  const coef = new Array<number>(n).fill(0);
  for (let k = n - 1; k >= 0; k--) {
    let s = b[k]!;
    for (let j = k + 1; j < n; j++) s -= R[k]![j]! * coef[j]!;
    const d = R[k]![k]!;
    if (Math.abs(d) < 1e-12 * Math.abs(R[0]![0]!)) throw new Error("The features are linearly dependent (rank deficient).");
    coef[k] = s / d;
  }
  const residuals = A.map((row, i) => y[i]! - row.reduce((acc, a, j) => acc + a * coef[j]!, 0));
  const rms = Math.sqrt(residuals.reduce((acc, r) => acc + r * r, 0) / m);
  return { coef, rms, residuals };
}
// #endregion excerpt:lstsq

/** Polynomial features 1, s, s², …, s^degree with s = (x - centre) / halfWidth mapped to [-1, 1] over [lo, hi]. */
export function polyFeatures(x: number, degree: number, lo: number, hi: number): number[] {
  const s = (2 * x - (lo + hi)) / (hi - lo || 1);
  return Array.from({ length: degree + 1 }, (_, k) => s ** k);
}

/** Fourier features 1, cos(ωt), sin(ωt), …, cos(Hωt), sin(Hωt), optionally with a linear trend t/scale. */
export function fourierFeatures(t: number, omega: number, harmonics: number, trendScale?: number): number[] {
  const f = [1];
  for (let h = 1; h <= harmonics; h++) f.push(Math.cos(h * omega * t), Math.sin(h * omega * t));
  if (trendScale) f.push(t / trendScale);
  return f;
}

/** Evaluate a fitted linear model on a feature vector. */
export const predictLinear = (coef: readonly number[], features: readonly number[]) => features.reduce((acc, f, j) => acc + f * (coef[j] ?? 0), 0);

/** Root-mean-square of a list of errors. */
export const rms = (e: readonly number[]) => Math.sqrt(e.reduce((a, x) => a + x * x, 0) / Math.max(1, e.length));
