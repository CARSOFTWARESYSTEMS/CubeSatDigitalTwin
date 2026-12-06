"""Generate the independent EPS (L2) golden fixtures in spec/fixtures/.

Independence rules (documentation/13-SCIENTIFIC-CORRECTIONS.md §13.7), as for generate_fixtures.py:
  * This program imports NEITHER implementation (packages/core, python/cubesat_twin).
  * The equations are the model definitions in spec/models/pv.md; the numerical route is
    different from the engines': SciPy's fsolve for the fit, scipy.special.wrightomega for the
    explicit I(V), brentq for every implicit solve, a dense grid plus bounded scalar
    minimisation for the maxima. The engines use their own Newton, Fritsch-Shafer-Crowley and
    golden-section code.
  * Every case states its tolerance and the justification; tolerances are fixed here, before
    the engines are run.

Needs SciPy, so it runs in the local solver environment (documentation/H-TOOL-INSTALLS.md):
    python/.venv-solvers/bin/python -I scripts/generate_eps_fixtures.py
"""
from __future__ import annotations

import json
import math
import os
import platform

import numpy as np
import scipy
from scipy.optimize import brentq, fsolve, minimize_scalar
from scipy.special import wrightomega

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "spec", "fixtures")
PARAMS = os.path.join(ROOT, "spec", "parameters", "eps-l2.json")
GENERATOR = "scripts/generate_eps_fixtures.py"

Q = 1.602176634e-19
K = 1.380649e-23
KELVIN = 273.15


def load():
    with open(PARAMS, encoding="utf-8") as f:
        raw = json.load(f)
    return {g: {k: v["value"] for k, v in raw[g].items()} for g in raw if isinstance(raw[g], dict)}


P = load()
C = P["pvCell"]
DS = dict(voc=C["openCircuitVoltage"], isc=C["shortCircuitCurrent"], vmp=C["maxPowerVoltage"], imp=C["maxPowerCurrent"],
          tref=C["referenceTemperature"], gref=C["referenceIrradiance"], ki=C["iscTemperatureCoefficient"], kv=C["vocTemperatureCoefficient"])
N = C["idealityFactor"]
BYPASS = dict(vf=P["bypassDiode"]["forwardVoltage"], i_f=P["bypassDiode"]["forwardCurrent"], n=P["bypassDiode"]["idealityFactor"], tc=DS["tref"])


def vt(tc):
    return K * (tc + KELVIN) / Q


# --- fit ---------------------------------------------------------------------------------------
def fit(n):
    a = n * vt(DS["tref"])
    voc, isc, vmp, imp = DS["voc"], DS["isc"], DS["vmp"], DS["imp"]

    def iph_i0(rs, rsh):
        i0 = (isc + isc * rs / rsh - voc / rsh) / (math.exp(voc / a) - math.exp(isc * rs / a))
        return i0 * (math.exp(voc / a) - 1) + voc / rsh, i0

    def F(x):
        rs, lg = x
        rsh = math.exp(lg)
        iph, i0 = iph_i0(rs, rsh)
        e = math.exp((vmp + imp * rs) / a)
        g = i0 / a * e + 1 / rsh
        return [iph - i0 * (e - 1) - (vmp + imp * rs) / rsh - imp, g / (1 + g * rs) - imp / vmp]

    for x0 in ([0.05, 7], [0.1, 7], [0.02, 9], [0.05, 11]):
        x, _info, ier, _msg = fsolve(F, x0, full_output=True, xtol=1e-15)
        if ier == 1 and max(abs(v) for v in F(x)) < 1e-13 and x[0] > 0:
            rs, rsh = float(x[0]), math.exp(float(x[1]))
            iph, i0 = iph_i0(rs, rsh)
            return dict(n=n, rs=rs, rsh=rsh, iph=iph, i0=i0)
    raise RuntimeError(f"no fit for n={n}")


def condition(p, g, tc):
    dT = tc - DS["tref"]
    a = p["n"] * vt(tc)
    a_ref = p["n"] * vt(DS["tref"])
    voc_t = DS["voc"] + DS["kv"] * dT
    isc_t = DS["isc"] + DS["ki"] * dT
    villalva = lambda isc_, voc_, a_: isc_ / (math.exp(voc_ / a_) - 1)  # noqa: E731
    i0 = p["i0"] * villalva(isc_t, voc_t, a) / villalva(DS["isc"], DS["voc"], a_ref)
    return dict(iph=(p["iph"] + DS["ki"] * dT) * g / DS["gref"], i0=i0, a=a, rs=p["rs"], rsh=p["rsh"])


def current(c, v):
    iph, i0, a, rs, rsh = c["iph"], c["i0"], c["a"], c["rs"], c["rsh"]
    s = rs + rsh
    x = math.log(rs * rsh * i0 / (a * s)) + rsh * (rs * (iph + i0) + v) / (a * s)
    return (rsh * (iph + i0) - v) / s - a / rs * float(np.real(wrightomega(x)))


def bypass_current(v):
    nvt = BYPASS["n"] * vt(BYPASS["tc"])
    i_s = BYPASS["i_f"] / math.expm1(BYPASS["vf"] / nvt)
    return i_s * math.expm1(-v / nvt)


def cell_voltage(c, i, bypass=True):
    """Terminal voltage of the cell (with its bypass diode) at current i, by brentq."""
    f = (lambda v: current(c, v) + bypass_current(v) - i) if bypass else (lambda v: current(c, v) - i)
    return brentq(f, -3.0, 4.0, xtol=1e-15, rtol=4 * np.finfo(float).eps, maxiter=500)


def cell_mpp(c):
    voc = brentq(lambda v: current(c, v), 0.0, 4.0, xtol=1e-15, rtol=4 * np.finfo(float).eps)
    r = minimize_scalar(lambda v: -v * current(c, v), bounds=(0.0, voc), method="bounded", options={"xatol": 1e-12})
    v = float(r.x)
    return dict(vV=v, iA=current(c, v), pW=v * current(c, v)), voc, current(c, 0.0)


def string_voltage(cells, i):
    return sum(cell_voltage(c, i) for c in cells)


def string_case(p, inputs):
    cells = [condition(p, g, t) for g, t in inputs]
    voc = string_voltage(cells, 0.0)
    i_hi = max(c["iph"] for c in cells) + 1e-3
    isc = brentq(lambda i: string_voltage(cells, i), 0.0, i_hi, xtol=1e-15, rtol=4 * np.finfo(float).eps)
    grid = np.linspace(0.0, isc, 4001)
    pw = np.array([i * string_voltage(cells, i) for i in grid])
    maxima = []
    for k in range(1, len(grid) - 1):
        if pw[k] >= pw[k - 1] and pw[k] > pw[k + 1]:
            r = minimize_scalar(lambda i: -i * string_voltage(cells, i), bounds=(grid[k - 1], grid[k + 1]), method="bounded",
                                options={"xatol": 1e-13})
            i = float(r.x)
            v = string_voltage(cells, i)
            maxima.append(dict(vV=v, iA=i, pW=v * i))
    maxima.sort(key=lambda m: -m["pW"])
    return dict(vocV=voc, iscA=isc, maxima=maxima)


def write(name, model, derivation, cases, extra=None):
    os.makedirs(OUT, exist_ok=True)
    doc = {"id": name, "model": model, "generator": GENERATOR, "independent": True, "derivation": derivation,
           "solver": {"python": platform.python_version(), "numpy": np.__version__, "scipy": scipy.__version__}, **(extra or {}), "cases": cases}
    with open(os.path.join(OUT, f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=2, sort_keys=False)
        f.write("\n")


def pv_fixtures():
    p = fit(N)
    cases = [{
        "name": f"single-diode fit at n = {N}",
        "kind": "fit",
        "inputs": {"n": N},
        "expected": {"rsOhm": p["rs"], "rshOhm": p["rsh"], "iphRefA": p["iph"], "i0RefA": p["i0"]},
        "tolerance": {"rel": 1e-7},
        "justification": "Both routes solve the same two residual equations to below 1e-13 A / 1e-13 S. Rsh is weakly determined "
                         "(it enters through V/Rsh ≈ 1e-4 A), so 1e-7 relative leaves margin for the different solvers' stopping points.",
    }]
    # Explicit I(V) at stated single-diode parameters (no fit involved).
    state = condition(p, DS["gref"], DS["tref"])
    for label, c in (("reference", state), ("half sun, 80 °C", condition(p, 0.5 * DS["gref"], 80.0)), ("dark, 28 °C", condition(p, 0.0, 28.0))):
        for v in (-0.5, 0.0, 1.2, 2.3, 2.6, 2.75):
            cases.append({
                "name": f"cell current at {v} V ({label})", "kind": "current", "inputs": {"state": c, "vV": v},
                "expected": {"iA": current(c, v)}, "tolerance": {"abs": 1e-13},
                "justification": "Same explicit Lambert-W expression; scipy.special.wrightomega against the engines' own iteration. "
                                 "Near Voc two terms of ~0.4 A cancel, so the bound is absolute.",
            })
    # Cell with bypass diode at a string current (reverse bias included).
    for g, i in ((DS["gref"], 0.3), (0.2 * DS["gref"], 0.5), (0.0, 0.5), (0.0, 0.0)):
        c = condition(p, g, DS["tref"])
        cases.append({
            "name": f"cell with bypass at {i} A, {g:.1f} W/m²", "kind": "bypass", "inputs": {"state": c, "iA": i},
            "expected": {"vV": cell_voltage(c, i)}, "tolerance": {"abs": 1e-10},
            "justification": "brentq to 1e-15 V against the engines' safeguarded Newton (1e-13 V step tolerance).",
        })
    # Cell MPP, Voc and Isc over temperature and irradiance (through the fit and the temperature law).
    for g, t in ((DS["gref"], DS["tref"]), (DS["gref"], -20.0), (DS["gref"], 80.0), (0.5 * DS["gref"], 28.0), (0.1 * DS["gref"], 60.0)):
        m, voc, isc = cell_mpp(condition(p, g, t))
        cases.append({
            "name": f"cell MPP at {g:.1f} W/m², {t} °C", "kind": "cell-mpp", "inputs": {"gWm2": g, "tC": t},
            "expected": {"vmpV": m["vV"], "impA": m["iA"], "pmpW": m["pW"], "vocV": voc, "iscA": isc},
            "tolerance": {"rel": 1e-6, "relPower": 1e-10},
            "justification": "The power maximum is flat, so its location is known to ~sqrt(machine epsilon) by either search; "
                             "the power itself to ~1e-12. Voc and Isc are root and point evaluations (bounded by rel 1e-6 with the rest).",
        })
    # Strings: 6S with bypass diodes; uniform, partial shading, mixed temperatures, oblique sun.
    G = DS["gref"]
    strings = [
        ("uniform, reference", [(G, 28.0)] * 6),
        ("two cells at half irradiance", [(G, 28.0)] * 4 + [(0.5 * G, 28.0)] * 2),
        ("one cell at 20 %", [(G, 28.0)] * 5 + [(0.2 * G, 28.0)]),
        ("staircase 100 % to 0 %", [(G * m, 28.0) for m in (1.0, 0.8, 0.6, 0.4, 0.2, 0.0)]),
        ("uniform at 60° incidence", [(G * math.cos(math.radians(60)), 28.0)] * 6),
        ("mixed temperatures", [(G, -20.0), (G, -20.0), (G, 28.0), (G, 28.0), (G, 80.0), (G, 80.0)]),
    ]
    for label, inputs in strings:
        r = string_case(p, inputs)
        cases.append({
            "name": f"6S string: {label}", "kind": "string", "inputs": {"cells": [{"gWm2": g, "tC": t} for g, t in inputs]},
            "expected": r, "tolerance": {"rel": 1e-6, "relPower": 1e-9, "abs": 1e-9},
            "justification": "Maxima located on a 4001-point current grid and refined by bounded minimisation in current; the "
                             "engines refine by golden section from their own adaptive curve. Locations of flat maxima agree to "
                             "~1e-8 relative, powers to ~1e-12; Voc and Isc are roots (abs 1e-9 for a dark string's zeros).",
        })
    write("pv", "pv.single-diode.l2",
          "Single-diode cell I = Iph − I0[exp((V+IRs)/a) − 1] − (V+IRs)/Rsh with the five-parameter fit, Villalva temperature law "
          "normalised at Tref, antiparallel Shockley bypass diodes, series string (spec/models/pv.md)",
          cases, {"parameters": "spec/parameters/eps-l2.json", "bypass": BYPASS})


if __name__ == "__main__":
    pv_fixtures()
    print("wrote spec/fixtures/pv.json")
