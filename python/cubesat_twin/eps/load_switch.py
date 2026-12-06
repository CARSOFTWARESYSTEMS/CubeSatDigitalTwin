"""Current-limited load switches LSW1-LSW6 (spec/models/distribution.md). Mirror of load-switch.ts."""
from __future__ import annotations

import math

from .parameters import eps_values

_L = eps_values()["loadSwitches"]
_COMMON = {"rOnOhm": _L["onResistance"], "faultDelayS": _L["faultDelay"], "retryS": _L["retryPeriod"], "softStartS": _L["softStartTime"],
           "loadCapF": _L["loadCapacitance"]}


def _ch(k, load, rail, limit, retry, **extra):
    return {"id": f"LSW{k}", "registryId": f"eps:U60{k}", "load": load, "rail": rail, "limitA": limit, "retry": retry, **_COMMON, **extra}


LOAD_SWITCHES = {
    "LSW1": _ch(1, "OBC", "3V3", _L["lsw1Limit"], True),
    "LSW2": _ch(2, "ADCS", "5V", _L["lsw2Limit"], False),
    "LSW3": _ch(3, "Payload", "5V", _L["lsw3Limit"], False),
    "LSW4": _ch(4, "UHF transceiver", "VBAT", _L["lsw4Limit"], False),
    "LSW5": _ch(5, "Battery heater", "VBAT", _L["lsw5Limit"], False, loadCapF=_L["heaterLoadCapacitance"]),
    "LSW6": _ch(6, "Sensors", "3V3", _L["lsw6Limit"], True),
}
LSW_IDS = list(LOAD_SWITCHES)


def switch_operating_point(p, rail_v, load_ohm):
    if load_ohm == math.inf:
        return {"limited": False, "iA": 0.0, "vOutV": rail_v}
    i_un = rail_v / (p["rOnOhm"] + load_ohm)
    if i_un <= p["limitA"]:
        return {"limited": False, "iA": i_un, "vOutV": rail_v - i_un * p["rOnOhm"]}
    return {"limited": True, "iA": p["limitA"], "vOutV": p["limitA"] * load_ohm}


def inrush_peak_a(p, rail_v, load_ohm):
    return p["loadCapF"] * rail_v / p["softStartS"] + (0.0 if load_ohm == math.inf else rail_v / load_ohm)


def initial_load_switch():
    return {"mode": "off", "timerS": 0.0, "fault": False, "trips": 0}


def load_switch_step(p, st, command, rail_v, load_ohm, dt):
    s = dict(st)
    out = {"state": s, "op": {"limited": False, "iA": 0.0, "vOutV": 0.0}, "chargeC": 0.0, "railJ": 0.0, "switchJ": 0.0, "loadJ": 0.0, "events": []}

    def flow(op, h):
        out["chargeC"] += op["iA"] * h
        out["railJ"] += rail_v * op["iA"] * h
        out["switchJ"] += (rail_v - op["vOutV"]) * op["iA"] * h
        out["loadJ"] += op["vOutV"] * op["iA"] * h

    if not command:
        if s["mode"] != "off":
            out["events"].append({"tS": 0.0, "kind": "off"})
        out["state"] = {"mode": "off", "timerS": 0.0, "fault": False, "trips": s["trips"]}
        return out
    t = 0.0
    if s["mode"] == "off":
        s["mode"], s["timerS"] = "on", 0.0
        out["events"].append({"tS": 0.0, "kind": "on"})
    op = switch_operating_point(p, rail_v, load_ohm)
    while dt - t > 1e-15:
        rem = dt - t
        if s["mode"] == "tripped":
            break
        if s["mode"] == "retry-wait":
            left = p["retryS"] - s["timerS"]
            if left > rem:
                s["timerS"] += rem
                break
            t += left
            s["mode"], s["timerS"] = "on", 0.0
            out["events"].append({"tS": t, "kind": "retry"})
            continue
        if not op["limited"]:
            if s["mode"] == "limiting":
                out["events"].append({"tS": t, "kind": "limit-cleared"})
            s["mode"], s["timerS"] = "on", 0.0
            if s["fault"]:
                s["fault"] = False
                out["events"].append({"tS": t, "kind": "fault-cleared"})
            flow(op, rem)
            break
        if s["mode"] == "on":
            s["mode"], s["timerS"] = "limiting", 0.0
            out["events"].append({"tS": t, "kind": "current-limit"})
        left = p["faultDelayS"] - s["timerS"]
        if left > rem:
            flow(op, rem)
            s["timerS"] += rem
            break
        flow(op, left)
        t += left
        s["trips"] += 1
        s["fault"] = True
        s["timerS"] = 0.0
        s["mode"] = "retry-wait" if p["retry"] else "tripped"
        out["events"].append({"tS": t, "kind": "trip-retry" if p["retry"] else "trip-latched"})
    out["op"] = op if s["mode"] in ("on", "limiting") else {"limited": False, "iA": 0.0, "vOutV": 0.0}
    return out


def run_load_switch(p, duration_s, dt_s, command, load_ohm, rail_v, initial=None):
    st = initial if initial is not None else initial_load_switch()
    run = {"samples": [], "events": [], "ledger": {"chargeC": 0.0, "railJ": 0.0, "switchJ": 0.0, "loadJ": 0.0}}
    for k in range(round(duration_s / dt_s)):
        t = k * dt_s
        r = load_switch_step(p, st, command(t), rail_v(t), load_ohm(t), dt_s)
        st = r["state"]
        run["events"].extend({"tS": t + e["tS"], "kind": e["kind"]} for e in r["events"])
        for key in ("chargeC", "railJ", "switchJ", "loadJ"):
            run["ledger"][key] += r[key]
        run["samples"].append({"tS": (k + 1) * dt_s, "mode": st["mode"], "iA": r["op"]["iA"], "vOutV": r["op"]["vOutV"], "fault": st["fault"]})
    run["state"] = st
    return run
