import { describe, expect, test } from "vitest";
import { runEstimators, socFromOcv, stepResponse, type ProfileSegment } from "./ecm-estimation";
import { REFERENCE_CELL_ECM, cellTerminalVoltage, ocvAt } from "./eps/battery-ecm";

const P = REFERENCE_CELL_ECM;
const profile = (minutes: number): ProfileSegment[] => Array.from({ length: minutes }, (_, k) => k % 10 === 3 ? { durationS: 60, currentA: 1.6, label: "transmit" } : { durationS: 60, currentA: 0.45, label: "nominal" });

describe("ECM voltage response and SOC estimation (lesson 17)", () => {
  test("a current step drops the voltage by ΔI·R0 at once, then relaxes as I R1 (1 − e^(−t/τ))", () => {
    const r = stepResponse(P, 0.7, 0.4, 1.6, 300, 1);
    const tau = P.r1Ohm * P.c1F;
    const v0 = r[0]!.v;
    const first = r[1]!.v; // after 1 s: R0 jump + a little RC
    const rc1 = (1.6 - 0.4) * P.r1Ohm * (1 - Math.exp(-1 / tau));
    expect(v0 - first).toBeGreaterThan((1.6 - 0.4) * P.r0Ohm); // R0 jump plus 1 s of RC and SOC
    expect(v0 - first - (1.6 - 0.4) * P.r0Ohm - rc1).toBeLessThan(2e-3); // the rest is the SOC/OCV change in 1 s
    // after 5 τ the RC part has settled to ΔI R1 (± SOC drift)
    const settled = r[Math.round(5 * tau)]!.v;
    expect(v0 - settled).toBeGreaterThan((1.6 - 0.4) * (P.r0Ohm + P.r1Ohm) * 0.99);
  });
  test("socFromOcv inverts the OCV table", () => {
    for (const s of [0.05, 0.3, 0.62, 0.97]) expect(socFromOcv(P, ocvAt(P.ocv, s))).toBeCloseTo(s, 9);
  });
  test("EKF converges from a 20 % wrong start; coulomb counting keeps its error; voltage lookup is biased under load", () => {
    const run = runEstimators(P, profile(90), { trueStart: { soc: 0.85, v1V: 0 }, assumedSoc: 0.65, dt: 5, seed: 7, sensors: { currentSigmaA: 0.02, currentBiasA: 0.01, voltageSigmaV: 0.005 }, ekfInitialSigma: 0.2 });
    const last = run.at(-1)!;
    expect(Math.abs(last.ekfSoc - last.trueSoc)).toBeLessThan(0.02);
    expect(Math.abs(last.coulombSoc - last.trueSoc)).toBeGreaterThan(0.18); // never corrects its initial error
    const tx = run.filter((x) => x.label === "transmit");
    const bias = tx.reduce((a, x) => a + (x.lookupSoc - x.trueSoc), 0) / tx.length;
    expect(bias).toBeLessThan(-0.03); // under load the terminal voltage reads low → SOC reads low
  });
  test("EKF is consistent: mean NEES after convergence is close to 2 (two states)", () => {
    const run = runEstimators(P, profile(240), { trueStart: { soc: 0.9, v1V: 0 }, assumedSoc: 0.9, dt: 5, seed: 11, sensors: { currentSigmaA: 0.02, currentBiasA: 0, voltageSigmaV: 0.005 }, ekfInitialSigma: 0.02 });
    const tail = run.slice(Math.floor(run.length / 3));
    const mean = tail.reduce((a, x) => a + x.nees, 0) / tail.length;
    expect(mean).toBeGreaterThan(0.5); expect(mean).toBeLessThan(5);
    // and coulomb counting's drift with a bias equals b·t/(3600 Q)
    const biased = runEstimators(P, profile(120), { trueStart: { soc: 0.9, v1V: 0 }, assumedSoc: 0.9, dt: 5, seed: 3, sensors: { currentSigmaA: 0, currentBiasA: 0.05, voltageSigmaV: 0.005 }, ekfInitialSigma: 0.02 });
    const end = biased.at(-1)!;
    expect(end.trueSoc - end.coulombSoc).toBeCloseTo((0.05 * end.tS) / (3600 * P.capacityAh), 9);
    expect(cellTerminalVoltage(P, { soc: 0.5, v1V: 0 }, 0)).toBeCloseTo(ocvAt(P.ocv, 0.5), 12);
  });
});
