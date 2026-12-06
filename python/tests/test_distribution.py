"""Power distribution and protection (spec/models/distribution.md): regulators, load switches, inhibits, launch safety."""
import itertools
import math

from conftest import close
from cubesat_twin.eps import (HAZARDS, HW_A_INHIBITS, HW_A_INHIBITS_H0_DRAFT, LAUNCH_CONFIGURATION, LOAD_SWITCHES, MAP_INPUT_VOLTAGES,
                              MAP_LOAD_CURRENTS, POWERED_FUNCTIONS, REFERENCE_REGULATORS, REQUIRED_INHIBITS, buck_steady_state_period,
                              command_device, configuration, energised, launch_safety_step, open_inhibits, pre_launch_state,
                              regulator_map, regulator_point, resistor_load, run_load_switch, total_loss)


def test_regulator_balance_and_switching_agreement():
    for r in REFERENCE_REGULATORS.values():
        for v, i in itertools.product((6.0, 7.4, 8.4), (0.005, 0.12, 0.5, 1.5)):
            p = regulator_point(r, v, i)
            close(p["pInW"], p["pOutW"] + total_loss(p["losses"]) - p["losses"]["outputPathJ"] + p["quiescentW"], {"rel": 1e-12})
    r = REFERENCE_REGULATORS["5V"]
    av = regulator_point(r, 7.2, 0.5)
    sw = buck_steady_state_period(r["converter"], {"kind": "voltage", "vV": 7.2, "rOhm": 0.0}, resistor_load(5.0 / 0.5), av["duty"])
    close(sw["meanVOutV"], 5.0, {"rel": 0.005})
    close(sw["loadJ"] / (sw["sourceJ"] + sw["losses"]["gateDriveJ"]), av["converter"]["efficiency"], {"abs": 0.005})


def test_regulator_map_shape():
    for r in REFERENCE_REGULATORS.values():
        m = regulator_map(r, MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS)
        for row in m["efficiency"]:
            peak = row.index(max(row))
            assert row[0] < 0.5 and 0.2 <= MAP_LOAD_CURRENTS[peak] <= 0.75


def test_load_switch_latch_and_retry():
    p = LOAD_SWITCHES["LSW3"]
    run = run_load_switch(p, 1.0, 1e-3, lambda t: not (0.5 <= t < 0.6), lambda t: 2.0 if 0.1 <= t < 0.3 else 5 / 0.3, lambda t: 5.0)
    assert [e["kind"] for e in run["events"]] == ["on", "current-limit", "trip-latched", "off", "on"]
    close(run["events"][2]["tS"], 0.1 + p["faultDelayS"], {"abs": 1e-12})
    close(run["ledger"]["railJ"], run["ledger"]["switchJ"] + run["ledger"]["loadJ"], {"rel": 1e-12})
    p1 = LOAD_SWITCHES["LSW1"]
    run = run_load_switch(p1, 1.2, 1e-3, lambda t: True, lambda t: 0.0 if t < 0.6 else 3.3 / 0.12, lambda t: 3.3)
    trips = [e["tS"] for e in run["events"] if e["kind"] == "trip-retry"]
    assert len(trips) == 3
    for k, t in enumerate(trips):
        close(t, p1["faultDelayS"] + k * (p1["faultDelayS"] + p1["retryS"]), {"abs": 1e-12})
    assert run["state"]["mode"] == "on" and not run["state"]["fault"]


def test_inhibit_counts_and_rbf():
    on = energised(HW_A_INHIBITS, LAUNCH_CONFIGURATION)
    assert not any(on[f] for f in POWERED_FUNCTIONS) and on["batteryProtection"]
    assert REQUIRED_INHIBITS == 3
    assert open_inhibits(HW_A_INHIBITS, HAZARDS["RF transmission"], LAUNCH_CONFIGURATION) == ["INH-1", "INH-2", "INH-4"]
    assert open_inhibits(HW_A_INHIBITS, HAZARDS["Deployable release"], LAUNCH_CONFIGURATION) == ["INH-1", "INH-2", "INH-5"]
    every = ["LSW1", "LSW2", "LSW3", "LSW4", "LSW5", "LSW6", "INH-4", "INH-5"]
    for act, sun, bat, cmd in itertools.product((True, False), (True, False), (True, False), ((), every)):
        on = energised(HW_A_INHIBITS, configuration(act, True, sun, bat, cmd))
        assert not any(on[f] for f in POWERED_FUNCTIONS)
    ground = configuration(False, True, True, True)
    assert energised(HW_A_INHIBITS_H0_DRAFT, ground)["eps-mcu"] and not energised(HW_A_INHIBITS, ground)["eps-mcu"]


def test_launch_safety_reset():
    s, events, t = pre_launch_state(), [], 0.0
    while t < 5001 - 1e-9:
        if t == 1900:
            s = command_device(s, "INH-5", True)
        s, ev = launch_safety_step(s, 0.5, not (2000 <= t < 2001))
        events += [{"tS": t + e["tS"], "kind": e["kind"]} for e in ev]
        t += 0.5
    assert [e["kind"] for e in events] == ["deployment", "deployables-enabled", "pre-launch-reset", "deployment", "deployables-enabled", "transmit-enabled"]
    close(events[4]["tS"], 2001 + 1800, {"abs": 1e-9})
    assert s["commanded"] == [] and s["antennaDeployed"] and s["resets"] == 1
