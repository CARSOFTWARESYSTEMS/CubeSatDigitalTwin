// Sun position from the U.S. Naval Observatory "Computing Approximate Solar
// Coordinates" (aa.usno.navy.mil/faq/sun_approx, verified 4 Dec 2026).
// Stated accuracy: about 1 arcminute within two centuries of 2000.
// UTC is used in place of the page's time scale; the difference (< 70 s) moves
// the Sun by less than 0.001 deg. Frame: mean equator and equinox of date,
// used as the educational ECI frame (spec/models/sun.md). Ecliptic latitude is
// taken as zero, as on the USNO page.
import { AU, DAY, DEG, JD_J2000 } from "./constants";
import type { Vec3 } from "./vec";

/** Julian date of an ISO-8601 UTC instant. */
export function julianDate(isoUtc: string): number {
  const ms = Date.parse(isoUtc);
  if (!Number.isFinite(ms)) throw new Error(`Invalid UTC epoch: ${isoUtc}`);
  return ms / (DAY * 1000) + 2440587.5;
}

export interface SunState {
  /** Unit vector from Earth's centre towards the Sun, ECI. */
  direction: Vec3;
  /** Earth–Sun distance, m. */
  distanceM: number;
  /** Apparent ecliptic longitude, degrees in [0, 360). */
  eclipticLongitudeDeg: number;
}

// #region excerpt:sun
export function sunPosition(jd: number): SunState {
  const D = jd - JD_J2000;
  const g = (357.529 + 0.98560028 * D) * DEG;
  const q = 280.459 + 0.98564736 * D;
  const Ldeg = q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g);
  const L = Ldeg * DEG;
  const R = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const e = (23.439 - 0.00000036 * D) * DEG;
  const direction: Vec3 = [Math.cos(L), Math.cos(e) * Math.sin(L), Math.sin(e) * Math.sin(L)];
  return { direction, distanceM: R * AU, eclipticLongitudeDeg: ((Ldeg % 360) + 360) % 360 };
}
// #endregion excerpt:sun
