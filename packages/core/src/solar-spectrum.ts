// Solar radiation for lesson 13: the Sun as a blackbody at its IAU 2015 nominal effective
// temperature (5772 K), seen from 1 AU, scaled so its integral equals the total solar irradiance
// used by the engine (1361 W/m², Kopp & Lean 2011). With the IAU nominal solar radius the unscaled
// blackbody already gives ≈ 1361.3 W/m²; the scaling is a 0.02 % correction.
//
// This is an approximation of the AM0 spectrum (the measured spectrum, e.g. ASTM E-490, has absorption
// lines and a UV deficit); it is good for photon budgets and bandgap trade-offs, not for absolute
// spectral work. Photon energies in eV; wavelengths in m.
import { AU } from "./constants";

export const PLANCK = 6.62607015e-34; // J s (exact, SI 2019)
export const LIGHT = 299792458; // m/s
export const BOLTZMANN_K = 1.380649e-23; // J/K (exact)
export const Q_E = 1.602176634e-19; // C (exact)
export const T_SUN = 5772; // K, IAU 2015 Resolution B3
export const R_SUN_NOMINAL = 6.957e8; // m, IAU 2015 Resolution B3
export const TSI = 1361; // W/m², the engine's solar irradiance (Kopp & Lean 2011)

const SIGMA = (2 * Math.PI ** 5 * BOLTZMANN_K ** 4) / (15 * LIGHT ** 2 * PLANCK ** 3);
/** Blackbody irradiance at 1 AU from a Sun of the nominal radius and temperature, W/m² (≈ 1361.3). */
export const BLACKBODY_TSI = SIGMA * T_SUN ** 4 * (R_SUN_NOMINAL / AU) ** 2;
const SCALE = TSI / BLACKBODY_TSI;

export const wavelengthFromEv = (eV: number) => (PLANCK * LIGHT) / (Q_E * eV);
export const evFromWavelength = (m: number) => (PLANCK * LIGHT) / (Q_E * m);

/** Spectral irradiance at 1 AU, W/m² per m of wavelength. */
// #region excerpt:planck
export function spectralIrradiance(lambdaM: number, tK = T_SUN): number {
  const x = (PLANCK * LIGHT) / (lambdaM * BOLTZMANN_K * tK);
  if (x > 700) return 0;
  const B = (2 * PLANCK * LIGHT ** 2) / (lambdaM ** 5 * Math.expm1(x)); // W/m²/sr/m
  return Math.PI * B * (R_SUN_NOMINAL / AU) ** 2 * SCALE;
}
// #endregion excerpt:planck

/** Integrates f over [a, b] with composite Simpson on n (even) panels, in log-wavelength for accuracy. */
function integrateLog(f: (l: number) => number, a: number, b: number, n = 4000): number {
  const la = Math.log(a), lb = Math.log(b), h = (lb - la) / n;
  let s = 0;
  for (let k = 0; k <= n; k++) {
    const l = Math.exp(la + k * h);
    s += (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * f(l) * l; // dλ = λ d(ln λ)
  }
  return (s * h) / 3;
}

const L_MIN = 100e-9, L_MAX = 100e-6;
/** Irradiance between two wavelengths, W/m². */
export const bandPower = (l1: number, l2: number) => integrateLog((l) => spectralIrradiance(l), Math.max(L_MIN, l1), Math.min(L_MAX, l2));
/** Photon flux between two wavelengths, photons/(m² s). */
export const bandPhotons = (l1: number, l2: number) => integrateLog((l) => (spectralIrradiance(l) * l) / (PLANCK * LIGHT), Math.max(L_MIN, l1), Math.min(L_MAX, l2));

/** Ultimate efficiency of a single junction of bandgap Eg: every photon above Eg delivers exactly Eg. */
export function ultimateEfficiency(egEv: number): number {
  return (egEv * Q_E * bandPhotons(L_MIN, wavelengthFromEv(egEv))) / TSI;
}

export interface JunctionShare { egEv: number; fromNm: number; toNm: number; photons: number; currentAm2: number }
export interface StackResult { junctions: JunctionShare[]; stackCurrentAm2: number; limitedBy: number; idealEfficiency: number }

/**
 * Series multi-junction stack (gaps in descending order): each junction absorbs the photons between
 * its own gap and the gap above it. In series the stack current is the smallest junction current
 * (current matching). idealEfficiency = Σ Eg · J_stack / S: an upper bound that ignores the voltage
 * deficit (Voc < Eg/q), reflection, and every loss of a real cell.
 */
// #region excerpt:junctions
export function junctionStack(gapsEv: readonly number[]): StackResult {
  const g = [...gapsEv].sort((a, b) => b - a);
  const junctions = g.map((eg, k) => {
    const from = k === 0 ? L_MIN : wavelengthFromEv(g[k - 1]!), to = wavelengthFromEv(eg);
    const photons = bandPhotons(from, to);
    return { egEv: eg, fromNm: from * 1e9, toNm: to * 1e9, photons, currentAm2: Q_E * photons };
  });
  const currents = junctions.map((j) => j.currentAm2);
  const stack = Math.min(...currents);
  return { junctions, stackCurrentAm2: stack, limitedBy: currents.indexOf(stack), idealEfficiency: (g.reduce((s, e) => s + e, 0) * stack) / TSI };
}
// #endregion excerpt:junctions

/** Irradiance at an Earth–Sun distance d (m): 1/d² from the value at 1 AU. */
export const irradianceAt = (distanceM: number, s1au = TSI) => s1au * (AU / distanceM) ** 2;
