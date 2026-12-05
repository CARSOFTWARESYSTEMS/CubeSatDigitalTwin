"""Mission parameters: load the annotated parameter file, apply overrides, validate.

Mirrors packages/core/src/mission.ts. Keys keep the parameter file's names so
one file drives both implementations.
"""
import copy
import json
import math
from datetime import datetime

from .spacecraft import ATTITUDE_MODES

SECTIONS = ("orbit", "environment", "structure", "solar", "battery", "thermal", "loads", "operations", "initial", "simulation")


def load_parameters(file_obj: dict) -> dict:
    out = {"id": file_obj["id"], "version": file_obj["version"], "epochUtc": file_obj["epochUtc"]}
    for s in SECTIONS:
        section = file_obj.get(s)
        if not isinstance(section, dict):
            raise ValueError(f'Parameter file is missing section "{s}".')
        out[s] = {k: a["value"] for k, a in section.items()}
    validate_parameters(out)
    return out


def load_parameter_file(path: str) -> dict:
    with open(path, encoding="utf-8") as f:
        return load_parameters(json.load(f))


def apply_overrides(base: dict, overrides: dict) -> dict:
    nxt = copy.deepcopy(base)
    for section, values in (overrides or {}).items():
        if section not in SECTIONS:
            raise ValueError(f'Unknown parameter section "{section}".')
        for key, value in (values or {}).items():
            if key not in nxt[section]:
                raise ValueError(f'Unknown parameter "{section}.{key}".')
            nxt[section][key] = value
    validate_parameters(nxt)
    return nxt


def _check(cond, message):
    if not cond:
        raise ValueError(f"Invalid parameter: {message}")


def _finite(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def _fraction(x):
    return _finite(x) and 0 <= x <= 1


def _efficiency(x):
    return _finite(x) and 0 < x <= 1


def validate_parameters(p: dict) -> None:
    try:
        datetime.fromisoformat(p["epochUtc"].replace("Z", "+00:00"))
        ok = True
    except ValueError:
        ok = False
    _check(ok, "epochUtc must be an ISO-8601 instant")
    o = p["orbit"]
    _check(_finite(o["altitude"]) and 150e3 <= o["altitude"] <= 2000e3, "orbit.altitude must be 150–2000 km (LEO)")
    _check(_finite(o["inclination"]) and 0 <= o["inclination"] <= 180, "orbit.inclination must be 0–180°")
    _check(_finite(o["raan"]) and _finite(o["argumentOfLatitudeAtEpoch"]), "orbit angles must be finite")
    env = p["environment"]
    _check(env["sunModel"] in ("beta", "ephemeris"), 'environment.sunModel must be "beta" or "ephemeris"')
    if env["sunModel"] == "beta":
        _check(_finite(env["betaAngle"]) and -90 <= env["betaAngle"] <= 90, 'environment.betaAngle must be −90–90° when sunModel is "beta"')
        _check(env["scaleIrradianceWithDistance"] is False, 'scaleIrradianceWithDistance must be false when sunModel is "beta" (no date-dependent Sun)')
    else:
        _check(env["betaAngle"] is None, 'environment.betaAngle must be null when sunModel is "ephemeris" (beta then follows from the epoch and orbit)')
    _check(isinstance(env["scaleIrradianceWithDistance"], bool), "scaleIrradianceWithDistance must be true or false")
    _check(_finite(env["solarIrradiance"]) and 0 < env["solarIrradiance"] < 2000, "environment.solarIrradiance must be 0–2000 W/m²")
    _check(_finite(env["earthInfrared"]) and 0 <= env["earthInfrared"] < 500, "environment.earthInfrared out of range")
    _check(_fraction(env["albedo"]), "environment.albedo must be 0–1")
    st = p["structure"]
    _check(len(st["dimensions"]) == 3 and all(_finite(d) and 0 < d < 2 for d in st["dimensions"]), "structure.dimensions must be three positive lengths in metres")
    _check(_finite(st["mass"]) and st["mass"] > 0, "structure.mass must be positive")
    so = p["solar"]
    _check(_finite(so["cellAreaPerLongFace"]) and so["cellAreaPerLongFace"] >= 0, "solar.cellAreaPerLongFace must be ≥ 0")
    _check(_efficiency(so["cellEfficiency"]) and so["cellEfficiency"] < 0.5, "solar.cellEfficiency must be 0–0.5")
    _check(_efficiency(so["conversionEfficiency"]), "solar.conversionEfficiency must be 0–1")
    b = p["battery"]
    _check(_finite(b["nominalEnergy"]) and 0 < b["nominalEnergy"] <= 1000, "battery.nominalEnergy must be 0–1000 Wh")
    _check(_fraction(b["socMin"]) and _fraction(b["socMax"]) and b["socMin"] < b["socMax"], "battery SOC window must satisfy 0 ≤ min < max ≤ 1")
    _check(_efficiency(b["chargeEfficiency"]) and _efficiency(b["dischargeEfficiency"]), "battery efficiencies must be 0–1")
    _check(_finite(b["maxChargePower"]) and b["maxChargePower"] > 0 and _finite(b["maxDischargePower"]) and b["maxDischargePower"] > 0, "battery power limits must be positive")
    t = p["thermal"]
    _check(_fraction(t["absorptivity"]) and _efficiency(t["emissivity"]), "thermal optical properties must be 0–1")
    _check(t["absorptivity"] >= so["cellEfficiency"], "absorptivity must be ≥ cell efficiency (cells cannot convert more light than the surface absorbs)")
    _check(_finite(t["heatCapacity"]) and t["heatCapacity"] > 0, "thermal.heatCapacity must be positive")
    _check(_finite(t["initialTemperature"]) and -150 < t["initialTemperature"] < 150, "thermal.initialTemperature must be −150–150 °C")
    _check(isinstance(t["heaterEnabled"], bool), "thermal.heaterEnabled must be true or false")
    _check(_finite(t["heaterPower"]) and t["heaterPower"] >= 0 and t["heaterOnBelow"] < t["heaterOffAbove"], "heater thermostat must have on < off")
    for k, v in p["loads"].items():
        _check(_finite(v) and 0 <= v <= 100, f"loads.{k} must be 0–100")
    _check(_fraction(p["loads"]["radioRfFraction"]) and _fraction(p["loads"]["safeBeaconDuty"]), "loads fractions must be 0–1")
    op = p["operations"]
    _check(op["attitude"] in ATTITUDE_MODES and op["safeAttitude"] in ATTITUDE_MODES, "operations attitude must be a known mode")
    _check(_fraction(op["payloadDuty"]) and _fraction(op["payloadPhase"]), "payload duty and phase must be 0–1")
    _check(isinstance(op["passesPerDay"], int) and 0 <= op["passesPerDay"] <= 24, "passesPerDay must be an integer 0–24")
    _check(_finite(op["passDuration"]) and op["passDuration"] >= 0 and op["passDuration"] * op["passesPerDay"] <= 86400, "pass schedule must fit in a day")
    _check(_finite(op["firstPassOffset"]) and op["firstPassOffset"] >= 0, "firstPassOffset must be ≥ 0")
    _check(_fraction(op["safeEntrySoc"]) and _fraction(op["reserveSoc"]) and _fraction(op["recoverySoc"]), "SOC thresholds must be 0–1")
    _check(op["safeEntrySoc"] < op["recoverySoc"], "safe-mode entry must be below recovery (hysteresis)")
    _check(_finite(op["recoveryDwell"]) and op["recoveryDwell"] >= 0, "recoveryDwell must be ≥ 0")
    _check(_fraction(p["initial"]["soc"]) and b["socMin"] <= p["initial"]["soc"] <= b["socMax"], "initial.soc must lie in the SOC window")
    _check(_finite(p["initial"]["soh"]) and 0 < p["initial"]["soh"] <= 1, "initial.soh must be 0–1")
    s = p["simulation"]
    _check(_finite(s["step"]) and 0.1 <= s["step"] <= 600, "simulation.step must be 0.1–600 s")
    _check(_finite(s["duration"]) and 0 < s["duration"] <= 14 * 86400, "simulation.duration must be up to 14 days")
    _check(s["duration"] / s["step"] <= 500_000, "too many steps (duration / step ≤ 500 000)")
    _check(s["eclipseOverride"] is None or (_finite(s["eclipseOverride"]) and s["eclipseOverride"] >= 0), "eclipseOverride must be null or ≥ 0 s")
