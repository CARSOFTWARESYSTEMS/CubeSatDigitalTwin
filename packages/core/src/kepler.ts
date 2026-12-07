// Keplerian two-body motion (lesson 10): classical orbital elements, Kepler's equation, state
// vectors in the Earth-centred inertial frame (ECI, the engine's frame), and conic geometry.
// Standard relations (e.g. Vallado, Fundamentals of Astrodynamics and Applications, 4th ed., ch. 2;
// Curtis, Orbital Mechanics for Engineering Students, ch. 2–4); μ and R⊕ from constants.ts (WGS 84).
//
//   p = a(1 − e²),  r = p / (1 + e cos ν),  T = 2π √(a³/μ),  v² = μ (2/r − 1/a)  (vis-viva)
//   M = E − e sin E (Kepler's equation),  tan(ν/2) = √((1+e)/(1−e)) tan(E/2)
//   r_ECI = R3(−Ω) R1(−i) R3(−ω) r_PQW
// Elliptic orbits only (0 ≤ e < 1). Angles in radians. Circular or equatorial orbits use the
// conventions stated on stateToElements.
import { MU_EARTH } from "./constants";
import { cross, dot, norm, scale, sub, type Vec3 } from "./vec";
import type { OrbitState } from "./orbit";

export interface Elements {
  /** Semi-major axis, m. */ a: number;
  /** Eccentricity (0 ≤ e < 1). */ e: number;
  /** Inclination, rad. */ i: number;
  /** Right ascension of the ascending node Ω, rad. */ raan: number;
  /** Argument of periapsis ω, rad. */ argp: number;
  /** True anomaly ν, rad. */ nu: number;
}

const TWO_PI = 2 * Math.PI;
export const wrap2pi = (x: number) => ((x % TWO_PI) + TWO_PI) % TWO_PI;

export const keplerPeriod = (a: number, mu = MU_EARTH) => TWO_PI * Math.sqrt((a * a * a) / mu);
export const visViva = (r: number, a: number, mu = MU_EARTH) => Math.sqrt(mu * (2 / r - 1 / a));
/** Circular speed √(μ/r), m/s. */
export const circularVelocity = (r: number, mu = MU_EARTH) => Math.sqrt(mu / r);
/** Point-mass gravitational acceleration μ/r², m/s². */
export const gravityAcceleration = (r: number, mu = MU_EARTH) => mu / (r * r);

/** Solves M = E − e sin E for E (Newton–Raphson; converges for all 0 ≤ e < 1 from E₀ = M + e sin M, or π for e > 0.8). */
// #region excerpt:kepler
export function solveKepler(M: number, e: number, tol = 1e-15, maxIter = 50): { E: number; iterations: number } {
  if (!(e >= 0 && e < 1)) throw new Error("Elliptic orbits only: 0 ≤ e < 1.");
  const m = wrap2pi(M);
  let E = e > 0.8 ? Math.PI : m + e * Math.sin(m);
  for (let k = 1; k <= maxIter; k++) {
    const f = E - e * Math.sin(E) - m;
    const dE = -f / (1 - e * Math.cos(E));
    E += dE;
    if (Math.abs(dE) < tol) return { E, iterations: k };
  }
  return { E, iterations: maxIter };
}
// #endregion excerpt:kepler

export const trueFromEccentric = (E: number, e: number) => wrap2pi(2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)));
export const eccentricFromTrue = (nu: number, e: number) => wrap2pi(2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2)));
export const meanFromEccentric = (E: number, e: number) => wrap2pi(E - e * Math.sin(E));

/** Rotation from the perifocal frame (P towards periapsis, W along the angular momentum) to ECI. */
export function perifocalToEci(raan: number, i: number, argp: number): [Vec3, Vec3, Vec3] {
  const cO = Math.cos(raan), sO = Math.sin(raan), ci = Math.cos(i), si = Math.sin(i), cw = Math.cos(argp), sw = Math.sin(argp);
  return [
    [cO * cw - sO * sw * ci, -cO * sw - sO * cw * ci, sO * si],
    [sO * cw + cO * sw * ci, -sO * sw + cO * cw * ci, -cO * si],
    [sw * si, cw * si, ci],
  ];
}
const apply = (m: [Vec3, Vec3, Vec3], v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];

// #region excerpt:elements
export function elementsToState(el: Elements, mu = MU_EARTH): OrbitState {
  if (!(el.a > 0) || !(el.e >= 0 && el.e < 1)) throw new Error("Need a > 0 and 0 ≤ e < 1.");
  const p = el.a * (1 - el.e * el.e);
  const r = p / (1 + el.e * Math.cos(el.nu));
  const rPqw: Vec3 = [r * Math.cos(el.nu), r * Math.sin(el.nu), 0];
  const k = Math.sqrt(mu / p);
  const vPqw: Vec3 = [-k * Math.sin(el.nu), k * (el.e + Math.cos(el.nu)), 0];
  const Q = perifocalToEci(el.raan, el.i, el.argp);
  return { r: apply(Q, rPqw), v: apply(Q, vPqw) };
}
// #endregion excerpt:elements

/**
 * Classical elements from a state vector. Conventions for the undefined angles:
 * circular (e < 1e-10): ω = 0 and ν is the argument of latitude; equatorial (i < 1e-10 or
 * i > π − 1e-10): Ω = 0 and ω is the longitude of periapsis (or ν the true longitude if also circular).
 */
export function stateToElements(s: OrbitState, mu = MU_EARTH): Elements {
  const r = norm(s.r), v = norm(s.v);
  const h = cross(s.r, s.v), hn = norm(h);
  const n: Vec3 = [-h[1], h[0], 0];
  const nn = norm(n);
  const eVec = scale(sub(scale(s.r, v * v - mu / r), scale(s.v, dot(s.r, s.v))), 1 / mu);
  const e = norm(eVec);
  const energy = (v * v) / 2 - mu / r;
  if (!(energy < 0)) throw new Error("Not an elliptic orbit (energy ≥ 0).");
  const a = -mu / (2 * energy);
  const i = Math.acos(Math.max(-1, Math.min(1, h[2] / hn)));
  const circ = e < 1e-10, equat = nn < 1e-10 * hn;
  const ang = (x: Vec3, y: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot(x, y) / (norm(x) * norm(y)))));
  let raan = 0, argp = 0, nu = 0;
  if (!equat) raan = wrap2pi(n[1] >= 0 ? Math.acos(Math.max(-1, Math.min(1, n[0] / nn))) : TWO_PI - Math.acos(Math.max(-1, Math.min(1, n[0] / nn))));
  if (!circ && !equat) {
    argp = ang(n, eVec); if (eVec[2] < 0) argp = TWO_PI - argp;
    nu = ang(eVec, s.r); if (dot(s.r, s.v) < 0) nu = TWO_PI - nu;
  } else if (!circ && equat) {
    argp = Math.atan2(eVec[1], eVec[0]); if (h[2] < 0) argp = -argp; argp = wrap2pi(argp);
    nu = ang(eVec, s.r); if (dot(s.r, s.v) < 0) nu = TWO_PI - nu;
  } else if (circ && !equat) {
    nu = ang(n, s.r); if (s.r[2] < 0) nu = TWO_PI - nu;
  } else {
    nu = Math.atan2(s.r[1], s.r[0]); if (h[2] < 0) nu = -nu; nu = wrap2pi(nu);
  }
  return { a, e: circ ? 0 : e, i, raan, argp, nu };
}

/** Elements after Δt seconds of two-body motion (only the anomaly changes). */
export function advance(el: Elements, dt: number, mu = MU_EARTH): Elements {
  const n = Math.sqrt(mu / el.a ** 3);
  const M = meanFromEccentric(eccentricFromTrue(el.nu, el.e), el.e) + n * dt;
  return { ...el, nu: trueFromEccentric(solveKepler(M, el.e).E, el.e) };
}

export interface Apsides { rpM: number; raM: number; vpMs: number; vaMs: number; periodS: number; energyJkg: number; hM2s: number }
export function apsides(el: Pick<Elements, "a" | "e">, mu = MU_EARTH): Apsides {
  const rp = el.a * (1 - el.e), ra = el.a * (1 + el.e);
  return { rpM: rp, raM: ra, vpMs: visViva(rp, el.a, mu), vaMs: visViva(ra, el.a, mu), periodS: keplerPeriod(el.a, mu), energyJkg: -mu / (2 * el.a), hM2s: Math.sqrt(mu * el.a * (1 - el.e * el.e)) };
}

/** Points of the orbit (ECI, m), evenly spaced in eccentric anomaly so periapsis is not over-sampled. */
export function orbitPath(el: Elements, n = 256): Vec3[] {
  return Array.from({ length: n + 1 }, (_, k) => elementsToState({ ...el, nu: trueFromEccentric((k / n) * TWO_PI, el.e) }).r);
}

/** Speed change at periapsis that moves apoapsis to radius ra2 (tangential burn, two-body). */
export function apoapsisAfterBurn(el: Pick<Elements, "a" | "e">, dvMs: number, mu = MU_EARTH): { a: number; e: number; raM: number } {
  const rp = el.a * (1 - el.e);
  const vp = visViva(rp, el.a, mu) + dvMs;
  const a2 = 1 / (2 / rp - (vp * vp) / mu);
  if (!(a2 > 0)) return { a: Infinity, e: 1, raM: Infinity };
  const ra2 = 2 * a2 - rp;
  const [r1, r2] = ra2 >= rp ? [rp, ra2] : [ra2, rp];
  return { a: a2, e: (r2 - r1) / (r1 + r2), raM: ra2 };
}
