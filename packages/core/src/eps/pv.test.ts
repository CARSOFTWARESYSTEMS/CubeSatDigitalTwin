// PV cell and string (spec/models/pv.md): independent fixtures (scripts/generate_eps_fixtures.py),
// published data sheet points, temperature slopes, string identities and shading behaviour.
import { describe, expect, it } from "vitest";
import fixture from "../../../../spec/fixtures/pv.json";
import { EPS_L2_PARAMETERS } from "./parameters";
import {
  AZUR_3G30_BOL, type CellState, DEFAULT_BYPASS, cellAt, cellCurrent, cellMpp, cellVoltage, cellWithBypass, fitSingleDiode,
  pvString, referenceCell, stringAtCurrent, stringCurrent, stringCurve, stringMaxima, stringVoc, stringVoltage, wrightOmega,
} from "./pv";

type Tol = { rel?: number; abs?: number; relPower?: number };
const close = (actual: number, expected: number, tol: Tol, what: string) => {
  const limit = Math.max(tol.abs ?? 0, (tol.rel ?? 0) * Math.abs(expected));
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected} (limit ${limit})`).toBeLessThanOrEqual(limit);
};
const cell = referenceCell();
const G = AZUR_3G30_BOL.gRefWm2;
const T = AZUR_3G30_BOL.tRefC;
const stateOf = (s: { iph: number; i0: number; a: number; rs: number; rsh: number }): CellState => ({ iphA: s.iph, i0A: s.i0, aV: s.a, rsOhm: s.rs, rshOhm: s.rsh });

describe("independent fixtures (spec/fixtures/pv.json)", () => {
  expect(fixture.independent).toBe(true);
  for (const c of fixture.cases) {
    it(c.name, () => {
      const tol = c.tolerance as Tol;
      const e = c.expected as unknown as Record<string, number> & { maxima?: { vV: number; iA: number; pW: number }[] };
      const inp = c.inputs as Record<string, unknown>;
      if (c.kind === "fit") {
        const p = fitSingleDiode(AZUR_3G30_BOL, inp.n as number);
        close(p.rsOhm, e.rsOhm!, tol, "Rs");
        close(p.rshOhm, e.rshOhm!, tol, "Rsh");
        close(p.iphRefA, e.iphRefA!, tol, "Iph");
        close(p.i0RefA, e.i0RefA!, tol, "I0");
      } else if (c.kind === "current") {
        close(cellCurrent(stateOf(inp.state as never), inp.vV as number), e.iA!, tol, "I");
      } else if (c.kind === "bypass") {
        close(cellWithBypass(stateOf(inp.state as never), DEFAULT_BYPASS, inp.iA as number).vV, e.vV!, tol, "V");
      } else if (c.kind === "cell-mpp") {
        const st = cellAt(cell, inp.gWm2 as number, inp.tC as number);
        const m = cellMpp(st);
        close(m.vV, e.vmpV!, tol, "Vmp");
        close(m.iA, e.impA!, tol, "Imp");
        close(m.pW, e.pmpW!, { rel: tol.relPower }, "Pmp");
        close(cellVoltage(st, 0), e.vocV!, tol, "Voc");
        close(cellCurrent(st, 0), e.iscA!, tol, "Isc");
      } else if (c.kind === "string") {
        const s = pvString(cell, inp.cells as { gWm2: number; tC: number }[]);
        close(stringVoc(s), e.vocV!, tol, "Voc");
        close(stringCurrent(s, 0), e.iscA!, tol, "Isc");
        const m = stringMaxima(s);
        expect(m.length, "number of local maxima").toBe(e.maxima!.length);
        e.maxima!.forEach((x, k) => {
          close(m[k]!.vV, x.vV, tol, `V of maximum ${k}`);
          close(m[k]!.iA, x.iA, tol, `I of maximum ${k}`);
          close(m[k]!.pW, x.pW, { rel: tol.relPower }, `P of maximum ${k}`);
        });
      } else throw new Error(`unknown case kind ${c.kind}`);
    });
  }
});

describe("published data sheet points [AZUR-3G30-4x8]", () => {
  const st = cellAt(cell, G, T);
  it("Voc and Isc are exact by construction", () => {
    close(cellVoltage(st, 0), AZUR_3G30_BOL.vocV, { rel: 1e-12 }, "Voc");
    close(cellCurrent(st, 0), AZUR_3G30_BOL.iscA, { rel: 1e-12 }, "Isc");
  });
  it("Vmp and Imp within 0.5 %", () => {
    const m = cellMpp(st);
    close(m.vV, AZUR_3G30_BOL.vmpV, { rel: 0.005 }, "Vmp");
    close(m.iA, AZUR_3G30_BOL.impA, { rel: 0.005 }, "Imp");
    // In fact the fit places the maximum on the published point.
    close(m.pW, AZUR_3G30_BOL.vmpV * AZUR_3G30_BOL.impA, { rel: 1e-10 }, "Pmp");
  });
  it("Voc and Isc temperature slopes within 5 % of the published coefficients", () => {
    const slope = (f: (s: CellState) => number) => (f(cellAt(cell, G, T + 10)) - f(cellAt(cell, G, T - 10))) / 20;
    close(slope((s) => cellVoltage(s, 0)), AZUR_3G30_BOL.kVVperK, { rel: 0.05 }, "dVoc/dT");
    close(slope((s) => cellCurrent(s, 0)), AZUR_3G30_BOL.kIAperK, { rel: 0.05 }, "dIsc/dT");
  });
  it("Vmp and Imp slopes stay where spec/models/pv.md reports them (comparison, not a fit target)", () => {
    const slope = (k: "vV" | "iA") => (cellMpp(cellAt(cell, G, T + 10))[k] - cellMpp(cellAt(cell, G, T - 10))[k]) / 20;
    close(slope("vV"), EPS_L2_PARAMETERS.pvCell.vmpTemperatureCoefficient.value, { rel: 0.02 }, "dVmp/dT (−6.64 vs −6.7 mV/K)");
    close(slope("iA"), EPS_L2_PARAMETERS.pvCell.impTemperatureCoefficient.value, { rel: 0.1 }, "dImp/dT (+0.255 vs +0.24 mA/K)");
  });
  it("efficiency at the reference point is the published 29.5 % (area 30.18 cm²)", () => {
    close(cellMpp(st).pW / (G * EPS_L2_PARAMETERS.pvCell.cellArea.value), 0.295, { abs: 0.001 }, "η");
  });
});

describe("fit", () => {
  it("exists across the feasible ideality range and fails beyond it", () => {
    for (const n of [1.2, 1.5, 2, 2.5, 2.9]) {
      const p = fitSingleDiode(AZUR_3G30_BOL, n);
      expect(p.rsOhm).toBeGreaterThan(0);
      expect(p.rshOhm).toBeGreaterThan(0);
      close(cellMpp(cellAt(p, G, T)).pW, 2.411 * 0.504, { rel: 1e-10 }, `Pmp at n = ${n}`);
    }
    expect(() => fitSingleDiode(AZUR_3G30_BOL, 3.2)).toThrow(/No single-diode fit/);
  });
});

describe("numerics", () => {
  it("Wright omega satisfies w + ln w = x from deep underflow to large x", () => {
    for (const x of [-800, -100, -20, -2, -1, 0, 0.5, 1, 2, 10, 37, 100, 1e4, 1e8]) {
      const w = wrightOmega(x);
      expect(w).toBeGreaterThanOrEqual(x > -700 ? Number.MIN_VALUE : 0); // e^-800 underflows to 0
      if (x > -700) close(w + Math.log(w), x, { abs: 4e-16 * Math.max(1, Math.abs(x)) }, `x = ${x}`);
    }
    close(wrightOmega(0), 0.5671432904097838, { rel: 1e-15 }, "Ω constant");
  });
  it("I(V) and V(I) are inverse; the curve is monotone and P = V·I", () => {
    const st = cellAt(cell, 0.7 * G, 50);
    // On the current plateau dV/dI ≈ −Rsh (25 kΩ): one ulp of current is ~1e-12 V there.
    for (const v of [0, 0.5, 1.5, 2.2, 2.5]) close(cellVoltage(st, cellCurrent(st, v)), v, { abs: 1e-10 }, `V(I(${v}))`);
    const s = pvString(cell, [1, 1, 0.6, 1, 0.3, 1].map((m) => ({ gWm2: G * m, tC: 40 })));
    const c = stringCurve(s);
    for (let k = 1; k < c.vV.length; k++) {
      expect(c.vV[k]!).toBeGreaterThan(c.vV[k - 1]!);
      expect(c.iA[k]!).toBeLessThan(c.iA[k - 1]!);
      expect(c.pW[k]).toBe(c.vV[k]! * c.iA[k]!);
    }
    expect(c.vV[0]).toBe(0);
    close(c.iA.at(-1)!, 0, { abs: 0 }, "I at Voc");
    for (const v of [0.5, 3, 7.5, 11, 13]) close(stringVoltage(s, stringCurrent(s, v))[0], v, { abs: 1e-9 }, `V(I(${v}))`);
  });
});

describe("string", () => {
  it("uniform illumination: string Pmp = 6 × cell Pmp (exact without bypass diodes; bypass leakage costs < 1e-8)", () => {
    const one = cellMpp(cellAt(cell, G, T)).pW;
    const uniform = Array.from({ length: 6 }, () => ({ gWm2: G, tC: T }));
    close(stringMaxima(pvString(cell, uniform, null))[0]!.pW, 6 * one, { rel: 1e-10 }, "no bypass");
    close(stringMaxima(pvString(cell, uniform))[0]!.pW, 6 * one, { rel: 1e-8 }, "with bypass");
  });
  it("partial shading shows several local maxima and engages the bypass diodes", () => {
    const s = pvString(cell, [1, 1, 1, 1, 0.5, 0.5].map((m) => ({ gWm2: G * m, tC: T })));
    const m = stringMaxima(s);
    expect(m.length).toBe(2);
    // At the global maximum the two shaded cells are bypassed: reverse biased, diode conducting.
    const at = stringAtCurrent(s, m[0]!.iA);
    for (const k of [4, 5]) {
      expect(at.cells[k]!.vV).toBeLessThan(-0.5);
      expect(at.cells[k]!.bypassA).toBeGreaterThan(0.2);
      expect(at.cells[k]!.bypassLossW).toBeGreaterThan(0);
    }
    for (const k of [0, 1, 2, 3]) expect(at.cells[k]!.vV).toBeGreaterThan(2);
    close(at.cells.reduce((sum, c) => sum + c.pW, 0), at.pW, { rel: 1e-12 }, "Σ cell power = string power");
    for (const c of at.cells) close(c.cellA + c.bypassA, at.iA, { abs: 1e-12 }, "current split");
  });
  it("without bypass diodes a shaded cell limits the whole string", () => {
    const masks = [1, 1, 1, 1, 1, 0.2].map((m) => ({ gWm2: G * m, tC: T }));
    const bypassed = stringMaxima(pvString(cell, masks))[0]!.pW;
    const unprotected = stringMaxima(pvString(cell, masks, null))[0]!.pW;
    expect(unprotected).toBeLessThan(bypassed);
    expect(stringCurrent(pvString(cell, masks, null), 0)).toBeLessThan(0.2 * 0.52 * 1.01);
  });
  it("a dark string produces nothing", () => {
    const s = pvString(cell, Array.from({ length: 6 }, () => ({ gWm2: 0, tC: T })));
    expect(Math.abs(stringVoc(s))).toBeLessThan(1e-12);
    expect(stringMaxima(s)).toEqual([]);
  });
});
