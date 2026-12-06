import { describe, expect, test } from "vitest";
import { dataBudget, margin, massWithGrowth } from "./budgets";

describe("budgets", () => {
  test("margin is relative to the requirement", () => {
    expect(margin(12, 10)).toBeCloseTo(0.2, 15);
    expect(margin(8, 10)).toBeCloseTo(-0.2, 15);
    expect(() => margin(1, 0)).toThrow();
  });
  test("data budget: a hand-computed day", () => {
    // 20 kbit/s payload 30 % of the time + 200 bit/s housekeeping; 9.6 kbit/s × 0.7 × 4 passes × 600 s
    const d = dataBudget({ payloadRateBps: 20000, payloadDuty: 0.3, housekeepingRateBps: 200, downlinkRateBps: 9600, protocolEfficiency: 0.7, passesPerDay: 4, passDurationS: 600 });
    expect(d.generatedBitsPerDay).toBe((20000 * 0.3 + 200) * 86400); // 535.68 Mbit
    expect(d.downlinkBitsPerDay).toBeCloseTo(9600 * 0.7 * 2400, 6); // 16.128 Mbit
    expect(d.margin).toBeLessThan(0);
    expect(d.backlogBitsPerDay).toBeCloseTo(d.generatedBitsPerDay - d.downlinkBitsPerDay, 3);
  });
  test("data budget refuses impossible inputs", () => {
    expect(() => dataBudget({ payloadRateBps: 1, payloadDuty: 1.5, housekeepingRateBps: 0, downlinkRateBps: 1, protocolEfficiency: 1, passesPerDay: 1, passDurationS: 1 })).toThrow();
    expect(() => dataBudget({ payloadRateBps: -1, payloadDuty: 0, housekeepingRateBps: 0, downlinkRateBps: 1, protocolEfficiency: 1, passesPerDay: 1, passDurationS: 1 })).toThrow();
  });
  test("mass with growth applies the allowance by basis", () => {
    const r = massWithGrowth([{ massG: 100, basis: "published" }, { massG: 200, basis: "estimate" }], { published: 0.05, estimate: 0.2 });
    expect(r.baseG).toBe(300);
    expect(r.withGrowthG).toBeCloseTo(105 + 240, 12);
  });
});

describe("addPointMass", () => {
  test("lever rule and limits", async () => {
    const { addPointMass } = await import("./budgets");
    const r = addPointMass({ massKg: 1, comMm: [0, 0, 0] }, 1, [0, 0, 100]);
    expect(r.massKg).toBe(2);
    expect(r.comMm[2]).toBe(50);
    expect(addPointMass({ massKg: 2, comMm: [10, 0, -5] }, 0, [99, 99, 99]).comMm).toEqual([10, 0, -5]);
    expect(() => addPointMass({ massKg: 0, comMm: [0, 0, 0] }, 1, [0, 0, 0])).toThrow();
  });
});
