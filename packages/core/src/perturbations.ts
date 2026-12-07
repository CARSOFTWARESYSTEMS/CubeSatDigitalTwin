// Perturbations for lesson 12. Implemented here as analysis tools (not inside the L1 mission run,
// which stays two-body with a fixed orbit plane):
//  · J2 (Earth's oblateness): secular rates of Ω, ω and M (first order, e.g. Vallado §9.6),
//    the sun-synchronous condition, and the J2 acceleration for numerical propagation;
//  · an order-of-magnitude comparison of the other accelerations at a given altitude, with every
//    assumption stated (drag, solar radiation pressure, Sun and Moon third-body tides).
// J2 = 1.08262668e-3 (EGM-96 / WGS 84 class value, Vallado table D-1); μ, R⊕ from constants.ts.
import { MU_EARTH, R_EARTH } from "./constants";
import type { OrbitState } from "./orbit";
import { add, norm, scale, type Vec3 } from "./vec";

export const J2 = 1.08262668e-3;
/** Mean motion of the mean Sun: one tropical year, rad/s. */
export const SUN_RATE = (2 * Math.PI) / (365.2422 * 86400);
/** Gravitational parameters of the Sun and Moon, m³/s² (IAU 2015 nominal / JPL DE values, rounded). */
export const MU_SUN = 1.32712440018e20;
export const MU_MOON = 4.9028e12;

export interface SecularRates { raanDot: number; argpDot: number; meanAnomalyDot: number } // rad/s

// #region excerpt:j2
export function j2SecularRates(a: number, e: number, i: number, mu = MU_EARTH, R = R_EARTH): SecularRates {
  const n = Math.sqrt(mu / (a * a * a));
  const p = a * (1 - e * e);
  const k = J2 * (R / p) ** 2;
  const s2 = Math.sin(i) ** 2;
  return {
    raanDot: -1.5 * n * k * Math.cos(i),
    argpDot: 0.75 * n * k * (4 - 5 * s2),
    meanAnomalyDot: n * (1 + 0.75 * k * Math.sqrt(1 - e * e) * (2 - 3 * s2)),
  };
}

/** Inclination at which the node turns with the mean Sun (sun-synchronous), rad; NaN if impossible. */
export function sunSynchronousInclination(a: number, e = 0, mu = MU_EARTH, R = R_EARTH): number {
  const n = Math.sqrt(mu / (a * a * a)), p = a * (1 - e * e);
  const c = -SUN_RATE / (1.5 * n * J2 * (R / p) ** 2);
  return Math.abs(c) <= 1 ? Math.acos(c) : NaN;
}
// #endregion excerpt:j2

/** J2 acceleration, m/s², ECI (Z along the spin axis). */
export function j2Acceleration(r: Vec3, mu = MU_EARTH, R = R_EARTH): Vec3 {
  const rn = norm(r), z2 = (r[2] / rn) ** 2;
  const k = -1.5 * J2 * mu * R * R / rn ** 5;
  return [k * r[0] * (1 - 5 * z2), k * r[1] * (1 - 5 * z2), k * r[2] * (3 - 5 * z2)];
}

/** One RK4 step of two-body + J2 motion. */
export function rk4J2(s: OrbitState, h: number, mu = MU_EARTH): OrbitState {
  const acc = (r: Vec3) => add(scale(r, -mu / norm(r) ** 3), j2Acceleration(r, mu));
  const k1v = acc(s.r), k1r = s.v;
  const k2v = acc(add(s.r, scale(k1r, h / 2))), k2r = add(s.v, scale(k1v, h / 2));
  const k3v = acc(add(s.r, scale(k2r, h / 2))), k3r = add(s.v, scale(k2v, h / 2));
  const k4v = acc(add(s.r, scale(k3r, h))), k4r = add(s.v, scale(k3v, h));
  const c = (a: Vec3, b: Vec3, d: Vec3, e: Vec3): Vec3 => [0, 1, 2].map((j) => (h / 6) * (a[j]! + 2 * b[j]! + 2 * d[j]! + e[j]!)) as unknown as Vec3;
  return { r: add(s.r, c(k1r, k2r, k3r, k4r)), v: add(s.v, c(k1v, k2v, k3v, k4v)) };
}


export interface PerturbationInputs {
  altitudeM: number;
  /** Atmospheric density at that altitude, kg/m³ (strongly solar-activity dependent). */
  densityKgM3: number;
  dragCoefficient: number;
  /** Area-to-mass ratio, m²/kg. */
  areaToMass: number;
  reflectivity: number;
}

export interface PerturbationTerm { id: string; label: string; accel: number; implemented: string; note: string }

/** Order-of-magnitude accelerations at an altitude (circular orbit). Inputs are stated assumptions. */
export function perturbationBudget(x: PerturbationInputs): PerturbationTerm[] {
  const r = R_EARTH + x.altitudeM;
  const v = Math.sqrt(MU_EARTH / r);
  const AU = 1.495978707e11, dMoon = 3.844e8;
  return [
    { id: "central", label: "Central gravity μ/r²", accel: MU_EARTH / (r * r), implemented: "engine (L1)", note: "point-mass Earth" },
    { id: "j2", label: "Oblateness J2", accel: 1.5 * J2 * MU_EARTH * R_EARTH ** 2 / r ** 4, implemented: "analysis (this module)", note: "≈ 1/1000 of gravity; turns the orbit plane" },
    { id: "drag", label: "Atmospheric drag", accel: 0.5 * x.densityKgM3 * v * v * x.dragCoefficient * x.areaToMass, implemented: "not modelled", note: `ρ = ${x.densityKgM3.toExponential(1)} kg/m³ assumed` },
    { id: "srp", label: "Solar radiation pressure", accel: 4.56e-6 * x.reflectivity * x.areaToMass, implemented: "not modelled", note: "4.56 µN/m² at 1 AU" },
    { id: "sun", label: "Sun (tidal, third body)", accel: (2 * MU_SUN * r) / AU ** 3, implemented: "not modelled", note: "differential pull, ≈ 2μ☉r/d³" },
    { id: "moon", label: "Moon (tidal, third body)", accel: (2 * MU_MOON * r) / dMoon ** 3, implemented: "not modelled", note: "≈ 2μ☾r/d³" },
  ];
}
