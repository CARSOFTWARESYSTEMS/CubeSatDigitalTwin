"""Agreement with the TypeScript implementation (spec/fixtures/crossruntime-reference.json).

This is an AGREEMENT test between two implementations of the same specification,
not independent verification (documentation/13-SCIENTIFIC-CORRECTIONS.md §13.7).
"""
import pytest

from conftest import fixture
from cubesat_twin import scenario_parameters, simulate

REF = fixture("crossruntime-reference")
REL = 1e-9


def _agree(a, b, rel=REL, abs_tol=1e-9):
    return abs(a - b) <= max(abs_tol, rel * max(abs(a), abs(b)))


@pytest.mark.parametrize("case", REF["cases"], ids=lambda c: c["id"])
def test_agreement(case):
    r = simulate(scenario_parameters(case["scenario"], case["extra"]))
    assert len(r["samples"]) == case["sampleCount"]
    assert [(e["kind"], e["timing"]) for e in r["events"]] == [(e["kind"], e["timing"]) for e in case["events"]]
    for py, ts in zip(r["events"], case["events"]):
        assert abs(py["t"] - ts["t"]) <= 1e-6, (py, ts)
    for key in ("minSoc", "maxSoc", "finalSoc", "meanBusW", "meanServedW", "unmetWh", "curtailedWh", "minTemperatureC", "maxTemperatureC", "eclipseFraction"):
        assert _agree(r["metrics"][key], case["metrics"][key]), (key, r["metrics"][key], case["metrics"][key])
    for key in ("busJ", "servedJ", "curtailedJ", "batteryHeatJ", "absorbedJ", "radiatedJ", "storedEndJ"):
        assert _agree(r["ledger"][key], case["ledger"][key]), (key, r["ledger"][key], case["ledger"][key])
    py_samples = [s for i, s in enumerate(r["samples"]) if i % 40 == 0 or i == len(r["samples"]) - 1]
    assert len(py_samples) == len(case["samples"])
    for ps, ts in zip(py_samples, case["samples"]):
        assert ps["shadow"] == ts["shadow"] and ps["mode"] == ts["mode"]
        for key in ("t", "soc", "energyJ", "temperatureK", "busW", "pvW", "servedW", "loadW", "curtailedW", "unmetW", "storedW",
                    "absorbedW", "albedoW", "infraredW", "heatGeneratedW", "radiatedW"):
            assert _agree(ps[key], ts[key], abs_tol=1e-9), (key, ps["t"], ps[key], ts[key])


def test_prng_stream_is_bit_identical_to_typescript():
    from cubesat_twin import xoshiro128ss

    rnd = xoshiro128ss(REF["prng"]["seed"])
    assert [rnd() for _ in REF["prng"]["first"]] == REF["prng"]["first"]


# --- L2 EPS (H2) ---------------------------------------------------------------------------------------------
EPS = fixture("crossruntime-eps")


def test_eps_fit_agreement():
    from cubesat_twin.eps import reference_cell
    p = reference_cell()
    for k in ("rsOhm", "rshOhm", "iphRefA", "i0RefA"):
        assert _agree(p[k], EPS["fit"][k], abs_tol=0), (k, p[k], EPS["fit"][k])


@pytest.mark.parametrize("case", EPS["strings"], ids=lambda c: c["id"])
def test_eps_string_agreement(case):
    from cubesat_twin.eps import DEFAULT_BYPASS, pv_string, reference_cell, string_at_current, string_current, string_maxima, string_voc, string_voltage
    s = pv_string(reference_cell(), case["cells"], DEFAULT_BYPASS if case["bypass"] else None)
    assert _agree(string_voc(s), case["vocV"], abs_tol=1e-12)
    assert _agree(string_current(s, 0.0), case["iscA"], abs_tol=1e-12)
    m = string_maxima(s)
    assert len(m) == len(case["maxima"])
    for got, want in zip(m, case["maxima"]):
        # Flat maxima: the power agrees to 1e-12; the location only to ~sqrt(eps), as in the independent fixture.
        assert _agree(got["pW"], want["pW"], rel=1e-12), (got, want)
        assert _agree(got["vV"], want["vV"], rel=1e-6), (got, want)
    # Interior samples (the end points are V = Voc and V = 0 by definition, not evaluations).
    for pt in case["curve"][1:-1]:
        assert _agree(string_voltage(s, pt["iA"])[0], pt["vV"], abs_tol=1e-11), pt
    for got, want in zip(string_at_current(s, 0.5 * case["iscA"])["cells"], case["cellsAtHalfIsc"]):
        for k in ("vV", "cellA", "bypassA"):
            assert _agree(got[k], want[k], abs_tol=1e-12), (k, got[k], want[k])


def test_eps_buck_agreement():
    from cubesat_twin.eps import (REFERENCE_BUCK, averaged_at_input_voltage, averaged_steady_state, battery_load, buck_steady_state_period,
                                  perturb_and_observe, pv_string, reference_cell, string_maxima)
    b = EPS["buck"]
    uniform = pv_string(reference_cell(), EPS["strings"][0]["cells"])
    mpp = string_maxima(uniform)[0]
    ideal = {"kind": "voltage", "vV": 14.5, "rOhm": 0.0}
    sw = buck_steady_state_period(REFERENCE_BUCK, ideal, battery_load(7.4), 0.52)
    for k in ("meanILA", "meanVOutV", "iLMinA", "iLMaxA", "vOutMinV", "vOutMaxV", "sourceJ", "loadJ"):
        assert _agree(sw[k], b["switchingIdeal"][k], abs_tol=1e-12), (k, sw[k], b["switchingIdeal"][k])
    for k, v in b["switchingIdeal"]["losses"].items():
        assert _agree(sw["losses"][k], v, abs_tol=1e-15), k
    pairs = ((averaged_steady_state(REFERENCE_BUCK, ideal, battery_load(7.4), 0.52), b["averagedIdeal"]),
             (averaged_steady_state(REFERENCE_BUCK, {"kind": "pv", "string": uniform}, battery_load(7.4), 0.5), b["averagedPv"]),
             (averaged_at_input_voltage(REFERENCE_BUCK, b["atMppInputs"]["iSourceA"], b["atMppInputs"]["vInV"], battery_load(7.4)), b["atMpp"]))
    for py, ts in pairs:
        for k in ("duty", "vOutV", "iInA", "iOutA", "pInW", "pOutW", "rippleA", "efficiency"):
            assert _agree(py[k], ts[k], abs_tol=1e-12), (k, py[k], ts[k])
        for k in ("vInV", "iLA", "vCV"):
            assert _agree(py["state"][k], ts["state"][k], abs_tol=1e-12), (k, py["state"][k], ts["state"][k])
    tr = perturb_and_observe(lambda t: uniform, lambda t: mpp["pW"], 0.5, 15.8)
    assert len(tr["vRefV"]) == len(b["pando"])
    for py, ts in zip(tr["vRefV"], b["pando"]):
        assert abs(py - ts) < 1e-9


def test_eps_battery_agreement():
    from cubesat_twin.eps import reference_pack, run_pack
    b = EPS["battery"]
    rp = reference_pack()
    for py, ts in zip(rp["params"]["cells"], b["pack"]["cells"]):
        assert py["capacityAh"] == ts["capacityAh"] and py["r0Ohm"] == ts["r0Ohm"]
    assert rp["socOffsets"] == b["pack"]["socOffsets"]

    def request(t):
        if t < 1800:
            return {"kind": "current", "iA": 2.0}
        return {"kind": "rest"} if t < 2400 else {"kind": "cccv"}

    run = run_pack(rp["params"], [{"soc": 0.5 + o, "v1V": 0.0} for o in rp["socOffsets"]], 4 * 3600, request)
    ref = b["run"]
    assert len(run["samples"]) == ref["sampleCount"]
    assert [e["kind"] for e in run["events"]] == [e["kind"] for e in ref["events"]]
    for py, ts in zip(run["events"], ref["events"]):
        assert abs(py["tS"] - ts["tS"]) < 1e-8, (py, ts)
    for k in ("chemicalJ", "terminalJ", "heatR0J", "heatR1J", "rcStoredJ", "balanceJ"):
        assert _agree(run["ledger"][k], ref["ledger"][k], abs_tol=1e-9), (k, run["ledger"][k], ref["ledger"][k])
    for py, ts in zip(run["state"], ref["state"]):
        assert _agree(py["soc"], ts["soc"], abs_tol=1e-12) and _agree(py["v1V"], ts["v1V"], abs_tol=1e-12)
    for py, ts in zip(run["samples"][::25], ref["samples"]):
        assert abs(py["tS"] - ts["tS"]) < 1e-8 and py["mode"] == ts["mode"]
        assert _agree(py["packV"], ts["packV"], abs_tol=1e-12) and _agree(py["iA"], ts["iA"], abs_tol=1e-12)


def test_eps_distribution_agreement():
    from cubesat_twin.eps import (HAZARDS, HW_A_INHIBITS, LAUNCH_CONFIGURATION, LOAD_SWITCHES, MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS,
                                  REFERENCE_REGULATORS, launch_safety_step, open_inhibits, pre_launch_state, regulator_map, run_load_switch)
    d = EPS["distribution"]
    for r, ref in zip(REFERENCE_REGULATORS.values(), d["regulators"]):
        m = regulator_map(r, MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS)
        for row, ref_row in zip(m["efficiency"] + m["pInW"], ref["efficiency"] + ref["pInW"]):
            for a, b in zip(row, ref_row):
                assert _agree(a, b, abs_tol=1e-13), (r["id"], a, b)
    runs = [run_load_switch(LOAD_SWITCHES["LSW3"], 1.0, 1e-3, lambda t: not (0.5 <= t < 0.6), lambda t: 2.0 if 0.1 <= t < 0.3 else 5 / 0.3, lambda t: 5.0),
            run_load_switch(LOAD_SWITCHES["LSW1"], 1.2, 1e-3, lambda t: True, lambda t: 0.0 if t < 0.6 else 3.3 / 0.12, lambda t: 3.3)]
    for run, ref in zip(runs, d["loadSwitches"]):
        assert [e["kind"] for e in run["events"]] == [e["kind"] for e in ref["events"]]
        for a, b in zip(run["events"], ref["events"]):
            assert abs(a["tS"] - b["tS"]) < 1e-12
        for k, v in ref["ledger"].items():
            assert _agree(run["ledger"][k], v, abs_tol=1e-15), k
        assert run["state"]["mode"] == ref["state"]["mode"] and run["state"]["trips"] == ref["state"]["trips"]
    for h, f in HAZARDS.items():
        assert open_inhibits(HW_A_INHIBITS, f, LAUNCH_CONFIGURATION) == d["inhibits"][h]
    s, events = pre_launch_state(), []
    for k in range(10002):
        s, ev = launch_safety_step(s, 0.5, not (4000 <= k < 4002))
        events += [{"tS": k * 0.5 + e["tS"], "kind": e["kind"]} for e in ev]
    assert [e["kind"] for e in events] == [e["kind"] for e in d["safetyEvents"]]
    for a, b in zip(events, d["safetyEvents"]):
        assert abs(a["tS"] - b["tS"]) < 1e-9
