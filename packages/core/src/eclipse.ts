// Earth shadow and beta angle (L1: cylindrical shadow).
// Gilmore (ed.), Spacecraft Thermal Control Handbook, Vol. I, 2nd ed., ch. 2;
// Vallado, 4th ed., §5.3. See spec/models/eclipse.md.
import { R_EARTH } from "./constants";
import { dot, norm, scale, sub, type Vec3 } from "./vec";

/** Cylindrical shadow test: behind Earth and inside a cylinder of radius R_E along the Sun line. */
export function inCylindricalShadow(r: Vec3, sunDir: Vec3, radius = R_EARTH): boolean {
  const along = dot(r, sunDir);
  if (along >= 0) return false;
  return norm(sub(r, scale(sunDir, along))) < radius;
}

/** Signed shadow function: negative inside the shadow, positive outside (used for event location). */
export function shadowFunction(r: Vec3, sunDir: Vec3, radius = R_EARTH): number {
  const along = dot(r, sunDir);
  const perp = norm(sub(r, scale(sunDir, along)));
  // On the sunlit side the function is positive by at least the perpendicular distance.
  return along >= 0 ? perp + along + radius : perp - radius;
}

/** Beta angle, degrees: angle between the Sun direction and the orbit plane. */
export function betaAngleDeg(orbitNormal: Vec3, sunDir: Vec3): number {
  return (Math.asin(Math.max(-1, Math.min(1, dot(orbitNormal, sunDir)))) * 180) / Math.PI;
}

/** Beta angle above which a circular orbit has no eclipse: asin(R / a). */
export const criticalBetaDeg = (a: number, radius = R_EARTH) => (Math.asin(radius / a) * 180) / Math.PI;

/**
 * Fraction of a circular orbit spent in the cylindrical shadow:
 * f = acos( sqrt(h^2 + 2 R h) / (a cos beta) ) / pi, zero when |beta| >= asin(R/a).
 */
// #region excerpt:eclipse
export function eclipseFraction(a: number, betaDeg: number, radius = R_EARTH): number {
  const h = a - radius;
  const beta = (betaDeg * Math.PI) / 180;
  if (Math.abs(betaDeg) >= criticalBetaDeg(a, radius)) return 0;
  const arg = Math.sqrt(h * h + 2 * radius * h) / (a * Math.cos(beta));
  return Math.acos(Math.min(1, arg)) / Math.PI;
}
// #endregion excerpt:eclipse

/**
 * Average view factor from a small convex body to Earth, using the sphere
 * result F = (1 - cos rho) / 2 with sin rho = R / r. Used by the L1 thermal
 * node for Earth infrared and albedo (spec/models/thermal.md).
 */
export function sphereViewFactorToEarth(rMag: number, radius = R_EARTH): number {
  const s = Math.min(1, radius / rMag);
  return (1 - Math.sqrt(1 - s * s)) / 2;
}
