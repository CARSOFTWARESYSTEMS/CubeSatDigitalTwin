"""Battery cell (Thevenin, one RC), 2S pack with spread and passive balancing, and BMS, L2.

Mirror of packages/core/src/eps/battery-ecm.ts (spec/models/battery-ecm.md). Current positive = discharge.

    dSOC/dt = -I/(3600 Q),   C1 dv1/dt = I - v1/R1,   V = OCV(SOC) - I R0 - v1

Every quantity is integrated in closed form for a constant current over a step.
"""
from __future__ import annotations

import json
import math
import os

from ..prng import xoshiro128ss
from ..reference import SPEC_DIR
from .parameters import eps_values

OCV_FILE = os.path.join(SPEC_DIR, "parameters", "ocv-lgm50-chen2020.json")
_P = eps_values()
_B = _P["batteryCell"]
_K = _P["pack"]
_S = _P["bms"]


def ocv_table(soc, ocv):
    integral = [0.0]
    for k in range(1, len(soc)):
        integral.append(integral[k - 1] + 0.5 * (soc[k] - soc[k - 1]) * (ocv[k] + ocv[k - 1]))
    return {"soc": list(soc), "ocvV": list(ocv), "integral": integral}


def _load_ocv():
    with open(OCV_FILE, encoding="utf-8") as f:
        d = json.load(f)
    return ocv_table(d["soc"], d["ocvV"])


REFERENCE_OCV = _load_ocv()


def _segment(t, s):
    soc = t["soc"]
    n = len(soc)
    if s <= soc[0]:
        return 0
    if s >= soc[n - 1]:
        return n - 2
    lo, hi = 0, n - 1
    while hi - lo > 1:
        mid = (lo + hi) >> 1
        if soc[mid] <= s:
            lo = mid
        else:
            hi = mid
    return lo


def ocv_at(t, s):
    k = _segment(t, s)
    soc, v = t["soc"], t["ocvV"]
    f = (s - soc[k]) / (soc[k + 1] - soc[k])
    return v[k] + f * (v[k + 1] - v[k])


def ocv_integral(t, s):
    k = _segment(t, s)
    return t["integral"][k] + 0.5 * (s - t["soc"][k]) * (t["ocvV"][k] + ocv_at(t, s))


def ocv_slope(t, s):
    k = _segment(t, s)
    return (t["ocvV"][k + 1] - t["ocvV"][k]) / (t["soc"][k + 1] - t["soc"][k])


REFERENCE_CELL_ECM = {"capacityAh": _B["capacity"], "r0Ohm": _B["seriesResistance"], "r1Ohm": _B["rcResistance"],
                      "c1F": _B["rcCapacitance"], "ocv": REFERENCE_OCV}


def cell_terminal_voltage(p, s, i):
    return ocv_at(p["ocv"], s["soc"]) - i * p["r0Ohm"] - s["v1V"]


def cell_step(p, s, i, dt):
    """Exact step at constant current i for dt seconds."""
    q_c = 3600.0 * p["capacityAh"]
    tau = p["r1Ohm"] * p["c1F"]
    soc1 = s["soc"] - (i * dt) / q_c
    e = math.exp(-dt / tau)
    em1 = -math.expm1(-dt / tau)
    a = i * p["r1Ohm"]
    b = s["v1V"] - a
    v1 = a + b * e
    int_v1 = a * dt + b * tau * em1
    int_v1sq = a * a * dt + 2 * a * b * tau * em1 + 0.5 * b * b * tau * em1 * (1 + e)
    chemical = q_c * (ocv_integral(p["ocv"], s["soc"]) - ocv_integral(p["ocv"], soc1))
    int_ocv = chemical / i if i != 0 else ocv_at(p["ocv"], s["soc"]) * dt
    v_int = int_ocv - i * p["r0Ohm"] * dt - int_v1
    return {
        "state": {"soc": soc1, "v1V": v1},
        "vIntegralVs": v_int,
        "terminalJ": i * v_int,
        "chemicalJ": chemical,
        "heatR0J": i * i * p["r0Ohm"] * dt,
        "heatR1J": int_v1sq / p["r1Ohm"],
        "rcStoredJ": 0.5 * p["c1F"] * (v1 * v1 - s["v1V"] * s["v1V"]),
        "chargeC": i * dt,
    }


def reference_pack(seed=None, base=None):
    """The 2S reference pack: each cell's Q, R0 and initial SOC spread by seeded uniform draws."""
    seed = _K["seed"] if seed is None else seed
    base = REFERENCE_CELL_ECM if base is None else base
    rnd = xoshiro128ss(seed)

    def u():
        return 2 * rnd() - 1

    cells, offsets = [], []
    for _ in range(int(_K["cellsInSeries"])):
        cap = base["capacityAh"] * (1 + _K["capacitySpread"] * u())
        r0 = base["r0Ohm"] * (1 + _K["resistanceSpread"] * u())
        cells.append({**base, "capacityAh": cap, "r0Ohm": r0})
        offsets.append(_K["socSpread"] * u())
    return {"params": {"cells": cells, "balanceOhm": _K["balancingResistance"], "balanceThresholdV": _K["balancingThreshold"],
                       "balanceMinV": _K["balancingMinimumVoltage"]}, "socOffsets": offsets}


REFERENCE_BMS = {
    "ovV": _S["overVoltage"], "ovReleaseV": _S["overVoltageRelease"], "uvV": _S["underVoltage"], "uvReleaseV": _S["underVoltageRelease"],
    "ocDischargeA": _S["overCurrentDischarge"], "ocChargeA": _S["overCurrentCharge"], "otC": _S["overTemperature"],
    "otReleaseC": _S["overTemperatureRelease"], "utChargeC": _S["underTemperatureCharge"],
    "utChargeReleaseC": _S["underTemperatureChargeRelease"], "chargeVoltageV": _S["chargeVoltage"],
    "chargeCurrentA": _S["chargeCurrent"], "terminationCurrentA": _S["terminationCurrent"],
}

FAULT_KEYS = ("overVoltage", "underVoltage", "overCurrentDischarge", "overCurrentCharge", "overTemperature", "underTemperatureCharge")


def initial_bms():
    return {"mode": "idle", "chargeFet": True, "dischargeFet": True, "chargePhase": None, "faults": {k: False for k in FAULT_KEYS}}


def bms_evaluate(b, st, cell_v, i, t_c):
    f = dict(st["faults"])
    v_max, v_min = max(cell_v), min(cell_v)
    if v_max >= b["ovV"]:
        f["overVoltage"] = True
    elif f["overVoltage"] and v_max <= b["ovReleaseV"]:
        f["overVoltage"] = False
    if v_min <= b["uvV"]:
        f["underVoltage"] = True
    elif f["underVoltage"] and v_min >= b["uvReleaseV"] and i < 0:
        f["underVoltage"] = False
    if i > b["ocDischargeA"]:
        f["overCurrentDischarge"] = True
    if -i > b["ocChargeA"]:
        f["overCurrentCharge"] = True
    if t_c >= b["otC"]:
        f["overTemperature"] = True
    elif f["overTemperature"] and t_c <= b["otReleaseC"]:
        f["overTemperature"] = False
    if t_c <= b["utChargeC"]:
        f["underTemperatureCharge"] = True
    elif f["underTemperatureCharge"] and t_c >= b["utChargeReleaseC"]:
        f["underTemperatureCharge"] = False
    charge_fet = not (f["overVoltage"] or f["overCurrentCharge"] or f["overTemperature"] or f["underTemperatureCharge"])
    discharge_fet = not (f["underVoltage"] or f["overCurrentDischarge"] or f["overTemperature"])
    if any(f.values()):
        mode = "fault"
    elif st["chargePhase"] == "cc":
        mode = "charging-cc"
    elif st["chargePhase"] == "cv":
        mode = "charging-cv"
    else:
        mode = "discharging" if i > 0 else "idle"
    return {**st, "faults": f, "chargeFet": charge_fet, "dischargeFet": discharge_fet, "mode": mode}


def bms_reset(st):
    return {**st, "faults": {**st["faults"], "overCurrentDischarge": False, "overCurrentCharge": False}}


def _cell_voltages(pp, st, cell_i):
    return [cell_terminal_voltage(pp["cells"][k], s, cell_i[k]) for k, s in enumerate(st)]


def run_pack(pp, initial, duration_s, request, dt_s=10.0, temperature_c=None, thresholds=None, event_tol_s=1e-6, cv_step_s=1.0, bms=None):
    """Pack simulation with CC/CV, balancing, BMS and event location; same algorithm as runPack."""
    b = thresholds if thresholds is not None else REFERENCE_BMS
    temp = temperature_c if temperature_c is not None else (lambda t: 25.0)
    st = [dict(s) for s in initial]
    bms = bms if bms is not None else initial_bms()
    ledger = {"chemicalJ": 0.0, "terminalJ": 0.0, "heatR0J": 0.0, "heatR1J": 0.0, "rcStoredJ": 0.0, "balanceJ": 0.0, "chargeC": [0.0] * len(st)}
    samples, events = [], []
    t = 0.0
    charge_done = False

    def push(i, cell_i, bal):
        v = _cell_voltages(pp, st, cell_i)
        samples.append({"tS": t, "iA": i, "packV": sum(v), "cellV": v, "soc": [s["soc"] for s in st], "v1V": [s["v1V"] for s in st],
                        "balancing": list(bal), "mode": bms["mode"], "chargeFet": bms["chargeFet"], "dischargeFet": bms["dischargeFet"]})

    def new_faults(prev, now, at):
        for key in FAULT_KEYS:
            if now["faults"][key] and not prev["faults"][key]:
                events.append({"tS": at, "kind": key})

    while t < duration_s - 1e-12:
        req = request(t)
        tc = temp(t)
        if req["kind"] != "cccv":
            charge_done = False
        if req["kind"] == "cccv" and bms["chargePhase"] is None and not charge_done:
            bms = {**bms, "chargePhase": "cc"}
            events.append({"tS": t, "kind": "charge-start"})
        if req["kind"] != "cccv" and bms["chargePhase"] is not None:
            bms = {**bms, "chargePhase": None}
        u = [ocv_at(pp["cells"][k]["ocv"], s["soc"]) - s["v1V"] for k, s in enumerate(st)]
        u_min = min(u)

        def balancing(discharging, u=u, u_min=u_min):
            return [(not discharging) and x > pp["balanceMinV"] and x - u_min > pp["balanceThresholdV"] for x in u]

        def currents(i_pack, on, u=u):
            return [i_pack + ((u[k] - i_pack * pp["cells"][k]["r0Ohm"]) / (pp["balanceOhm"] + pp["cells"][k]["r0Ohm"]) if x else 0.0)
                    for k, x in enumerate(on)]

        bal = balancing(bms["chargePhase"] is None and req["kind"] == "current" and req["iA"] > 0)
        if bms["chargePhase"] == "cv":
            i = min(0.0, max((u[k] - b["chargeVoltageV"]) / pp["cells"][k]["r0Ohm"] - (b["chargeVoltageV"] / pp["balanceOhm"] if bal[k] else 0.0)
                             for k in range(len(st))))
            if -i < b["terminationCurrentA"]:
                bms = {**bms, "chargePhase": None}
                charge_done = True
                events.append({"tS": t, "kind": "charge-terminated"})
                i = 0.0
        elif bms["chargePhase"] == "cc":
            i = -b["chargeCurrentA"]
        else:
            i = req["iA"] if req["kind"] == "current" else 0.0
        cell_i = currents(i, bal)
        before = bms
        bms = bms_evaluate(b, bms, _cell_voltages(pp, st, cell_i), i, tc)
        new_faults(before, bms, t)
        if (i < 0 and not bms["chargeFet"]) or (i > 0 and not bms["dischargeFet"]):
            i = 0.0
            bal = balancing(False)
            cell_i = currents(0.0, bal)
        if not samples:
            push(i, cell_i, bal)
        h = min(cv_step_s if bms["chargePhase"] == "cv" else dt_s, duration_s - t)

        def crosses(hh, i=i, cell_i=cell_i, phase=bms["chargePhase"]):
            nxt = [cell_step(pp["cells"][k], s, cell_i[k], hh)["state"] for k, s in enumerate(st)]
            v = _cell_voltages(pp, nxt, cell_i)
            if i < 0 and phase == "cc" and max(v) >= b["chargeVoltageV"]:
                return "cv-reached"
            if i < 0 and max(v) >= b["ovV"]:
                return "overVoltage"
            if i > 0 and min(v) <= b["uvV"]:
                return "underVoltage"
            return None

        kind = crosses(h)
        if kind:
            lo, hi = 0.0, h
            while hi - lo > event_tol_s:
                mid = 0.5 * (lo + hi)
                if crosses(mid):
                    hi = mid
                else:
                    lo = mid
            h = hi
        nxt = []
        for k, s in enumerate(st):
            r = cell_step(pp["cells"][k], s, cell_i[k], h)
            nxt.append(r["state"])
            ledger["chemicalJ"] += r["chemicalJ"]
            ledger["heatR0J"] += r["heatR0J"]
            ledger["heatR1J"] += r["heatR1J"]
            ledger["rcStoredJ"] += r["rcStoredJ"]
            ledger["terminalJ"] += i * r["vIntegralVs"]
            ledger["balanceJ"] += (cell_i[k] - i) * r["vIntegralVs"]
            ledger["chargeC"][k] += r["chargeC"]
        st = nxt
        t += h
        if kind == "cv-reached":
            bms = {**bms, "chargePhase": "cv"}
            events.append({"tS": t, "kind": kind})
        elif kind:
            prev = bms
            bms = bms_evaluate(b, bms, _cell_voltages(pp, st, cell_i), i, tc)
            new_faults(prev, bms, t)
        push(i, cell_i, bal)
    return {"samples": samples, "events": events, "ledger": ledger, "state": st, "bms": bms}
