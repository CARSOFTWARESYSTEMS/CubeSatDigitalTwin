// Power distribution and protection (spec/models/distribution.md): regulators against the
// switching model, load-switch limit/trip/latch/retry, inrush, inhibit counts (CDS 2.3.1–2.3.8)
// and the pre-launch reset with the hold-off timers (CDS 2.3.2.4, 2.4.4, 2.4.5).
import { describe, expect, it } from "vitest";
import { referenceMission } from "../reference";
import { buckSteadyStatePeriod, resistorLoad, totalLoss } from "./buck";
import {
  type DeviceId, HAZARDS, HW_A_INHIBITS, HW_A_INHIBITS_H0_DRAFT, LAUNCH_CONFIGURATION, POWERED_FUNCTIONS, REQUIRED_INHIBITS, type SafetyConfiguration,
  commandDevice, energised, launchSafetyStep, openInhibits, preLaunchState,
} from "./inhibits";
import { LOAD_SWITCHES, LSW_IDS, type LswId, inrushPeakA, loadSwitchStep, initialLoadSwitch, runLoadSwitch, switchOperatingPoint } from "./load-switch";
import { MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS, REFERENCE_REGULATORS, regulatorMap, regulatorPoint } from "./regulator";

const close = (actual: number, expected: number, tol: { rel?: number; abs?: number }, what: string) => {
  const limit = Math.max(tol.abs ?? 0, (tol.rel ?? 0) * Math.abs(expected));
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected} (limit ${limit})`).toBeLessThanOrEqual(limit);
};

describe("rail regulators", () => {
  it("close their power balance: P_in = P_out + losses + quiescent (1e-12)", () => {
    for (const r of Object.values(REFERENCE_REGULATORS)) {
      for (const v of [6, 7.4, 8.4]) {
        for (const i of [0.005, 0.12, 0.5, 1.5]) {
          const p = regulatorPoint(r, v, i);
          close(p.pInW, p.pOutW + totalLoss(p.losses) - p.losses.outputPathJ + p.quiescentW, { rel: 1e-12 }, `${r.id} ${v} V ${i} A`);
          close(p.pOutW, r.vOutV * i, { rel: 1e-12 }, "output power");
        }
      }
    }
  });
  it("agree with the switching model: mean output within 0.5 % of the set point, efficiency within 0.5 pp", () => {
    for (const [id, v, i] of [["5V", 7.2, 0.5], ["3V3", 8.4, 1.0], ["5V", 6.0, 1.5], ["3V3", 6.6, 0.2]] as const) {
      const r = REFERENCE_REGULATORS[id];
      const av = regulatorPoint(r, v, i);
      const sw = buckSteadyStatePeriod(r.converter, { kind: "voltage", vV: v, rOhm: 0 }, resistorLoad(r.vOutV / i), av.duty);
      close(sw.meanVOutV, r.vOutV, { rel: 0.005 }, `${id} ${v} V ${i} A mean v_out`);
      const T = 1 / r.converter.fswHz;
      close(sw.loadJ / (sw.sourceJ + sw.losses.gateDriveJ), av.converter.efficiency, { abs: 0.005 }, `${id} efficiency`);
      close(sw.loadJ / T, av.pOutW, { rel: 0.01 }, `${id} output power`);
    }
  });
  it("efficiency map: rises from light load (forced PWM), peaks between 0.2 and 0.75 A, falls at high load and with input voltage", () => {
    for (const r of Object.values(REFERENCE_REGULATORS)) {
      const m = regulatorMap(r, MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS);
      for (const [k, row] of m.efficiency.entries()) {
        expect(row[0]!, "5 mA").toBeLessThan(0.5);
        const peak = row.indexOf(Math.max(...row));
        expect(MAP_LOAD_CURRENTS[peak]!).toBeGreaterThanOrEqual(0.2);
        expect(MAP_LOAD_CURRENTS[peak]!).toBeLessThanOrEqual(0.75);
        for (let j = 1; j <= peak; j++) expect(row[j]!).toBeGreaterThan(row[j - 1]!);
        for (let j = peak + 1; j < row.length; j++) expect(row[j]!).toBeLessThan(row[j - 1]!);
        if (k > 0) row.forEach((e, j) => expect(e, `${r.id} at ${MAP_LOAD_CURRENTS[j]} A`).toBeLessThan(m.efficiency[k - 1]![j]!));
        expect(Math.max(...row)).toBeLessThan(0.97);
        row.forEach((e, j) => close(e, regulatorPoint(r, MAP_INPUT_VOLTAGES[k]!, MAP_LOAD_CURRENTS[j]!).efficiency, { abs: 0 }, "map = point"));
      }
    }
  });
});

describe("load switches", () => {
  const P = LOAD_SWITCHES;
  it("operating point: R_on drop under nominal load, constant current in limit, zero output into a short", () => {
    const ok = switchOperatingPoint(P.LSW3, 5, 5 / 0.3);
    close(ok.iA, 5 / (P.LSW3.rOnOhm + 5 / 0.3), { rel: 1e-15 }, "I");
    close(ok.vOutV, 5 - ok.iA * P.LSW3.rOnOhm, { rel: 1e-15 }, "V_out");
    expect(ok.limited).toBe(false);
    expect(switchOperatingPoint(P.LSW3, 5, 2)).toEqual({ limited: true, iA: P.LSW3.limitA, vOutV: P.LSW3.limitA * 2 });
    expect(switchOperatingPoint(P.LSW3, 5, 0)).toEqual({ limited: true, iA: P.LSW3.limitA, vOutV: 0 });
    expect(switchOperatingPoint(P.LSW3, 5, Infinity)).toEqual({ limited: false, iA: 0, vOutV: 5 });
  });
  it("latch-off channel (LSW3): trips exactly one fault delay after the overload, stays off with the flag set, resets on an enable toggle", () => {
    const run = runLoadSwitch(P.LSW3, {
      durationS: 1, dtS: 1e-3, railV: () => 5,
      command: (t) => !(t >= 0.5 && t < 0.6),
      loadOhm: (t) => (t >= 0.1 && t < 0.3 ? 2 : 5 / 0.3),
    });
    const kinds = run.events.map((e) => e.kind);
    expect(kinds).toEqual(["on", "current-limit", "trip-latched", "off", "on"]);
    close(run.events[1]!.tS, 0.1, { abs: 1e-12 }, "limit starts");
    close(run.events[2]!.tS, 0.1 + P.LSW3.faultDelayS, { abs: 1e-12 }, "trip time");
    for (const s of run.samples.filter((x) => x.tS > 0.11 && x.tS <= 0.5)) expect([s.mode, s.iA, s.fault]).toEqual(["tripped", 0, true]);
    const last = run.samples.at(-1)!;
    expect([last.mode, last.fault]).toEqual(["on", false]);
    close(run.ledger.railJ, run.ledger.switchJ + run.ledger.loadJ, { rel: 1e-12 }, "energy");
  });
  it("auto-retry channel (LSW1): retries every fault delay + retry period under a short and recovers when the short clears", () => {
    const run = runLoadSwitch(P.LSW1, { durationS: 1.2, dtS: 1e-3, railV: () => 3.3, command: () => true, loadOhm: (t) => (t < 0.6 ? 0 : 3.3 / 0.12) });
    const trips = run.events.filter((e) => e.kind === "trip-retry").map((e) => e.tS);
    const period = P.LSW1.faultDelayS + P.LSW1.retryS;
    expect(trips.length).toBe(3);
    trips.forEach((t, k) => close(t, P.LSW1.faultDelayS + k * period, { abs: 1e-12 }, `trip ${k}`));
    const cleared = run.events.find((e) => e.kind === "fault-cleared")!;
    close(cleared.tS, 3 * period, { abs: 1e-12 }, "recovery at the retry after the short clears");
    expect(run.state).toMatchObject({ mode: "on", fault: false, trips: 3 });
  });
  it("an overload shorter than the fault delay is limited but does not trip", () => {
    let st = loadSwitchStep(P.LSW2, initialLoadSwitch(), true, 5, 5 / 0.16, 0.01).state;
    const over = loadSwitchStep(P.LSW2, st, true, 5, 1, 0.005);
    expect(over.state.mode).toBe("limiting");
    st = loadSwitchStep(P.LSW2, over.state, true, 5, 5 / 0.16, 0.01).state;
    expect([st.mode, st.trips, st.fault]).toEqual(["on", 0, false]);
  });
  it("inrush (linear soft start) of every channel at its nominal load and the highest rail voltage stays below its limit", () => {
    const m = referenceMission();
    const rail = { "3V3": 3.3, "5V": 5, VBAT: 8.4 } as const;
    const nominalW: Record<LswId, number> = {
      LSW1: m.loads.obc, LSW2: m.loads.adcsPointing, LSW3: m.loads.payload, LSW4: m.loads.radioTransmit, LSW5: m.thermal.heaterPower, LSW6: 0,
    };
    for (const id of LSW_IDS) {
      const p = P[id];
      const v = rail[p.rail];
      // The VBAT loads are specified at 7.2 V (architecture §5.3); a resistive equivalent at 8.4 V is the worst case.
      const r = nominalW[id] > 0 ? (p.rail === "VBAT" ? 7.2 : v) ** 2 / nominalW[id] : Infinity;
      const peak = inrushPeakA(p, v, r);
      close(peak, (p.loadCapF * v) / p.softStartS + (r === Infinity ? 0 : v / r), { rel: 1e-15 }, `${id} formula`);
      expect(peak, `${id} inrush`).toBeLessThan(p.limitA);
    }
  });
});

describe("inhibits (CDS Rev 14.1 §2.3)", () => {
  const all: DeviceId[] = ["LSW1", "LSW2", "LSW3", "LSW4", "LSW5", "LSW6", "INH-4", "INH-5"];
  const configs = (): SafetyConfiguration[] => {
    const out: SafetyConfiguration[] = [];
    for (const deploymentSwitchesActuated of [true, false])
      for (const rbfInserted of [true, false])
        for (const solarIlluminated of [true, false])
          for (const batteryConnected of [true, false])
            for (const cmd of [[], all]) out.push({ deploymentSwitchesActuated, rbfInserted, solarIlluminated, batteryConnected, commandedClosed: new Set(cmd as DeviceId[]) });
    return out;
  };
  it("launch configuration: no powered function is energised, the battery protection is (2.3.1, 2.3.1.2, 2.3.6)", () => {
    for (const t of [HW_A_INHIBITS, HW_A_INHIBITS_H0_DRAFT]) {
      const on = energised(t, LAUNCH_CONFIGURATION);
      for (const f of POWERED_FUNCTIONS) expect(on[f], `${t.id} ${f}`).toBe(false);
      expect(on.batteryProtection).toBe(true);
    }
  });
  it("at least three independent inhibits against RF transmission (2.3.7) and deployable release (2.3.8)", () => {
    expect(REQUIRED_INHIBITS).toBe(3);
    expect(openInhibits(HW_A_INHIBITS, HAZARDS["RF transmission"], LAUNCH_CONFIGURATION)).toEqual(["INH-1", "INH-2", "INH-4"]);
    expect(openInhibits(HW_A_INHIBITS, HAZARDS["Deployable release"], LAUNCH_CONFIGURATION)).toEqual(["INH-1", "INH-2", "INH-5"]);
    // Even with the software commands set (a failed or premature command), the deployment switches and
    // the unpowered controllers keep every inhibit open in the dispenser.
    const commanded = { ...LAUNCH_CONFIGURATION, commandedClosed: new Set(all) };
    for (const f of Object.values(HAZARDS)) expect(openInhibits(HW_A_INHIBITS, f, commanded).length).toBeGreaterThanOrEqual(REQUIRED_INHIBITS);
  });
  it("the RBF cuts all power to the satellite in every other state, sunlight included (2.3.5)", () => {
    for (const c of configs().filter((x) => x.rbfInserted)) {
      const on = energised(HW_A_INHIBITS, c);
      for (const f of POWERED_FUNCTIONS) expect(on[f], `${f} ${JSON.stringify({ ...c, commandedClosed: [...c.commandedClosed] })}`).toBe(false);
    }
  });
  it("review finding: with the H0 draft's RBF in the battery path, an illuminated array powers the EPS MCU with the RBF inserted", () => {
    const ground: SafetyConfiguration = { deploymentSwitchesActuated: false, rbfInserted: true, solarIlluminated: true, batteryConnected: true, commandedClosed: new Set() };
    expect(energised(HW_A_INHIBITS_H0_DRAFT, ground)["eps-mcu"]).toBe(true);
    expect(energised(HW_A_INHIBITS, ground)["eps-mcu"]).toBe(false);
  });
  it("on orbit: the EPS MCU runs; loads follow their commands; the antenna release needs the OBC", () => {
    const orbit = (cmd: DeviceId[]): SafetyConfiguration => ({ deploymentSwitchesActuated: false, rbfInserted: false, solarIlluminated: false, batteryConnected: true, commandedClosed: new Set(cmd) });
    expect(energised(HW_A_INHIBITS, orbit([]))).toMatchObject({ "eps-mcu": true, obc: false, "uhf-transceiver": false });
    expect(energised(HW_A_INHIBITS, orbit(["INH-5", "INH-4"]))).toMatchObject({ obc: false, "antenna-release": false, "uhf-transceiver": false });
    expect(energised(HW_A_INHIBITS, orbit(["LSW1", "INH-5", "INH-4"]))).toMatchObject({ obc: true, "antenna-release": true, "uhf-transceiver": true });
    // A timer is not an inhibit (2.3.7.2): on orbit before the hold-off only INH-4 stands between power and RF.
    expect(openInhibits(HW_A_INHIBITS, "uhf-transceiver", orbit(["LSW1"]))).toEqual(["INH-4"]);
  });
});

describe("launch safety: hold-off timers and the pre-launch reset", () => {
  const run = (powered: (t: number) => boolean, durationS: number, dt: number, actions: (t: number, s: ReturnType<typeof preLaunchState>) => ReturnType<typeof preLaunchState> = (_t, s) => s) => {
    let s = preLaunchState();
    const events: { tS: number; kind: string }[] = [];
    for (let k = 0; k * dt < durationS - 1e-9; k++) {
      const t = k * dt;
      s = actions(t, s);
      const r = launchSafetyStep(s, dt, powered(t));
      s = r.state;
      for (const e of r.events) events.push({ tS: t + e.tS, kind: e.kind });
    }
    return { s, events };
  };
  it("deployables wait 30 min (2.4.4) and transmission 45 min (2.4.5) after deployment, at exact times", () => {
    const { events, s } = run(() => true, 3600, 7);
    expect(events.map((e) => e.kind)).toEqual(["deployment", "deployables-enabled", "transmit-enabled"]);
    close(events[1]!.tS, 1800, { abs: 1e-9 }, "deployables");
    close(events[2]!.tS, 2700, { abs: 1e-9 }, "transmit");
    expect([s.deployablesEnabled, s.transmitEnabled]).toEqual([true, true]);
  });
  it("burn-wire commands are refused before the hold-off; a deployment-switch toggle resets to the pre-launch state (2.3.2.4)", () => {
    const toggleAt = 2000;
    const { events, s } = run(
      (t) => !(t >= toggleAt && t < toggleAt + 1),
      2000 + 1 + 3000,
      0.5,
      (t, st) => {
        if (t === 100) return commandDevice(commandDevice(st, "LSW1", true), "INH-5", true);
        if (t === 1900) return commandDevice(st, "INH-5", true);
        return st;
      },
    );
    const kinds = events.map((e) => e.kind);
    expect(kinds).toEqual(["deployment", "deployables-enabled", "pre-launch-reset", "deployment", "deployables-enabled", "transmit-enabled"]);
    close(events[4]!.tS, toggleAt + 1 + 1800, { abs: 1e-9 }, "deployables timer restarted");
    close(events[5]!.tS, toggleAt + 1 + 2700, { abs: 1e-9 }, "transmit timer restarted");
    expect(s.commanded, "commands cleared by the reset").toEqual([]);
    expect(s.antennaDeployed, "the antenna stays deployed (physical state)").toBe(true);
    expect(s.resets).toBe(1);
  });
  it("before the hold-off the burn-wire command has no effect", () => {
    let s = launchSafetyStep(preLaunchState(), 100, true).state;
    s = commandDevice(s, "INH-5", true);
    expect([s.commanded, s.antennaDeployed]).toEqual([[], false]);
  });
});
