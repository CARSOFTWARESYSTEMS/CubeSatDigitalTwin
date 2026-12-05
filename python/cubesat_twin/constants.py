"""Physical constants (SI). Mirrors packages/core/src/constants.ts."""
import math

MU_EARTH = 3.986004418e14  # m^3/s^2, WGS-84 GM
R_EARTH = 6378137.0  # m, WGS-84 equatorial radius used in a spherical model (decision D4)
AU = 1.495978707e11  # m
STEFAN_BOLTZMANN = 5.670374419e-8  # W/(m^2 K^4)
JD_J2000 = 2451545.0
DAY = 86400.0
KELVIN = 273.15
J_PER_WH = 3600.0
DEG = math.pi / 180.0
