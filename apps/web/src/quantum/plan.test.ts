import { describe, expect, it } from "vitest";
import { BASE_W, BEST, ECLIPSE_MIN, EXAMPLE, PERIOD_MIN, PLANS, SUN_W, WORKING } from "./plan";

const of = (s: string) => PLANS.find((p) => p.on.map(Number).join("") === s)!;

describe("the four-slot energy question of the Quantum Lab", () => {
  it("takes its orbit and power from the engine", () => {
    expect(PERIOD_MIN).toBeCloseTo(94.7, 0); expect(ECLIPSE_MIN).toBeCloseTo(35.8, 0);
    expect(SUN_W).toBeGreaterThan(5); expect(SUN_W).toBeLessThan(8); expect(BASE_W).toBeCloseTo(1.7, 6);
  });
  it("checks every plan once", () => { expect(PLANS).toHaveLength(2 ** EXAMPLE.slots); expect(new Set(PLANS.map((p) => p.bits)).size).toBe(16); expect(WORKING).toBe(PLANS.filter((p) => p.end >= 0.5).length); });
  it("uses more energy with every further slot", () => { for (const p of PLANS) for (let i = 0; i < 4; i++) if (!p.on[i]) expect(PLANS[p.bits | (1 << i)]!.end).toBeLessThan(p.end); });
  it("shows that the place of a slot matters, not only the number", () => { expect(of("1100").works).toBe(true); expect(of("0011").works).toBe(false); expect(of("1100").count).toBe(of("0011").count); expect(BEST).toBe(of("1100")); });
  it("finds no plan with three slots that can be repeated", () => { for (const p of PLANS) if (p.count > 2) expect(p.works).toBe(false); });
});
