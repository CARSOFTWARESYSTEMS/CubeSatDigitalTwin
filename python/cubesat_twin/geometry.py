"""Instantaneous geometry and geometry-only powers. Mirrors geometry.ts."""
import math

from .constants import AU, DAY, R_EARTH
from .eclipse import in_cylindrical_shadow, sphere_view_factor_to_earth
from .orbit import circular_orbit, mean_motion, orbit_normal, orbital_period, semi_major_axis
from .spacecraft import attitude_matrix, box_faces, face_illumination, face_incidence_deg
from .sun import julian_date, sun_position
from .vec import cross, dot, norm, quat_from_mat, scale, unit


def geometry_context(params):
    el = {
        "altitude_m": params["orbit"]["altitude"],
        "inclination_deg": params["orbit"]["inclination"],
        "raan_deg": params["orbit"]["raan"],
        "argument_of_latitude_deg": params["orbit"]["argumentOfLatitudeAtEpoch"],
    }
    a = semi_major_axis(el["altitude_m"])
    normal = orbit_normal(el)
    O = math.radians(el["raan_deg"])
    P = (math.cos(O), math.sin(O), 0.0)
    Q = cross(normal, P)
    faces = box_faces(params["structure"]["dimensions"], params["solar"]["cellAreaPerLongFace"])
    fixed_sun = None
    if params["environment"]["sunModel"] == "beta":
        b = math.radians(params["environment"]["betaAngle"] or 0)
        fixed_sun = unit(tuple(math.cos(b) * P[i] + math.sin(b) * normal[i] for i in range(3)))
    period = orbital_period(a)
    override = params["simulation"]["eclipseOverride"]
    return {
        "params": params, "elements": el, "a": a, "period_s": period, "mean_motion": mean_motion(a),
        "normal": normal, "P": P, "Q": Q, "faces": faces, "total_area_m2": sum(f["area"] for f in faces),
        "jd0": julian_date(params["epochUtc"]), "fixed_sun": fixed_sun,
        "override_half_width": None if override is None else min(math.pi, math.pi * override / period),
    }


def sun_at(ctx, t):
    S = ctx["params"]["environment"]["solarIrradiance"]
    if ctx["fixed_sun"] is not None:
        return ctx["fixed_sun"], S
    sun = sun_position(ctx["jd0"] + t / DAY)
    k = (AU / sun["distance_m"]) ** 2 if ctx["params"]["environment"]["scaleIrradianceWithDistance"] else 1.0
    return sun["direction"], S * k


def _wrap_pi(x):
    y = ((x + math.pi) % (2 * math.pi) + 2 * math.pi) % (2 * math.pi)
    return y - math.pi


def shadow_at(ctx, t):
    pos, _ = circular_orbit(ctx["elements"], t)
    sdir, _ = sun_at(ctx, t)
    hw = ctx["override_half_width"]
    if hw is None:
        return in_cylindrical_shadow(pos, sdir, R_EARTH)
    if hw >= math.pi:
        return True
    u_noon = math.atan2(dot(sdir, ctx["Q"]), dot(sdir, ctx["P"]))
    u = math.atan2(dot(pos, ctx["Q"]), dot(pos, ctx["P"]))
    return abs(_wrap_pi(u - (u_noon + math.pi))) < hw


def geometry_at(ctx, t, mode):
    r, v = circular_orbit(ctx["elements"], t)
    sdir, irr = sun_at(ctx, t)
    att = attitude_matrix(mode, r, v, sdir, ctx["normal"], t)
    u = math.atan2(dot(r, ctx["Q"]), dot(r, ctx["P"]))
    if u < 0:
        u += 2 * math.pi
    return {
        "t": t, "r": r, "v": v, "u": u, "sun_dir": sdir, "irradiance": irr,
        "beta_deg": math.degrees(math.asin(max(-1.0, min(1.0, dot(ctx["normal"], sdir))))),
        "attitude": att, "quaternion": quat_from_mat(att), "statistical": mode == "tumbling",
        "face_cos": face_illumination(mode, ctx["faces"], att, sdir),
        "face_incidence_deg": face_incidence_deg(mode, ctx["faces"], att, sdir),
    }


def power_at(ctx, g, shadow):
    p = ctx["params"]
    lit = 0.0 if shadow else 1.0
    S = g["irradiance"]
    incident = 0.0
    pv_per_face = []
    for f, c in zip(ctx["faces"], g["face_cos"]):
        incident += S * f["area"] * c * lit
        pv_per_face.append(S * f["cell_area"] * p["solar"]["cellEfficiency"] * c * lit)
    pv = sum(pv_per_face)
    r_mag = norm(g["r"])
    F = sphere_view_factor_to_earth(r_mag, R_EARTH)
    r_hat = scale(g["r"], 1 / r_mag)
    albedo = p["thermal"]["absorptivity"] * ctx["total_area_m2"] * F * p["environment"]["albedo"] * S * max(0.0, dot(r_hat, g["sun_dir"])) * lit
    infrared = p["thermal"]["emissivity"] * ctx["total_area_m2"] * F * p["environment"]["earthInfrared"]
    return {
        "incident": incident, "absorbed": p["thermal"]["absorptivity"] * incident, "albedo": albedo, "infrared": infrared,
        "pv": pv, "pv_per_face": pv_per_face, "bus": pv * p["solar"]["conversionEfficiency"],
    }
