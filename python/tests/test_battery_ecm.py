"""Battery cell ECM, 2S pack and BMS (spec/models/battery-ecm.md): PyBaMM fixture, exact integration, closure, events."""
import math

import pytest

from conftest import close, fixture
from cubesat_twin.eps import (REFERENCE_BMS, REFERENCE_CELL_ECM, REFERENCE_OCV, bms_evaluate, bms_reset, cell_step,
                              cell_terminal_voltage, initial_bms, ocv_at, ocv_integral, reference_pack, run_pack)

C = REFERENCE_CELL_ECM
TAU = C["r1Ohm"] * C["c1F"]
FX = fixture("battery-ecm")


def pack2(socs, **extra):
    pp = {"cells": [C for _ in socs], "balanceOhm": 47.0, "balanceThresholdV": 0.01, "balanceMinV": 3.9, **extra}
    return pp, [{"soc": s, "v1V": 0.0} for s in socs]


def constant(r):
    return lambda t: r


def closes(run):
    l = run["ledger"]
    scale = abs(l["chemicalJ"]) + abs(l["terminalJ"]) + l["heatR0J"] + l["heatR1J"] + abs(l["balanceJ"])
    assert abs(l["chemicalJ"] - l["terminalJ"] - l["balanceJ"] - l["heatR0J"] - l["heatR1J"] - l["rcStoredJ"]) / scale < 1e-11


def test_ocv_table_span_and_integral():
    close(ocv_at(REFERENCE_OCV, 0.0), 2.5, {"abs": 1e-3})
    close(ocv_at(REFERENCE_OCV, 1.0), 4.2, {"abs": 1e-3})
    v = REFERENCE_OCV["ocvV"]
    assert all(b > a for a, b in zip(v, v[1:]))
    s, n = 0.731, 50000
    trap = sum(0.5 * (ocv_at(REFERENCE_OCV, k * s / n) + ocv_at(REFERENCE_OCV, (k + 1) * s / n)) * s / n for k in range(n))
    close(ocv_integral(REFERENCE_OCV, s), trap, {"abs": 1e-8})


@pytest.mark.parametrize("case", FX["cases"], ids=lambda c: c["name"])
def test_pybamm(case):
    assert FX["independent"] is True
    inp = case["inputs"]
    p = {"capacityAh": inp["capacityAh"], "r0Ohm": inp["r0Ohm"], "r1Ohm": inp["r1Ohm"], "c1F": inp["c1F"], "ocv": REFERENCE_OCV}

    def at(t):
        s = {"soc": inp["soc0"], "v1V": inp["v10"]}
        t0 = 0.0
        for st in inp["steps"]:
            if t <= t0 + st["durationS"]:
                return cell_step(p, s, st["currentA"], t - t0)["state"], st["currentA"]
            s = cell_step(p, s, st["currentA"], st["durationS"])["state"]
            t0 += st["durationS"]
        raise ValueError(t)

    tol = case["tolerance"]
    for smp in case["expected"]["samples"]:
        s, i = at(smp["tS"])
        close(cell_terminal_voltage(p, s, i), smp["vV"], {"abs": tol["absV"]})
        close(s["soc"], smp["soc"], {"abs": tol["absSoc"]})
        close(s["v1V"], -smp["v1V"], {"abs": tol["absV"]})


def test_pulse_relaxation_and_closure():
    s0 = {"soc": 0.6, "v1V": 0.0}
    for t in (1, 10, 30, 120):
        close(cell_step(C, s0, 1.4, t)["state"]["v1V"], 1.4 * C["r1Ohm"] * (1 - math.exp(-t / TAU)), {"rel": 1e-14, "abs": 1e-16})
    for soc, v1, i, dt in ((0.9, 0, 2.8, 1800), (0.4, 0.05, -1.4, 1200), (0.55, -0.02, 0, 300), (0.995, 0, -2, 30)):
        r = cell_step(C, {"soc": soc, "v1V": v1}, i, dt)
        scale = abs(r["chemicalJ"]) + abs(r["terminalJ"]) + r["heatR0J"] + r["heatR1J"] + abs(r["rcStoredJ"])
        assert abs(r["chemicalJ"] - r["terminalJ"] - r["heatR0J"] - r["heatR1J"] - r["rcStoredJ"]) / scale < 1e-12
        close(r["chargeC"], 3600 * C["capacityAh"] * (soc - r["state"]["soc"]), {"rel": 1e-12, "abs": 1e-12})


def test_bms_latch_temperature_and_voltage():
    b, ok = REFERENCE_BMS, [3.7, 3.7]
    st = bms_evaluate(b, initial_bms(), ok, b["ocDischargeA"] + 0.1, 25)
    assert (st["dischargeFet"], st["chargeFet"], st["mode"]) == (False, True, "fault")
    st = bms_evaluate(b, st, ok, 0, 25)
    assert st["faults"]["overCurrentDischarge"]
    st = bms_evaluate(b, bms_reset(st), ok, 0, 25)
    assert (st["dischargeFet"], st["mode"]) == (True, "idle")
    st = bms_evaluate(b, initial_bms(), ok, 0.5, b["utChargeC"] - 1)
    assert (st["chargeFet"], st["dischargeFet"]) == (False, True)
    st = bms_evaluate(b, initial_bms(), [b["uvV"] - 0.01, 3.5], 0.5, 25)
    st = bms_evaluate(b, st, [b["uvReleaseV"] + 0.05, 3.5], 0, 25)
    assert st["faults"]["underVoltage"]
    st = bms_evaluate(b, st, [b["uvReleaseV"] + 0.05, 3.5], -0.5, 25)
    assert not st["faults"]["underVoltage"]


def test_under_voltage_event():
    pp, s0 = pack2([0.12, 0.1])
    run = run_pack(pp, s0, 3600, constant({"kind": "current", "iA": 2.0}))
    ev = next(e for e in run["events"] if e["kind"] == "underVoltage")
    at = next(s for s in run["samples"] if s["tS"] == ev["tS"])
    assert REFERENCE_BMS["uvV"] - 1e-5 < min(at["cellV"]) <= REFERENCE_BMS["uvV"]
    assert all(s["iA"] == 0 and not s["dischargeFet"] for s in run["samples"] if s["tS"] > ev["tS"])
    closes(run)


def test_cccv():
    pp, s0 = pack2([0.5, 0.49])
    run = run_pack(pp, s0, 4 * 3600, constant({"kind": "cccv"}))
    assert [e["kind"] for e in run["events"]] == ["charge-start", "cv-reached", "charge-terminated"]
    _, cv, end = run["events"]
    for s in run["samples"]:
        assert max(s["cellV"]) < REFERENCE_BMS["chargeVoltageV"] + 1e-3
        if cv["tS"] < s["tS"] < end["tS"]:
            close(max(s["cellV"]), REFERENCE_BMS["chargeVoltageV"], {"abs": 1e-3})
    closes(run)


def test_balancing():
    pp, s0 = pack2([0.95, 0.88])
    run = run_pack(pp, s0, 3 * 3600, constant({"kind": "rest"}))
    u = [ocv_at(C["ocv"], s["soc"]) - s["v1V"] for s in run["state"]]
    assert pp["balanceThresholdV"] - 1e-3 < u[0] - u[1] < pp["balanceThresholdV"]
    assert run["ledger"]["balanceJ"] > 0
    closes(run)


def test_reference_pack_seeded():
    a = reference_pack()
    assert reference_pack() == a
    assert reference_pack(7) != a
    for c in a["params"]["cells"]:
        assert abs(c["capacityAh"] / C["capacityAh"] - 1) <= 0.02
        assert abs(c["r0Ohm"] / C["r0Ohm"] - 1) <= 0.05
