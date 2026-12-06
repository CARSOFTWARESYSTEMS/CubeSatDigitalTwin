"""Buck MPPT converter (spec/models/buck-mppt.md): ngspice references, analytic ripple, energy closure, P&O."""
import pytest

from conftest import close, fixture
from cubesat_twin.eps import (REFERENCE_BUCK, analytic_ripple, averaged_at_input_voltage, averaged_steady_state, battery_load,
                              buck_period, buck_steady_state_period, conduction_only, perturb_and_observe, pv_string, reference_cell,
                              resistor_load, string_current, string_maxima, total_loss)

NG = fixture("ngspice-eps")
CELL = reference_cell()
G = 1367.0
UNIFORM = pv_string(CELL, [{"gWm2": G, "tC": 28.0}] * 6)


def ideal(v):
    return {"kind": "voltage", "vV": v, "rOhm": 0.0}


@pytest.mark.parametrize("case", NG["cases"], ids=lambda c: c["name"])
def test_ngspice(case):
    assert NG["independent"] is True
    if case["kind"] == "pv-sweep":
        s = pv_string(CELL, case["inputs"]["cells"])
        for pt in case["expected"]["points"]:
            close(string_current(s, pt["vV"]), pt["iA"], case["tolerance"])
        return
    inp, e, tol = case["inputs"], case["expected"], case["tolerance"]
    p = conduction_only(REFERENCE_BUCK)
    sw = buck_steady_state_period(p, ideal(inp["vInV"]), battery_load(inp["vBatV"]), inp["duty"])
    av = averaged_steady_state(p, ideal(inp["vInV"]), battery_load(inp["vBatV"]), inp["duty"])
    for i_l, vo, eff in ((sw["meanILA"], sw["meanVOutV"], sw["loadJ"] / sw["sourceJ"]), (av["state"]["iLA"], av["vOutV"], av["efficiency"])):
        close(i_l, e["meanILA"], {"rel": tol["relMean"]})
        close(vo, e["meanVOutV"], {"rel": tol["relMean"]})
        close(eff, e["efficiency"], {"abs": tol["absEfficiency"]})
    close(sw["iLMaxA"] - sw["iLMinA"], e["rippleA"], {"rel": tol["relRipple"]})
    close(sw["vOutMaxV"] - sw["vOutMinV"], e["rippleV"], {"rel": tol["relRipple"]})


def test_analytic_ripple():
    p = {**conduction_only(REFERENCE_BUCK), "esrOhm": 0.0}
    sw = buck_steady_state_period(p, ideal(14.5), resistor_load(6.0), 0.5)
    a = analytic_ripple(p, 14.5, 0.5)
    close(sw["iLMaxA"] - sw["iLMinA"], a["rippleA"], {"rel": 0.02})
    close(sw["vOutMaxV"] - sw["vOutMinV"], a["rippleV"], {"rel": 0.02})


@pytest.mark.parametrize("src", [ideal(14.5), {"kind": "voltage", "vV": 15.0, "rOhm": 0.5}, {"kind": "pv", "string": UNIFORM}], ids=["ideal", "thevenin", "pv"])
def test_energy_closure_and_averaged_agreement(src):
    d = 0.52 if src["kind"] == "voltage" else 0.5
    av = averaged_steady_state(REFERENCE_BUCK, src, battery_load(7.4), d)
    r = buck_period(REFERENCE_BUCK, src, battery_load(7.4), d, av["state"])
    assert abs(r["residualJ"]) / r["sourceJ"] < 1e-6
    sw = buck_steady_state_period(REFERENCE_BUCK, src, battery_load(7.4), d, av["state"])
    close(sw["meanILA"], av["state"]["iLA"], {"rel": 0.005})
    close(sw["meanVInV"], av["state"]["vInV"], {"rel": 0.005})


def test_mppt_operating_point_and_pando():
    m = string_maxima(UNIFORM)[0]
    op = averaged_at_input_voltage(REFERENCE_BUCK, string_current(UNIFORM, m["vV"]), m["vV"], battery_load(7.4))
    close(op["iInA"], m["iA"], {"rel": 1e-9})
    close(op["pInW"], op["pOutW"] + total_loss(op["losses"]) - op["losses"]["gateDriveJ"], {"rel": 1e-9})
    tr = perturb_and_observe(lambda t: UNIFORM, lambda t: m["pW"], 3.0, 15.8)
    assert len({f"{v:.6f}" for v in tr["vRefV"][-30:]}) <= 3
    assert tr["trackingEfficiency"] > 0.99
