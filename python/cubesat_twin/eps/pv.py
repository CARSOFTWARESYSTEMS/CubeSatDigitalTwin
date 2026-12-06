"""Photovoltaic cell and string, L2 (spec/models/pv.md). Mirrors packages/core/src/eps/pv.ts.

Cell (single diode):  I = Iph − I0 [exp((V + I Rs)/a) − 1] − (V + I Rs)/Rsh,  a = n k T / q
Fit:                  Rs, Rsh, Iph, I0 from Voc, Isc, (Vmp, Imp) and dP/dV = 0 at the MPP (after Villalva 2009)
Temperature:          Villalva's I0(T) form normalised at Tref; Iph(T) = (Iph,ref + KI ΔT) G/Gref
String:               cells in series; antiparallel Shockley bypass diode per cell
Standard library only.
"""
from __future__ import annotations

import math

from ..constants import KELVIN
from .parameters import eps_values

ELEMENTARY_CHARGE = 1.602176634e-19
BOLTZMANN = 1.380649e-23

_P = eps_values()
_C = _P["pvCell"]

AZUR_3G30_BOL = {
    "vocV": _C["openCircuitVoltage"], "iscA": _C["shortCircuitCurrent"], "vmpV": _C["maxPowerVoltage"], "impA": _C["maxPowerCurrent"],
    "tRefC": _C["referenceTemperature"], "gRefWm2": _C["referenceIrradiance"],
    "kIAperK": _C["iscTemperatureCoefficient"], "kVVperK": _C["vocTemperatureCoefficient"],
}
DEFAULT_BYPASS = {"vfV": _P["bypassDiode"]["forwardVoltage"], "ifA": _P["bypassDiode"]["forwardCurrent"],
                  "n": _P["bypassDiode"]["idealityFactor"], "tC": _C["referenceTemperature"]}


def thermal_voltage(t_k: float) -> float:
    return BOLTZMANN * t_k / ELEMENTARY_CHARGE


def wright_omega(x: float) -> float:
    """w > 0 with w + ln w = x (W0(e^x) without forming e^x); Fritsch–Shafer–Crowley iteration."""
    if math.isnan(x):
        return math.nan
    if x == math.inf:
        return math.inf
    if x < -700:
        return math.exp(x)
    w = x - math.log(x) if x > 1 else math.exp(x) if x < -2 else math.log1p(math.exp(x))
    for _ in range(16):
        z = x - w - math.log(w)
        q = 2 * (1 + w) * (1 + w + (2 / 3) * z)
        e = (z / (1 + w)) * ((q - z) / (q - 2 * z))
        w *= 1 + e
        if abs(e) < 1e-9:
            break
    return w


# --- fit -------------------------------------------------------------------------------------------------
def _iph_i0(ds, a, rs, rsh):
    isc, voc = ds["iscA"], ds["vocV"]
    i0 = (isc + isc * rs / rsh - voc / rsh) / (math.exp(voc / a) - math.exp(isc * rs / a))
    return i0 * (math.exp(voc / a) - 1) + voc / rsh, i0


def _fit_residual(ds, a, rs, ln_rsh):
    rsh = math.exp(min(ln_rsh, 60))
    iph, i0 = _iph_i0(ds, a, rs, rsh)
    vmp, imp = ds["vmpV"], ds["impA"]
    e = math.exp((vmp + imp * rs) / a)
    f1 = iph - i0 * (e - 1) - (vmp + imp * rs) / rsh - imp
    g = (i0 / a) * e + 1 / rsh
    return f1, g / (1 + g * rs) - imp / vmp


def fit_single_diode(ds: dict, n: float) -> dict:
    """Five-parameter fit for a stated ideality factor (damped Newton in Rs, ln Rsh); see pv.ts."""
    a = n * thermal_voltage(ds["tRefC"] + KELVIN)

    def norm(f):
        return max(abs(f[0]), abs(f[1]))

    for rs0, lg0 in ((0.05, 7), (0.1, 7), (0.02, 9), (0.2, 5), (0.05, 11), (0.01, 13)):
        x = [rs0, lg0]
        f = _fit_residual(ds, a, *x)
        for _ in range(200):
            if norm(f) <= 1e-14:
                break
            J = [[0.0, 0.0], [0.0, 0.0]]
            for j in range(2):
                h = 1e-7 * (1 + abs(x[j]))
                xp, xm = list(x), list(x)
                xp[j] += h
                xm[j] -= h
                fp, fm = _fit_residual(ds, a, *xp), _fit_residual(ds, a, *xm)
                J[0][j] = (fp[0] - fm[0]) / (2 * h)
                J[1][j] = (fp[1] - fm[1]) / (2 * h)
            det = J[0][0] * J[1][1] - J[0][1] * J[1][0]
            if not math.isfinite(det) or det == 0:
                break
            dx0 = (J[1][1] * f[0] - J[0][1] * f[1]) / det
            dx1 = (-J[1][0] * f[0] + J[0][0] * f[1]) / det
            lam = 1.0
            nxt = [x[0] - dx0, x[1] - dx1]
            fn = _fit_residual(ds, a, *nxt)
            while (not (norm(fn) < norm(f)) or nxt[0] < 0) and lam > 1e-6:
                lam /= 2
                nxt = [x[0] - lam * dx0, x[1] - lam * dx1]
                fn = _fit_residual(ds, a, *nxt)
            if not (norm(fn) < norm(f)) and norm(f) > 1e-12:
                break
            x, f = nxt, fn
        if norm(f) <= 1e-12 and x[0] > 0 and x[1] < 60:
            rsh = math.exp(x[1])
            iph, i0 = _iph_i0(ds, a, x[0], rsh)
            return {"datasheet": ds, "n": n, "rsOhm": x[0], "rshOhm": rsh, "iphRefA": iph, "i0RefA": i0}
    raise ValueError(f"No single-diode fit with positive Rs and finite Rsh for n = {n}.")


def reference_cell() -> dict:
    return fit_single_diode(AZUR_3G30_BOL, _C["idealityFactor"])


# --- operating condition and cell I–V ------------------------------------------------------------------------
def cell_at(p: dict, g_wm2: float, t_c: float) -> dict:
    if not g_wm2 >= 0:
        raise ValueError("Irradiance must be non-negative.")
    ds = p["datasheet"]
    t_ref = ds["tRefC"] + KELVIN
    t = t_c + KELVIN
    if not t > 0:
        raise ValueError("Temperature must be above absolute zero.")
    dT = t - t_ref
    a = p["n"] * thermal_voltage(t)
    a_ref = p["n"] * thermal_voltage(t_ref)
    voc_t = ds["vocV"] + ds["kVVperK"] * dT
    isc_t = ds["iscA"] + ds["kIAperK"] * dT
    ratio = (isc_t / ds["iscA"]) * math.exp(ds["vocV"] / a_ref - voc_t / a) * (-math.expm1(-ds["vocV"] / a_ref)) / (-math.expm1(-voc_t / a))
    return {"iphA": (p["iphRefA"] + ds["kIAperK"] * dT) * (g_wm2 / ds["gRefWm2"]), "i0A": p["i0RefA"] * ratio, "aV": a,
            "rsOhm": p["rsOhm"], "rshOhm": p["rshOhm"]}


def cell_current(c: dict, v: float) -> float:
    iph, i0, a, rs, rsh = c["iphA"], c["i0A"], c["aV"], c["rsOhm"], c["rshOhm"]
    if rs == 0:
        return iph - i0 * math.expm1(v / a) - v / rsh
    s = rs + rsh
    x = math.log(rs * rsh * i0 / (a * s)) + rsh * (rs * (iph + i0) + v) / (a * s)
    return (rsh * (iph + i0) - v) / s - (a / rs) * wright_omega(x)


def cell_voltage(c: dict, i: float) -> float:
    iph, i0, a, rs, rsh = c["iphA"], c["i0A"], c["aV"], c["rsOhm"], c["rshOhm"]
    x = math.log(i0 * rsh / a) + rsh * (iph + i0 - i) / a
    return (iph + i0 - i) * rsh - i * rs - a * wright_omega(x)


def cell_slope(c: dict, v: float, i: float) -> float:
    iph, i0, a, rs, rsh = c["iphA"], c["i0A"], c["aV"], c["rsOhm"], c["rshOhm"]
    diode = iph + i0 - i - (v + i * rs) / rsh
    g = max(diode, 0.0) / a + 1 / rsh
    return -g / (1 + g * rs)


def _bypass_constants(b):
    nvt = b["n"] * thermal_voltage(b["tC"] + KELVIN)
    return nvt, b["ifA"] / math.expm1(b["vfV"] / nvt)


def bypass_current(b: dict, v: float) -> float:
    nvt, i_s = _bypass_constants(b)
    return i_s * math.expm1(-v / nvt)


def _bypass_slope(b, v):
    nvt, i_s = _bypass_constants(b)
    return (-i_s / nvt) * math.exp(-v / nvt)


def _decreasing_root(f, lo, hi, tol, guess=None):
    x = guess if guess is not None and lo < guess < hi else 0.5 * (lo + hi)
    for _ in range(200):
        fx, dfx = f(x)
        if fx == 0:
            return x
        if fx > 0:
            lo = x
        else:
            hi = x
        nxt = x - fx / dfx if dfx < 0 else math.nan
        if not (lo < nxt < hi):
            nxt = 0.5 * (lo + hi)
        if abs(nxt - x) <= tol or hi - lo <= tol:
            return nxt
        x = nxt
    return x


def cell_with_bypass(c: dict, b: dict | None, i: float, voc: float | None = None, isc: float | None = None) -> dict:
    """Terminal voltage of a cell with its antiparallel bypass diode at string current i ≥ 0."""
    if voc is None:
        voc = cell_voltage(c, 0.0)
    if isc is None:
        isc = cell_current(c, 0.0)
    if b is None:
        v = cell_voltage(c, i)
        return {"vV": v, "cellA": i, "bypassA": 0.0, "dVdI": 1 / cell_slope(c, v, i)}
    nvt, i_s = _bypass_constants(b)
    hi = max(voc, 0.0) + 1e-6
    lo = -nvt * math.log1p((max(i, 0.0) + 1) / i_s)
    alone = cell_voltage(c, i) if i <= isc else -1.0
    guess = alone if alone >= 0 else -nvt * math.log1p(max(i - isc, 0.0) / i_s)

    def f(x):
        ic = cell_current(c, x)
        return ic + i_s * math.expm1(-x / nvt) - i, cell_slope(c, x, ic) - (i_s / nvt) * math.exp(-x / nvt)

    v = _decreasing_root(f, lo, hi, 1e-13, guess)
    cell_a = cell_current(c, v)
    return {"vV": v, "cellA": cell_a, "bypassA": bypass_current(b, v), "dVdI": 1 / (cell_slope(c, v, cell_a) + _bypass_slope(b, v))}


def _golden_max(f, a, b, tol):
    r = (math.sqrt(5) - 1) / 2
    c, d = b - r * (b - a), a + r * (b - a)
    fc, fd = f(c), f(d)
    while b - a > tol:
        if fc >= fd:
            b, d, fd = d, c, fc
            c = b - r * (b - a)
            fc = f(c)
        else:
            a, c, fc = c, d, fd
            d = a + r * (b - a)
            fd = f(d)
    return 0.5 * (a + b)


def cell_mpp(c: dict) -> dict:
    voc = max(cell_voltage(c, 0.0), 0.0)
    if voc == 0:
        return {"vV": 0.0, "iA": cell_current(c, 0.0), "pW": 0.0}
    v = _golden_max(lambda x: x * cell_current(c, x), 0.0, voc, 1e-12)
    i = cell_current(c, v)
    return {"vV": v, "iA": i, "pW": v * i}


# --- string ------------------------------------------------------------------------------------------------
def pv_string(p: dict, inputs: list, bypass: dict | None = DEFAULT_BYPASS) -> dict:
    """inputs: [{"gWm2": effective irradiance, "tC": cell temperature}, ...] in series order."""
    if not inputs:
        raise ValueError("A string needs at least one cell.")
    cells = [cell_at(p, s["gWm2"], s["tC"]) for s in inputs]
    return {"cells": cells, "bypass": bypass, "cellVoc": [cell_voltage(c, 0.0) for c in cells], "cellIsc": [cell_current(c, 0.0) for c in cells]}


def string_at_current(s: dict, i: float) -> dict:
    if not i >= 0:
        raise ValueError("String current must be non-negative.")
    v = d = 0.0
    cells = []
    for k, c in enumerate(s["cells"]):
        pt = cell_with_bypass(c, s["bypass"], i, s["cellVoc"][k], s["cellIsc"][k])
        v += pt["vV"]
        d += pt["dVdI"]
        cells.append({**pt, "pW": pt["vV"] * i, "bypassLossW": max(0.0, -pt["vV"] * pt["bypassA"])})
    return {"vV": v, "iA": i, "pW": v * i, "dVdI": d, "cells": cells}


def string_voltage(s: dict, i: float) -> tuple[float, float]:
    v = d = 0.0
    for k, c in enumerate(s["cells"]):
        pt = cell_with_bypass(c, s["bypass"], i, s["cellVoc"][k], s["cellIsc"][k])
        v += pt["vV"]
        d += pt["dVdI"]
    return v, d


def string_voc(s: dict) -> float:
    return string_voltage(s, 0.0)[0]


def string_current(s: dict, v: float, guess: float | None = None) -> float:
    if v >= string_voc(s):
        return 0.0
    hi = max(c["iphA"] for c in s["cells"]) + 1e-3

    def f(i):
        vs, d = string_voltage(s, i)
        return vs - v, d

    return _decreasing_root(f, 0.0, hi, 1e-14, guess)


def string_curve(s: dict, points: int = 161) -> dict:
    """I–V and P–V from 0 V to Voc, sampled by current with longest-segment refinement (see pv.ts)."""
    voc = string_voc(s)
    isc = string_current(s, 0.0)
    if not voc > 0 or not isc > 0:
        return {"vV": [0.0], "iA": [max(isc, 0.0)], "pW": [0.0]}
    n = max(points, 8)
    start = max(4, math.ceil(n / 4))
    samples = []
    for k in range(start + 1):
        i = isc if k == start else isc * k / start
        samples.append((i, voc if k == 0 else 0.0 if k == start else string_voltage(s, i)[0]))

    def length(a, b):
        return math.hypot((a[1] - b[1]) / voc, (a[0] - b[0]) / isc)

    while len(samples) < n:
        best, best_len = 0, -1.0
        for k in range(len(samples) - 1):
            seg = length(samples[k], samples[k + 1])
            if seg > best_len:
                best, best_len = k, seg
        i = 0.5 * (samples[best][0] + samples[best + 1][0])
        samples.insert(best + 1, (i, string_voltage(s, i)[0]))
    samples.reverse()
    return {"vV": [v for _, v in samples], "iA": [i for i, _ in samples], "pW": [v * i for i, v in samples]}


def string_maxima(s: dict, curve: dict | None = None) -> list:
    """Local maxima of P, refined by golden section on P(I); descending power ([0] is the global MPP)."""
    curve = curve if curve is not None else string_curve(s)
    i_a, p_w = curve["iA"], curve["pW"]
    found = []
    for k in range(1, len(i_a) - 1):
        if p_w[k] >= p_w[k - 1] and p_w[k] > p_w[k + 1]:
            i = _golden_max(lambda x: x * string_voltage(s, x)[0], i_a[k + 1], i_a[k - 1], 1e-13)
            v = string_voltage(s, i)[0]
            if not any(abs(m["iA"] - i) < 1e-7 for m in found):
                found.append({"vV": v, "iA": i, "pW": v * i})
    return sorted(found, key=lambda m: -m["pW"])
