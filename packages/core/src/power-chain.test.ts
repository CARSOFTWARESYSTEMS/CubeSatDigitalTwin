import { describe, expect, test } from "vitest";
import { distribution, loadBreakdown, totalLoad } from "./power-chain";
import { applyOverrides, scenarioParameters, simulate } from "./index";
import { REFERENCE_REGULATORS, regulatorPoint } from "./eps/regulator";

describe("power chain (lesson 19)", () => {
  test("the named loads add up to the engine's load power at every sample (nominal, payload-heavy and safe days)", () => {
    for (const p of [scenarioParameters("nominal"), applyOverrides(scenarioParameters("nominal"), { operations: { payloadDuty: 0.8, attitude: "nadir" }, initial: { soc: 0.3 } })]) {
      const r = simulate(p);
      for (const s of r.samples) expect(Math.abs(totalLoad(loadBreakdown(p, s)) - s.loadW), `t=${s.t} ${s.mode}`).toBeLessThan(1e-9);
      expect(r.samples.some((s) => s.mode === "downlink")).toBe(true);
    }
  });
  test("distribution: losses are positive and small, the rails balance, VBAT loads bypass the regulators", () => {
    const b = { obcW: 0.4, epsW: 0.2, adcsW: 0.8, radioW: 4, payloadW: 1.5, heaterW: 0 };
    const d = distribution(b, 7.4);
    expect(d.loadsW).toBeCloseTo(totalLoad(b), 12);
    expect(d.lossW).toBeGreaterThan(0);
    expect(d.efficiency).toBeGreaterThan(0.8); expect(d.efficiency).toBeLessThan(1);
    for (const r of d.rails) if (r.outW > 0) expect(r.inW).toBeCloseTo(regulatorPoint(REFERENCE_REGULATORS[r.id], 7.4, r.outW / REFERENCE_REGULATORS[r.id].vOutV).pInW, 12);
    const radio = d.channels.find((c) => c.id === "LSW4")!;
    expect(radio.rail).toBe("VBAT"); expect(radio.currentA).toBeCloseTo(4 / 7.4, 12);
  });
});

describe("engine bus balance (lesson 19's instantaneous diagram)", () => {
  test("at every sample: bus + discharge = served + charge + curtailed; pv − bus = converter heat", () => {
    const r = simulate(scenarioParameters("nominal"));
    let worst = 0, worstConv = 0;
    for (const s of r.samples) {
      worst = Math.max(worst, Math.abs(s.busW + s.dischargeW - s.servedW - s.chargeW - s.curtailedW));
      worstConv = Math.max(worstConv, Math.abs(s.pvW - s.busW - s.converterHeatW));
    }
    expect(worst).toBeLessThan(1e-9);
    expect(worstConv).toBeLessThan(1e-9);
    expect(Math.abs(r.ledger.electricalResidualJ)).toBeLessThan(1e-6);
  });
});
