import { describe, expect, test } from "vitest";
import { constantCurrentDischarge, energyFraction, storedEnergyWh } from "./battery-lab";
import { REFERENCE_CELL_ECM, ocvAt } from "./eps/battery-ecm";

const P = REFERENCE_CELL_ECM;

describe("battery laboratory (lesson 16)", () => {
  test("constant-current discharge: ledger closes, charge counted exactly, cut-off reached", () => {
    const r = constantCurrentDischarge(P, P.capacityAh * 0.5, 2.5);
    expect(r.reachedCutoff).toBe(true);
    expect(Math.abs(r.residualWh)).toBeLessThan(1e-9);
    expect(r.deliveredAh).toBeCloseTo((1 - r.endSoc) * P.capacityAh, 9);
    expect(r.deliveredWh).toBeLessThan(r.chemicalWh);
  });
  test("higher C-rates deliver less charge and less energy, and lose more to heat", () => {
    const runs = [0.2, 0.5, 1, 2].map((c) => constantCurrentDischarge(P, P.capacityAh * c, 2.5));
    for (let k = 1; k < runs.length; k++) {
      expect(runs[k]!.deliveredWh).toBeLessThan(runs[k - 1]!.deliveredWh);
      expect(runs[k]!.deliveredAh).toBeLessThan(runs[k - 1]!.deliveredAh + 1e-9);
      expect(runs[k]!.heatWh / runs[k]!.chemicalWh).toBeGreaterThan(runs[k - 1]!.heatWh / runs[k - 1]!.chemicalWh);
    }
  });
  test("charge SOC and energy SOC differ: OCV rises with SOC, so 80 % of the charge holds less than 80 % of the energy", () => {
    expect(energyFraction(P, 1)).toBeCloseTo(1, 12);
    expect(energyFraction(P, 0)).toBe(0);
    expect(energyFraction(P, 0.8)).toBeLessThan(0.8); // the top 20 % of charge sits at the highest voltage
    expect(energyFraction(P, 0.8)).toBeGreaterThan(0.75);
    expect(energyFraction(P, 0.2)).toBeLessThan(0.2);
  });
  test("full cell energy ≈ Q × mean OCV; the 2S pack ≈ 20 Wh (L1 nominal)", () => {
    const full = storedEnergyWh(P, 1);
    let mean = 0; for (let k = 0; k < 1000; k++) mean += ocvAt(P.ocv, (k + 0.5) / 1000) / 1000;
    expect(full).toBeCloseTo(P.capacityAh * mean, 3);
    expect(2 * full).toBeGreaterThan(19); expect(2 * full).toBeLessThan(21.5);
  });
});
