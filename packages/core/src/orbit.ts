// Orbit models.
//  L1  circularOrbit: exact closed-form circular two-body motion.
//  L2  propagateTwoBody: numerical two-body motion (classical RK4), used to
//      verify the integrator against L1 and as the base for later perturbations.
// Frame: educational ECI, Z towards the north pole, X towards the equinox.
import { DEG, MU_EARTH, R_EARTH } from "./constants";
import { add, cross, norm, scale, type Vec3 } from "./vec";

export interface CircularOrbitElements {
  altitudeM: number;
  inclinationDeg: number;
  raanDeg: number;
  /** Argument of latitude at t = 0. */
  argumentOfLatitudeDeg: number;
}

export interface OrbitState {
  r: Vec3; // m
  v: Vec3; // m/s
}

export const semiMajorAxis = (altitudeM: number) => R_EARTH + altitudeM;
export const meanMotion = (a: number) => Math.sqrt(MU_EARTH / (a * a * a));
export const orbitalPeriod = (a: number) => (2 * Math.PI) / meanMotion(a);
export const circularSpeed = (a: number) => Math.sqrt(MU_EARTH / a);

/** Unit vector normal to the orbit plane (direction of angular momentum). */
export function orbitNormal(el: CircularOrbitElements): Vec3 {
  const O = el.raanDeg * DEG;
  const i = el.inclinationDeg * DEG;
  return [Math.sin(O) * Math.sin(i), -Math.cos(O) * Math.sin(i), Math.cos(i)];
}

/** Position and velocity on a circular orbit, t seconds after epoch. */
// #region excerpt:orbit
export function circularOrbit(el: CircularOrbitElements, t: number): OrbitState {
  if (!(el.altitudeM > 0)) throw new Error("Altitude must be positive.");
  const a = semiMajorAxis(el.altitudeM);
  const n = meanMotion(a);
  const u = el.argumentOfLatitudeDeg * DEG + n * t;
  const O = el.raanDeg * DEG;
  const i = el.inclinationDeg * DEG;
  const cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i);
  const cu = Math.cos(u), su = Math.sin(u);
  const v = circularSpeed(a);
  return {
    r: [a * (cO * cu - sO * su * ci), a * (sO * cu + cO * su * ci), a * su * si],
    v: [v * (-cO * su - sO * cu * ci), v * (-sO * su + cO * cu * ci), v * cu * si],
  };
}
// #endregion excerpt:orbit

const gravity = (r: Vec3): Vec3 => {
  const d = norm(r);
  return scale(r, -MU_EARTH / (d * d * d));
};

/** One classical RK4 step of the two-body problem. */
export function rk4TwoBody(s: OrbitState, h: number): OrbitState {
  const k1r = s.v, k1v = gravity(s.r);
  const k2r = add(s.v, scale(k1v, h / 2)), k2v = gravity(add(s.r, scale(k1r, h / 2)));
  const k3r = add(s.v, scale(k2v, h / 2)), k3v = gravity(add(s.r, scale(k2r, h / 2)));
  const k4r = add(s.v, scale(k3v, h)), k4v = gravity(add(s.r, scale(k3r, h)));
  const comb = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): Vec3 => [
    (a[0] + 2 * b[0] + 2 * c[0] + d[0]) * (h / 6),
    (a[1] + 2 * b[1] + 2 * c[1] + d[1]) * (h / 6),
    (a[2] + 2 * b[2] + 2 * c[2] + d[2]) * (h / 6),
  ];
  return { r: add(s.r, comb(k1r, k2r, k3r, k4r)), v: add(s.v, comb(k1v, k2v, k3v, k4v)) };
}

/** Propagate with fixed RK4 steps of h seconds for a total of `duration` seconds. */
export function propagateTwoBody(initial: OrbitState, duration: number, h: number): OrbitState {
  if (!(h > 0)) throw new Error("Step must be positive.");
  let s = initial;
  let t = 0;
  while (t < duration - 1e-9) {
    const step = Math.min(h, duration - t);
    s = rk4TwoBody(s, step);
    t += step;
  }
  return s;
}

/** Specific orbital energy, J/kg. Conserved by exact two-body motion. */
export const specificEnergy = (s: OrbitState) => (norm(s.v) ** 2) / 2 - MU_EARTH / norm(s.r);
/** Specific angular momentum vector, m^2/s. Conserved by exact two-body motion. */
export const angularMomentum = (s: OrbitState) => cross(s.r, s.v);
