"""R0 derived values for the draft 3U reference mission.

Pure standard-library Python so anyone can rerun it:  python3 documentation/r0/derived_values.py
Every input below is a DRAFT educational assumption (see 05-REFERENCE-MISSION.md), not a
manufacturer or flight value. In R1 these numbers become analytical test fixtures.
"""
import math

MU = 398600.4418          # km^3/s^2, Earth GM (EGM96/WGS-84 value)
R_EQ = 6378.137           # km, WGS-84 equatorial radius (proposed for the new core)
R_MEAN = 6371.0           # km, mean radius used by the existing CubeTwin engine
J2 = 1.08262668e-3        # Earth J2 (EGM96 value), used only for the SSO comparison
OMEGA_SUN = 2 * math.pi / (365.2421897 * 86400)   # rad/s, mean motion of the Sun
S0 = 1361.0               # W/m^2, total solar irradiance near 1 AU (Kopp & Lean 2011)

H = 500.0                 # km altitude
A_FACE = 0.018            # m^2 active cell area per long 3U face (assumption)
ETA_CELL = 0.28           # cell efficiency at reference temperature (assumption)
ETA_CONV = 0.90           # array-to-bus conversion incl. MPPT (assumption)
LOAD_AVG = 2.6            # W orbit-average draft load (see load table)
LOAD_ECLIPSE = 2.2        # W draft eclipse load (baseline + heater)
E_BATT = 20.0             # Wh nominal battery energy
ETA_DIS = 0.95            # discharge efficiency (assumption)


def period_s(r_e):
    a = r_e + H
    return 2 * math.pi * math.sqrt(a ** 3 / MU)


def eclipse_fraction(beta_deg, r_e=R_EQ):
    """Cylindrical shadow, circular orbit: f = acos(sqrt(h^2 + 2Rh) / (a cos beta)) / pi."""
    a = r_e + H
    beta = math.radians(beta_deg)
    beta_star = math.asin(r_e / a)
    if abs(beta) >= beta_star:
        return 0.0
    return math.acos(math.sqrt(H ** 2 + 2 * r_e * H) / (a * math.cos(beta))) / math.pi


def face_power_w():
    return S0 * A_FACE * ETA_CELL * ETA_CONV


def orbit_avg_faces(attitude, beta_deg=0.0, n=200000):
    """Orbit-average illuminated face-equivalents (sum of max(0, n.s) over the 4 long faces).

    Orbit frame: x = radial (zenith) at orbit angle u = 0, y = along-track, z = orbit normal.
    The Sun lies at elevation beta above the orbit plane, at orbit angle u = 0 (orbit noon).
    """
    f = eclipse_fraction(beta_deg)
    beta = math.radians(beta_deg)
    total = 0.0
    for k in range(n):
        u = 2 * math.pi * (k + 0.5) / n
        # angle from orbit noon; eclipse is centred on midnight (u = pi)
        if abs(u - math.pi) < math.pi * f:
            continue
        # Sun vector in the local orbital frame (radial, along-track, normal)
        s_r = math.cos(beta) * math.cos(u)
        s_t = -math.cos(beta) * math.sin(u)
        s_n = math.sin(beta)
        if attitude == "sun-pointing-face":
            illum = 1.0
        elif attitude == "sun-pointing-edge":      # two faces at 45 deg to the Sun
            illum = 2 * math.cos(math.radians(45))
        elif attitude == "nadir":                   # long axis along-track; faces: zenith, nadir, +normal, -normal
            illum = max(0, s_r) + max(0, -s_r) + max(0, s_n) + max(0, -s_n)
        elif attitude == "tumbling":                # Cauchy: mean projected area of a convex body = area/4
            illum = 4 * 0.25
        else:
            raise ValueError(attitude)
        total += illum
    return total / n


def main():
    print("Orbit")
    for name, r in (("WGS-84 equatorial", R_EQ), ("mean radius (existing CubeTwin)", R_MEAN)):
        print(f"  period, {name}: {period_s(r):.1f} s = {period_s(r)/60:.2f} min")
    a = R_EQ + H
    print(f"  circular speed: {math.sqrt(MU / a):.3f} km/s")
    print(f"  beta* (no eclipse above): {math.degrees(math.asin(R_EQ / a)):.2f} deg")
    for b in (0, 30, 45, 60, 66):
        f = eclipse_fraction(b)
        print(f"  beta {b:>2} deg: eclipse fraction {f:.4f}, eclipse {f*period_s(R_EQ)/60:.2f} min")
    # SSO inclination (for comparison only)
    n = math.sqrt(MU / a ** 3)
    cos_i = -OMEGA_SUN / (1.5 * n * J2 * (R_EQ / a) ** 2)
    print(f"  sun-synchronous inclination at {H:.0f} km: {math.degrees(math.acos(cos_i)):.2f} deg")

    print("\nSolar generation (body-mounted, 4 long faces)")
    p_face = face_power_w()
    print(f"  one face at normal incidence, after conversion: {p_face:.2f} W")
    for att in ("sun-pointing-edge", "sun-pointing-face", "tumbling", "nadir"):
        for b in (0, 60):
            faces = orbit_avg_faces(att, b, n=20000)
            print(f"  {att:<18} beta {b:>2}: {faces:.4f} face-eq -> orbit-average {faces*p_face:.2f} W "
                  f"(margin vs {LOAD_AVG} W load: {faces*p_face-LOAD_AVG:+.2f} W)")

    print("\nBattery")
    f0 = eclipse_fraction(0)
    t_ecl_h = f0 * period_s(R_EQ) / 3600
    e_out = LOAD_ECLIPSE * t_ecl_h / ETA_DIS
    print(f"  worst-case (beta 0) eclipse: {t_ecl_h*60:.2f} min, energy drawn {e_out:.3f} Wh, "
          f"depth of discharge {100*e_out/E_BATT:.2f}% of {E_BATT} Wh")


if __name__ == "__main__":
    main()
