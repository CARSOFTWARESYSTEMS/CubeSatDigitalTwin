// Conical Earth shadow (umbra and penumbra) for lesson 12, to compare with the engine's L1
// cylindrical shadow (eclipse.ts). The Sun and Earth are discs seen from the spacecraft; the
// illuminated fraction of the Sun's disc follows from their apparent radii and separation
// (Montenbruck & Gill, Satellite Orbits, 2000, §3.4.2). Atmosphere and oblateness are neglected.
import { R_EARTH } from "./constants";
import { dot, norm, sub, type Vec3 } from "./vec";

export const R_SUN = 6.957e8; // m, IAU 2015 nominal solar radius

/**
 * Fraction (0…1) of the Sun's disc visible from position r (ECI, m), with the Sun at rSun (ECI, m).
 * 1 in full sunlight, 0 in the umbra, in between in the penumbra (or annular region).
 */
// #region excerpt:conical
export function sunlitFraction(r: Vec3, rSun: Vec3, rEarth = R_EARTH, rSunRadius = R_SUN): number {
  const toSun = sub(rSun, r);
  const dS = norm(toSun), dE = norm(r);
  const a = Math.asin(Math.min(1, rSunRadius / dS)); // apparent radius of the Sun
  const b = Math.asin(Math.min(1, rEarth / dE)); // apparent radius of Earth
  const c = Math.acos(Math.max(-1, Math.min(1, -dot(r, toSun) / (dE * dS)))); // separation of the centres
  if (c >= a + b) return 1; // discs do not overlap
  if (c <= b - a) return 0; // Sun entirely behind Earth: umbra
  if (c <= a - b) return 1 - (b * b) / (a * a); // Earth inside the Sun's disc (annular; not reachable near Earth)
  const x = (c * c + a * a - b * b) / (2 * c);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const A = a * a * Math.acos(Math.max(-1, Math.min(1, x / a))) + b * b * Math.acos(Math.max(-1, Math.min(1, (c - x) / b))) - c * y;
  return 1 - A / (Math.PI * a * a);
}
// #endregion excerpt:conical
