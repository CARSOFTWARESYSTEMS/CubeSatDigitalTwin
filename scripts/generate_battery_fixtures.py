"""Battery data and independent fixtures for the L2 cell model (decision HD11), using PyBaMM locally.

1. spec/parameters/ocv-lgm50-chen2020.json: the full-cell open-circuit voltage against state of
   charge, from PyBaMM's `Chen2020` parameter set (LG M50, NMC811 / graphite-SiOx): the electrode
   open-circuit potentials combined over the stoichiometry window that PyBaMM's electrode-SOH
   solver finds for the 2.5–4.2 V limits. Labelled as a representative Li-ion shape for the generic
   18650 cell of the reference design (HD3), not as data of that cell.
2. spec/fixtures/battery-ecm.json: PyBaMM's own Thevenin equivalent-circuit model
   (`pybamm.equivalent_circuit.Thevenin`, one RC element), run with that OCV table and the
   parameters in spec/parameters/eps-l2.json (isothermal, no entropic term). PyBaMM's solver is
   independent of the engines' exact step integration.

Imports neither implementation. Needs the local solver environment:
    python/.venv-solvers/bin/python -I scripts/generate_battery_fixtures.py
"""
from __future__ import annotations

import json
import os
import platform

import numpy as np
import pybamm

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OCV_FILE = os.path.join(ROOT, "spec", "parameters", "ocv-lgm50-chen2020.json")
OUT = os.path.join(ROOT, "spec", "fixtures", "battery-ecm.json")
GENERATOR = "scripts/generate_battery_fixtures.py"
POINTS = 201


def values():
    with open(os.path.join(ROOT, "spec", "parameters", "eps-l2.json"), encoding="utf-8") as f:
        raw = json.load(f)
    return {g: {k: v["value"] for k, v in raw[g].items()} for g in raw if isinstance(raw[g], dict)}


def ocv_table():
    p = pybamm.ParameterValues("Chen2020")
    x0, x100, y100, y0 = (float(v) for v in pybamm.lithium_ion.get_min_max_stoichiometries(p))
    soc = np.linspace(0.0, 1.0, POINTS)
    x = x0 + soc * (x100 - x0)
    y = y0 - soc * (y0 - y100)
    un = p["Negative electrode OCP [V]"]
    up = p["Positive electrode OCP [V]"]
    ocv = [float(pybamm.Scalar(0).evaluate() + up(pybamm.Scalar(yy)).evaluate() - un(pybamm.Scalar(xx)).evaluate()) for xx, yy in zip(x, y)]
    doc = {
        "id": "ocv-lgm50-chen2020",
        "name": "Representative Li-ion open-circuit voltage against state of charge (LG M50 electrode potentials, Chen 2020)",
        "version": "1.0.0",
        "label": "Representative Li-ion OCV shape (NMC811 / graphite-SiOx, LG M50 21700), used for the generic 18650 cell of the reference design. Not data of that cell.",
        "provenance": {
            "generator": GENERATOR,
            "pybamm": pybamm.__version__,
            "parameterSet": "Chen2020",
            "functions": ["Positive electrode OCP [V]: nmc_LGM50_ocp_Chen2020", "Negative electrode OCP [V]: graphite_LGM50_ocp_Chen2020"],
            "stoichiometryWindow": {"x0": x0, "x100": x100, "y100": y100, "y0": y0,
                                    "method": "pybamm.lithium_ion.get_min_max_stoichiometries with the set's 2.5 V and 4.2 V limits"},
            "combination": "OCV(SOC) = U_p(y0 − SOC (y0 − y100)) − U_n(x0 + SOC (x100 − x0))",
            "licence": "PyBaMM is BSD-3-Clause; the electrode potential fits are from the cited paper.",
            "citation": "C.-H. Chen, F. Brosa Planella, K. O'Regan, D. Gastol, W. D. Widanage, E. Kendrick, 'Development of Experimental Techniques for Parameterization of Multi-scale Lithium-ion Battery Models', J. Electrochem. Soc. 167 (2020) 080534.",
            "refs": ["PYBAMM", "CHEN2020"],
        },
        "interpolation": "piecewise linear in SOC",
        "soc": [round(float(s), 12) for s in soc],
        "ocvV": ocv,
    }
    with open(OCV_FILE, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=1)
        f.write("\n")
    return doc


def thevenin_fixture(table):
    P = values()
    cell = P["batteryCell"]
    Q, R0, R1, C1 = cell["capacity"], cell["seriesResistance"], cell["rcResistance"], cell["rcCapacitance"]
    model = pybamm.equivalent_circuit.Thevenin()
    pv = model.default_parameter_values
    soc_tab = np.array(table["soc"])
    ocv_tab = np.array(table["ocvV"])
    pv.update({
        "Cell capacity [A.h]": Q, "Nominal cell capacity [A.h]": Q,
        "Open-circuit voltage [V]": lambda soc: pybamm.Interpolant(soc_tab, ocv_tab, soc, interpolator="linear", extrapolate=False),
        "R0 [Ohm]": R0, "R1 [Ohm]": R1, "C1 [F]": C1,
        "Entropic change [V/K]": 0.0,
        "Element-1 initial overpotential [V]": 0.0,
        "Initial SoC": 0.9,
        "Lower voltage cut-off [V]": 2.5, "Upper voltage cut-off [V]": 4.2,
        "Ambient temperature [K]": 298.15, "Initial temperature [K]": 298.15,
        # Very large thermal mass keeps the run isothermal (the engine has no thermal coupling here).
        "Cell thermal mass [J/K]": 1e12, "Jig thermal mass [J/K]": 1e12,
    }, check_already_exists=False)
    # Discharge 1C for 30 min, rest 10 min, charge C/2 for 20 min, rest 5 min.
    steps = [(Q, 1800.0), (0.0, 600.0), (-0.5 * Q, 1200.0), (0.0, 300.0)]
    t_edges = np.cumsum([0.0] + [d for _, d in steps])
    def i_of_t(t):
        expr = pybamm.Scalar(0)
        for (i, _), a, b in zip(steps, t_edges[:-1], t_edges[1:]):
            expr = expr + i * (t >= a) * (t < b)
        return expr

    pv["Current function [A]"] = i_of_t
    t_eval = np.unique(np.concatenate([np.linspace(a, b, 31) for a, b in zip(t_edges[:-1], t_edges[1:])]))
    sim = pybamm.Simulation(model, parameter_values=pv, solver=pybamm.CasadiSolver(mode="safe", rtol=1e-10, atol=1e-12, dt_max=10.0))
    sol = sim.solve(t_eval=t_eval, t_interp=t_eval)
    out = {k: sol[k].entries.tolist() for k in ("Time [s]", "Voltage [V]", "SoC", "Element-1 overpotential [V]", "Current [A]")}
    keep = [k for k, t in enumerate(out["Time [s]"]) if not any(abs(t - e) < 1e-9 for e in t_edges[1:-1])]
    samples = [{"tS": out["Time [s]"][k], "vV": out["Voltage [V]"][k], "soc": out["SoC"][k], "v1V": out["Element-1 overpotential [V]"][k]} for k in keep]
    doc = {
        "id": "battery-ecm", "model": "battery.thevenin.l2", "generator": GENERATOR, "independent": True,
        "derivation": "PyBaMM Thevenin equivalent-circuit model (one RC) with the stored OCV table, constant R0, R1, C1, isothermal",
        "solver": {"python": platform.python_version(), "pybamm": pybamm.__version__, "numpy": np.__version__, "solver": "CasadiSolver safe, rtol 1e-10, atol 1e-12"},
        "cases": [{
            "name": "1C discharge, rest, C/2 charge, rest from SOC 0.9",
            "inputs": {"soc0": 0.9, "v10": 0.0, "steps": [{"currentA": i, "durationS": d} for i, d in steps],
                       "capacityAh": Q, "r0Ohm": R0, "r1Ohm": R1, "c1F": C1},
            "expected": {"samples": samples},
            "tolerance": {"absV": 1e-8, "absSoc": 1e-10},
            "justification": "PyBaMM integrates the same equations with an adaptive implicit solver (rtol 1e-10, atol 1e-12) and "
                             "evaluates the OCV through its own linear interpolant of the same table; samples at step edges are "
                             "excluded because the current is discontinuous there. 10 nV and 1e-10 in SOC bound the solver's "
                             "local error over the 65-minute profile with margin.",
        }],
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, indent=1)
        f.write("\n")


if __name__ == "__main__":
    t = ocv_table()
    print(f"OCV {t['ocvV'][0]:.4f} V at SOC 0, {t['ocvV'][-1]:.4f} V at SOC 1")
    thevenin_fixture(t)
    print("wrote spec/parameters/ocv-lgm50-chen2020.json and spec/fixtures/battery-ecm.json")
