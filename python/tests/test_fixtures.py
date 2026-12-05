"""Python implementation against the INDEPENDENT fixtures (same cases as the TS suite)."""
import math

import pytest

from conftest import close, fixture
from cubesat_twin import (MU_EARTH, R_EARTH, STEFAN_BOLTZMANN, angular_momentum, apply_overrides, box_faces, circular_orbit,
                          critical_beta_deg, eclipse_fraction, geometry_context, julian_date, orbital_period, propagate_two_body,
                          reference_mission, scenario_parameters, semi_major_axis, simulate, solar_array, specific_energy,
                          sun_position, thermal_step, xoshiro128ss)
from cubesat_twin.vec import cross, dot, norm, sub


def experiment(overrides):
    quiet = {
        "loads": {"obc": 0, "epsOverhead": 0, "adcsPointing": 0, "adcsSafe": 0, "radioReceive": 0, "radioTransmit": 0, "payload": 0},
        "operations": {"payloadDuty": 0, "passesPerDay": 0, "safeEntrySoc": 0, "recoverySoc": 0.05, "reserveSoc": 0},
    }
    merged = {k: dict(v) for k, v in quiet.items()}
    for k, v in overrides.items():
        merged.setdefault(k, {}).update(v)
    return apply_overrides(reference_mission(), merged)


@pytest.mark.parametrize("case", fixture("orbit")["cases"], ids=lambda c: c["name"])
def test_orbit(case):
    tol = case["tolerance"]
    if "periodS" in case["expected"]:
        a = semi_major_axis(case["inputs"]["altitudeM"])
        close(orbital_period(a), case["expected"]["periodS"], tol)
        st = circular_orbit({"altitude_m": case["inputs"]["altitudeM"], "inclination_deg": 51.6, "raan_deg": 10, "argument_of_latitude_deg": 20}, 777)
        close(norm(st[1]), case["expected"]["speedMS"], tol)
        close(specific_energy(st), case["expected"]["specificEnergyJKg"], tol)
        close(norm(angular_momentum(st)), case["expected"]["angularMomentumM2S"], tol)
    else:
        i = case["inputs"]
        r, v = circular_orbit({"altitude_m": i["altitudeM"], "inclination_deg": i["inclinationDeg"], "raan_deg": i["raanDeg"],
                               "argument_of_latitude_deg": i["argumentOfLatitudeDeg"]}, i["t"])
        for k in range(3):
            close(r[k], case["expected"]["r"][k], tol)
            close(v[k], case["expected"]["v"][k], tol)


def test_rk4_order_one_orbit():
    el = {"altitude_m": 500e3, "inclination_deg": 51.6, "raan_deg": 0, "argument_of_latitude_deg": 0}
    T = orbital_period(semi_major_axis(500e3))

    def err(h, n):
        return norm(sub(propagate_two_body(circular_orbit(el, 0), n * T, h)[0], circular_orbit(el, n * T)[0]))

    e10, e5, e25 = err(10, 1), err(5, 1), err(2.5, 1)
    for order in (math.log2(e10 / e5), math.log2(e5 / e25)):
        assert 3.8 < order < 4.2
    assert err(10, 15) < 1.0


@pytest.mark.parametrize("case", fixture("sun")["cases"], ids=lambda c: c["name"])
def test_sun(case):
    if "utc" in case["inputs"]:
        L = sun_position(julian_date(case["inputs"]["utc"]))["ecliptic_longitude_deg"]
        d = ((L - case["expected"]["eclipticLongitudeDeg"]) + 540) % 360 - 180
        assert abs(d) <= case["tolerance"]["abs"]
    else:
        p = apply_overrides(reference_mission(), {"orbit": {"inclination": case["inputs"]["inclinationDeg"], "raan": case["inputs"]["raanDeg"]},
                                                  "environment": {"sunModel": "beta", "betaAngle": case["inputs"]["betaDeg"]}})
        ctx = geometry_context(p)
        s = ctx["fixed_sun"]
        close(norm(s), 1.0, {"rel": 1e-12})
        close(math.degrees(math.asin(dot(s, ctx["normal"]))), case["expected"]["betaDeg"], case["tolerance"])
        close(dot(s, ctx["Q"]), 0.0, case["tolerance"])


@pytest.mark.parametrize("case", fixture("eclipse")["cases"], ids=lambda c: c["name"])
def test_eclipse(case):
    a = semi_major_axis(case["inputs"]["altitudeM"])
    if "criticalBetaDeg" in case["expected"]:
        close(critical_beta_deg(a, R_EARTH), case["expected"]["criticalBetaDeg"], case["tolerance"])
        return
    close(eclipse_fraction(a, case["inputs"]["betaDeg"], R_EARTH), case["expected"]["fraction"], case["tolerance"])
    T = orbital_period(a)
    r = simulate(experiment({"orbit": {"altitude": case["inputs"]["altitudeM"]}, "environment": {"sunModel": "beta", "betaAngle": case["inputs"]["betaDeg"]},
                             "simulation": {"duration": 3 * T}}))
    for o in r["orbits"][:3]:
        assert abs(o["eclipseS"] - case["expected"]["eclipseSecondsPerOrbit"]) <= case["tolerance"]["eventSecondsPerOrbit"]


@pytest.mark.parametrize("case", fixture("solar")["cases"], ids=lambda c: c["name"])
def test_solar(case):
    ref = reference_mission()
    faces = box_faces(ref["structure"]["dimensions"], ref["solar"]["cellAreaPerLongFace"])
    if "thetaDeg" in case["inputs"]:
        c = max(0.0, math.cos(math.radians(case["inputs"]["thetaDeg"])))
        out = solar_array(faces, [c, 0, 0, 0, 0, 0], False, ref["environment"]["solarIrradiance"], ref["solar"]["cellEfficiency"], ref["solar"]["conversionEfficiency"])
        close(out["raw_w"], case["expected"]["pvW"], case["tolerance"])
        if "busW" in case["expected"]:
            close(out["bus_w"], case["expected"]["busW"], case["tolerance"])
        return
    T = orbital_period(semi_major_axis(case["inputs"]["altitudeM"]))
    r = simulate(experiment({"operations": {"attitude": case["inputs"]["attitude"]}, "environment": {"sunModel": "beta", "betaAngle": case["inputs"]["betaDeg"]},
                             "simulation": {"duration": T}}))
    close(r["ledger"]["busJ"] / T, case["expected"]["orbitAverageBusW"], case["tolerance"])


@pytest.mark.parametrize("case", fixture("battery")["cases"], ids=lambda c: c["name"])
def test_battery(case):
    i, e = case["inputs"], case["expected"]
    if "dischargeW" in i:
        r = simulate(experiment({"battery": {"nominalEnergy": i["nominalEnergyWh"], "dischargeEfficiency": i["dischargeEfficiency"], "socMin": i["socMin"]},
                                 "initial": {"soc": i["soc0"], "soh": i["soh"]}, "loads": {"obc": i["dischargeW"]},
                                 "simulation": {"eclipseOverride": 1e9, "duration": math.ceil(e["timeToMinSocS"] * 1.2)}}))
        empty = next(x for x in r["events"] if x["kind"] == "battery-empty")
        close(empty["t"], e["timeToMinSocS"], case["tolerance"])
        after = next(s for s in r["samples"] if s["t"] > empty["t"] + 1)
        close(after["unmetW"], e["unmetAfterLimitW"], {"rel": 1e-12})
    else:
        ref = reference_mission()
        bus = ref["environment"]["solarIrradiance"] * ref["solar"]["cellAreaPerLongFace"] * ref["solar"]["cellEfficiency"] * ref["solar"]["conversionEfficiency"]
        r = simulate(experiment({"operations": {"attitude": "sun-face"}, "environment": {"sunModel": "beta", "betaAngle": 80},
                                 "battery": {"chargeEfficiency": i["chargeEfficiency"], "socMax": i["socMax"]}, "initial": {"soc": i["soc0"]},
                                 "loads": {"obc": bus - i["chargeW"]}, "simulation": {"duration": math.ceil(e["timeToMaxSocS"] * 1.2)}}))
        full = next(x for x in r["events"] if x["kind"] == "battery-full")
        close(full["t"], e["timeToMaxSocS"], {"rel": 1e-9})


@pytest.mark.parametrize("case", fixture("thermal")["cases"], ids=lambda c: c["name"])
def test_thermal(case):
    i, e = case["inputs"], case["expected"]
    if "T0K" in i:
        r = simulate(experiment({"environment": {"earthInfrared": 0}, "thermal": {"initialTemperature": i["T0K"] - 273.15, "emissivity": i["emissivity"], "heatCapacity": i["heatCapacityJK"]},
                                 "simulation": {"eclipseOverride": 1e9, "duration": i["t"]}}))
        close(r["samples"][-1]["temperatureK"], e["TK"], case["tolerance"])
    else:
        tp = {"emissivity": i["emissivity"], "heat_capacity": 3600.0, "total_area_m2": i["areaM2"]}
        q = {"solar": 0.0, "albedo": 0.0, "infrared": i["heatW"], "battery_stored": 0.0, "rf": 0.0}
        tau = tp["heat_capacity"] / (4 * tp["emissivity"] * STEFAN_BOLTZMANN * tp["total_area_m2"] * e["TeqK"] ** 3)
        T, t = 250.0, 0.0
        while t < 50 * tau:
            T = thermal_step(T, 10.0, lambda _x: q, tp)
            t += 10
        close(T, e["TeqK"], case["tolerance"])


def test_attitude_cauchy_and_prng_matches_ts_stream():
    case = fixture("attitude")["cases"][0]
    faces = box_faces(case["inputs"]["dimensionsM"], 0)
    rnd = xoshiro128ss(case["inputs"]["seed"])
    n = case["inputs"]["samples"]
    s1 = s2 = 0.0
    for _ in range(n):
        z = 2 * rnd() - 1
        phi = 2 * math.pi * rnd()
        sz = math.sqrt(1 - z * z)
        d = (sz * math.cos(phi), sz * math.sin(phi), z)
        proj = sum(f["area"] * max(0.0, dot(f["normal"], d)) for f in faces)
        s1 += proj
        s2 += proj * proj
    mean = s1 / n
    se = math.sqrt(s2 / n - mean * mean) / math.sqrt(n)
    assert abs(mean - case["expected"]["meanProjectedAreaM2"]) <= case["tolerance"]["sigmas"] * se


@pytest.mark.parametrize("sid", ["nominal", "nadir-science", "degraded-battery", "reduced-load"])
def test_conservation(sid):
    r = simulate(scenario_parameters(sid))
    assert abs(r["ledger"]["electricalResidualJ"]) <= 1e-9 * 3600
    assert r["ledger"]["heatIdentityMaxRelError"] <= 1e-12
    p = r["params"]
    for s in r["samples"]:
        assert p["battery"]["socMin"] - 1e-12 <= s["soc"] <= p["battery"]["socMax"] + 1e-12


def test_validation_rejects_contradictions():
    with pytest.raises(ValueError, match="betaAngle"):
        apply_overrides(reference_mission(), {"environment": {"betaAngle": None}})
    with pytest.raises(ValueError, match="null"):
        apply_overrides(reference_mission(), {"environment": {"sunModel": "ephemeris"}})
    with pytest.raises(ValueError, match="Unknown"):
        apply_overrides(reference_mission(), {"battery": {"capacityWh": 30}})
    assert MU_EARTH == 3.986004418e14 and R_EARTH == 6378137.0
