// Coverage geometry of a satellite over a spherical Earth (lessons 04, 27). Closed forms from the
// plane triangle Earth centre – satellite – ground point; spherical Earth with R = R_EARTH (D4).
//
//   horizon (ε = 0):      λ₀ = acos(R / (R + h))
//   minimum elevation ε:  sin η = R cos ε / (R + h)   (nadir angle η at the satellite)
//                         λ = 90° − ε − η            (Earth central angle to the footprint edge)
//   slant range:          ρ = R sin λ / sin η
//   footprint fraction:   (1 − cos λ) / 2           (spherical cap area over 4πR²)
import { R_EARTH } from "./constants";

const RAD = Math.PI / 180;

export interface Coverage {
  /** Earth central angle from the sub-satellite point to the footprint edge, degrees. */
  centralAngleDeg: number;
  /** Nadir angle at the satellite to the footprint edge, degrees. */
  nadirAngleDeg: number;
  /** Slant range to the footprint edge, m. */
  slantRangeM: number;
  /** Footprint radius along the surface, m. */
  footprintRadiusM: number;
  /** Fraction of Earth's surface inside the footprint. */
  areaFraction: number;
}

/** Footprint of a satellite at altitude h (m) seen down to elevation ε (degrees) above the horizon. */
export function coverage(altitudeM: number, minElevationDeg = 0, radius = R_EARTH): Coverage {
  if (!(altitudeM > 0)) throw new Error("Altitude must be positive.");
  if (minElevationDeg < 0 || minElevationDeg >= 90) throw new Error("Minimum elevation must be in [0°, 90°).");
  const r = radius + altitudeM;
  const eps = minElevationDeg * RAD;
  const eta = Math.asin((radius * Math.cos(eps)) / r);
  const lambda = Math.PI / 2 - eps - eta;
  const slant = eps === 0 ? Math.sqrt(r * r - radius * radius) : (radius * Math.sin(lambda)) / Math.sin(eta);
  return {
    centralAngleDeg: lambda / RAD,
    nadirAngleDeg: eta / RAD,
    slantRangeM: slant,
    footprintRadiusM: radius * lambda,
    areaFraction: (1 - Math.cos(lambda)) / 2,
  };
}

/** Speed of the sub-satellite point over a non-rotating spherical Earth for a circular orbit, m/s. */
export const groundTrackSpeed = (orbitalSpeedMs: number, altitudeM: number, radius = R_EARTH) => (orbitalSpeedMs * radius) / (radius + altitudeM);

/** Mean sidereal day, s (standard value; Earth's rotation period relative to the stars). Used to derive the geostationary radius. */
export const SIDEREAL_DAY_S = 86164.0905;
