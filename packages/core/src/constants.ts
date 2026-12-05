// Physical constants used by the CubeTwin core. SI units throughout.
// Each constant names its source; see spec/models/*.md for how it is used.

/** Earth gravitational parameter GM, m^3/s^2 (EGM96 / WGS-84 value 398600.4418 km^3/s^2). */
export const MU_EARTH = 3.986004418e14;
/** WGS-84 equatorial radius, m. Decision D4: the new core uses the equatorial radius. */
export const R_EARTH = 6378137;
/** Astronomical unit, m (IAU 2012). */
export const AU = 1.495978707e11;
/** Stefan–Boltzmann constant, W/(m^2 K^4) (CODATA 2018, exact in SI 2019). */
export const STEFAN_BOLTZMANN = 5.670374419e-8;
/** Julian date of J2000.0 (2000-01-01 12:00 TT; UTC used as an approximation, see spec/models/sun.md). */
export const JD_J2000 = 2451545.0;
/** Seconds per day. */
export const DAY = 86400;
/** Kelvin offset. */
export const KELVIN = 273.15;
/** Joules per watt-hour. */
export const J_PER_WH = 3600;

export const DEG = Math.PI / 180;
