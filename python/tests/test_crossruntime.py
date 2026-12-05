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
