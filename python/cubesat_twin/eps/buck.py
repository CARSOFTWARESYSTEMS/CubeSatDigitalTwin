"""Synchronous buck MPPT converter, L2 (spec/models/buck-mppt.md). Mirrors packages/core/src/eps/buck.ts.

States v_in (input capacitor), i_L, v_C (output capacitor). Switching model: RK4 sub-steps per
sub-interval with energies integrated as extra states; averaged model with explicit ripple and edge
losses; perturb and observe on the string voltage. Standard library only.
"""
from __future__ import annotations

import math

from .parameters import eps_values
from .pv import string_current, string_voc

_M = eps_values()["mppt"]

REFERENCE_BUCK = {
    "fswHz": _M["switchingFrequency"], "lH": _M["inductance"], "rDcrOhm": _M["inductorResistance"], "coutF": _M["outputCapacitance"],
    "esrOhm": _M["outputCapacitorEsr"], "cinF": _M["inputCapacitance"], "rHsOhm": _M["highSideOnResistance"], "rLsOhm": _M["lowSideOnResistance"],
    "trS": _M["riseTime"], "tfS": _M["fallTime"], "qgC": _M["gateCharge"], "vgV": _M["gateDriveVoltage"], "deadTimeS": _M["deadTime"],
    "vBodyV": _M["bodyDiodeForwardVoltage"], "rOutOhm": _M["outputPathResistance"],
}

LOSS_KEYS = ("highSideConductionJ", "lowSideConductionJ", "bodyDiodeJ", "inductorJ", "capacitorEsrJ", "outputPathJ", "switchingEdgeJ", "gateDriveJ")


def conduction_only(p: dict) -> dict:
    return {**p, "trS": 0.0, "tfS": 0.0, "qgC": 0.0, "deadTimeS": 0.0}


def battery_load(v: float, r: float = 0.0) -> dict:
    return {"vV": v, "rOhm": r}


def resistor_load(r: float) -> dict:
    return {"vV": 0.0, "rOhm": r}


def total_loss(losses: dict) -> float:
    return sum(losses.values())


def _ideal(src):
    return src["kind"] == "voltage" and src["rOhm"] == 0


def _output_node(p, load, v_c, i_l):
    r = p["rOutOhm"] + load["rOhm"]
    vo = (v_c + p["esrOhm"] * i_l + p["esrOhm"] * load["vV"] / r) / (1 + p["esrOhm"] / r)
    return vo, (vo - load["vV"]) / r


def _load_power(p, vo, i):
    return (vo - p["rOutOhm"] * i) * i


def _rates(p, src, load, mode, x, guess):
    v_in, i_l, v_c = x[0], x[1], x[2]
    vo, i_load = _output_node(p, load, v_c, i_l)
    if mode == 0:
        v_sw, i_hs = v_in - i_l * p["rHsOhm"], i_l
    elif mode == 2:
        v_sw, i_hs = -i_l * p["rLsOhm"], 0.0
    elif i_l >= 0:
        v_sw, i_hs = -p["vBodyV"], 0.0
    else:
        v_sw, i_hs = v_in + p["vBodyV"], i_l
    i_c = i_l - i_load
    if _ideal(src):
        i_src = i_hs
    elif src["kind"] == "voltage":
        i_src = (src["vV"] - v_in) / src["rOhm"]
    else:
        i_src = string_current(src["string"], max(v_in, 0.0), guess[0])
        guess[0] = i_src
    return [
        0.0 if _ideal(src) else (i_src - i_hs) / p["cinF"],
        (v_sw - i_l * p["rDcrOhm"] - vo) / p["lH"],
        i_c / p["coutF"],
        v_in * i_src,
        _load_power(p, vo, i_load),
        i_l * i_l * p["rHsOhm"] if mode == 0 else 0.0,
        i_l * i_l * p["rLsOhm"] if mode == 2 else 0.0,
        p["vBodyV"] * abs(i_l) if mode == 1 else 0.0,
        i_l * i_l * p["rDcrOhm"],
        i_c * i_c * p["esrOhm"],
        i_load * i_load * p["rOutOhm"],
    ]


def _stored(p, s):
    return 0.5 * p["cinF"] * s["vInV"] ** 2 + 0.5 * p["lH"] * s["iLA"] ** 2 + 0.5 * p["coutF"] * s["vCV"] ** 2


def _edge_loss(p, src, x, t_edge):
    e = 0.5 * x[0] * max(x[1], 0.0) * t_edge
    if e > 0 and not _ideal(src):
        x[0] = math.sqrt(max(x[0] ** 2 - 2 * e / p["cinF"], 0.0))
    return e


def buck_period(p: dict, src: dict, load: dict, duty: float, x0: dict, substeps: int = 32, record: bool = False) -> dict:
    """One switching period (high side D·T, dead time, low side (1 − D)·T − 2 t_d, dead time)."""
    T = 1 / p["fswHz"]
    td = p["deadTimeS"]
    if not (0 < duty < 1 - 2 * td / T):
        raise ValueError("Duty cycle outside (0, 1 − 2·t_d·f_sw).")
    plan = ((0, duty * T, substeps), (1, td, 4), (2, (1 - duty) * T - 2 * td, substeps), (1, td, 4))
    x = [src["vV"] if _ideal(src) else x0["vInV"], x0["iLA"], x0["vCV"]] + [0.0] * 8
    start = {"vInV": x[0], "iLA": x[1], "vCV": x[2]}
    guess = [string_current(src["string"], max(x[0], 0.0)) if src["kind"] == "pv" else 0.0]
    edge = 0.0
    stats = {"iMin": math.inf, "iMax": -math.inf, "vMin": math.inf, "vMax": -math.inf}
    sums = [0.0, 0.0, 0.0]
    wf = {"tS": [], "iLA": [], "vOutV": [], "vSwV": [], "vInV": [], "mode": []} if record else None
    t = 0.0

    def sample(mode):
        vo, _ = _output_node(p, load, x[2], x[1])
        stats["iMin"] = min(stats["iMin"], x[1])
        stats["iMax"] = max(stats["iMax"], x[1])
        stats["vMin"] = min(stats["vMin"], vo)
        stats["vMax"] = max(stats["vMax"], vo)
        if wf is not None:
            i_l = x[1]
            wf["tS"].append(t)
            wf["iLA"].append(i_l)
            wf["vOutV"].append(vo)
            wf["vSwV"].append(x[0] - i_l * p["rHsOhm"] if mode == 0 else -i_l * p["rLsOhm"] if mode == 2 else -p["vBodyV"] if i_l >= 0 else x[0] + p["vBodyV"])
            wf["vInV"].append(x[0])
            wf["mode"].append(mode)

    n = len(x)
    for mode, span, steps in plan:
        if span <= 0:
            continue
        if mode == 0:
            edge += _edge_loss(p, src, x, p["trS"])
        h = span / steps
        sample(mode)
        for _ in range(steps):
            vo0, _ = _output_node(p, load, x[2], x[1])
            i0, vin0 = x[1], x[0]
            k1 = _rates(p, src, load, mode, x, guess)
            k2 = _rates(p, src, load, mode, [x[j] + 0.5 * h * k1[j] for j in range(n)], guess)
            k3 = _rates(p, src, load, mode, [x[j] + 0.5 * h * k2[j] for j in range(n)], guess)
            k4 = _rates(p, src, load, mode, [x[j] + h * k3[j] for j in range(n)], guess)
            for j in range(n):
                x[j] = x[j] + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])
            t += h
            vo1, _ = _output_node(p, load, x[2], x[1])
            sums[0] += 0.5 * h * (i0 + x[1])
            sums[1] += 0.5 * h * (vo0 + vo1)
            sums[2] += 0.5 * h * (vin0 + x[0])
            sample(mode)
        if mode == 0:
            edge += _edge_loss(p, src, x, p["tfS"])
    end = {"vInV": x[0], "iLA": x[1], "vCV": x[2]}
    gate = 2 * p["qgC"] * p["vgV"]
    losses = dict(zip(LOSS_KEYS, [x[5], x[6], x[7], x[8], x[9], x[10], edge, gate]))
    source = x[3] + (edge if _ideal(src) else 0.0)
    stored = _stored(p, end) - _stored(p, start)
    return {"start": start, "end": end, "sourceJ": source, "loadJ": x[4], "losses": losses, "storedJ": stored,
            "residualJ": source - x[4] - (total_loss(losses) - gate) - stored,
            "iLMinA": stats["iMin"], "iLMaxA": stats["iMax"], "vOutMinV": stats["vMin"], "vOutMaxV": stats["vMax"],
            "meanILA": sums[0] / T, "meanVOutV": sums[1] / T, "meanVInV": sums[2] / T, "waveform": wf}


def _solve_linear(A, b):
    n = len(b)
    M = [list(row) + [b[i]] for i, row in enumerate(A)]
    for c in range(n):
        piv = max(range(c, n), key=lambda r: abs(M[r][c]))
        M[c], M[piv] = M[piv], M[c]
        for r in range(c + 1, n):
            f = M[r][c] / M[c][c]
            for k in range(c, n + 1):
                M[r][k] -= f * M[c][k]
    x = [0.0] * n
    for r in range(n - 1, -1, -1):
        s = M[r][n] - sum(M[r][k] * x[k] for k in range(r + 1, n))
        x[r] = s / M[r][r]
    return x


def buck_steady_state_period(p: dict, src: dict, load: dict, duty: float, guess: dict | None = None, substeps: int = 32) -> dict:
    """Periodic steady state at a fixed duty by shooting (Newton on x0 − Φ(x0), FD Jacobian)."""
    ideal = _ideal(src)
    x0 = guess if guess is not None else averaged_steady_state(p, src, load, duty)["state"]

    def vec(s):
        return [s["iLA"], s["vCV"]] if ideal else [s["vInV"], s["iLA"], s["vCV"]]

    def st(v):
        return {"vInV": src["vV"], "iLA": v[0], "vCV": v[1]} if ideal else {"vInV": v[0], "iLA": v[1], "vCV": v[2]}

    def phi(s):
        return buck_period(p, src, load, duty, s, substeps)

    r = phi(x0)
    for _ in range(30):
        a = vec(x0)
        g = [a[k] - v for k, v in enumerate(vec(r["end"]))]
        scale = [max(abs(x0["vInV"]), 1.0), max(abs(x0["iLA"]), 0.1), max(abs(x0["vCV"]), 1.0)]
        sc = scale[1:] if ideal else scale
        norm = lambda v: max(abs(y) / sc[k] for k, y in enumerate(v))  # noqa: E731
        if norm(g) < 1e-12:
            break
        m = len(a)
        J = [[0.0] * m for _ in range(m)]
        for j in range(m):
            h = 1e-7 * sc[j]
            ap = list(a)
            ap[j] += h
            gp = [ap[k] - v for k, v in enumerate(vec(phi(st(ap))["end"]))]
            for k in range(m):
                J[k][j] = (gp[k] - g[k]) / h
        dx = _solve_linear(J, g)
        nxt = st([v - dx[k] for k, v in enumerate(a)])
        rn = phi(nxt)
        gn = [vec(nxt)[k] - v for k, v in enumerate(vec(rn["end"]))]
        if norm(gn) < norm(g):
            x0, r = nxt, rn
        else:
            x0 = r["end"]
            r = phi(x0)
    return r


# --- averaged model --------------------------------------------------------------------------------------------
def _averaged(p, load, duty, s):
    T = 1 / p["fswHz"]
    dd = 2 * p["deadTimeS"] / T
    d_ls = 1 - duty - dd
    i_l = s["iLA"]
    vo, i_load = _output_node(p, load, s["vCV"], i_l)
    ripple = max(0.0, (s["vInV"] - i_l * (p["rHsOhm"] + p["rDcrOhm"]) - vo) * duty * T / p["lH"])
    rms2 = i_l * i_l + ripple * ripple / 12
    v_body = -p["vBodyV"] if i_l >= 0 else s["vInV"] + p["vBodyV"]
    v_sw = duty * s["vInV"] - i_l * (duty * p["rHsOhm"] + d_ls * p["rLsOhm"]) + dd * v_body
    losses = dict(zip(LOSS_KEYS, [
        duty * rms2 * p["rHsOhm"], d_ls * rms2 * p["rLsOhm"], dd * p["vBodyV"] * abs(i_l), rms2 * p["rDcrOhm"],
        ripple * ripple / 12 * p["esrOhm"], i_load * i_load * p["rOutOhm"],
        0.5 * s["vInV"] * (max(i_l - ripple / 2, 0.0) * p["trS"] + max(i_l + ripple / 2, 0.0) * p["tfS"]) * p["fswHz"],
        2 * p["qgC"] * p["vgV"] * p["fswHz"],
    ]))
    ripple_part = ripple * ripple / 12 * (duty * p["rHsOhm"] + d_ls * p["rLsOhm"] + p["rDcrOhm"]) + losses["capacitorEsrJ"] + losses["switchingEdgeJ"]
    i_hs = duty * i_l + (dd * i_l if i_l < 0 else 0.0) + (ripple_part / s["vInV"] if s["vInV"] > 0 else 0.0)
    return {"vo": vo, "iLoad": i_load, "vSw": v_sw, "iHs": i_hs, "ripple": ripple, "losses": losses}


def _point(p, load, duty, s):
    a = _averaged(p, load, duty, s)
    p_in = s["vInV"] * a["iHs"]
    p_out = _load_power(p, a["vo"], a["iLoad"])
    return {"state": s, "duty": duty, "vOutV": a["vo"], "iInA": a["iHs"], "iOutA": a["iLoad"], "pInW": p_in, "pOutW": p_out,
            "rippleA": a["ripple"], "rippleV": a["ripple"] / (8 * p["fswHz"] * p["coutF"]) + a["ripple"] * p["esrOhm"], "losses": a["losses"],
            "efficiency": p_out / (p_in + a["losses"]["gateDriveJ"]) if p_in > 0 else 0.0}


def averaged_steady_state(p: dict, src: dict, load: dict, duty: float) -> dict:
    ideal = _ideal(src)

    def vc_for(i_l):
        return load["vV"] + i_l * (p["rOutOhm"] + load["rOhm"])

    def residual(v_in, i_l):
        a = _averaged(p, load, duty, {"vInV": v_in, "iLA": i_l, "vCV": vc_for(i_l)})
        if ideal:
            i_src = a["iHs"]
        elif src["kind"] == "voltage":
            i_src = (src["vV"] - v_in) / src["rOhm"]
        else:
            i_src = string_current(src["string"], max(v_in, 0.0))
        return a["vSw"] - i_l * p["rDcrOhm"] - a["vo"], i_src - a["iHs"]

    v_in = src["vV"] if src["kind"] == "voltage" else 0.8 * string_voc(src["string"])
    i_l = 0.5
    for _ in range(100):
        f1, f2 = residual(v_in, i_l)
        if abs(f1) < 1e-13 and (ideal or abs(f2) < 1e-14):
            break
        h2 = 1e-7 * max(0.1, abs(i_l))
        a1, a2 = residual(v_in, i_l + h2)
        if ideal:
            i_l -= f1 / ((a1 - f1) / h2)
            continue
        h1 = 1e-7 * max(1.0, abs(v_in))
        b1, b2 = residual(v_in + h1, i_l)
        dv, di = _solve_linear([[(b1 - f1) / h1, (a1 - f1) / h2], [(b2 - f2) / h1, (a2 - f2) / h2]], [f1, f2])
        lam = 1.0
        n0 = max(abs(f1), abs(f2))
        while lam > 1e-4:
            g1, g2 = residual(v_in - lam * dv, i_l - lam * di)
            if max(abs(g1), abs(g2)) < n0 and v_in - lam * dv > 0:
                break
            lam /= 2
        v_in -= lam * dv
        i_l -= lam * di
    return _point(p, load, duty, {"vInV": v_in, "iLA": i_l, "vCV": vc_for(i_l)})


def _duty_for_state(p: dict, load: dict, s: dict) -> float:
    """Duty at which the averaged inductor balance holds for state s (see dutyForState in buck.ts)."""
    duty = min(0.95, max(0.02, (s["vCV"] + s["iLA"] * (p["rDcrOhm"] + p["rLsOhm"])) / max(s["vInV"], 1e-9)))
    for _ in range(50):
        a = _averaged(p, load, duty, s)
        nxt = duty + (a["vo"] + s["iLA"] * p["rDcrOhm"] - a["vSw"]) / (s["vInV"] - s["iLA"] * (p["rHsOhm"] - p["rLsOhm"]))
        if abs(nxt - duty) < 1e-15:
            return nxt
        duty = nxt
    return duty


def averaged_at_input_voltage(p: dict, i_source: float, v_in: float, load: dict) -> dict:
    """Averaged steady state with the input held at v_in by the voltage loop (see buck.ts)."""
    r = p["rOutOhm"] + load["rOhm"]

    def at(i_l):
        v_c = load["vV"] + i_l * r
        s = {"vInV": v_in, "iLA": i_l, "vCV": v_c}
        duty = _duty_for_state(p, load, s)
        return duty, s, _averaged(p, load, duty, s)["iHs"]

    lo = 0.0
    hi = max(i_source * v_in, 1e-6) / max(load["vV"], 0.1) * 2 + 0.1
    d0, s0, i0 = at(0.0)
    if i_source <= i0:
        return _point(p, load, d0, s0)
    for _ in range(200):
        if hi - lo <= 1e-14:
            break
        mid = 0.5 * (lo + hi)
        if at(mid)[2] < i_source:
            lo = mid
        else:
            hi = mid
    d, s, _ = at(0.5 * (lo + hi))
    return _point(p, load, d, s)


def averaged_at_output_voltage(p: dict, v_in: float, v_out: float, i_out: float) -> dict:
    """Regulator steady state: output held at v_out, load current i_out (see averagedAtOutputVoltage)."""
    if not i_out > 0:
        raise ValueError("averaged_at_output_voltage: the output current must be positive")
    load = resistor_load(v_out / i_out)
    s = {"vInV": v_in, "iLA": i_out, "vCV": v_out + i_out * p["rOutOhm"]}
    return _point(p, load, _duty_for_state(p, load, s), s)


def perturb_and_observe(string_at, mpp_at, duration_s: float, v_start: float, step_v: float | None = None, period_s: float | None = None) -> dict:
    step = _M["perturbStep"] if step_v is None else step_v
    period = _M["perturbPeriod"] if period_s is None else period_s
    n = round(duration_s / period)
    trace = {"tS": [], "vRefV": [], "pPvW": [], "pMppW": [], "trackingEfficiency": 0.0}
    v, direction, p_prev, guess = v_start, -1, -math.inf, None
    sum_p = sum_mpp = 0.0
    for k in range(n + 1):
        t = k * period
        s = string_at(t)
        i = string_current(s, v, guess)
        guess = i
        pw = v * i
        mpp = mpp_at(t)
        trace["tS"].append(t)
        trace["vRefV"].append(v)
        trace["pPvW"].append(pw)
        trace["pMppW"].append(mpp)
        if k > 0:
            sum_p += pw
            sum_mpp += mpp
        if pw < p_prev:
            direction = -direction
        p_prev = pw
        v = max(0.0, v + direction * step)
    trace["trackingEfficiency"] = sum_p / sum_mpp if sum_mpp > 0 else 0.0
    return trace


def analytic_ripple(p: dict, v_in: float, duty: float) -> dict:
    di = v_in * duty * (1 - duty) / (p["lH"] * p["fswHz"])
    return {"rippleA": di, "rippleV": di / (8 * p["fswHz"] * p["coutF"]), "ccmBoundaryA": di / 2}
