"""Hybrid L1 runtime: a line-by-line port of packages/core/src/simulate.ts.

Specification: spec/models/runtime.md and documentation/13-SCIENTIFIC-CORRECTIONS.md §13.6.
Deterministic: no randomness, no wall-clock dependence.
"""
import math

from .constants import J_PER_WH
from .geometry import geometry_at, geometry_context, power_at, shadow_at
from .thermal import thermal_step, to_celsius, to_kelvin

CORE_VERSION = "0.1.0"
MODEL_VERSIONS = {
    "orbit.circular.l1": "1.0.0",
    "environment.sun.l1": "1.0.0",
    "environment.eclipse.cylindrical.l1": "1.0.0",
    "attitude.kinematic.l1": "1.0.0",
    "solar.body-mounted.l1": "1.0.0",
    "battery.energy.l1": "1.0.0",
    "eps.balance-modes.l1": "1.0.0",
    "thermal.one-node.l1": "1.0.0",
    "runtime.hybrid.l1": "1.0.0",
}
EPS_T = 1e-9


def _next_periodic_edge(t, period, start, width):
    k = math.floor((t - start) / period)
    cands = [x for j in (k, k + 1, k + 2) for x in (j * period + start, j * period + start + width)]
    return min(x for x in cands if x > t + EPS_T)


def _in_periodic_window(t, period, start, width):
    k = math.floor((t - start) / period)
    ws = k * period + start
    return (width > 0 and t >= ws - EPS_T and t < ws + width - EPS_T), ws


# #region excerpt:battery
def battery_rates(energy_j, request_w, e_min, e_max, p):
    b = p["battery"]
    tol = 1e-9 * max(1.0, e_max)
    if request_w < 0:
        surplus = -request_w
        accepted = 0.0 if energy_j >= e_max - tol else min(surplus, b["maxChargePower"])
        return {"charge": accepted, "discharge": 0.0, "curtailed": surplus - accepted, "unmet": 0.0,
                "loss": (1 - b["chargeEfficiency"]) * accepted, "dEdt": b["chargeEfficiency"] * accepted}
    if request_w > 0:
        delivered = 0.0 if energy_j <= e_min + tol else min(request_w, b["maxDischargePower"])
        return {"charge": 0.0, "discharge": delivered, "curtailed": 0.0, "unmet": request_w - delivered,
                "loss": delivered * (1 / b["dischargeEfficiency"] - 1), "dEdt": -delivered / b["dischargeEfficiency"]}
    return {"charge": 0.0, "discharge": 0.0, "curtailed": 0.0, "unmet": 0.0, "loss": 0.0, "dEdt": 0.0}
# #endregion excerpt:battery


def simulate(params):
    ctx = geometry_context(params)
    p = params
    T = ctx["period_s"]
    dt_base = p["simulation"]["step"]
    duration = p["simulation"]["duration"]
    capacity = p["battery"]["nominalEnergy"] * J_PER_WH * p["initial"]["soh"]
    e_min = p["battery"]["socMin"] * capacity
    e_max = p["battery"]["socMax"] * capacity
    e_safe = p["operations"]["safeEntrySoc"] * capacity
    e_recovery = p["operations"]["recoverySoc"] * capacity
    L = p["loads"]
    op = p["operations"]
    C = p["thermal"]["heatCapacity"]
    contact_period = 86400 / op["passesPerDay"] if op["passesPerDay"] > 0 else math.inf
    payload_start = op["payloadPhase"] * T
    payload_width = op["payloadDuty"] * T

    s = {"t": 0.0, "energy": p["initial"]["soc"] * capacity, "temp": to_kelvin(p["thermal"]["initialTemperature"]),
         "safe": False, "dwell_start": None, "heater_on": False, "payload_window_start": None, "payload_deferred": False, "shadow": False}
    events, samples = [], []

    def ev(t, kind, timing, message):
        events.append({"t": t, "kind": kind, "timing": timing, "message": message})

    if s["energy"] <= e_safe:
        s["safe"] = True
        ev(0.0, "safe-entry", "scheduled", "Initial SOC below the safe-mode entry threshold.")
    s["shadow"] = shadow_at(ctx, 0.0)

    ledger = {k: 0.0 for k in ("pvJ", "busJ", "converterHeatJ", "loadDemandJ", "servedJ", "unmetJ", "curtailedJ", "chargeJ",
                               "dischargeJ", "batteryHeatJ", "rfJ", "heaterJ", "storedEndJ", "electricalResidualJ", "incidentJ",
                               "absorbedJ", "albedoJ", "infraredJ", "heatGeneratedJ", "radiatedJ", "thermalStoredJ", "heatIdentityMaxRelError")}
    ledger["storedStartJ"] = s["energy"]
    start_temp = s["temp"]
    diagnostics = {"maxEventIterations": 0, "unconvergedEventSteps": 0, "missedThresholdCorrections": 0}
    safe_entries = 1 if s["safe"] else 0
    safe_exits = 0
    time_in_safe = heater_on_time = eclipse_time = 0.0
    first_below_reserve = 0.0 if s["energy"] < op["reserveSoc"] * capacity else None
    thermal_params = {"emissivity": p["thermal"]["emissivity"], "heat_capacity": C, "total_area_m2": ctx["total_area_m2"]}

    guard = 0
    while s["t"] < duration - EPS_T:
        guard += 1
        if guard > 5_000_000:
            raise RuntimeError("Runtime guard: too many sub-steps.")
        t0 = s["t"]

        # 1. Discrete state at t0
        temp_c = to_celsius(s["temp"])
        if not p["thermal"]["heaterEnabled"]:
            s["heater_on"] = False
        elif not s["heater_on"] and temp_c < p["thermal"]["heaterOnBelow"]:
            s["heater_on"] = True
            ev(t0, "heater-on", "sampled", "Heater on.")
        elif s["heater_on"] and temp_c > p["thermal"]["heaterOffAbove"]:
            s["heater_on"] = False
            ev(t0, "heater-off", "sampled", "Heater off.")
        if not s["safe"] and s["energy"] < e_safe - 1e-9 * capacity:
            s["safe"], s["dwell_start"] = True, None
            safe_entries += 1
            diagnostics["missedThresholdCorrections"] += 1
            ev(t0, "safe-entry", "sampled", "Safe mode entered at a sub-step start (threshold crossing not located).")
        if s["safe"] and s["dwell_start"] is not None and t0 - s["dwell_start"] >= op["recoveryDwell"] - EPS_T:
            s["safe"], s["dwell_start"] = False, None
            safe_exits += 1
            ev(t0, "safe-exit", "scheduled", "Safe mode exited.")
        inside, ws = _in_periodic_window(t0, T, payload_start, payload_width)
        if inside and s["payload_window_start"] != ws:
            s["payload_window_start"] = ws
            soc = s["energy"] / capacity
            s["payload_deferred"] = s["safe"] or soc < op["reserveSoc"]
            ev(t0, "payload-deferred" if s["payload_deferred"] else "payload-start", "scheduled", "Payload window.")
        elif not inside and s["payload_window_start"] is not None:
            if not s["payload_deferred"]:
                ev(t0, "payload-end", "scheduled", "Payload window closed.")
            s["payload_window_start"] = None
            s["payload_deferred"] = False
        if s["safe"] and inside and not s["payload_deferred"]:
            s["payload_deferred"] = True
            ev(t0, "payload-deferred", "scheduled", "Payload stopped: safe mode.")
        payload_active = inside and not s["payload_deferred"] and not s["safe"]
        contact = _in_periodic_window(t0, contact_period, op["firstPassOffset"], op["passDuration"])[0] if math.isfinite(contact_period) else False
        transmitting = contact and not s["safe"]
        mode = "safe" if s["safe"] else "downlink" if transmitting else "payload" if payload_active else "nominal"
        attitude_mode = op["safeAttitude"] if s["safe"] else op["attitude"]
        tx_w = L["radioTransmit"] if transmitting else (L["safeBeaconDuty"] * L["radioTransmit"] if s["safe"] else 0.0)
        load_w = (L["obc"] + L["epsOverhead"] + L["radioReceive"] + (L["adcsSafe"] if s["safe"] else L["adcsPointing"]) + tx_w
                  + (L["payload"] if payload_active else 0.0) + (p["thermal"]["heaterPower"] if s["heater_on"] else 0.0))

        # 2. Next breakpoint
        t1 = min(duration, (math.floor((t0 + EPS_T) / dt_base) + 1) * dt_base)
        if 0 < payload_width < T:
            t1 = min(t1, _next_periodic_edge(t0, T, payload_start, payload_width))
        if math.isfinite(contact_period) and op["passDuration"] > 0:
            t1 = min(t1, _next_periodic_edge(t0, contact_period, op["firstPassOffset"], op["passDuration"]))
        if s["safe"] and s["dwell_start"] is not None:
            t1 = min(t1, s["dwell_start"] + op["recoveryDwell"])

        # 3. Shadow event
        shadow_event = False
        if shadow_at(ctx, t1) != s["shadow"]:
            lo, hi = t0, t1
            while hi - lo > 1e-3:
                mid = 0.5 * (lo + hi)
                if shadow_at(ctx, mid) == s["shadow"]:
                    lo = mid
                else:
                    hi = mid
            t1 = hi
            shadow_event = True

        # 4-5. Simpson mean, battery rates, self-consistent SOC events
        soc_event = None
        t1_max, shadow_at_max = t1, shadow_event
        iterations = 0
        while True:
            h = t1 - t0
            g0 = geometry_at(ctx, t0, attitude_mode)
            gm = geometry_at(ctx, t0 + h / 2, attitude_mode)
            g1 = geometry_at(ctx, t1, attitude_mode)
            p0 = power_at(ctx, g0, s["shadow"])
            pm = power_at(ctx, gm, s["shadow"])
            p1 = power_at(ctx, g1, s["shadow"])
            bus_mean = (p0["bus"] + 4 * pm["bus"] + p1["bus"]) / 6
            rates = battery_rates(s["energy"], load_w - bus_mean, e_min, e_max, p)
            if iterations >= 60:
                diagnostics["unconvergedEventSteps"] += 1
                break
            cands = []
            if rates["dEdt"] > 0:
                cands.append(("battery-full", e_max))
                if s["safe"] and s["dwell_start"] is None:
                    cands.append(("recovery-up", e_recovery))
            elif rates["dEdt"] < 0:
                cands.append(("battery-empty", e_min))
                if not s["safe"]:
                    cands.append(("safe-entry", e_safe))
                if s["safe"] and s["dwell_start"] is not None:
                    cands.append(("recovery-down", e_recovery))
            best = None
            for kind, energy in cands:
                tc = t0 + (energy - s["energy"]) / rates["dEdt"]
                if tc > t0 + EPS_T and (best is None or tc < best[0]):
                    best = (tc, kind)
            if best is None or best[0] > t1_max + EPS_T:
                if soc_event is None:
                    break
                t1, shadow_event, soc_event = t1_max, shadow_at_max, None
                iterations += 1
                continue
            target = min(best[0], t1_max)
            if soc_event is not None and soc_event == best[1] and abs(target - t1) <= 1e-9:
                break
            t1 = target
            soc_event = best[1]
            shadow_event = shadow_at_max if t1 >= t1_max - EPS_T else False
            iterations += 1
        diagnostics["maxEventIterations"] = max(diagnostics["maxEventIterations"], iterations)
        h = t1 - t0

        def mean(a, b, c):
            return (a + 4 * b + c) / 6

        pv_mean = mean(p0["pv"], pm["pv"], p1["pv"])
        bus_mean = mean(p0["bus"], pm["bus"], p1["bus"])
        absorbed_mean = mean(p0["absorbed"], pm["absorbed"], p1["absorbed"])
        albedo_mean = mean(p0["albedo"], pm["albedo"], p1["albedo"])
        infrared_mean = mean(p0["infrared"], pm["infrared"], p1["infrared"])
        incident_mean = mean(p0["incident"], pm["incident"], p1["incident"])
        r = rates
        served_w = load_w - r["unmet"]
        rf_w = L["radioRfFraction"] * tx_w * (served_w / load_w) if load_w > 0 else 0.0

        # 6. Thermal RK4
        def inputs_of(pw):
            return {"solar": pw["absorbed"], "albedo": pw["albedo"], "infrared": pw["infrared"], "battery_stored": r["dEdt"], "rf": rf_w}

        in0, inm, in1 = inputs_of(p0), inputs_of(pm), inputs_of(p1)
        T0 = s["temp"]
        T1 = thermal_step(T0, h, lambda x: in0 if x <= 0 else (in1 if x >= h else inm), thermal_params)

        def H_of(q):
            return q["solar"] + q["albedo"] + q["infrared"] - q["battery_stored"] - q["rf"]

        H_mean1 = mean(H_of(in0), H_of(inm), H_of(in1))
        radiated_j = H_mean1 * h - C * (T1 - T0)
        H_mean2 = (absorbed_mean - pv_mean) + (pv_mean - bus_mean) + r["curtailed"] + r["loss"] + (served_w - rf_w) + albedo_mean + infrared_mean
        identity_err = abs(H_mean1 - H_mean2) / max(1.0, abs(H_mean1))

        # 7. Sample
        samples.append({
            "t": t0, "dt": h, "orbit": math.floor(t0 / T) + 1, "u": g0["u"], "betaDeg": g0["beta_deg"],
            "r": list(g0["r"]), "sunDir": list(g0["sun_dir"]), "shadow": s["shadow"], "attitude": attitude_mode,
            "quaternion": list(g0["quaternion"]), "attitudeIsStatistical": g0["statistical"],
            "faceCos": list(g0["face_cos"]), "faceIncidenceDeg": list(g0["face_incidence_deg"]), "pvPerFaceW": list(p0["pv_per_face"]),
            "mode": mode, "payloadActive": payload_active, "contact": contact, "heaterOn": s["heater_on"],
            "soc": s["energy"] / capacity, "energyJ": s["energy"], "temperatureK": s["temp"],
            "incidentW": incident_mean, "absorbedW": absorbed_mean, "albedoW": albedo_mean, "infraredW": infrared_mean,
            "pvW": pv_mean, "busW": bus_mean, "converterHeatW": pv_mean - bus_mean, "loadW": load_w, "servedW": served_w,
            "unmetW": r["unmet"], "curtailedW": r["curtailed"], "chargeW": r["charge"], "dischargeW": r["discharge"],
            "batteryHeatW": r["loss"], "storedW": r["dEdt"], "rfW": rf_w, "heatGeneratedW": H_mean1, "radiatedW": radiated_j / h,
        })

        # 8. Ledger
        ledger["pvJ"] += pv_mean * h
        ledger["busJ"] += bus_mean * h
        ledger["converterHeatJ"] += (pv_mean - bus_mean) * h
        ledger["loadDemandJ"] += load_w * h
        ledger["servedJ"] += served_w * h
        ledger["unmetJ"] += r["unmet"] * h
        ledger["curtailedJ"] += r["curtailed"] * h
        ledger["chargeJ"] += r["charge"] * h
        ledger["dischargeJ"] += r["discharge"] * h
        ledger["batteryHeatJ"] += r["loss"] * h
        ledger["rfJ"] += rf_w * h
        if s["heater_on"]:
            ledger["heaterJ"] += p["thermal"]["heaterPower"] * h * (served_w / max(load_w, 1e-300))
        ledger["incidentJ"] += incident_mean * h
        ledger["absorbedJ"] += absorbed_mean * h
        ledger["albedoJ"] += albedo_mean * h
        ledger["infraredJ"] += infrared_mean * h
        ledger["heatGeneratedJ"] += H_mean1 * h
        ledger["radiatedJ"] += radiated_j
        ledger["heatIdentityMaxRelError"] = max(ledger["heatIdentityMaxRelError"], identity_err)
        if s["safe"]:
            time_in_safe += h
        if s["heater_on"]:
            heater_on_time += h
        if s["shadow"]:
            eclipse_time += h

        # 9. Advance
        s["energy"] = s["energy"] + r["dEdt"] * h
        s["temp"] = T1
        s["t"] = t1
        e_reserve = op["reserveSoc"] * capacity
        if first_below_reserve is None and s["energy"] < e_reserve and r["dEdt"] < 0:
            first_below_reserve = max(t0, t0 + (e_reserve - (s["energy"] - r["dEdt"] * h)) / r["dEdt"])
        if shadow_event:
            s["shadow"] = not s["shadow"]
            ev(t1, "eclipse-entry" if s["shadow"] else "eclipse-exit", "located", "Shadow transition.")
        if soc_event is not None:
            if soc_event == "battery-full":
                ev(t1, "battery-full", "located", "Battery full.")
            elif soc_event == "battery-empty":
                ev(t1, "battery-empty", "located", "Battery at minimum.")
            elif soc_event == "safe-entry":
                s["safe"], s["dwell_start"] = True, None
                safe_entries += 1
                ev(t1, "safe-entry", "located", "Safe mode entered.")
            elif soc_event == "recovery-up":
                s["dwell_start"] = t1
                ev(t1, "recovery-dwell-start", "located", "Recovery dwell started.")
            elif soc_event == "recovery-down":
                s["dwell_start"] = None
                ev(t1, "recovery-dwell-cancel", "located", "Recovery dwell cancelled.")
        if math.isfinite(contact_period) and op["passDuration"] > 0:
            before = _in_periodic_window(t0, contact_period, op["firstPassOffset"], op["passDuration"])[0]
            after = _in_periodic_window(t1, contact_period, op["firstPassOffset"], op["passDuration"])[0]
            if before != after:
                ev(t1, "contact-start" if after else "contact-end", "scheduled", "Contact window edge.")

    attitude_end = op["safeAttitude"] if s["safe"] else op["attitude"]
    g_end = geometry_at(ctx, s["t"], attitude_end)
    p_end = power_at(ctx, g_end, s["shadow"])
    last = dict(samples[-1])
    last.update({"t": s["t"], "dt": 0.0, "orbit": math.floor(max(0.0, s["t"] - EPS_T) / T) + 1, "u": g_end["u"], "betaDeg": g_end["beta_deg"],
                 "r": list(g_end["r"]), "sunDir": list(g_end["sun_dir"]), "shadow": s["shadow"], "attitude": attitude_end,
                 "quaternion": list(g_end["quaternion"]), "attitudeIsStatistical": g_end["statistical"], "faceCos": list(g_end["face_cos"]),
                 "faceIncidenceDeg": list(g_end["face_incidence_deg"]), "pvPerFaceW": list(p_end["pv_per_face"]),
                 "soc": s["energy"] / capacity, "energyJ": s["energy"], "temperatureK": s["temp"]})
    samples.append(last)

    ledger["storedEndJ"] = s["energy"]
    ledger["electricalResidualJ"] = ledger["storedStartJ"] + ledger["busJ"] - ledger["servedJ"] - ledger["curtailedJ"] - ledger["batteryHeatJ"] - ledger["storedEndJ"]
    ledger["thermalStoredJ"] = C * (s["temp"] - start_temp)

    orbits = _summarise_orbits(samples, T, capacity)
    complete = [o for o in orbits if o["endS"] - o["startS"] > T - 1e-6]
    temps = [to_celsius(x["temperatureK"]) for x in samples]
    socs = [x["soc"] for x in samples]
    metrics = {
        "periodS": T, "orbits": duration / T, "minSoc": min(socs), "maxSoc": max(socs), "finalSoc": s["energy"] / capacity,
        "firstTimeBelowReserveS": first_below_reserve, "timeInSafeS": time_in_safe, "safeEntries": safe_entries, "safeExits": safe_exits,
        "unmetWh": ledger["unmetJ"] / J_PER_WH, "curtailedWh": ledger["curtailedJ"] / J_PER_WH,
        "minTemperatureC": min(temps), "maxTemperatureC": max(temps), "heaterDuty": heater_on_time / duration,
        "meanBusW": ledger["busJ"] / duration, "meanServedW": ledger["servedJ"] / duration,
        "meanOrbitBalanceWh": (sum(o["balanceWh"] for o in complete) / len(complete)) if complete else float("nan"),
        "eclipseFraction": eclipse_time / duration,
    }
    return {
        "params": params, "diagnostics": diagnostics, "samples": samples, "events": events, "ledger": ledger, "orbits": orbits, "metrics": metrics,
        "provenance": {"origin": "SIMULATED", "engine": "python", "coreVersion": CORE_VERSION, "models": MODEL_VERSIONS, "missionId": p["id"],
                       "parameterVersion": p["version"], "sunModel": p["environment"]["sunModel"],
                       "eclipseModel": "cylindrical" if p["simulation"]["eclipseOverride"] is None else "artificial override"},
    }


def _summarise_orbits(samples, T, capacity):
    out = {}
    for x in samples:
        if x["dt"] <= 0:
            continue
        idx = math.floor((x["t"] + EPS_T) / T)
        o = out.get(idx)
        if o is None:
            o = out[idx] = {"orbit": idx + 1, "startS": idx * T, "endS": idx * T, "eclipseS": 0.0, "generatedWh": 0.0, "servedWh": 0.0,
                            "balanceWh": 0.0, "batteryChangeWh": 0.0, "minSoc": x["soc"], "endSoc": x["soc"]}
        o["endS"] = x["t"] + x["dt"]
        if x["shadow"]:
            o["eclipseS"] += x["dt"]
        o["generatedWh"] += x["busW"] * x["dt"] / J_PER_WH
        o["servedWh"] += x["servedW"] * x["dt"] / J_PER_WH
        o["balanceWh"] = o["generatedWh"] - o["servedWh"]
        o["batteryChangeWh"] += x["storedW"] * x["dt"] / J_PER_WH
        soc_end = (x["energyJ"] + x["storedW"] * x["dt"]) / capacity
        o["minSoc"] = min(o["minSoc"], x["soc"], soc_end)
        o["endSoc"] = soc_end
    return [out[k] for k in sorted(out)]
