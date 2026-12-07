import { describe, expect, test } from "vitest";
import { scenarioParameters } from "./reference";
import { simulate, type SimulationResult } from "./simulate";
import { batteryCapacity } from "./battery";
import { FAULTS, PLANS, faultById, periodOf, propagation, safeModeLoadW, survival, survivalBound, survivalParameters, type FaultId, type PlanId } from "./survival";

const BASE = scenarioParameters("nominal");
const cache = new Map<string, SimulationResult>();
const run = (plan: PlanId, fault: FaultId): SimulationResult => {
  const k = `${plan}/${fault}`;
  if (!cache.has(k)) cache.set(k, simulate(survivalParameters(BASE, plan, fault)));
  return cache.get(k)!;
};

describe("survival.ts (lesson 21)", () => {
  test("every plan × fault is a valid 50-orbit mission and changes only what it says", () => {
    const T = periodOf(BASE);
    for (const pl of PLANS) for (const f of FAULTS) {
      const p = survivalParameters(BASE, pl.id, f.id);
      expect(p.simulation.duration).toBeCloseTo(50 * T, 6);
    }
    const ref = (f: FaultId) => survivalParameters(BASE, "reference", f);
    expect(ref("array-string").solar.cellAreaPerLongFace).toBeCloseTo(0.75 * BASE.solar.cellAreaPerLongFace, 12);
    expect(ref("battery-capacity").initial.soh).toBe(0.5);
    expect(ref("heater-stuck").thermal.heaterEnabled).toBe(true);
    expect(ref("payload-stuck").operations.payloadDuty).toBe(1);
    expect(ref("transmitter-stuck").loads.radioReceive).toBeCloseTo(BASE.loads.radioReceive + BASE.loads.radioTransmit, 12);
    expect(ref("transmitter-stuck").operations.passesPerDay).toBe(0);
    expect(ref("adcs-nadir").operations.safeAttitude).toBe("nadir");
    // the plan's own settings survive a fault that does not touch them
    expect(survivalParameters(BASE, "nadir-early-safe", "battery-capacity").operations.safeEntrySoc).toBe(0.5);
  });

  test("eclipse ledger: 50 equal eclipses, each closing against the engine's battery and bus", () => {
    const r = run("reference", "none");
    const s = survival(r);
    const full = s.eclipses.filter((e) => e.complete);
    expect(full.length).toBeGreaterThanOrEqual(49);
    for (const e of full) expect(Math.abs(e.endS - e.startS - s.meanEclipseS)).toBeLessThan(1);
    const capWh = batteryCapacity(r.params).effectiveJ / 3600;
    for (const e of full) {
      // battery: energy leaves at discharge / η_d; bus: in eclipse the battery carries the load
      expect(Math.abs(e.storedWh + e.dischargeWh / r.params.battery.dischargeEfficiency)).toBeLessThan(1e-9 * capWh);
      expect(Math.abs(e.servedWh - e.busWh - e.dischargeWh)).toBeLessThan(1e-9 * capWh);
      expect(Math.abs(e.dod * capWh + e.storedWh)).toBeLessThan(1e-9 * capWh);
    }
  });

  test("the safe-mode survival bound, from the parameters alone, holds in every run that does not brown out", () => {
    let tightest = Infinity;
    for (const pl of PLANS) for (const f of FAULTS) {
      const r = run(pl.id, f.id), s = survival(r);
      if (s.verdict !== "safe-recovers" && s.verdict !== "safe-holds") continue;
      const bound = survivalBound(r.params, s.meanEclipseS);
      expect(s.minSoc).toBeGreaterThanOrEqual(bound - 1e-9);
      tightest = Math.min(tightest, s.minSoc - bound);
    }
    expect(tightest).toBeLessThan(0.05); // the bound is a useful design number, not a loose one
  }, 120_000); // ~8 s alone; the full parallel suite can stretch it past the 30 s default

  test("verdicts: the reference plan survives every fault but a stuck transmitter; unmet power only at the battery floor", () => {
    for (const f of FAULTS) {
      const s = survival(run("reference", f.id));
      expect(s.verdict, f.id).toBe(f.id === "transmitter-stuck" ? "brownout" : "survives");
    }
    expect(survival(run("nadir-science", "none")).verdict).toBe("safe-recovers");
    const b = run("reference", "transmitter-stuck");
    for (const x of b.samples) if (x.unmetW > 1e-9) expect(x.soc).toBeLessThanOrEqual(b.params.battery.socMin + 1e-6);
    // the stuck transmitter defeats safe mode: its safe-mode orbits still lose energy
    expect(survival(b).batteryWhPerSafeOrbit).toBeLessThan(0);
  });

  test("a fault never raises the minimum SOC; early thresholds keep every survivable case above 45 %", () => {
    for (const pl of PLANS) {
      const none = survival(run(pl.id, "none")).minSoc;
      for (const f of FAULTS) expect(survival(run(pl.id, f.id)).minSoc, `${pl.id}/${f.id}`).toBeLessThanOrEqual(none + 1e-9);
    }
    for (const f of FAULTS) {
      const s = survival(run("nadir-early-safe", f.id));
      if (s.verdict !== "brownout") expect(s.minSoc, f.id).toBeGreaterThan(0.45);
    }
  });

  test("propagation is measured against the same plan without the fault", () => {
    const n = survival(run("reference", "none"));
    const heater = propagation(faultById("heater-stuck"), survival(run("reference", "heater-stuck")), n);
    const T = run("reference", "none").metrics.periodS;
    // a 1 W heater on all orbit adds heaterPower × T of load per orbit (the safe-mode load includes it too)
    const added = survival(run("reference", "heater-stuck")).loadWhPerOrbit - n.loadWhPerOrbit;
    expect(added).toBeCloseTo((BASE.thermal.heaterPower * T) / 3600, 2);
    expect(heater.find((x) => x.layer === "Loads")!.state).toBe("degraded");
    const string = propagation(faultById("array-string"), survival(run("reference", "array-string")), n);
    expect(string.find((x) => x.layer === "Generation")!.state).toBe("degraded");
    const tx = propagation(faultById("transmitter-stuck"), survival(run("reference", "transmitter-stuck")), n);
    expect(tx.at(-1)!.state).toBe("lost");
    expect(safeModeLoadW(survivalParameters(BASE, "reference", "heater-stuck"))).toBeCloseTo(safeModeLoadW(BASE) + BASE.thermal.heaterPower, 12);
  });
});
