"""Generate the independent golden fixtures in spec/fixtures/.

Independence rules (documentation/13-SCIENTIFIC-CORRECTIONS.md §13.7):
  * This program imports NEITHER implementation (packages/core, python/cubesat_twin).
  * It uses closed forms and an orbit-plane formulation (angles u and beta,
    explicit rotation matrices), not the engines' ECI vector routes.
  * Every case states its derivation, tolerance and the justification of the
    tolerance. Tolerances are fixed here, before the engines are run.

Standard library only. Run:  python3 -I scripts/generate_fixtures.py
"""
from __future__ import annotations

import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "spec", "fixtures")
PARAMS = os.path.join(ROOT, "spec", "parameters", "reference-3u.json")

MU = 3.986004418e14
R_E = 6378137.0
SIGMA = 5.670374419e-8
GENERATOR = "scripts/generate_fixtures.py"


def load_params() -> dict:
    with open(PARAMS, encoding="utf-8") as f:
        raw = json.load(f)
    return {s: {k: v["value"] for k, v in raw[s].items()} for s in raw if isinstance(raw[s], dict)}


def write(name: str, model: str, derivation: str, cases: list[dict]) -> None:
    os.makedirs(OUT, exist_ok=True)
    doc = {"id": name, "model": model, "generator": GENERATOR, "independent": True, "derivation": derivation, "cases": cases}
    with open(os.path.join(OUT, f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, sort_keys=False)
        f.write("\n")


# --- rotation matrices (orbit-plane route) -------------------------------------------------
def rot1(a):
    c, s = math.cos(a), math.sin(a)
    return [[1, 0, 0], [0, c, -s], [0, s, c]]


def rot3(a):
    c, s = math.cos(a), math.sin(a)
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]]


def mat_mul(A, B):
    return [[sum(A[i][k] * B[k][j] for k in range(3)) for j in range(3)] for i in range(3)]


def mat_vec(A, v):
    return [sum(A[i][k] * v[k] for k in range(3)) for i in range(3)]


def orbit_fixtures() -> None:
    cases = []
    for h in (300e3, 500e3, 1000e3):
        a = R_E + h
        cases.append({
            "name": f"circular period and speed at {h / 1e3:.0f} km",
            "inputs": {"altitudeM": h},
            "expected": {"periodS": 2 * math.pi * math.sqrt(a ** 3 / MU), "speedMS": math.sqrt(MU / a),
                         "specificEnergyJKg": -MU / (2 * a), "angularMomentumM2S": math.sqrt(MU * a)},
            "tolerance": {"rel": 1e-12},
            "justification": "Same closed forms evaluated in double precision with a few operations; differences come only from rounding.",
        })
    # Position and velocity via R = R3(raan) R1(i) R3(u) applied to the perifocal-like vectors.
    for (h, inc, raan, u0, t) in ((500e3, 51.6, 0.0, 0.0, 0.0), (500e3, 51.6, 30.0, 10.0, 1234.5), (700e3, 97.4, 200.0, 300.0, 5000.0)):
        a = R_E + h
        n = math.sqrt(MU / a ** 3)
        u = math.radians(u0) + n * t
        R = mat_mul(rot3(math.radians(raan)), mat_mul(rot1(math.radians(inc)), rot3(u)))
        r = mat_vec(R, [a, 0, 0])
        v = mat_vec(R, [0, math.sqrt(MU / a), 0])
        cases.append({
            "name": f"state at t={t} s (h={h / 1e3:.0f} km, i={inc}, raan={raan}, u0={u0})",
            "inputs": {"altitudeM": h, "inclinationDeg": inc, "raanDeg": raan, "argumentOfLatitudeDeg": u0, "t": t},
            "expected": {"r": r, "v": v},
            "tolerance": {"rel": 1e-12, "abs": 1e-6},
            "justification": "Rotation-matrix route vs the engines' expanded trigonometry; agreement to rounding. abs 1e-6 m/(m/s) for near-zero components.",
        })
    write("orbit", "orbit.circular.l1", "T = 2*pi*sqrt(a^3/mu); r = R3(raan) R1(i) R3(u) [a,0,0]", cases)


def sun_fixtures() -> None:
    cases = [
        {"name": "March equinox 2024", "inputs": {"utc": "2024-03-20T03:06:00Z"}, "expected": {"eclipticLongitudeDeg": 0.0},
         "tolerance": {"abs": 0.03, "wrapDegrees": True}, "source": "USNO Earth's Seasons and Apsides, 2024 (UT)",
         "justification": "USNO formula accuracy about 1 arcminute (0.017 deg) plus rounding of the published minute."},
        {"name": "March equinox 2027", "inputs": {"utc": "2027-03-20T20:25:00Z"}, "expected": {"eclipticLongitudeDeg": 0.0},
         "tolerance": {"abs": 0.03, "wrapDegrees": True}, "source": "USNO Earth's Seasons and Apsides, 2027 (UT)",
         "justification": "As above."},
        {"name": "June solstice 2027", "inputs": {"utc": "2027-06-21T14:11:00Z"}, "expected": {"eclipticLongitudeDeg": 90.0},
         "tolerance": {"abs": 0.03, "wrapDegrees": True}, "source": "USNO Earth's Seasons and Apsides, 2027 (UT)",
         "justification": "As above."},
    ]
    for beta in (-60.0, 0.0, 30.0, 66.0):
        cases.append({"name": f"beta-mode construction beta={beta}", "inputs": {"betaDeg": beta, "inclinationDeg": 51.6, "raanDeg": 25.0},
                      "expected": {"betaDeg": beta, "sunDotQ": 0.0}, "tolerance": {"abs": 1e-10},
                      "justification": "Definition of the beta-mode Sun vector; abs tolerance for a near-zero dot product."})
    write("sun", "environment.sun.l1", "External reference instants (USNO) and the beta-mode definition", cases)


def eclipse_fraction(h, beta_deg):
    a = R_E + h
    if abs(beta_deg) >= math.degrees(math.asin(R_E / a)):
        return 0.0
    return math.acos(math.sqrt(h * h + 2 * R_E * h) / (a * math.cos(math.radians(beta_deg)))) / math.pi


def eclipse_fixtures() -> None:
    cases = []
    for h in (300e3, 500e3, 1000e3):
        a = R_E + h
        T = 2 * math.pi * math.sqrt(a ** 3 / MU)
        cases.append({"name": f"critical beta at {h / 1e3:.0f} km", "inputs": {"altitudeM": h},
                      "expected": {"criticalBetaDeg": math.degrees(math.asin(R_E / a))}, "tolerance": {"rel": 1e-12},
                      "justification": "Closed form."})
        for beta in (0, 30, 45, 60, 66, 70):
            f = eclipse_fraction(h, beta)
            cases.append({"name": f"eclipse fraction h={h / 1e3:.0f} km beta={beta}", "inputs": {"altitudeM": h, "betaDeg": beta},
                          "expected": {"fraction": f, "eclipseSecondsPerOrbit": f * T},
                          "tolerance": {"rel": 1e-12, "abs": 1e-12, "eventSecondsPerOrbit": 0.004},
                          "justification": "Closed form for the fraction. Located events: 1 ms bisection per transition, two transitions, plus margin -> 4 ms per orbit."})
    write("eclipse", "environment.eclipse.cylindrical.l1",
          "Cylindrical shadow on a circular orbit: f = acos(sqrt(h^2+2Rh)/(a cos beta))/pi (spec/models/eclipse.md)", cases)


def orbit_average_faces(attitude: str, beta_deg: float, h: float, n: int = 200000) -> float:
    """Orbit-average sum of max(0, n_k.s) over the four long faces, orbit-plane formulation.

    Local frame per orbit angle theta (from orbit noon): radial r, along-track t, normal n.
    Sun: s = (cos b cos th, -cos b sin th, sin b). Shadow when cos th < -sqrt(a^2-R^2)/(a cos b).
    """
    a = R_E + h
    b = math.radians(beta_deg)
    lim = math.sqrt(a * a - R_E * R_E) / (a * math.cos(b)) if abs(math.cos(b)) > 0 else 2.0
    total = 0.0
    for k in range(n):
        th = 2 * math.pi * (k + 0.5) / n
        if math.cos(th) < -lim:
            continue
        s_r = math.cos(b) * math.cos(th)
        s_n = math.sin(b)
        if attitude == "sun-face":
            c = 1.0
        elif attitude == "sun-edge":
            c = 2 * math.cos(math.pi / 4)
        elif attitude == "tumbling":
            c = 1.0  # four long faces x 1/4 (Cauchy)
        elif attitude == "nadir":
            # faces: +X nadir (-r), -X zenith (+r), +Y/-Y = +/- orbit normal; long axis along track.
            c = max(0.0, -s_r) + max(0.0, s_r) + max(0.0, s_n) + max(0.0, -s_n)
        else:
            raise ValueError(attitude)
        total += c
    return total / n


def solar_fixtures(p: dict) -> None:
    S = p["environment"]["solarIrradiance"]
    A = p["solar"]["cellAreaPerLongFace"]
    eta = p["solar"]["cellEfficiency"]
    conv = p["solar"]["conversionEfficiency"]
    h = p["orbit"]["altitude"]
    p_face = S * A * eta
    cases = [{"name": "normal incidence, one face", "inputs": {"thetaDeg": 0}, "expected": {"pvW": p_face, "busW": p_face * conv},
              "tolerance": {"rel": 1e-12}, "justification": "Closed form."}]
    for th in (0, 15, 30, 45, 60, 75, 89.9, 90, 120, 180):
        c = max(0.0, math.cos(math.radians(th)))
        cases.append({"name": f"cosine law theta={th}", "inputs": {"thetaDeg": th}, "expected": {"pvW": p_face * c},
                      "tolerance": {"abs": 1e-12}, "justification": "Absolute tolerance because the value is zero beyond 90 degrees."})
    for att in ("sun-face", "sun-edge", "nadir", "tumbling"):
        for beta in (0, 30, 60):
            faces = orbit_average_faces(att, beta, h)
            cases.append({"name": f"orbit-average bus power {att} beta={beta}",
                          "inputs": {"attitude": att, "betaDeg": beta, "altitudeM": h},
                          "expected": {"faceEquivalents": faces, "orbitAverageBusW": faces * p_face * conv},
                          "tolerance": {"rel": 1e-5},
                          "justification": "2e5-point midpoint quadrature (error ~1e-7 relative except at the eclipse edges, where the"
                                           " discontinuity limits it to ~1/n). The engine integrates with Simpson sub-steps and located"
                                           " eclipse events; 1e-5 covers both methods' discretisation."})
    write("solar", "solar.body-mounted.l1", "P = S A eta max(0, n.s); orbit averages by quadrature in the orbit-plane frame", cases)


def battery_fixtures(p: dict) -> None:
    cases = []
    E_nom = 20 * 3600.0
    for (soh, soc0, P, eta_d, soc_min) in ((1.0, 0.8, 5.0, 0.95, 0.1), (0.6, 0.8, 3.0, 0.9, 0.1)):
        E_eff = E_nom * soh
        E0 = soc0 * E_eff
        Emin = soc_min * E_eff
        t_lim = (E0 - Emin) * eta_d / P
        cases.append({"name": f"constant discharge {P} W, SOH {soh}",
                      "inputs": {"nominalEnergyWh": 20, "soh": soh, "soc0": soc0, "dischargeW": P, "dischargeEfficiency": eta_d, "socMin": soc_min},
                      "expected": {"timeToMinSocS": t_lim, "energyAtHalfTimeJ": E0 - P * (t_lim / 2) / eta_d, "unmetAfterLimitW": P},
                      "tolerance": {"rel": 1e-12, "abs": 1e-9},
                      "justification": "Linear energy decrease under constant power; exact."})
    for (soc0, P, eta_c, soc_max) in ((0.5, 4.0, 0.95, 1.0),):
        E0 = soc0 * E_nom
        t_lim = (soc_max * E_nom - E0) / (eta_c * P)
        cases.append({"name": f"constant charge {P} W", "inputs": {"nominalEnergyWh": 20, "soh": 1.0, "soc0": soc0, "chargeW": P, "chargeEfficiency": eta_c, "socMax": soc_max},
                      "expected": {"timeToMaxSocS": t_lim, "curtailedAfterLimitW": P}, "tolerance": {"rel": 1e-12},
                      "justification": "Linear energy increase under constant power; exact."})
    write("battery", "battery.energy.l1", "E(t) = E0 - P t / eta_d; E(t) = E0 + eta_c P t", cases)


def thermal_fixtures(p: dict) -> None:
    cases = []
    dims = p["structure"]["dimensions"]
    A = 2 * (dims[0] * dims[1] + dims[0] * dims[2] + dims[1] * dims[2])
    eps = p["thermal"]["emissivity"]
    C = p["thermal"]["heatCapacity"]
    k = eps * SIGMA * A
    T0 = 300.0
    for t in (600.0, 3600.0, 6 * 3600.0):
        cases.append({"name": f"radiative cooling to t={t:.0f} s", "inputs": {"T0K": T0, "areaM2": A, "emissivity": eps, "heatCapacityJK": C, "t": t},
                      "expected": {"TK": (T0 ** -3 + 3 * k * t / C) ** (-1 / 3)}, "tolerance": {"rel": 1e-9},
                      "justification": "Exact solution of C dT/dt = -k T^4; RK4 at 10 s has relative error far below 1e-9 (time constant ~1e4 s)."})
    for H in (5.0, 20.0, 40.0):
        cases.append({"name": f"equilibrium for H={H} W", "inputs": {"heatW": H, "areaM2": A, "emissivity": eps},
                      "expected": {"TeqK": (H / k) ** 0.25}, "tolerance": {"abs": 1e-6},
                      "justification": "Closed form; the engine runs 50 time constants."})
    write("thermal", "thermal.one-node.l1", "C dT/dt = -eps sigma A T^4 (exact solution) and equilibrium (H/(eps sigma A))^(1/4)", cases)


def attitude_fixtures(p: dict) -> None:
    dims = p["structure"]["dimensions"]
    A_tot = 2 * (dims[0] * dims[1] + dims[0] * dims[2] + dims[1] * dims[2])
    write("attitude", "attitude.kinematic.l1", "Cauchy: mean projected area of a convex body = surface area / 4", [
        {"name": "Cauchy mean projected area of the 3U box", "inputs": {"dimensionsM": dims, "samples": 1000000, "seed": 20261204},
         "expected": {"meanProjectedAreaM2": A_tot / 4}, "tolerance": {"sigmas": 3},
         "justification": "Monte Carlo estimate compared within 3 standard errors of its own sample."}])


def main() -> int:
    p = load_params()
    orbit_fixtures()
    sun_fixtures()
    eclipse_fixtures()
    solar_fixtures(p)
    battery_fixtures(p)
    thermal_fixtures(p)
    attitude_fixtures(p)
    print("fixtures written to", os.path.relpath(OUT, ROOT))
    return 0


if __name__ == "__main__":
    sys.exit(main())
