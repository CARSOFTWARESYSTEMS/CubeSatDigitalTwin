// Buck MPPT converter (spec/models/buck-mppt.md): analytic CCM checks, switching vs averaged,
// per-period energy closure, ngspice reference circuits, perturb and observe.
import { describe, expect, it } from "vitest";
import ngspice from "../../../../spec/fixtures/ngspice-eps.json";
import {
  type BuckSource, REFERENCE_BUCK, analyticRipple, averagedAtInputVoltage, averagedSteadyState, batteryLoad, buckPeriod,
  buckSteadyStatePeriod, conductionOnly, perturbAndObserve, resistorLoad, totalLoss,
} from "./buck";
import { pvString, referenceCell, stringCurrent, stringMaxima } from "./pv";

const close = (actual: number, expected: number, tol: { rel?: number; abs?: number }, what: string) => {
  const limit = Math.max(tol.abs ?? 0, (tol.rel ?? 0) * Math.abs(expected));
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected} (limit ${limit})`).toBeLessThanOrEqual(limit);
};
const P = REFERENCE_BUCK;
const T = 1 / P.fswHz;
const ideal = (v: number): BuckSource => ({ kind: "voltage", vV: v, rOhm: 0 });
const cell = referenceCell();
const G = 1367;
const uniform = pvString(cell, Array.from({ length: 6 }, () => ({ gWm2: G, tC: 28 })));

describe("ngspice reference circuits (spec/fixtures/ngspice-eps.json)", () => {
  expect(ngspice.independent).toBe(true);
  for (const c of ngspice.cases) {
    it(c.name, () => {
      if (c.kind === "pv-sweep") {
        const s = pvString(cell, (c.inputs as { cells: { gWm2: number; tC: number }[] }).cells);
        for (const pt of (c.expected as { points: { vV: number; iA: number }[] }).points) {
          close(stringCurrent(s, pt.vV), pt.iA, c.tolerance as { abs: number }, `I at ${pt.vV} V`);
        }
        return;
      }
      const inp = c.inputs as { vInV: number; duty: number; vBatV: number };
      const e = c.expected as unknown as Record<string, number>;
      const tol = c.tolerance as { relMean: number; relRipple: number; absEfficiency: number };
      const p = conductionOnly(P);
      const sw = buckSteadyStatePeriod(p, ideal(inp.vInV), batteryLoad(inp.vBatV), inp.duty);
      const av = averagedSteadyState(p, ideal(inp.vInV), batteryLoad(inp.vBatV), inp.duty);
      for (const [name, m] of [["switching", { iL: sw.meanILA, vo: sw.meanVOutV, eff: sw.loadJ / sw.sourceJ }], ["averaged", { iL: av.state.iLA, vo: av.vOutV, eff: av.efficiency }]] as const) {
        close(m.iL, e.meanILA!, { rel: tol.relMean }, `${name} mean i_L`);
        close(m.vo, e.meanVOutV!, { rel: tol.relMean }, `${name} mean v_out`);
        close(m.eff, e.efficiency!, { abs: tol.absEfficiency }, `${name} efficiency`);
      }
      close(sw.iLMaxA - sw.iLMinA, e.rippleA!, { rel: tol.relRipple }, "switching i_L ripple");
      close(av.rippleA, e.rippleA!, { rel: tol.relRipple }, "averaged i_L ripple");
      close(sw.vOutMaxV - sw.vOutMinV, e.rippleV!, { rel: tol.relRipple }, "switching v_out ripple");
    });
  }
});

describe("switching model", () => {
  it("inductor ripple within 2 % of V_in·D(1 − D)/(L f_sw) in CCM; capacitive output ripple within 2 % of ΔI/(8 f C)", () => {
    // ESR 0 and a resistive load (R ≫ 1/(2π f C)) so the analytic capacitor formula applies.
    const p = { ...conductionOnly(P), esrOhm: 0 };
    for (const [vin, d, r] of [[14.5, 0.5, 6], [16, 0.4, 5], [12, 0.65, 8]] as const) {
      const sw = buckSteadyStatePeriod(p, ideal(vin), resistorLoad(r), d);
      const a = analyticRipple(p, vin, d);
      close(sw.iLMaxA - sw.iLMinA, a.rippleA, { rel: 0.02 }, `ΔI_L at ${vin} V, D ${d}`);
      close(sw.vOutMaxV - sw.vOutMinV, a.rippleV, { rel: 0.02 }, `ΔV_out at ${vin} V, D ${d}`);
      expect(sw.iLMinA, "CCM").toBeGreaterThan(0);
    }
  });
  it("energy per period closes: input = output + losses + Δstored within 1e-6 relative", () => {
    const cases: [BuckSource, number][] = [[ideal(14.5), 0.52], [{ kind: "voltage", vV: 15, rOhm: 0.5 }, 0.5], [{ kind: "pv", string: uniform }, 0.5]];
    for (const [src, d] of cases) {
      const r = buckPeriod(P, src, batteryLoad(7.4), d, averagedSteadyState(P, src, batteryLoad(7.4), d).state);
      expect(Math.abs(r.residualJ) / r.sourceJ, src.kind).toBeLessThan(1e-6);
    }
  });
  it("averaged and switching means agree within 0.5 % (full losses, ideal and PV sources)", () => {
    for (const [src, d] of [[ideal(14.5), 0.52], [ideal(16), 0.47], [{ kind: "pv", string: uniform }, 0.5]] as [BuckSource, number][]) {
      const sw = buckSteadyStatePeriod(P, src, batteryLoad(7.4), d);
      const av = averagedSteadyState(P, src, batteryLoad(7.4), d);
      close(sw.meanILA, av.state.iLA, { rel: 0.005 }, `${src.kind} i_L`);
      close(sw.meanVOutV, av.vOutV, { rel: 0.005 }, `${src.kind} v_out`);
      close(sw.meanVInV, av.state.vInV, { rel: 0.005 }, `${src.kind} v_in`);
      const effSw = sw.loadJ / (sw.sourceJ + sw.losses.gateDriveJ);
      close(effSw, av.efficiency, { abs: 0.005 }, `${src.kind} efficiency`);
      // Loss split: the same terms in both models.
      close(sw.losses.switchingEdgeJ / T, av.losses.switchingEdgeJ, { rel: 0.02 }, "edge loss");
      close(sw.losses.inductorJ / T, av.losses.inductorJ, { rel: 0.01 }, "inductor loss");
    }
  });
  it("records a waveform: switch node at v_in when the high side conducts and near 0 when the low side does", () => {
    const sw = buckSteadyStatePeriod(P, ideal(14.5), batteryLoad(7.4), 0.52);
    const r = buckPeriod(P, ideal(14.5), batteryLoad(7.4), 0.52, sw.start, { record: true });
    const wf = r.waveform!;
    expect(wf.tS.length).toBeGreaterThan(70);
    wf.mode.forEach((m, k) => {
      if (m === 0) expect(wf.vSwV[k]!).toBeGreaterThan(14);
      if (m === 2) expect(Math.abs(wf.vSwV[k]!)).toBeLessThan(0.1);
      if (m === 1) close(wf.vSwV[k]!, -P.vBodyV, { abs: 1e-12 }, "dead time v_sw");
    });
    close(wf.tS.at(-1)!, T, { rel: 1e-12 }, "period");
  });
});

describe("averaged model and MPPT", () => {
  it("at the string's MPP the converter draws exactly the string current and closes its power balance", () => {
    const m = stringMaxima(uniform)[0]!;
    const op = averagedAtInputVoltage(P, stringCurrent(uniform, m.vV), m.vV, batteryLoad(7.4));
    close(op.iInA, m.iA, { rel: 1e-9 }, "input current");
    close(op.pInW, op.pOutW + totalLoss(op.losses) - op.losses.gateDriveJ, { rel: 1e-9 }, "P_in = P_out + losses");
    expect(op.efficiency).toBeGreaterThan(0.9);
    expect(op.efficiency).toBeLessThan(0.98);
  });
  it("perturb and observe settles into a three-level oscillation around Vmp with ≥ 99 % tracking efficiency", () => {
    const m = stringMaxima(uniform)[0]!;
    const tr = perturbAndObserve(() => uniform, () => m.pW, { durationS: 3, vStartV: 15.8 });
    const tail = tr.vRefV.slice(-30);
    expect(new Set(tail.map((v) => v.toFixed(6))).size).toBeLessThanOrEqual(3);
    for (const v of tail) expect(Math.abs(v - m.vV)).toBeLessThan(0.2);
    expect(tr.trackingEfficiency).toBeGreaterThan(0.99);
  });
  it("perturb and observe from the high-voltage side stays on the local maximum under partial shading", () => {
    const shaded = pvString(cell, [1, 1, 1, 1, 0.5, 0.5].map((x) => ({ gWm2: G * x, tC: 28 })));
    const [global, local] = stringMaxima(shaded);
    const tr = perturbAndObserve(() => shaded, () => global!.pW, { durationS: 2, vStartV: 15.8 });
    expect(Math.abs(tr.vRefV.at(-1)! - local!.vV)).toBeLessThan(0.3);
    expect(tr.trackingEfficiency).toBeLessThan(0.96); // 3.889 W of 4.093 W available
  });
  it("tracking efficiency falls as the irradiance ramp gets faster", () => {
    const ramp = (rate: number) => {
      const at = (t: number) => pvString(cell, Array.from({ length: 6 }, () => ({ gWm2: G * Math.max(0.2, 1 - rate * t), tC: 28 })));
      return perturbAndObserve(at, (t) => stringMaxima(at(t))[0]!.pW, { durationS: 1.5, vStartV: 14.4 }).trackingEfficiency;
    };
    const slow = ramp(0.05);
    const fast = ramp(0.5);
    expect(slow).toBeGreaterThan(fast);
    expect(slow).toBeGreaterThan(0.98);
  });
});
