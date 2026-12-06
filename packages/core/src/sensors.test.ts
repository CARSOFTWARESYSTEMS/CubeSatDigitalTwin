import { describe, expect, test } from "vitest";
import { adcCode, aliasFrequency, codeVoltage, dividerResistance, dividerVoltage, i2cTransactionTime, measureTemperature, ntcResistance, ntcTemperature, T25_K } from "./sensors";

const P = { r25Ohm: 10000, betaK: 3435, rFixedOhm: 10000, vRefV: 3.3, adcBits: 12 };

describe("sensor chain", () => {
  test("beta model: R(25 °C) = R25 and the inverse is exact", () => {
    expect(ntcResistance(T25_K, P)).toBe(10000);
    for (const t of [233.15, 273.15, 323.15, 358.15]) expect(Math.abs(ntcTemperature(ntcResistance(t, P), P) - t)).toBeLessThan(1e-9);
    expect(ntcResistance(273.15, P)).toBeGreaterThan(ntcResistance(323.15, P)); // NTC: resistance falls as it warms
  });
  test("divider and its inverse; 25 °C sits at mid-scale with equal resistors", () => {
    expect(dividerVoltage(10000, P)).toBeCloseTo(1.65, 12);
    expect(dividerResistance(dividerVoltage(4321, P), P)).toBeCloseTo(4321, 8);
  });
  test("ADC: clamps, rounds, and the quantisation error is at most half an LSB in voltage", () => {
    expect(adcCode(-1, P)).toBe(0);
    expect(adcCode(10, P)).toBe(4095);
    for (const v of [0.1, 1.0, 1.65, 2.9]) expect(Math.abs(codeVoltage(adcCode(v, P), P) - v)).toBeLessThanOrEqual(3.3 / 4095 / 2 + 1e-15);
  });
  test("end to end: error within one temperature LSB; more bits, smaller LSB", () => {
    for (const tC of [-20, 0, 25, 60]) {
      const m = measureTemperature(tC + 273.15, P);
      expect(Math.abs(m.errorK)).toBeLessThanOrEqual(m.lsbK);
    }
    expect(measureTemperature(298.15, { ...P, adcBits: 8 }).lsbK).toBeGreaterThan(measureTemperature(298.15, P).lsbK * 10);
  });
  test("I²C timing and aliasing", () => {
    expect(i2cTransactionTime(5, 100000)).toBeCloseTo(48e-5, 12);
    // a 94.6-minute orbital cycle sampled every 60 minutes appears with a period of about 164 minutes
    const f = 1 / (94.6 * 60), fs = 1 / 3600;
    expect(1 / aliasFrequency(f, fs) / 60).toBeGreaterThan(160);
    expect(1 / aliasFrequency(f, fs) / 60).toBeLessThan(168);
    expect(aliasFrequency(f, 1 / 60)).toBeCloseTo(f, 15); // fast sampling: no aliasing
  });
});
