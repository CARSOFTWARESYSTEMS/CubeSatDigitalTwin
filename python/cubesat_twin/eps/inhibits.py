"""Inhibit scheme and launch safety (spec/models/distribution.md; CDS Rev 14.1 2.3, 2.4.4-2.4.5). Mirror of inhibits.ts."""
from __future__ import annotations

from .parameters import eps_values

_S = eps_values()["safety"]

POWERED_FUNCTIONS = ["eps-mcu", "obc", "adcs", "payload", "uhf-transceiver", "antenna-release", "heater", "sensors"]
HAZARDS = {"RF transmission": "uhf-transceiver", "Deployable release": "antenna-release"}
REQUIRED_INHIBITS = _S["requiredInhibits"]

_BRANCHES = {"eps-mcu": [], "obc": ["LSW1"], "adcs": ["LSW2"], "payload": ["LSW3"], "uhf-transceiver": ["INH-4"],
             "antenna-release": ["INH-5"], "heater": ["LSW5"], "sensors": ["LSW6"]}

HW_A_INHIBITS = {"id": "hw-a.h2", "sources": {"battery": [], "solar": []}, "common": ["INH-3", "INH-1", "INH-2"], "branches": _BRANCHES}
HW_A_INHIBITS_H0_DRAFT = {"id": "hw-a.h0-draft", "sources": {"battery": ["INH-3"], "solar": []}, "common": ["INH-1", "INH-2"], "branches": _BRANCHES}


def configuration(deployment_switches_actuated, rbf_inserted, solar_illuminated, battery_connected, commanded_closed=()):
    return {"deploymentSwitchesActuated": deployment_switches_actuated, "rbfInserted": rbf_inserted, "solarIlluminated": solar_illuminated,
            "batteryConnected": battery_connected, "commandedClosed": frozenset(commanded_closed)}


LAUNCH_CONFIGURATION = configuration(True, False, False, True)


def _device_closed(dev, c, controller_powered):
    if dev in ("INH-1", "INH-2"):
        return not c["deploymentSwitchesActuated"]
    if dev == "INH-3":
        return not c["rbfInserted"]
    sw = "LSW4" if dev == "INH-4" else dev
    return controller_powered and (sw in c["commandedClosed"] or dev in c["commandedClosed"])


def _controller_on(f, mcu, obc):
    return obc if f in ("antenna-release", "uhf-transceiver") else mcu


def _path(t, f, src):
    return t["sources"][src] + t["common"] + t["branches"][f]


def energised(t, c):
    source_on = {"battery": c["batteryConnected"], "solar": c["solarIlluminated"]}

    def reach(f, controller):
        return any(source_on[src] and all(_device_closed(d, c, controller) for d in _path(t, f, src)) for src in ("battery", "solar"))

    mcu = reach("eps-mcu", False)
    obc = mcu and reach("obc", mcu)
    out = {"batteryProtection": True}
    for f in POWERED_FUNCTIONS:
        out[f] = mcu if f == "eps-mcu" else reach(f, _controller_on(f, mcu, obc))
    return out


def open_inhibits(t, f, c):
    on = energised(t, c)
    best = None
    for src in ("battery", "solar"):
        opened = [d for d in _path(t, f, src) if not _device_closed(d, c, _controller_on(f, on["eps-mcu"], on["obc"]))]
        if best is None or len(opened) < len(best):
            best = opened
    return best


def pre_launch_state(antenna_deployed=False, resets=0):
    return {"sinceDeploymentS": None, "deployablesEnabled": False, "transmitEnabled": False, "commanded": [], "antennaDeployed": antenna_deployed,
            "resets": resets}


def launch_safety_step(s, dt, powered, deploy_s=None, transmit_s=None):
    deploy_s = _S["deployableHoldoff"] if deploy_s is None else deploy_s
    transmit_s = _S["transmitHoldoff"] if transmit_s is None else transmit_s
    events = []
    if not powered:
        if s["sinceDeploymentS"] is None:
            return s, events
        events.append({"tS": 0.0, "kind": "pre-launch-reset"})
        return pre_launch_state(s["antennaDeployed"], s["resets"] + 1), events
    t0 = s["sinceDeploymentS"] if s["sinceDeploymentS"] is not None else 0.0
    if s["sinceDeploymentS"] is None:
        events.append({"tS": 0.0, "kind": "deployment"})
    t1 = t0 + dt
    nxt = {**s, "sinceDeploymentS": t1}
    if not s["deployablesEnabled"] and t1 >= deploy_s:
        nxt["deployablesEnabled"] = True
        events.append({"tS": deploy_s - t0, "kind": "deployables-enabled"})
    if not s["transmitEnabled"] and t1 >= transmit_s:
        nxt["transmitEnabled"] = True
        events.append({"tS": transmit_s - t0, "kind": "transmit-enabled"})
    events.sort(key=lambda e: e["tS"])
    return nxt, events


def command_device(s, dev, closed):
    if s["sinceDeploymentS"] is None:
        return s
    if dev == "INH-5" and closed and not s["deployablesEnabled"]:
        return s
    cmd = set(s["commanded"])
    if closed:
        cmd.add(dev)
    else:
        cmd.discard(dev)
    return {**s, "commanded": sorted(cmd), "antennaDeployed": s["antennaDeployed"] or (dev == "INH-5" and closed)}
