// Battery cell ECM, 2S pack and BMS (spec/models/battery-ecm.md): PyBaMM fixture, exact
// integration, energy and charge closure, protection events, CC/CV, balancing, seeded spread.
import { describe, expect, it } from "vitest";
import fixture from "../../../../spec/fixtures/battery-ecm.json";
import ocvFile from "../../../../spec/parameters/ocv-lgm50-chen2020.json";
import {
  type CellEcmParams, type CellEcmState, type PackParams, type PackRequest, REFERENCE_BMS, REFERENCE_CELL_ECM, REFERENCE_OCV,
  bmsEvaluate, bmsReset, cellStep, cellTerminalVoltage, initialBms, ocvAt, ocvIntegral, ocvSlope, referencePack, runPack,
} from "./battery-ecm";

const close = (actual: number, expected: number, tol: { rel?: number; abs?: number }, what: string) => {
  const limit = Math.max(tol.abs ?? 0, (tol.rel ?? 0) * Math.abs(expected));
  expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected} (limit ${limit})`).toBeLessThanOrEqual(limit);
};
const C = REFERENCE_CELL_ECM;
const TAU = C.r1Ohm * C.c1F;
const pack2 = (socs: number[], extra: Partial<PackParams> = {}): [PackParams, CellEcmState[]] => [
  { cells: socs.map(() => C), balanceOhm: 47, balanceThresholdV: 0.01, balanceMinV: 3.9, ...extra },
  socs.map((soc) => ({ soc, v1V: 0 })),
];
const constant = (r: PackRequest) => () => r;

describe("open-circuit voltage table (HD11, PyBaMM Chen2020)", () => {
  it("is stored with provenance, spans 2.5–4.2 V and rises monotonically", () => {
    expect(ocvFile.provenance.refs).toEqual(["PYBAMM", "CHEN2020"]);
    expect(ocvFile.provenance.parameterSet).toBe("Chen2020");
    close(ocvAt(REFERENCE_OCV, 0), 2.5, { abs: 1e-3 }, "OCV at SOC 0");
    close(ocvAt(REFERENCE_OCV, 1), 4.2, { abs: 1e-3 }, "OCV at SOC 1");
    for (let k = 1; k < ocvFile.ocvV.length; k++) expect(ocvFile.ocvV[k]!).toBeGreaterThan(ocvFile.ocvV[k - 1]!);
  });
  it("integral is exact for the piecewise-linear table (a fine trapezoid agrees to 1e-9)", () => {
    for (const s of [0.013, 0.2513, 0.5027, 0.731, 0.9987]) {
      const n = 200000;
      let sum = 0;
      for (let k = 0; k < n; k++) sum += 0.5 * (ocvAt(REFERENCE_OCV, (k * s) / n) + ocvAt(REFERENCE_OCV, ((k + 1) * s) / n)) * (s / n);
      close(ocvIntegral(REFERENCE_OCV, s), sum, { abs: 1e-9 }, `∫OCV to ${s}`);
      const h = 1e-7;
      close(ocvSlope(REFERENCE_OCV, s), (ocvAt(REFERENCE_OCV, s + h) - ocvAt(REFERENCE_OCV, s - h)) / (2 * h), { rel: 1e-3 }, `slope at ${s}`);
    }
  });
});

describe("cell ECM against PyBaMM (spec/fixtures/battery-ecm.json)", () => {
  expect(fixture.independent).toBe(true);
  for (const c of fixture.cases) {
    it(c.name, () => {
      const inp = c.inputs;
      const p: CellEcmParams = { capacityAh: inp.capacityAh, r0Ohm: inp.r0Ohm, r1Ohm: inp.r1Ohm, c1F: inp.c1F, ocv: REFERENCE_OCV };
      const at = (t: number) => {
        let s: CellEcmState = { soc: inp.soc0, v1V: inp.v10 };
        let t0 = 0;
        for (const st of inp.steps) {
          if (t <= t0 + st.durationS) return { s: cellStep(p, s, st.currentA, t - t0).state, iA: st.currentA };
          s = cellStep(p, s, st.currentA, st.durationS).state;
          t0 += st.durationS;
        }
        throw new Error(`t ${t} beyond the profile`);
      };
      for (const smp of c.expected.samples) {
        const { s, iA } = at(smp.tS);
        close(cellTerminalVoltage(p, s, iA), smp.vV, { abs: c.tolerance.absV }, `V at ${smp.tS} s`);
        close(s.soc, smp.soc, { abs: c.tolerance.absSoc }, `SOC at ${smp.tS} s`);
        // PyBaMM's element-1 overpotential has the opposite sign convention.
        close(s.v1V, -smp.v1V, { abs: c.tolerance.absV }, `v1 at ${smp.tS} s`);
      }
    });
  }
});

describe("exact integration", () => {
  it("a pulse follows v1 = I R1 (1 − e^(−t/τ)) and relaxes as e^(−t/τ); the terminal voltage steps by ΔI·R0", () => {
    const s0 = { soc: 0.6, v1V: 0 };
    const I = 1.4;
    for (const t of [1, 10, 30, 120]) close(cellStep(C, s0, I, t).state.v1V, I * C.r1Ohm * (1 - Math.exp(-t / TAU)), { rel: 1e-14, abs: 1e-16 }, `v1 at ${t} s`);
    const loaded = cellStep(C, s0, I, 60).state;
    for (const t of [5, 60, 300]) close(cellStep(C, loaded, 0, t).state.v1V, loaded.v1V * Math.exp(-t / TAU), { rel: 1e-13 }, `relaxation at ${t} s`);
    close(cellTerminalVoltage(C, loaded, I) - cellTerminalVoltage(C, loaded, 0), -I * C.r0Ohm, { abs: 1e-14 }, "ohmic step");
  });
  it("one long step equals many short ones (semigroup) to 1e-12", () => {
    const s0 = { soc: 0.8, v1V: 0.01 };
    const one = cellStep(C, s0, 2.1, 900);
    let s = s0;
    let ledger = { terminal: 0, chemical: 0, heat0: 0, heat1: 0, rc: 0 };
    for (let k = 0; k < 900; k++) {
      const r = cellStep(C, s, 2.1, 1);
      s = r.state;
      ledger = { terminal: ledger.terminal + r.terminalJ, chemical: ledger.chemical + r.chemicalJ, heat0: ledger.heat0 + r.heatR0J, heat1: ledger.heat1 + r.heatR1J, rc: ledger.rc + r.rcStoredJ };
    }
    close(s.soc, one.state.soc, { abs: 1e-12 }, "SOC");
    close(s.v1V, one.state.v1V, { abs: 1e-12 }, "v1");
    close(ledger.terminal, one.terminalJ, { rel: 1e-10 }, "terminal energy");
    close(ledger.heat1, one.heatR1J, { rel: 1e-10 }, "R1 heat");
  });
  it("energy closes per step for discharge, charge and rest: chemical = terminal + R0 + R1 heat + ΔE_C1 (1e-12 relative)", () => {
    for (const [soc, v1, i, dt] of [[0.9, 0, 2.8, 1800], [0.4, 0.05, -1.4, 1200], [0.55, -0.02, 0, 300], [0.02, 0, 0.5, 60], [0.995, 0, -2, 30]] as const) {
      const r = cellStep(C, { soc, v1V: v1 }, i, dt);
      const scale = Math.abs(r.chemicalJ) + Math.abs(r.terminalJ) + r.heatR0J + r.heatR1J + Math.abs(r.rcStoredJ);
      expect(Math.abs(r.chemicalJ - r.terminalJ - r.heatR0J - r.heatR1J - r.rcStoredJ) / scale, `I ${i} A from SOC ${soc}`).toBeLessThan(1e-12);
      close(r.chargeC, 3600 * C.capacityAh * (soc - r.state.soc), { rel: 1e-12, abs: 1e-12 }, "Coulomb count");
    }
  });
});

describe("BMS", () => {
  const B = REFERENCE_BMS;
  const ok = [3.7, 3.7];
  it("over-current faults latch until reset; the FET logic follows the faults", () => {
    let st = bmsEvaluate(B, initialBms(), ok, B.ocDischargeA + 0.1, 25);
    expect(st.faults.overCurrentDischarge).toBe(true);
    expect([st.dischargeFet, st.chargeFet, st.mode]).toEqual([false, true, "fault"]);
    st = bmsEvaluate(B, st, ok, 0, 25);
    expect(st.faults.overCurrentDischarge, "latched").toBe(true);
    st = bmsEvaluate(B, bmsReset(st), ok, 0, 25);
    expect([st.faults.overCurrentDischarge, st.dischargeFet, st.mode]).toEqual([false, true, "idle"]);
    st = bmsEvaluate(B, initialBms(), ok, -(B.ocChargeA + 0.1), 25);
    expect([st.faults.overCurrentCharge, st.chargeFet, st.dischargeFet]).toEqual([true, false, true]);
  });
  it("temperature: over-temperature opens both FETs, under-temperature blocks only charging, both with hysteresis", () => {
    let st = bmsEvaluate(B, initialBms(), ok, 0.5, B.otC + 1);
    expect([st.chargeFet, st.dischargeFet]).toEqual([false, false]);
    st = bmsEvaluate(B, st, ok, 0.5, B.otReleaseC + 1);
    expect(st.faults.overTemperature, "inside the hysteresis band").toBe(true);
    st = bmsEvaluate(B, st, ok, 0.5, B.otReleaseC - 1);
    expect([st.chargeFet, st.dischargeFet]).toEqual([true, true]);
    st = bmsEvaluate(B, initialBms(), ok, 0.5, B.utChargeC - 1);
    expect([st.chargeFet, st.dischargeFet]).toEqual([false, true]);
    st = bmsEvaluate(B, st, ok, 0.5, B.utChargeReleaseC - 1);
    expect(st.chargeFet).toBe(false);
    st = bmsEvaluate(B, st, ok, 0.5, B.utChargeReleaseC + 1);
    expect(st.chargeFet).toBe(true);
  });
  it("voltage faults use the highest and lowest cell with hysteresis; under-voltage releases only under charge", () => {
    let st = bmsEvaluate(B, initialBms(), [3.9, B.ovV + 0.001], 0, 25);
    expect([st.faults.overVoltage, st.chargeFet]).toEqual([true, false]);
    st = bmsEvaluate(B, st, [3.9, B.ovReleaseV + 0.01], 0, 25);
    expect(st.faults.overVoltage).toBe(true);
    st = bmsEvaluate(B, st, [3.9, B.ovReleaseV - 0.01], 0, 25);
    expect(st.faults.overVoltage).toBe(false);
    st = bmsEvaluate(B, initialBms(), [B.uvV - 0.01, 3.5], 0.5, 25);
    expect([st.faults.underVoltage, st.dischargeFet]).toEqual([true, false]);
    st = bmsEvaluate(B, st, [B.uvReleaseV + 0.05, 3.5], 0, 25);
    expect(st.faults.underVoltage, "rest recovery alone does not release").toBe(true);
    st = bmsEvaluate(B, st, [B.uvReleaseV + 0.05, 3.5], -0.5, 25);
    expect(st.faults.underVoltage).toBe(false);
  });
});

describe("2S pack simulation", () => {
  const ledgerCloses = (run: ReturnType<typeof runPack>) => {
    const l = run.ledger;
    const scale = Math.abs(l.chemicalJ) + Math.abs(l.terminalJ) + l.heatR0J + l.heatR1J + Math.abs(l.balanceJ);
    expect(Math.abs(l.chemicalJ - l.terminalJ - l.balanceJ - l.heatR0J - l.heatR1J - l.rcStoredJ) / scale, "pack energy closure").toBeLessThan(1e-11);
  };
  it("discharge stops at the under-voltage threshold, located within 1e-6 s; the discharge FET opens", () => {
    const [pp, s0] = pack2([0.12, 0.1]);
    const run = runPack(pp, s0, { durationS: 3600, request: constant({ kind: "current", iA: 2 }), eventTolS: 1e-6 });
    const ev = run.events.find((e) => e.kind === "underVoltage")!;
    expect(ev).toBeDefined();
    const at = run.samples.find((s) => s.tS === ev.tS)!;
    // The low cell crossed 2.8 V inside the last 1e-6 s: the voltage slope is < 1 V/s, so within 1e-5 V.
    expect(Math.min(...at.cellV)).toBeLessThanOrEqual(REFERENCE_BMS.uvV);
    expect(Math.min(...at.cellV)).toBeGreaterThan(REFERENCE_BMS.uvV - 1e-5);
    const after = run.samples.filter((s) => s.tS > ev.tS);
    expect(after.length).toBeGreaterThan(10);
    for (const s of after) expect([s.iA, s.dischargeFet]).toEqual([0, false]);
    ledgerCloses(run);
  });
  it("forced charge without the charger trips over-voltage at 4.25 V and opens the charge FET", () => {
    const [pp, s0] = pack2([0.97, 0.96]);
    const run = runPack(pp, s0, { durationS: 1800, request: constant({ kind: "current", iA: -1 }) });
    const ev = run.events.find((e) => e.kind === "overVoltage")!;
    const at = run.samples.find((s) => s.tS === ev.tS)!;
    expect(Math.max(...at.cellV)).toBeGreaterThanOrEqual(REFERENCE_BMS.ovV);
    expect(Math.max(...at.cellV)).toBeLessThan(REFERENCE_BMS.ovV + 1e-5);
    for (const s of run.samples.filter((x) => x.tS > ev.tS)) expect([s.iA, s.chargeFet]).toEqual([0, false]);
    ledgerCloses(run);
  });
  it("over-current request latches the discharge FET off until the BMS is reset", () => {
    const [pp, s0] = pack2([0.6, 0.6]);
    const run = runPack(pp, s0, { durationS: 120, request: (t) => (t < 30 ? { kind: "current", iA: 5 } : { kind: "current", iA: 1 }) });
    expect(run.events.map((e) => e.kind)).toContain("overCurrentDischarge");
    expect(run.samples.every((s) => s.iA === 0)).toBe(true);
    const resumed = runPack(pp, run.state, { durationS: 60, bms: bmsReset(run.bms), request: constant({ kind: "current", iA: 1 }) });
    expect(resumed.samples.at(-1)!.iA).toBe(1);
  });
  it("CC/CV: constant 1.4 A to 4.2 V, holds the highest cell within 1 mV of 4.2 V, terminates at C/20 and stays done", () => {
    const [pp, s0] = pack2([0.5, 0.49]);
    const run = runPack(pp, s0, { durationS: 4 * 3600, request: constant({ kind: "cccv" }) });
    expect(run.events.map((e) => e.kind)).toEqual(["charge-start", "cv-reached", "charge-terminated"]);
    const [, cv, end] = run.events;
    for (const s of run.samples) {
      expect(Math.max(...s.cellV), `t ${s.tS}`).toBeLessThan(REFERENCE_BMS.chargeVoltageV + 1e-3);
      if (s.tS > 0 && s.tS < cv!.tS) expect(s.iA).toBe(-REFERENCE_BMS.chargeCurrentA);
      if (s.tS > cv!.tS && s.tS < end!.tS) {
        close(Math.max(...s.cellV), REFERENCE_BMS.chargeVoltageV, { abs: 1e-3 }, `CV at ${s.tS} s`);
        expect(s.mode).toBe("charging-cv");
      }
      if (s.tS > end!.tS) expect(s.iA).toBe(0);
    }
    const lastCv = run.samples.filter((s) => s.tS <= end!.tS && s.iA < 0).at(-1)!;
    expect(-lastCv.iA).toBeLessThan(REFERENCE_BMS.chargeCurrentA / 9);
    expect(Math.max(...run.state.map((s) => s.soc))).toBeGreaterThan(0.97);
    for (const [k, s] of run.state.entries()) close(run.ledger.chargeC[k]!, 3600 * C.capacityAh * (s0[k]!.soc - s.soc), { rel: 1e-12 }, `cell ${k} charge`);
    ledgerCloses(run);
  });
  it("passive balancing narrows the SOC spread of a high, unbalanced pack at rest; never while discharging", () => {
    const [pp, s0] = pack2([0.95, 0.88]);
    const spread = (st: CellEcmState[]) => Math.max(...st.map((s) => s.soc)) - Math.min(...st.map((s) => s.soc));
    const balanced = runPack(pp, s0, { durationS: 3 * 3600, request: constant({ kind: "rest" }) });
    const off = runPack({ ...pp, balanceThresholdV: Infinity }, s0, { durationS: 3 * 3600, request: constant({ kind: "rest" }) });
    expect(spread(off.state)).toBeCloseTo(spread(s0), 12);
    // Balancing runs until the rest voltages are within the threshold, then stops.
    const rest = (st: CellEcmState[]) => st.map((s) => ocvAt(C.ocv, s.soc) - s.v1V);
    const [hi0, lo0] = rest(s0);
    expect(hi0! - lo0!).toBeGreaterThan(pp.balanceThresholdV);
    const [hi, lo] = rest(balanced.state);
    expect(hi! - lo!).toBeLessThan(pp.balanceThresholdV);
    expect(hi! - lo!).toBeGreaterThan(pp.balanceThresholdV - 1e-3);
    expect(spread(balanced.state)).toBeLessThan(spread(s0) - 0.02);
    expect(balanced.samples.at(-1)!.balancing).toEqual([false, false]);
    expect(balanced.samples.some((s) => s.balancing[0])).toBe(true);
    expect(balanced.ledger.balanceJ).toBeGreaterThan(0);
    ledgerCloses(balanced);
    const discharging = runPack(pp, s0, { durationS: 600, request: constant({ kind: "current", iA: 1 }) });
    expect(discharging.samples.every((s) => s.balancing.every((b) => !b))).toBe(true);
  });
});

describe("seeded reference pack (HD3: 2S1P)", () => {
  it("is deterministic per seed and keeps every spread inside its bound", () => {
    const a = referencePack();
    expect(referencePack()).toEqual(a);
    expect(referencePack(7)).not.toEqual(a);
    expect(a.params.cells).toHaveLength(2);
    for (const c of a.params.cells) {
      expect(Math.abs(c.capacityAh / C.capacityAh - 1)).toBeLessThanOrEqual(0.02);
      expect(Math.abs(c.r0Ohm / C.r0Ohm - 1)).toBeLessThanOrEqual(0.05);
    }
    for (const o of a.socOffsets) expect(Math.abs(o)).toBeLessThanOrEqual(0.01);
  });
});
