import { describe, expect, test } from "vitest";
import { agedCell, arrhenius, monteCarloSoh, percentiles, REFERENCE_AGEING, sohAfter } from "./battery-ageing";
import { REFERENCE_CELL_ECM } from "./eps/battery-ecm";
import { applyOverrides, scenarioParameters, simulate } from "./index";

describe("battery temperature and ageing (lesson 18)", () => {
  test("Arrhenius: 1 at 25 °C, faster when hot, slower when cold", () => {
    expect(arrhenius(25, 50e3)).toBeCloseTo(1, 12);
    expect(arrhenius(35, 50e3)).toBeGreaterThan(1.8); // ≈ ×1.9 per 10 K at 50 kJ/mol
    expect(arrhenius(0, 50e3)).toBeLessThan(0.2);
  });
  test("calendar fade follows √t; cycle fade is linear in cycles; reference values as stated", () => {
    const c = { tC: 25, meanSoc: 0.5, efcPerDay: 0 };
    expect(sohAfter(4 * 100, c).calendar / sohAfter(100, c).calendar).toBeCloseTo(2, 12);
    expect(sohAfter(365, c).calendar).toBeCloseTo(0.03, 12);
    const cyc = { tC: 25, meanSoc: 0.5, efcPerDay: 1 };
    expect(sohAfter(1000, cyc).cycle).toBeCloseTo(0.2, 12);
    expect(sohAfter(2000, cyc).cycle).toBeCloseTo(2 * sohAfter(1000, cyc).cycle, 12);
    expect(sohAfter(365, { ...c, meanSoc: 0.9 }).calendar).toBeGreaterThan(sohAfter(365, c).calendar); // high SOC ages faster
  });
  test("aged and cold cells: less capacity, more resistance", () => {
    const a = agedCell(REFERENCE_CELL_ECM, 0.8, 25), cold = agedCell(REFERENCE_CELL_ECM, 1, -10);
    expect(a.capacityAh).toBeCloseTo(0.8 * REFERENCE_CELL_ECM.capacityAh, 12);
    expect(a.r0Ohm).toBeCloseTo(REFERENCE_CELL_ECM.r0Ohm * (1 + REFERENCE_AGEING.gR * 0.2), 12);
    expect(cold.r0Ohm).toBeGreaterThan(REFERENCE_CELL_ECM.r0Ohm * 2);
    expect(cold.capacityAh).toBeLessThan(REFERENCE_CELL_ECM.capacityAh);
  });
  test("Monte Carlo: reproducible, median near the nominal, spread grows with time", () => {
    const c = { tC: 20, meanSoc: 0.7, efcPerDay: 1.5 };
    expect(monteCarloSoh(730, c, 200, 9)).toEqual(monteCarloSoh(730, c, 200, 9));
    const p1 = percentiles(monteCarloSoh(365, c, 600)), p5 = percentiles(monteCarloSoh(5 * 365, c, 600));
    expect(Math.abs(p1.p50 - sohAfter(365, c).soh)).toBeLessThan(0.01);
    expect(p5.p95 - p5.p5).toBeGreaterThan(p1.p95 - p1.p5);
  });
  test("in the engine, a lower SOH never raises the day's minimum SOC", () => {
    const base = scenarioParameters("nominal");
    const min = (soh: number) => simulate(applyOverrides(base, { initial: { soh } })).metrics.minSoc;
    expect(min(0.8)).toBeLessThanOrEqual(min(1) + 1e-12);
    expect(min(0.6)).toBeLessThanOrEqual(min(0.8) + 1e-12);
  }, 60_000);
});
