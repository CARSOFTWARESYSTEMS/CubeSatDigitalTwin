"""PV cell and string (spec/models/pv.md): independent fixtures, data sheet points, string identities."""
import math

import pytest

from conftest import close, fixture
from cubesat_twin.eps import (AZUR_3G30_BOL, DEFAULT_BYPASS, cell_at, cell_current, cell_mpp, cell_voltage, cell_with_bypass,
                              eps_values, fit_single_diode, pv_string, reference_cell, string_at_current, string_current,
                              string_curve, string_maxima, string_voc, string_voltage, wright_omega)

CELL = reference_cell()
G = AZUR_3G30_BOL["gRefWm2"]
T = AZUR_3G30_BOL["tRefC"]
PV = fixture("pv")


def state_of(s):
    return {"iphA": s["iph"], "i0A": s["i0"], "aV": s["a"], "rsOhm": s["rs"], "rshOhm": s["rsh"]}


@pytest.mark.parametrize("case", PV["cases"], ids=lambda c: c["name"])
def test_fixture(case):
    assert PV["independent"] is True
    tol, e, inp = case["tolerance"], case["expected"], case["inputs"]
    power = {"rel": tol.get("relPower", 0.0)}
    if case["kind"] == "fit":
        p = fit_single_diode(AZUR_3G30_BOL, inp["n"])
        for k in ("rsOhm", "rshOhm", "iphRefA", "i0RefA"):
            close(p[k], e[k], tol)
    elif case["kind"] == "current":
        close(cell_current(state_of(inp["state"]), inp["vV"]), e["iA"], tol)
    elif case["kind"] == "bypass":
        close(cell_with_bypass(state_of(inp["state"]), DEFAULT_BYPASS, inp["iA"])["vV"], e["vV"], tol)
    elif case["kind"] == "cell-mpp":
        st = cell_at(CELL, inp["gWm2"], inp["tC"])
        m = cell_mpp(st)
        close(m["vV"], e["vmpV"], tol)
        close(m["iA"], e["impA"], tol)
        close(m["pW"], e["pmpW"], power)
        close(cell_voltage(st, 0.0), e["vocV"], tol)
        close(cell_current(st, 0.0), e["iscA"], tol)
    elif case["kind"] == "string":
        s = pv_string(CELL, inp["cells"])
        close(string_voc(s), e["vocV"], tol)
        close(string_current(s, 0.0), e["iscA"], tol)
        m = string_maxima(s)
        assert len(m) == len(e["maxima"])
        for got, want in zip(m, e["maxima"]):
            close(got["vV"], want["vV"], tol)
            close(got["iA"], want["iA"], tol)
            close(got["pW"], want["pW"], power)
    else:
        raise AssertionError(case["kind"])


def test_datasheet_points_and_slopes():
    st = cell_at(CELL, G, T)
    close(cell_voltage(st, 0.0), AZUR_3G30_BOL["vocV"], {"rel": 1e-12})
    close(cell_current(st, 0.0), AZUR_3G30_BOL["iscA"], {"rel": 1e-12})
    m = cell_mpp(st)
    close(m["vV"], AZUR_3G30_BOL["vmpV"], {"rel": 0.005})
    close(m["iA"], AZUR_3G30_BOL["impA"], {"rel": 0.005})

    def slope(f):
        return (f(cell_at(CELL, G, T + 10)) - f(cell_at(CELL, G, T - 10))) / 20

    close(slope(lambda s: cell_voltage(s, 0.0)), AZUR_3G30_BOL["kVVperK"], {"rel": 0.05})
    close(slope(lambda s: cell_current(s, 0.0)), AZUR_3G30_BOL["kIAperK"], {"rel": 0.05})
    c = eps_values()["pvCell"]
    close(slope(lambda s: cell_mpp(s)["vV"]), c["vmpTemperatureCoefficient"], {"rel": 0.02})
    close(slope(lambda s: cell_mpp(s)["iA"]), c["impTemperatureCoefficient"], {"rel": 0.1})


def test_fit_range():
    for n in (1.2, 2.0, 2.9):
        p = fit_single_diode(AZUR_3G30_BOL, n)
        close(cell_mpp(cell_at(p, G, T))["pW"], 2.411 * 0.504, {"rel": 1e-10})
    with pytest.raises(ValueError, match="No single-diode fit"):
        fit_single_diode(AZUR_3G30_BOL, 3.2)


def test_wright_omega():
    for x in (-100, -20, -2, -1, 0, 0.5, 1, 2, 10, 37, 100, 1e4, 1e8):
        w = wright_omega(x)
        close(w + math.log(w), x, {"abs": 4e-16 * max(1, abs(x))})
    close(wright_omega(0), 0.5671432904097838, {"rel": 1e-15})


def test_uniform_string_is_six_cells():
    one = cell_mpp(cell_at(CELL, G, T))["pW"]
    uniform = [{"gWm2": G, "tC": T}] * 6
    close(string_maxima(pv_string(CELL, uniform, None))[0]["pW"], 6 * one, {"rel": 1e-10})
    close(string_maxima(pv_string(CELL, uniform))[0]["pW"], 6 * one, {"rel": 1e-8})


def test_partial_shading_engages_bypass():
    s = pv_string(CELL, [{"gWm2": G * m, "tC": T} for m in (1, 1, 1, 1, 0.5, 0.5)])
    m = string_maxima(s)
    assert len(m) == 2
    at = string_at_current(s, m[0]["iA"])
    for k in (4, 5):
        assert at["cells"][k]["vV"] < -0.5 and at["cells"][k]["bypassA"] > 0.2
    close(sum(c["pW"] for c in at["cells"]), at["pW"], {"rel": 1e-12})
    curve = string_curve(s)
    assert all(b > a for a, b in zip(curve["vV"], curve["vV"][1:]))
    for v in (0.5, 7.5, 13.0):
        close(string_voltage(s, string_current(s, v))[0], v, {"abs": 1e-9})
