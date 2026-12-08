"""PyBaMM execution for the CubeTwin battery research service (B1, decision D28).

Runs reference-cell experiments with PyBaMM's own models and bundled parameter sets. A reference cell is a
published cell, not the CT-REF-3U cell: every result says so. Nothing here rescales a parameter set or guesses
an electrochemical value; unsupported combinations are refused, and a solver failure is reported as a failure.
"""

import hashlib
import importlib.metadata as md
import json
import os
import platform
import sys
import time

os.environ.setdefault("PYBAMM_DISABLE_TELEMETRY", "true")  # no usage data leaves the machine
import pybamm  # noqa: E402

SERVICE = "cubetwin-battery-research"
API = "v1"
VERSION = "1.0.0"
RTOL, ATOL = 1e-6, 1e-8
MAX_SIMULATED_S = 3 * 86400
TIMEOUT_S = 120
MAX_POINTS = 2000

SPM_VARS = ["X-averaged negative particle surface concentration [mol.m-3]", "X-averaged positive particle surface concentration [mol.m-3]"]
MODELS = {
    "ecm": {"label": "Equivalent circuit (Thevenin, one RC)", "factory": lambda: pybamm.equivalent_circuit.Thevenin(), "sets": ["ECM_Example"], "variables": []},
    "spm": {"label": "Single particle model", "factory": lambda: pybamm.lithium_ion.SPM(), "sets": ["Chen2020"], "variables": SPM_VARS},
    "spme": {"label": "Single particle model with electrolyte", "factory": lambda: pybamm.lithium_ion.SPMe(), "sets": ["Chen2020"], "variables": SPM_VARS + ["X-averaged electrolyte concentration [mol.m-3]"]},
    "dfn": {"label": "Doyle-Fuller-Newman model", "factory": lambda: pybamm.lithium_ion.DFN(), "sets": ["Chen2020"], "variables": SPM_VARS + ["X-averaged electrolyte concentration [mol.m-3]"]},
}
RELATION = "Published reference cell; no relation to the CT-REF-3U cell has been established. Not rescaled, not calibrated."
SET_NOTES = {
    "Chen2020": "PyBaMM bundled parameter set 'Chen2020': a published 5 Ah cylindrical cell parameterisation (see PyBaMM's citations).",
    "ECM_Example": "PyBaMM bundled parameter set 'ECM_Example': an example equivalent-circuit cell of 100 Ah (see PyBaMM's citations).",
}
DISABLED = [
    {"option": "thermal: lumped", "reason": "PyBaMM's lumped thermal model assumes a convective heat-transfer boundary, which does not hold in vacuum; disabled until a vacuum-equivalent boundary exists."},
    {"option": "degradation (SEI, lithium plating)", "reason": "Not offered in B1; planned for B4 with a parameter set that supports it."},
    {"option": "pack (series/parallel)", "reason": "The research service simulates one reference cell; pack operation uses the CubeTwin circuit and BMS model."},
]


class ServiceError(Exception):
    """An error with an HTTP status: 400 invalid, 422 unsupported, 500 solver failure, 504 timeout."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message


def _version(name):
    try:
        return md.version(name)
    except md.PackageNotFoundError:
        return None


def _set_info(name):
    pv = pybamm.ParameterValues(name)

    def get(key):
        try:
            v = pv[key]
            return float(v) if isinstance(v, (int, float)) else None
        except KeyError:
            return None

    return {"id": name, "nominalCapacityAh": get("Nominal cell capacity [A.h]") or get("Cell capacity [A.h]"),
            "lowerCutoffV": get("Lower voltage cut-off [V]"), "upperCutoffV": get("Upper voltage cut-off [V]"),
            "class": "reference", "relationToHardware": RELATION, "citation": SET_NOTES.get(name, "")}


def versions():
    return {"python": platform.python_version(), "pybamm": _version("pybamm"), "pybammsolvers": _version("pybammsolvers"),
            "casadi": _version("casadi"), "numpy": _version("numpy"), "scipy": _version("scipy"), "platform": f"{platform.system()} {platform.machine()}"}


def capabilities():
    sets = sorted({s for m in MODELS.values() for s in m["sets"]})
    return {"service": SERVICE, "api": API, "version": VERSION, "versions": versions(),
            "models": [{"id": k, "label": m["label"], "parameterSets": m["sets"], "variables": m["variables"]} for k, m in MODELS.items()],
            "parameterSets": [_set_info(s) for s in sets],
            "limits": {"maxSimulatedSeconds": MAX_SIMULATED_S, "timeoutSeconds": TIMEOUT_S},
            "tolerances": {"rtol": RTOL, "atol": ATOL}, "disabledOptions": DISABLED}


def _num(v, name, lo, hi):
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not (lo <= v <= hi):
        raise ServiceError(400, f"{name} must be a number between {lo} and {hi}.")
    return float(v)


def validate(req):
    """Returns (model id, parameter set, initial SOC, experiment strings) or raises ServiceError."""
    if not isinstance(req, dict):
        raise ServiceError(400, "The request must be a JSON object.")
    model, pset = req.get("model"), req.get("parameterSet")
    if model not in MODELS:
        raise ServiceError(400, f"Unknown model {model!r}; offered: {', '.join(MODELS)}.")
    if pset not in MODELS[model]["sets"]:
        raise ServiceError(422, f"The {MODELS[model]['label']} is not offered with parameter set {pset!r}; offered: {', '.join(MODELS[model]['sets'])}.")
    for key in ("options", "thermal", "temperature"):
        if key in req:
            raise ServiceError(422, f"'{key}' is not supported in B1 (see disabledOptions in /v1/capabilities).")
    soc = _num(req.get("initialSoc"), "initialSoc", 0.0, 1.0)
    info = _set_info(pset)
    lo, hi = info["lowerCutoffV"], info["upperCutoffV"]
    steps = req.get("steps")
    if not isinstance(steps, list) or not 1 <= len(steps) <= 20:
        raise ServiceError(400, "steps must be a list of 1 to 20 steps.")
    out, simulated = [], 0.0
    for i, s in enumerate(steps, 1):
        kind = s.get("kind") if isinstance(s, dict) else None
        if kind in ("discharge", "charge"):
            c = _num(s.get("cRate"), f"step {i} cRate", 0.01, 5.0)
            verb = "Discharge" if kind == "discharge" else "Charge"
            if s.get("untilV") is not None:
                v = _num(s["untilV"], f"step {i} untilV", lo, hi)
                out.append(f"{verb} at {c:g}C until {v:g} V")
                simulated += 3600.0 / c
            else:
                d = _num(s.get("durationS"), f"step {i} durationS", 1, MAX_SIMULATED_S)
                out.append(f"{verb} at {c:g}C for {d:g} seconds")
                simulated += d
        elif kind == "hold":
            v = _num(s.get("voltageV"), f"step {i} voltageV", lo, hi)
            c = _num(s.get("untilCRate"), f"step {i} untilCRate", 0.005, 1.0)
            out.append(f"Hold at {v:g} V until C/{1 / c:g}")
            simulated += 3 * 3600.0
        elif kind == "rest":
            d = _num(s.get("durationS"), f"step {i} durationS", 1, MAX_SIMULATED_S)
            out.append(f"Rest for {d:g} seconds")
            simulated += d
        else:
            raise ServiceError(400, f"step {i}: kind must be discharge, charge, hold or rest.")
    if simulated > MAX_SIMULATED_S:
        raise ServiceError(400, f"The protocol can simulate more than {MAX_SIMULATED_S} s.")
    return model, pset, soc, out


def _downsample(n):
    if n <= MAX_POINTS:
        return list(range(n))
    step = (n - 1) / (MAX_POINTS - 1)
    return sorted({round(k * step) for k in range(MAX_POINTS)})


def run(req, clock=time.perf_counter):
    """Runs one reference-cell experiment; returns a result dict with its reproducibility record."""
    model_id, pset, soc, steps = validate(req)
    run_id = "pb-" + hashlib.sha256(json.dumps(req, sort_keys=True).encode()).hexdigest()[:16]
    spec = MODELS[model_id]
    t0 = clock()
    try:
        model = spec["factory"]()
        pv = pybamm.ParameterValues(pset)
        if model_id == "ecm":
            pv.update({"Initial SoC": soc})
        solver = pybamm.IDAKLUSolver(rtol=RTOL, atol=ATOL)
        sim = pybamm.Simulation(model, parameter_values=pv, experiment=pybamm.Experiment(steps, period="10 seconds"), solver=solver)
        sol = sim.solve() if model_id == "ecm" else sim.solve(initial_soc=soc)
    except ServiceError:
        raise
    except Exception as error:  # the solver's own failure, reported as such
        raise ServiceError(500, f"PyBaMM could not solve this experiment: {type(error).__name__}: {str(error)[:300]}") from error
    runtime = clock() - t0
    if sol is None:
        raise ServiceError(500, "PyBaMM returned no solution.")
    t = sol["Time [s]"].entries
    idx = _downsample(len(t))

    def pick(name):
        return [float(sol[name].entries[i]) for i in idx]

    variables, missing = {}, []
    for name in spec["variables"]:
        try:
            unit = name[name.rfind("[") + 1:-1]
            variables[name] = {"unit": unit, "values": pick(name)}
        except KeyError:
            missing.append(name)
    terminations = [str(s.termination) for s in sol.sub_solutions] if getattr(sol, "sub_solutions", None) else [str(sol.termination)]
    info = _set_info(pset)
    record = {
        "schema": "cubetwin.battery-research-run/1", "runId": run_id, "provenance": "SIMULATED", "class": "pybamm-reference-cell",
        "model": {"id": f"pybamm.{model_id}", "name": model.name, "options": {k: str(v) for k, v in getattr(model, "options", {}).items() if str(v) not in ("false", "none", "None")}},
        "parameterSet": info, "relationToHardware": RELATION,
        "solver": {"id": "IDAKLUSolver", "rtol": RTOL, "atol": ATOL, "outputPeriodS": 10},
        "experiment": steps, "initialConditions": {"soc": soc},
        "boundaryConditions": {"thermal": "isothermal at the parameter set's reference temperature", "ambientTemperatureK": _float(pv, "Ambient temperature [K]")},
        "status": "completed", "termination": terminations[-1] if terminations else "", "stepTerminations": terminations,
        "runtimeS": round(runtime, 4), "points": {"solver": len(t), "returned": len(idx)}, "versions": versions(), "service": {"name": SERVICE, "version": VERSION},
        "unavailableVariables": missing,
        "limitations": ["A published reference cell, not the CT-REF-3U cell.", "Isothermal; no thermal model.", "Numerical result only; not experimental evidence."],
    }
    return {"record": record, "series": {"time_s": [float(t[i]) for i in idx], "voltage_V": pick("Voltage [V]"), "current_A": pick("Current [A]")}, "variables": variables}


def _float(pv, key):
    try:
        v = pv[key]
        return float(v) if isinstance(v, (int, float)) else None
    except KeyError:
        return None


if __name__ == "__main__":
    json.dump(capabilities(), sys.stdout, indent=1)
