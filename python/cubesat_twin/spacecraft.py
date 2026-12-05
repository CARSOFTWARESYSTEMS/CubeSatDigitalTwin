"""Spacecraft faces and kinematic attitude modes (L1). Mirrors spacecraft.ts."""
import math

from .vec import cross, dot, from_columns, scale, sub, unit

ATTITUDE_MODES = ("sun-face", "sun-edge", "nadir", "inertial", "tumbling")
TUMBLE_RATE = 2 * math.pi / 180
_TUMBLE_AXIS = unit((1.0, 2.0, 3.0))


def box_faces(dimensions, cell_area_per_long_face):
    x, y, z = dimensions
    if not (x > 0 and y > 0 and z > 0):
        raise ValueError("Dimensions must be positive.")
    if cell_area_per_long_face < 0 or cell_area_per_long_face > min(x, y) * z:
        raise ValueError("Cell area must be between 0 and the face area.")
    c = cell_area_per_long_face
    return [
        {"id": "+X", "normal": (1.0, 0.0, 0.0), "area": y * z, "cell_area": c},
        {"id": "-X", "normal": (-1.0, 0.0, 0.0), "area": y * z, "cell_area": c},
        {"id": "+Y", "normal": (0.0, 1.0, 0.0), "area": x * z, "cell_area": c},
        {"id": "-Y", "normal": (0.0, -1.0, 0.0), "area": x * z, "cell_area": c},
        {"id": "+Z", "normal": (0.0, 0.0, 1.0), "area": x * y, "cell_area": 0.0},
        {"id": "-Z", "normal": (0.0, 0.0, -1.0), "area": x * y, "cell_area": 0.0},
    ]


def _perpendicular(a, hint):
    p = sub(hint, scale(a, dot(hint, a)))
    if math.hypot(*p) > 1e-9:
        return unit(p)
    alt = (0.0, 0.0, 1.0) if abs(a[2]) < 0.9 else (1.0, 0.0, 0.0)
    return unit(sub(alt, scale(a, dot(alt, a))))


def _axis_angle(axis, angle):
    x, y, z = axis
    c, s = math.cos(angle), math.sin(angle)
    C = 1 - c
    return (
        (c + x * x * C, x * y * C - z * s, x * z * C + y * s),
        (y * x * C + z * s, c + y * y * C, y * z * C - x * s),
        (z * x * C - y * s, z * y * C + x * s, c + z * z * C),
    )


def attitude_matrix(mode, r, v, sun_dir, orbit_normal, t):
    if mode == "sun-face":
        x = sun_dir
        z = _perpendicular(x, orbit_normal)
        return from_columns(x, cross(z, x), z)
    if mode == "sun-edge":
        a = sun_dir
        z = _perpendicular(a, orbit_normal)
        b = cross(z, a)
        k = math.sqrt(0.5)
        return from_columns(scale(sub(a, b), k), scale((a[0] + b[0], a[1] + b[1], a[2] + b[2]), k), z)
    if mode == "nadir":
        x = unit(scale(r, -1))
        z = _perpendicular(x, v)
        return from_columns(x, cross(z, x), z)
    if mode == "inertial":
        return ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0))
    if mode == "tumbling":
        return _axis_angle(_TUMBLE_AXIS, TUMBLE_RATE * t)
    raise ValueError(f"Unknown attitude mode {mode!r}")


def _rotate(m, n):
    return (
        m[0][0] * n[0] + m[0][1] * n[1] + m[0][2] * n[2],
        m[1][0] * n[0] + m[1][1] * n[1] + m[1][2] * n[2],
        m[2][0] * n[0] + m[2][1] * n[1] + m[2][2] * n[2],
    )


# #region excerpt:attitude
def face_illumination(mode, faces, body_to_eci, sun_dir):
    if mode == "tumbling":
        return [0.25 for _ in faces]
    return [max(0.0, dot(_rotate(body_to_eci, f["normal"]), sun_dir)) for f in faces]
# #endregion excerpt:attitude


def face_incidence_deg(mode, faces, body_to_eci, sun_dir):
    if mode == "tumbling":
        return [float("nan") for _ in faces]
    return [math.degrees(math.acos(max(-1.0, min(1.0, dot(_rotate(body_to_eci, f["normal"]), sun_dir))))) for f in faces]
