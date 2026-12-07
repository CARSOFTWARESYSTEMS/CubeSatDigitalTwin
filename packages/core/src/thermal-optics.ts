// Lesson 22: radiation and the optical properties of spacecraft surfaces.
//
// One surface property, seen through two spectra. A surface has a spectral emittance ε(λ); by
// Kirchhoff's law its spectral absorptance is the same, α(λ) = ε(λ) (diffuse grey-band surfaces,
// local thermodynamic equilibrium). Its *solar absorptance* α is ε(λ) averaged over the Sun's
// spectrum (a 5772 K blackbody); its *infrared emittance* ε is ε(λ) averaged over its own emission at
// its own temperature (≈ 300 K, peaking near 10 µm). The two spectra barely overlap, so α and ε are
// nearly independent design choices: that is why a white-painted radiator in full sunlight runs cold.
//
// Contents: Planck's law, the blackbody band fraction (exact series), representative surface finishes
// with a two-band spectral model fitted to their tabulated α and ε, and the radiative balance of a
// surface or a whole spacecraft with its isotherms in the α–ε plane. Kelvin throughout.
import { STEFAN_BOLTZMANN as SIGMA } from "./constants";
import { BOLTZMANN_K, LIGHT, PLANCK, T_SUN, TSI } from "./solar-spectrum";

/** Second radiation constant c₂ = hc/k, m·K. */
export const C2 = (PLANCK * LIGHT) / BOLTZMANN_K;
/** Wien's displacement constant b = c₂ / x*, with x* = 5 + W₀(−5e⁻⁵) the root of x = 5(1 − e⁻ˣ), m·K. */
export const WIEN_B = C2 / 4.965114231744276;

// #region excerpt:planck-exitance
/** Blackbody spectral hemispherical emissive power (Planck), W/m² per m of wavelength. */
export function planckExitance(lambdaM: number, tK: number): number {
  const x = C2 / (lambdaM * tK);
  if (x > 700) return 0;
  return (2 * Math.PI * PLANCK * LIGHT ** 2) / (lambdaM ** 5 * Math.expm1(x));
}

/**
 * Fraction of a blackbody's emission at wavelengths below λ: F(0→λT) = (15/π⁴) ∫ₓ^∞ t³/(eᵗ−1) dt,
 * x = c₂/(λT). Two exact series: exponential for x ≥ 1, Bernoulli (power) series for x < 1.
 */
export function blackbodyFraction(lambdaM: number, tK: number): number {
  if (!(lambdaM > 0) || !(tK > 0)) return 0;
  const x = C2 / (lambdaM * tK);
  const k = 15 / Math.PI ** 4;
  if (x >= 1) {
    let s = 0;
    for (let n = 1; n <= 200; n++) {
      const term = (Math.exp(-n * x) / n) * (x ** 3 + (3 * x ** 2) / n + (6 * x) / n ** 2 + 6 / n ** 3);
      s += term;
      if (term < 1e-17 * s) break;
    }
    return Math.min(1, k * s);
  }
  // ∫₀ˣ t³/(eᵗ−1) dt = Σ Bₙ xⁿ⁺³ / (n! (n+3)), Bernoulli numbers B₀…B₁₄
  const x2 = x * x;
  const below = x ** 3 * (1 / 3 - x / 8 + x2 / 60 - x2 ** 2 / 5040 + x2 ** 3 / 272160 - x2 ** 4 / 13305600
    + x2 ** 5 / 622702080 - (691 * x2 ** 6) / 1.961511552e13 + (7 * x2 ** 7) / 8.892185702e12);
  return Math.max(0, 1 - k * below);
}
// #endregion excerpt:planck-exitance

/** Wavelength of peak spectral emission (Wien), m. */
export const peakWavelength = (tK: number) => WIEN_B / tK;

/* ------------------------------------------------------------------ surface finishes */

export type FinishFamily = "cell" | "paint" | "anodise" | "metal" | "mirror" | "film";
export interface Finish {
  id: string;
  label: string;
  family: FinishFamily;
  /** Solar absorptance (beginning of life). */
  alpha: number;
  /** Hemispherical infrared emittance near room temperature. */
  epsilon: number;
  /** Typical range of α and of ε for this class of finish (process, thickness, ageing). */
  alphaRange: readonly [number, number];
  epsilonRange: readonly [number, number];
  /** Where it is used on a small spacecraft. */
  use: string;
}

// #region excerpt:finishes
/**
 * Representative beginning-of-life values for classes of spacecraft finishes, of the kind tabulated in
 * D. G. Gilmore (ed.), Spacecraft Thermal Control Handbook, Vol. I (2002), Appendix A, and
 * W. Henninger, NASA RP-1121 (1984). They are typical values for teaching and trade studies, not data
 * for a specific product: real values depend on the process, thickness and contamination, and α rises
 * in orbit (UV, atomic oxygen). The ranges show how much they can differ.
 */
export const FINISHES: readonly Finish[] = [
  { id: "solar-cell", label: "Solar cells (GaAs, coverglass)", family: "cell", alpha: 0.9, epsilon: 0.85, alphaRange: [0.88, 0.92], epsilonRange: [0.8, 0.88], use: "the body-mounted panels; the engine's whole-surface values" },
  { id: "black-paint", label: "Black paint", family: "paint", alpha: 0.95, epsilon: 0.88, alphaRange: [0.92, 0.97], epsilonRange: [0.85, 0.9], use: "optics baffles, internal surfaces" },
  { id: "white-paint", label: "White paint", family: "paint", alpha: 0.18, epsilon: 0.9, alphaRange: [0.14, 0.26], epsilonRange: [0.86, 0.93], use: "radiators" },
  { id: "black-anodise", label: "Black anodise", family: "anodise", alpha: 0.76, epsilon: 0.88, alphaRange: [0.65, 0.9], epsilonRange: [0.8, 0.9], use: "brackets, star-tracker baffles" },
  { id: "clear-anodise", label: "Clear anodise", family: "anodise", alpha: 0.35, epsilon: 0.8, alphaRange: [0.25, 0.45], epsilonRange: [0.6, 0.85], use: "structure and rails (hard anodise is darker: higher α)" },
  { id: "polished-al", label: "Polished aluminium", family: "metal", alpha: 0.15, epsilon: 0.05, alphaRange: [0.09, 0.2], epsilonRange: [0.03, 0.1], use: "bare metal parts" },
  { id: "gold", label: "Gold (plated or deposited)", family: "metal", alpha: 0.25, epsilon: 0.03, alphaRange: [0.19, 0.3], epsilonRange: [0.02, 0.05], use: "connectors, isolating instruments from radiation" },
  { id: "osr", label: "Mirror radiator (OSR)", family: "mirror", alpha: 0.07, epsilon: 0.8, alphaRange: [0.05, 0.1], epsilonRange: [0.75, 0.82], use: "radiators of larger spacecraft (silvered quartz tiles)" },
  { id: "kapton", label: "Aluminised Kapton (film out)", family: "film", alpha: 0.4, epsilon: 0.65, alphaRange: [0.34, 0.48], epsilonRange: [0.5, 0.8], use: "outer layer of MLI blankets" },
];
// #endregion excerpt:finishes

/** Effective emittance of a multi-layer insulation blanket (representative: 0.01 in the laboratory to 0.05 with seams and pins). */
export const MLI_EFFECTIVE_EMITTANCE = 0.03;

export const finishById = (id: string): Finish => {
  const f = FINISHES.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown finish ${id}`);
  return f;
};

/* ------------------------------------------------------------------ two-band spectral model (Kirchhoff) */

/** Cut between the "solar" and "infrared" bands of the two-band model, m. */
export const BAND_CUT_M = 4e-6;
/** Temperature at which the tabulated ε holds, K. */
export const EMITTANCE_REF_K = 300;

export interface TwoBand {
  /** ε(λ) = α(λ) for λ < cut. */
  short: number;
  /** ε(λ) = α(λ) for λ ≥ cut. */
  long: number;
  cutM: number;
}

// #region excerpt:two-band
/** Solar absorptance of a two-band surface: its ε(λ) averaged over the Sun's (5772 K) spectrum. */
export function twoBandAlpha(b: TwoBand): number {
  const f = blackbodyFraction(b.cutM, T_SUN);
  return b.short * f + b.long * (1 - f);
}

/** Hemispherical emittance of a two-band surface at its own temperature T: ε(λ) averaged over its own Planck curve. */
export function twoBandEpsilon(b: TwoBand, tK: number): number {
  const f = blackbodyFraction(b.cutM, tK);
  return b.short * f + b.long * (1 - f);
}

/** The two-band ε(λ) that reproduces a finish's tabulated α (solar) and ε (at 300 K) exactly. */
export function twoBandOf(f: { alpha: number; epsilon: number }, cutM = BAND_CUT_M): TwoBand {
  const a = blackbodyFraction(cutM, T_SUN), e = blackbodyFraction(cutM, EMITTANCE_REF_K);
  // α = a·s + (1−a)·l ;  ε = e·s + (1−e)·l
  const det = a * (1 - e) - e * (1 - a); // = a − e
  const short = (f.alpha * (1 - e) - f.epsilon * (1 - a)) / det;
  const long = (a * f.epsilon - e * f.alpha) / det;
  return { short, long, cutM };
}
// #endregion excerpt:two-band

/* ------------------------------------------------------------------ radiative balance */

/** Sphere-averaged view factor from a small body to the Earth at orbit radius r: the engine's own (L1 thermal node). */
export { sphereViewFactorToEarth as earthViewFactor } from "./eclipse";

export interface Balance {
  alpha: number;
  epsilon: number;
  /** Area the Sun sees (projected, with the incidence cosine), m². */
  sunAreaM2: number;
  /** Area that radiates to space, m². */
  radiatingAreaM2: number;
  /** Internal dissipation, W. */
  internalW?: number;
  /** Earth infrared flux, W/m², and the view factor to Earth of the radiating area (0 = no Earth). */
  earthIrWm2?: number;
  earthViewFactor?: number;
  /** Solar irradiance, W/m² (default: the engine's 1361). */
  solarWm2?: number;
}

export interface BalanceTerms { solarW: number; earthIrW: number; internalW: number; inW: number; tK: number }

// #region excerpt:radiative-balance
/**
 * Radiative equilibrium of an isothermal body (or plate):
 *   α S A_sun + ε q_IR F A_rad + Q_int = ε σ A_rad T⁴
 * Earth's infrared is absorbed with ε (the same infrared band: Kirchhoff).
 */
export function balance(b: Balance): BalanceTerms {
  const S = b.solarWm2 ?? TSI;
  const solarW = b.alpha * S * b.sunAreaM2;
  const earthIrW = b.epsilon * (b.earthIrWm2 ?? 0) * (b.earthViewFactor ?? 0) * b.radiatingAreaM2;
  const internalW = b.internalW ?? 0;
  const inW = solarW + earthIrW + internalW;
  if (!(b.epsilon > 0) || !(b.radiatingAreaM2 > 0)) throw new Error("A radiating body needs ε > 0 and an area.");
  return { solarW, earthIrW, internalW, inW, tK: (inW / (b.epsilon * SIGMA * b.radiatingAreaM2)) ** 0.25 };
}

/**
 * The isotherm T in the α–ε plane: every finish on this line runs at T. From the balance,
 *   α = ε (σT⁴ − q_IR F) A_rad / (S A_sun) − Q_int / (S A_sun)
 * a straight line; with no Earth and no internal power, a ray from the origin (T depends on α/ε only).
 */
export function isothermAlpha(epsilon: number, tK: number, b: Omit<Balance, "alpha" | "epsilon">): number {
  const S = b.solarWm2 ?? TSI;
  const slope = ((SIGMA * tK ** 4 - (b.earthIrWm2 ?? 0) * (b.earthViewFactor ?? 0)) * b.radiatingAreaM2) / (S * b.sunAreaM2);
  return epsilon * slope - (b.internalW ?? 0) / (S * b.sunAreaM2);
}
// #endregion excerpt:radiative-balance

/* ------------------------------------------------------------------ the 3U body */

export type SunAttitude = "long-face" | "end-face" | "tumbling" | "most-area";
export interface BodyAreas { sunAreaM2: number; totalAreaM2: number; note: string }

/**
 * Sunlit projected area of a box of dimensions x × y × z (z long) for an attitude, and its total area.
 * Tumbling uses Cauchy's theorem: the orientation-averaged projected area of a convex body is A/4.
 * "most-area": three faces lit, the Sun along (A_x, A_y, A_z): the largest projected area, √(A_x² + A_y² + A_z²).
 */
export function bodyAreas(dims: readonly [number, number, number], attitude: SunAttitude): BodyAreas {
  const [x, y, z] = dims;
  const ax = y * z, ay = x * z, az = x * y; // face areas with normals ±x, ±y, ±z
  const total = 2 * (ax + ay + az);
  switch (attitude) {
    case "long-face": return { sunAreaM2: ax, totalAreaM2: total, note: "one long face square to the Sun" };
    case "end-face": return { sunAreaM2: az, totalAreaM2: total, note: "an end face square to the Sun" };
    case "tumbling": return { sunAreaM2: total / 4, totalAreaM2: total, note: "orientation average (Cauchy: A/4)" };
    case "most-area": return { sunAreaM2: Math.hypot(ax, ay, az), totalAreaM2: total, note: "three faces lit: the most area the box can show the Sun" };
  }
}
