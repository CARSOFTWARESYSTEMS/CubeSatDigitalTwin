// Reference frames for lesson 11: Earth-centred inertial (ECI, the engine's frame), Earth-centred
// Earth-fixed (ECEF), geodetic coordinates on the WGS 84 ellipsoid, the orbital frame RSW (radial,
// along-track, cross-track; often called LVLH) and the spacecraft body frame (engine attitude).
//
// Earth rotation: the Earth Rotation Angle of the IERS Conventions (2010), eq. 5.15,
//   θ = 2π (0.7790572732640 + 1.00273781191135448 · (JD − 2451545.0)),
// with UT1 taken equal to UTC. ECI → ECEF is the rotation R3(θ) about the spin axis only.
// Neglected, by design (stated in the lesson): precession and nutation between the inertial frame
// and the true equator of date (≈ 0.38° of precession since J2000 by 2026), polar motion
// (≈ 0.3″, ≈ 10 m on the ground), UT1 − UTC (≤ 0.9 s, ≤ 0.42 km at the equator).
// WGS 84 ellipsoid: a = 6 378 137 m, 1/f = 298.257 223 563; ω⊕ = 7.292 115 × 10⁻⁵ rad/s.
import { JD_J2000, R_EARTH } from "./constants";
import { cross, sub, unit, type Vec3 } from "./vec";

export const WGS84_F = 1 / 298.257223563;
export const WGS84_E2 = WGS84_F * (2 - WGS84_F);
export const OMEGA_EARTH = 7.292115e-5; // rad/s
/** One turn of the Earth Rotation Angle (relative to the stars), s: 86 400 / 1.00273781191135448. The sidereal day
 *  (86 164.0905 s) is measured against the precessing equinox and is 8.4 ms shorter. */
export const STELLAR_DAY_S = 86400 / 1.00273781191135448;

const TWO_PI = 2 * Math.PI;

/** Earth Rotation Angle at Julian date jd (UT1 ≈ UTC), rad in [0, 2π). */
// #region excerpt:era
export function earthRotationAngle(jd: number): number {
  const du = jd - JD_J2000;
  const turns = 0.779057273264 + 0.00273781191135448 * du + (du % 1); // split keeps precision for large du
  return (((turns % 1) + 1) % 1) * TWO_PI;
}

/** ECI → ECEF: rotate by θ about Z; velocity also loses the frame's own rotation, ω⊕ × r. */
export function eciToEcef(r: Vec3, v: Vec3 | null, theta: number): { r: Vec3; v: Vec3 | null } {
  const c = Math.cos(theta), s = Math.sin(theta);
  const rr: Vec3 = [c * r[0] + s * r[1], -s * r[0] + c * r[1], r[2]];
  if (!v) return { r: rr, v: null };
  const vr: Vec3 = [c * v[0] + s * v[1], -s * v[0] + c * v[1], v[2]];
  return { r: rr, v: sub(vr, cross([0, 0, OMEGA_EARTH], rr)) };
}
// #endregion excerpt:era

export function ecefToEci(r: Vec3, v: Vec3 | null, theta: number): { r: Vec3; v: Vec3 | null } {
  const c = Math.cos(theta), s = Math.sin(theta);
  const rr: Vec3 = [c * r[0] - s * r[1], s * r[0] + c * r[1], r[2]];
  if (!v) return { r: rr, v: null };
  const vIn: Vec3 = [v[0] - OMEGA_EARTH * r[1], v[1] + OMEGA_EARTH * r[0], v[2]]; // v + ω × r, in ECEF axes
  return { r: rr, v: [c * vIn[0] - s * vIn[1], s * vIn[0] + c * vIn[1], vIn[2]] };
}

export interface Geodetic { latDeg: number; lonDeg: number; altM: number }

/** Geodetic latitude, longitude and height on WGS 84 → ECEF, m. */
export function geodeticToEcef(g: Geodetic): Vec3 {
  const lat = (g.latDeg * Math.PI) / 180, lon = (g.lonDeg * Math.PI) / 180;
  const N = R_EARTH / Math.sqrt(1 - WGS84_E2 * Math.sin(lat) ** 2);
  return [(N + g.altM) * Math.cos(lat) * Math.cos(lon), (N + g.altM) * Math.cos(lat) * Math.sin(lon), (N * (1 - WGS84_E2) + g.altM) * Math.sin(lat)];
}

/** ECEF → geodetic (iterative, converges to < 1e-12 rad in a few steps for |h| ≪ R⊕ and above). */
// #region excerpt:geodetic
export function ecefToGeodetic(r: Vec3): Geodetic {
  const p = Math.hypot(r[0], r[1]);
  const lon = Math.atan2(r[1], r[0]);
  if (p < 1e-9) { // on the axis
    const b = R_EARTH * (1 - WGS84_F);
    return { latDeg: r[2] >= 0 ? 90 : -90, lonDeg: 0, altM: Math.abs(r[2]) - b };
  }
  let lat = Math.atan2(r[2], p * (1 - WGS84_E2)), h = 0;
  for (let k = 0; k < 10; k++) {
    const N = R_EARTH / Math.sqrt(1 - WGS84_E2 * Math.sin(lat) ** 2);
    h = p / Math.cos(lat) - N;
    const next = Math.atan2(r[2], p * (1 - (WGS84_E2 * N) / (N + h)));
    if (Math.abs(next - lat) < 1e-14) { lat = next; break; }
    lat = next;
  }
  const N = R_EARTH / Math.sqrt(1 - WGS84_E2 * Math.sin(lat) ** 2);
  h = Math.abs(lat) < Math.PI / 4 ? p / Math.cos(lat) - N : r[2] / Math.sin(lat) - N * (1 - WGS84_E2);
  return { latDeg: (lat * 180) / Math.PI, lonDeg: (lon * 180) / Math.PI, altM: h };
}
// #endregion excerpt:geodetic

/** RSW (radial, along-track, cross-track) unit axes in ECI from a state. */
export function rswAxes(r: Vec3, v: Vec3): [Vec3, Vec3, Vec3] {
  const R = unit(r), W = unit(cross(r, v)), Sv = cross(W, R);
  return [R, Sv, W];
}

/** Components of an ECI vector in RSW. */
export function toRsw(x: Vec3, axes: [Vec3, Vec3, Vec3]): Vec3 {
  return [x[0] * axes[0][0] + x[1] * axes[0][1] + x[2] * axes[0][2], x[0] * axes[1][0] + x[1] * axes[1][1] + x[2] * axes[1][2], x[0] * axes[2][0] + x[1] * axes[2][1] + x[2] * axes[2][2]];
}

/** Body axes (columns of the body→ECI rotation) from the engine's quaternion [x, y, z, w]. */
export function bodyAxes(q: readonly number[]): [Vec3, Vec3, Vec3] {
  const [x, y, z, w] = q as [number, number, number, number];
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
}

/** Sub-satellite points (geodetic) of a list of ECI positions at times t (s after epoch jd0). */
export function groundTrack(jd0: number, samples: readonly { t: number; r: Vec3 }[]): Geodetic[] {
  return samples.map((s) => ecefToGeodetic(eciToEcef(s.r, null, earthRotationAngle(jd0 + s.t / 86400)).r));
}

