"""B0 PyBaMM capability probe (Battery Digital Twin, phase B0).

Answers, on this machine and with the installed versions: which PyBaMM battery models solve with which
bundled parameter sets, how long they take, and what they return, for the model-fidelity plan in
documentation/B0-BATTERY-DIGITAL-TWIN-IMPLEMENTATION-PLAN.md. It verifies capability only. No result
here describes the CT-REF-3U cells: the parameter sets belong to the published cells they were measured on.

Run (solver venv, documentation/H-TOOL-INSTALLS.md):
    PYBAMM_DISABLE_TELEMETRY=true python/.venv-solvers/bin/python -I documentation/b0/pybamm_capability_probe.py \
        > documentation/evidence/b0/pybamm-capability.json
"""

import importlib.metadata as md
import json
import os
import platform
import sys
import time

os.environ.setdefault("PYBAMM_DISABLE_TELEMETRY", "true")
import pybamm  # noqa: E402


def version(name):
    try:
        return md.version(name)
    except md.PackageNotFoundError:
        return None


def parameter_summary(name):
    pv = pybamm.ParameterValues(name)
    out = {"name": name}
    for key, label in [
        ("Nominal cell capacity [A.h]", "nominalCapacityAh"),
        ("Lower voltage cut-off [V]", "lowerCutoffV"),
        ("Upper voltage cut-off [V]", "upperCutoffV"),
        ("Cell capacity [A.h]", "cellCapacityAh"),
    ]:
        try:
            value = pv[key]
            out[label] = float(value) if isinstance(value, (int, float)) else str(value)
        except KeyError:
            pass
    return out


def run_case(label, make_model, parameter_set, steps, solver="IDAKLUSolver"):
    record = {"case": label, "parameterSet": parameter_set, "experiment": steps, "solver": solver}
    try:
        model = make_model()
        record["model"] = model.name
        record["options"] = {k: str(v) for k, v in model.options.items() if str(v) not in ("false", "none", "None")} if hasattr(model, "options") else {}
        pv = pybamm.ParameterValues(parameter_set)
        sim = pybamm.Simulation(model, parameter_values=pv, experiment=pybamm.Experiment(steps), solver=getattr(pybamm, solver)())
        t0 = time.perf_counter()
        sol = sim.solve()
        record["wallSeconds"] = round(time.perf_counter() - t0, 3)
        voltage = sol["Voltage [V]"].entries
        current = sol["Current [A]"].entries
        t = sol["Time [s]"].entries
        record.update(
            status="solved",
            points=int(len(t)),
            simulatedSeconds=round(float(t[-1] - t[0]), 1),
            voltageStartV=round(float(voltage[0]), 4),
            voltageEndV=round(float(voltage[-1]), 4),
            currentRangeA=[round(float(current.min()), 4), round(float(current.max()), 4)],
            terminationReasons=[str(s.termination) for s in sol.sub_solutions][-3:],
        )
        for name, key in [("Discharge capacity [A.h]", "dischargeCapacityAh"), ("X-averaged cell temperature [K]", "endCellTemperatureK"),
                          ("Loss of lithium inventory [%]", "lossOfLithiumInventoryPct"), ("Total lithium lost [mol]", "totalLithiumLostMol")]:
            try:
                record[key] = round(float(sol[name].entries[-1]), 6)
            except (KeyError, IndexError, TypeError, ValueError):
                pass
    except Exception as error:  # a capability probe records failures instead of stopping
        record.update(status="failed", error=f"{type(error).__name__}: {str(error)[:300]}")
    return record


lithium = pybamm.lithium_ion
CASES = [
    ("L1 equivalent circuit (Thevenin, one RC)", lambda: pybamm.equivalent_circuit.Thevenin(), "ECM_Example", ["Discharge at 1C until 3.2 V"]),
    ("L2 single particle model", lambda: lithium.SPM(), "Chen2020", ["Discharge at 1C until 2.5 V"]),
    ("L3 single particle model with electrolyte", lambda: lithium.SPMe(), "Chen2020", ["Discharge at 1C until 2.5 V"]),
    ("L4 Doyle-Fuller-Newman", lambda: lithium.DFN(), "Chen2020", ["Discharge at 1C until 2.5 V"]),
    ("L3 SPMe, lumped thermal", lambda: lithium.SPMe({"thermal": "lumped"}), "Chen2020", ["Discharge at 1C until 2.5 V"]),
    ("L4 DFN, lumped thermal", lambda: lithium.DFN({"thermal": "lumped"}), "Chen2020", ["Discharge at 1C until 2.5 V"]),
    ("L3 SPMe, CC-CV charge", lambda: lithium.SPMe(), "Chen2020",
     ["Discharge at 1C until 2.5 V", "Rest for 30 minutes", "Charge at 0.5C until 4.2 V", "Hold at 4.2 V until C/20"]),
    ("L2 SPM, SEI growth, 3 cycles", lambda: lithium.SPM({"SEI": "solvent-diffusion limited"}), "OKane2022",
     ["Discharge at 1C until 2.5 V", "Charge at 0.3C until 4.2 V", "Hold at 4.2 V until C/20"] * 3),
    ("L2 SPM, SEI + lithium plating, 3 cycles", lambda: lithium.SPM({"SEI": "solvent-diffusion limited", "lithium plating": "partially reversible"}), "OKane2022",
     ["Discharge at 1C until 2.5 V", "Charge at 0.3C until 4.2 V", "Hold at 4.2 V until C/20"] * 3),
]

report = {
    "probe": "documentation/b0/pybamm_capability_probe.py",
    "python": sys.version.split()[0],
    "platform": f"{platform.system()} {platform.release()} {platform.machine()}",
    "versions": {name: version(name) for name in ["pybamm", "pybammsolvers", "casadi", "numpy", "scipy", "liionpack", "bpx", "jax"]},
    "solvers": [s for s in ["IDAKLUSolver", "CasadiSolver", "ScipySolver", "JaxSolver"] if hasattr(pybamm, s)],
    "lithiumIonModels": sorted(n for n in dir(lithium) if n[:1].isupper() and isinstance(getattr(lithium, n), type)),
    "parameterSets": [parameter_summary(n) for n in sorted(pybamm.parameter_sets)],
    "cases": [run_case(*case) for case in CASES],
    "note": "Capability only: published parameter sets of other cells, not the CT-REF-3U cells. No validation against measurements.",
}
json.dump(report, sys.stdout, indent=1)
sys.stdout.write("\n")
