"""Cylindrical Earth shadow and beta angle (L1). Mirrors eclipse.ts."""
import math

from .constants import R_EARTH
from .vec import dot, norm, scale, sub


def in_cylindrical_shadow(r, sun_dir, radius=R_EARTH):
    along = dot(r, sun_dir)
    if along >= 0:
        return False
    return norm(sub(r, scale(sun_dir, along))) < radius


def critical_beta_deg(a, radius=R_EARTH):
    return math.degrees(math.asin(radius / a))


# #region excerpt:eclipse
def eclipse_fraction(a, beta_deg, radius=R_EARTH):
    h = a - radius
    if abs(beta_deg) >= critical_beta_deg(a, radius):
        return 0.0
    arg = math.sqrt(h * h + 2 * radius * h) / (a * math.cos(math.radians(beta_deg)))
    return math.acos(min(1.0, arg)) / math.pi
# #endregion excerpt:eclipse


def sphere_view_factor_to_earth(r_mag, radius=R_EARTH):
    s = min(1.0, radius / r_mag)
    return (1 - math.sqrt(1 - s * s)) / 2
