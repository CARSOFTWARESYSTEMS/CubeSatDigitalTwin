"""5 V and 3.3 V rail regulators (spec/models/distribution.md). Mirror of packages/core/src/eps/regulator.ts."""
from __future__ import annotations

from .buck import averaged_at_output_voltage
from .parameters import eps_values

_R = eps_values()["regulators"]

REGULATOR_CONVERTER = {
    "fswHz": _R["switchingFrequency"], "lH": _R["inductance"], "rDcrOhm": _R["inductorResistance"], "coutF": _R["outputCapacitance"],
    "esrOhm": _R["outputEsr"], "cinF": _R["inputCapacitance"], "rHsOhm": _R["highSideResistance"], "rLsOhm": _R["lowSideResistance"],
    "trS": _R["riseTime"], "tfS": _R["fallTime"], "qgC": _R["gateCharge"], "vgV": _R["gateDriveVoltage"], "deadTimeS": _R["deadTime"],
    "vBodyV": _R["bodyDiodeDrop"], "rOutOhm": 0.0,
}

REFERENCE_REGULATORS = {
    "5V": {"id": "5V", "vOutV": _R["rail5VOutput"], "ratedA": _R["ratedCurrent"], "quiescentA": _R["quiescentCurrent"], "converter": REGULATOR_CONVERTER},
    "3V3": {"id": "3V3", "vOutV": _R["rail3V3Output"], "ratedA": _R["ratedCurrent"], "quiescentA": _R["quiescentCurrent"], "converter": REGULATOR_CONVERTER},
}

REGULATOR_MIN_CURRENT_A = 1e-6
MAP_INPUT_VOLTAGES = [6.0, 6.6, 7.2, 7.8, 8.4]
MAP_LOAD_CURRENTS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1.0, 1.25, 1.5]


def regulator_point(r, v_in, i_out):
    i = max(i_out, REGULATOR_MIN_CURRENT_A)
    a = averaged_at_output_voltage(r["converter"], v_in, r["vOutV"], i)
    q = v_in * r["quiescentA"]
    p_in = a["pInW"] + a["losses"]["gateDriveJ"] + q
    return {"vInV": v_in, "iOutA": i, "duty": a["duty"], "pOutW": a["pOutW"], "pInW": p_in, "iInA": p_in / v_in, "losses": a["losses"],
            "quiescentW": q, "efficiency": a["pOutW"] / p_in, "converter": a}


def regulator_map(r, v_ins, i_outs):
    pts = [[regulator_point(r, v, i) for i in i_outs] for v in v_ins]
    return {"id": r["id"], "vInV": list(v_ins), "iOutA": list(i_outs), "efficiency": [[p["efficiency"] for p in row] for row in pts],
            "pInW": [[p["pInW"] for p in row] for row in pts]}
