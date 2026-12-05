"""Property-based tests (Hypothesis): invariants for any valid mission."""
import math

from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from cubesat_twin import ATTITUDE_MODES, apply_overrides, orbital_period, reference_mission, semi_major_axis, simulate


@settings(max_examples=25, deadline=None, derandomize=True, suppress_health_check=[HealthCheck.too_slow])
@given(
    altitude=st.floats(300e3, 1200e3), inclination=st.floats(0, 180), raan=st.floats(0, 360), beta=st.floats(-85, 85),
    attitude=st.sampled_from(ATTITUDE_MODES), duty=st.floats(0, 1), soh=st.floats(0.3, 1), soc=st.floats(0.12, 0.99),
    energy=st.floats(5, 80), payload=st.floats(0, 8), ephemeris=st.booleans(), orbits=st.floats(0.3, 2),
)
def test_invariants(altitude, inclination, raan, beta, attitude, duty, soh, soc, energy, payload, ephemeris, orbits):
    T = orbital_period(semi_major_axis(altitude))
    p = apply_overrides(reference_mission(), {
        "orbit": {"altitude": altitude, "inclination": inclination, "raan": raan},
        "environment": {"sunModel": "ephemeris", "betaAngle": None} if ephemeris else {"sunModel": "beta", "betaAngle": beta},
        "operations": {"attitude": attitude, "payloadDuty": duty},
        "battery": {"nominalEnergy": energy}, "initial": {"soh": soh, "soc": soc}, "loads": {"payload": payload},
        "simulation": {"duration": orbits * T},
    })
    r = simulate(p)
    assert abs(r["ledger"]["electricalResidualJ"]) < 1e-9 * 3600
    assert r["ledger"]["heatIdentityMaxRelError"] < 1e-12
    assert r["diagnostics"]["unconvergedEventSteps"] == 0
    assert r["diagnostics"]["missedThresholdCorrections"] == 0
    for s in r["samples"]:
        assert p["battery"]["socMin"] - 1e-12 <= s["soc"] <= p["battery"]["socMax"] + 1e-12
        assert abs(math.sqrt(sum(x * x for x in s["sunDir"])) - 1) < 1e-12
        for key in ("pvW", "busW", "chargeW", "dischargeW", "curtailedW", "unmetW", "batteryHeatW", "rfW"):
            assert s[key] >= -1e-12
        if s["shadow"]:
            assert s["pvW"] == 0
