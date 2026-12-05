"""Circular two-body orbit (L1) and an RK4 two-body propagator. Mirrors orbit.ts."""
import math

from .constants import DEG, MU_EARTH, R_EARTH
from .vec import add, cross, norm, scale


def semi_major_axis(altitude_m):
    return R_EARTH + altitude_m


def mean_motion(a):
    return math.sqrt(MU_EARTH / (a * a * a))


def orbital_period(a):
    return 2 * math.pi / mean_motion(a)


def circular_speed(a):
    return math.sqrt(MU_EARTH / a)


def orbit_normal(el):
    O = el["raan_deg"] * DEG
    i = el["inclination_deg"] * DEG
    return (math.sin(O) * math.sin(i), -math.cos(O) * math.sin(i), math.cos(i))


# #region excerpt:orbit
def circular_orbit(el, t):
    if not el["altitude_m"] > 0:
        raise ValueError("Altitude must be positive.")
    a = semi_major_axis(el["altitude_m"])
    n = mean_motion(a)
    u = el["argument_of_latitude_deg"] * DEG + n * t
    O = el["raan_deg"] * DEG
    i = el["inclination_deg"] * DEG
    cO, sO, ci, si = math.cos(O), math.sin(O), math.cos(i), math.sin(i)
    cu, su = math.cos(u), math.sin(u)
    v = circular_speed(a)
    r = (a * (cO * cu - sO * su * ci), a * (sO * cu + cO * su * ci), a * su * si)
    vv = (v * (-cO * su - sO * cu * ci), v * (-sO * su + cO * cu * ci), v * cu * si)
    return r, vv
# #endregion excerpt:orbit


def _gravity(r):
    d = norm(r)
    return scale(r, -MU_EARTH / (d * d * d))


def rk4_two_body(state, h):
    r, v = state
    k1r, k1v = v, _gravity(r)
    k2r, k2v = add(v, scale(k1v, h / 2)), _gravity(add(r, scale(k1r, h / 2)))
    k3r, k3v = add(v, scale(k2v, h / 2)), _gravity(add(r, scale(k2r, h / 2)))
    k4r, k4v = add(v, scale(k3v, h)), _gravity(add(r, scale(k3r, h)))

    def comb(a, b, c, d):
        return tuple((a[i] + 2 * b[i] + 2 * c[i] + d[i]) * (h / 6) for i in range(3))

    return add(r, comb(k1r, k2r, k3r, k4r)), add(v, comb(k1v, k2v, k3v, k4v))


def propagate_two_body(initial, duration, h):
    s, t = initial, 0.0
    while t < duration - 1e-9:
        step = min(h, duration - t)
        s = rk4_two_body(s, step)
        t += step
    return s


def specific_energy(state):
    r, v = state
    return norm(v) ** 2 / 2 - MU_EARTH / norm(r)


def angular_momentum(state):
    return cross(state[0], state[1])
