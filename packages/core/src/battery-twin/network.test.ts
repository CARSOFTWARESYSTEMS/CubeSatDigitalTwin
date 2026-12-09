// B2 verification of the multi-pack network (spec/models/battery-network.md §6). Every expected value here is
// computed independently of the solver: closed-form linear networks, a continuous-time reference integrated with
// RK4 (instantaneous KVL, algebraic branch currents), and the unchanged single-pack runner.
import { describe, expect, it } from "vitest";
import { cellStep, ocvAt, ocvSlope, REFERENCE_CELL_ECM, REFERENCE_OCV, referencePack } from "../eps/battery-ecm";
import {
  BENCH_ASSUMPTIONS, cellMeanVoltage, connectionInrush, DEFAULT_NETWORK_CONFIG, evaluatePackBms, meanOcv, networkRunId, networkWarnings, resolvePacks, runNetwork,
  solveParallel, validateNetworkConfig, type MultiPackConfig, type NetworkRun,
} from "./network";
import { DEFAULT_CONFIG, runPackTwin, type PackTwinConfig } from "./pack-twin";
import { initialBms, REFERENCE_BMS } from "../eps/battery-ecm";

const cfg = (o: Partial<MultiPackConfig> & { soc?: number; cells?: "reference" | "identical" }): MultiPackConfig => ({
  ...DEFAULT_NETWORK_CONFIG, ...o,
  common: { ...DEFAULT_NETWORK_CONFIG.common, ...(o.soc !== undefined ? { initialSoc: o.soc } : {}), ...(o.cells ? { cells: o.cells } : {}), ...(o.common ?? {}) },
  overrides: o.overrides ?? {},
});
const both = (v: object) => ({ B1: v, B2: v });
const packOverride = (pack: string, v: object) => Object.fromEntries(Object.entries(both(v)).map(([c, x]) => [`${pack}.${c}`, x]));

/** The invariants every run must meet: KCL and KVL (≤ 1e-9 A and V), per-pack, aggregate and bus energy closure. */
function invariants(r: NetworkRun) {
  expect(r.record.status, r.messages.join(" ")).toBe("completed");
  expect(r.residuals.maxKclA).toBeLessThanOrEqual(1e-9);
  expect(r.residuals.maxKvlV).toBeLessThanOrEqual(1e-9);
  const throughputJ = r.bus.packOutJ + r.bus.packInJ + r.aggregate.heatR0J + 1;
  for (const v of Object.values(r.residuals.packClosureJ)) expect(Math.abs(v)).toBeLessThanOrEqual(1e-12 * throughputJ + 1e-8);
  expect(Math.abs(r.residuals.aggregateClosureJ)).toBeLessThanOrEqual(1e-12 * throughputJ + 1e-8);
  expect(Math.abs(r.residuals.busClosureJ)).toBeLessThanOrEqual(1e-12 * throughputJ + 1e-8);
  expect(r.residuals.transferClosureJ).toBeLessThanOrEqual(1e-12 * throughputJ + 1e-8);
  for (const s of r.samples) {
    expect(Math.abs(s.packs.reduce((a, p) => a + p.iA, 0) - s.busA)).toBeLessThanOrEqual(1e-12);
    for (const p of s.packs) {
      if (p.connected && s.busV !== null) expect(Math.abs(p.terminalV - s.busV)).toBeLessThanOrEqual(1e-9);
      if (!p.connected) expect(p.iA).toBe(0);
    }
  }
}

// ------------------------------------------------------------------------------------------- independent reference

/** Continuous-time reference: instantaneous KVL across the packs (V_k = Σ(OCV − v1) − I_k ΣR0 = V_bus), Σ I_k = I_bus,
 *  states integrated with classical RK4. No BMS and no balancing (cases are chosen so neither acts). */
function reference(c: MultiPackConfig, iBus: number, T: number, dt: number) {
  const packs = resolvePacks(c);
  type X = { soc: number; v1: number }[][];
  let x: X = packs.map((p) => p.cells.map((cell) => ({ soc: cell.initialSoc, v1: 0 })));
  const R = packs.map((p) => p.params.cells.reduce((a, cell) => a + cell.r0Ohm, 0));
  const currents = (y: X) => {
    const E = y.map((cells, k) => cells.reduce((a, s, i) => a + ocvAt(packs[k]!.params.cells[i]!.ocv, s.soc) - s.v1, 0));
    const V = (E.reduce((a, e, k) => a + e / R[k]!, 0) - iBus) / R.reduce((a, r) => a + 1 / r, 0);
    return { I: E.map((e, k) => (e - V) / R[k]!), V };
  };
  const f = (y: X): X => { const { I } = currents(y); return y.map((cells, k) => cells.map((s, i) => { const p = packs[k]!.params.cells[i]!; return { soc: -I[k]! / (3600 * p.capacityAh), v1: I[k]! / p.c1F - s.v1 / (p.r1Ohm * p.c1F) }; })); };
  const add = (y: X, d: X, h: number): X => y.map((cells, k) => cells.map((s, i) => ({ soc: s.soc + h * d[k]![i]!.soc, v1: s.v1 + h * d[k]![i]!.v1 })));
  for (let n = 0; n < Math.round(T / dt); n++) {
    const k1 = f(x), k2 = f(add(x, k1, dt / 2)), k3 = f(add(x, k2, dt / 2)), k4 = f(add(x, k3, dt));
    x = x.map((cells, k) => cells.map((s, i) => ({
      soc: s.soc + (dt / 6) * (k1[k]![i]!.soc + 2 * k2[k]![i]!.soc + 2 * k3[k]![i]!.soc + k4[k]![i]!.soc),
      v1: s.v1 + (dt / 6) * (k1[k]![i]!.v1 + 2 * k2[k]![i]!.v1 + 2 * k3[k]![i]!.v1 + k4[k]![i]!.v1),
    })));
  }
  return { x, ...currents(x) };
}

const errorsAgainst = (r: NetworkRun, ref: ReturnType<typeof reference>) => {
  const last = r.samples[r.samples.length - 1]!;
  return {
    current: Math.max(...last.packs.map((p, k) => Math.abs(p.iA - ref.I[k]!))),
    soc: Math.max(...last.packs.flatMap((p, k) => p.soc.map((s, i) => Math.abs(s - ref.x[k]![i]!.soc)))),
  };
};

// ------------------------------------------------------------------------------------------- tests

describe("parallel solve against closed-form linear networks", () => {
  // Affine branches V_k(I) = E_k − R_k I: V = (Σ E_k/R_k − I) / Σ 1/R_k, I_k = (E_k − V)/R_k.
  const E = [8.12, 8.05, 7.98, 8.2], R = [0.09, 0.13, 0.11, 0.07];
  const affine = (k: number) => ({ meanV: (i: number) => E[k]! - R[k]! * i, slope: () => -R[k]! });
  it("current mode reproduces the analytical bus voltage and branch currents", () => {
    for (const iBus of [0, 2.8, -3.1, 9.5]) {
      const s = solveParallel([0, 1, 2, 3].map(affine), { kind: "current", iA: iBus });
      const G = R.reduce((a, r) => a + 1 / r, 0);
      const V = (E.reduce((a, e, k) => a + e / R[k]!, 0) - iBus) / G;
      expect(Math.abs(s.busV - V)).toBeLessThan(1e-13);
      s.currents.forEach((x, k) => expect(Math.abs(x - (E[k]! - V) / R[k]!)).toBeLessThan(1e-12));
      expect(Math.abs(s.currents.reduce((a, x) => a + x, 0) - iBus)).toBeLessThan(1e-13);
      expect(s.iterations).toBe(1);
    }
  });
  it("voltage mode gives I_k = (E_k − V)/R_k", () => {
    const s = solveParallel([0, 1, 2].map(affine), { kind: "voltage", v: 8.4 });
    s.currents.forEach((x, k) => expect(Math.abs(x - (E[k]! - 8.4) / R[k]!)).toBeLessThan(1e-12));
  });
});

describe("step-average cell voltage", () => {
  it("equals the model's own ∫V dt / h (cellStep) and is free of cancellation at small currents", () => {
    for (const soc of [0.05, 0.31, 0.5, 0.77, 0.98]) for (const v1V of [0, 0.012, -0.01]) for (const i of [3, 1.4, 0.2, -0.7, -2]) for (const h of [0.5, 5, 60]) {
      const s = { soc, v1V };
      const a = cellMeanVoltage(REFERENCE_CELL_ECM, s, i, h);
      const b = cellStep(REFERENCE_CELL_ECM, s, i, h).vIntegralVs / h;
      expect(Math.abs(a - b)).toBeLessThan(1e-9);
    }
    // Zero current: the mean OCV is the OCV; the RC term relaxes in closed form.
    const s = { soc: 0.6, v1V: 0.01 }, tau = REFERENCE_CELL_ECM.r1Ohm * REFERENCE_CELL_ECM.c1F, h = 5;
    expect(Math.abs(cellMeanVoltage(REFERENCE_CELL_ECM, s, 0, h) - (ocvAt(REFERENCE_OCV, 0.6) - 0.01 * tau * (1 - Math.exp(-h / tau)) / h))).toBeLessThan(1e-14);
  });
  it("mean OCV across table nodes equals the exact integral", () => {
    const [a, b] = [0.2, 0.47];
    let num = 0; const n = 200000;
    for (let j = 0; j < n; j++) num += ocvAt(REFERENCE_OCV, a + ((j + 0.5) / n) * (b - a));
    expect(Math.abs(meanOcv(REFERENCE_OCV, a, b) - num / n)).toBeLessThan(1e-9);
  });
});

describe("configuration", () => {
  it("rejects series topology, more than four packs and overrides of absent cells", () => {
    expect(validateNetworkConfig(cfg({ topology: "series" }))[0]).toMatch(/Series connection of complete packs is disabled/);
    expect(runNetwork(cfg({ topology: "series" })).record.status).toBe("invalid");
    expect(validateNetworkConfig(cfg({ packCount: 5 })).join(" ")).toMatch(/1 to 4/);
    expect(validateNetworkConfig(cfg({ packCount: 0 })).join(" ")).toMatch(/1 to 4/);
    expect(validateNetworkConfig(cfg({ packCount: 2, overrides: { "P3.B1": { initialSoc: 0.5 } } })).join(" ")).toMatch(/P3\.B1 does not name a cell/);
    expect(validateNetworkConfig(cfg({ overrides: { "P1.B1": { r0Ohm: 2 } } })).join(" ")).toMatch(/R0 must be/);
    expect(validateNetworkConfig(DEFAULT_NETWORK_CONFIG)).toEqual([]);
  });
  it("gives every pack its documented seed; P1 is the single-pack twin's pack", () => {
    const packs = resolvePacks(cfg({ packCount: 4 }));
    expect(packs.map((p) => p.seed)).toEqual([20261206, 20261207, 20261208, 20261209]);
    expect(packs[0]!.params.cells).toEqual(referencePack().params.cells);
    expect(packs[1]!.params.cells).toEqual(referencePack(20261207).params.cells);
    expect(packs[2]!.params.cells[0]!.capacityAh).not.toBe(packs[0]!.params.cells[0]!.capacityAh);
  });
  it("applies common settings, then per-cell research overrides, and labels them", () => {
    const packs = resolvePacks(cfg({ packCount: 2, soc: 0.7, overrides: { "P2.B2": { capacityAh: 2.2, initialSoc: 0.4, temperatureC: 31 } } }));
    expect(packs[1]!.cells[1]).toMatchObject({ capacityAh: 2.2, initialSoc: 0.4, temperatureC: 31 });
    expect(packs[1]!.params.cells[1]!.capacityAh).toBe(2.2);
    expect(packs[1]!.cells[0]!.initialSoc).toBe(0.7);
    expect(packs[1]!.overridden).toEqual(["P2.B2"]);
    expect(networkWarnings(cfg({ packCount: 2, overrides: { "P2.B2": { capacityAh: 2.2 } } })).join(" ")).toMatch(/research inputs/);
  });
  it("warns before the run when the packs' open-circuit voltages make them trip at connection, and the run does trip at t = 0", () => {
    // The estimate is KCL on the bus with each branch E_k behind ΣR0: with E = (e1, e1, e3) and equal R,
    // i3 = 2(e3 − e1)/(3R) and i1 = i2 = −i3/2.
    const c = cfg({ packCount: 3, cells: "identical", overrides: { "P3.B1": { initialSoc: 0.1 } } });
    const est = connectionInrush(resolvePacks(c))!;
    const r0 = 2 * REFERENCE_CELL_ECM.r0Ohm, e1 = 2 * ocvAt(REFERENCE_CELL_ECM.ocv, 0.9), e3 = ocvAt(REFERENCE_CELL_ECM.ocv, 0.1) + ocvAt(REFERENCE_CELL_ECM.ocv, 0.9);
    expect(est.currents[2]).toBeCloseTo((2 * (e3 - e1)) / (3 * r0), 12);
    expect(est.currents[0]).toBeCloseTo(-est.currents[2]! / 2, 12);
    expect(Math.abs(est.currents.reduce((a, x) => a + x, 0))).toBeLessThan(1e-12);
    expect(est).toMatchObject({ hi: "P1", lo: "P3" });
    expect(networkWarnings(c).join(" ")).toMatch(/P3 is estimated to carry -[0-9.]+ A at t = 0.*trip at t = 0.*no precharge/);
    const run = runNetwork(c);
    expect(run.events.filter((e) => e.tS === 0).map((e) => `${e.pack}:${e.kind}`)).toContain("bus:all-packs-isolated");
    // With a bus current the branches shift by the same KCL split: Σi = I_bus, and each branch moves by I_bus·(1/R_k)/Σ(1/R).
    const loaded = connectionInrush(resolvePacks(c), 6)!;
    expect(loaded.currents.reduce((a, x) => a + x, 0)).toBeCloseTo(6, 12);
    for (let k = 0; k < 3; k++) expect(loaded.currents[k]! - est.currents[k]!).toBeCloseTo(2, 12);
    // The same weak cell with packs at 50 % and a 6 A discharge from t = 0 stays within the thresholds: no trip
    // warning, and the run shows none at t = 0 (P3 is isolated later, by under-voltage).
    const weak = cfg({ packCount: 3, cells: "identical", soc: 0.5, overrides: { "P3.B1": { initialSoc: 0.1 } }, steps: [{ kind: "discharge", currentA: 6, durationS: 1500 }] });
    expect(networkWarnings(weak).join(" ")).not.toMatch(/trip at t = 0/);
    expect(networkWarnings(weak).join(" ")).toMatch(/circulates between the packs at no load/);
    expect(runNetwork(weak).events.filter((e) => e.tS === 0)).toEqual([]);
    // Matched packs, or a smaller imbalance that stays below the thresholds: no trip warning.
    expect(connectionInrush(resolvePacks(cfg({ packCount: 1 })))).toBeNull();
    expect(networkWarnings(cfg({ packCount: 4, cells: "identical" })).join(" ")).not.toMatch(/connection/);
    const mild = networkWarnings(cfg({ packCount: 2, cells: "identical", overrides: { "P2.B1": { initialSoc: 0.85 } } })).join(" ");
    expect(mild).not.toMatch(/trip/);
  });
});

describe("single-pack regression: one pack on the bench is the B1 twin", () => {
  const cases: [string, PackTwinConfig][] = [
    ["default discharge and rest", DEFAULT_CONFIG],
    ["CC/CV charge", { ...DEFAULT_CONFIG, initialSoc: [0.3, 0.3], steps: [{ kind: "charge-cccv", durationS: 3 * 3600 }, { kind: "rest", durationS: 600 }] }],
    ["discharge to under-voltage", { ...DEFAULT_CONFIG, initialSoc: [0.2, 0.2], steps: [{ kind: "discharge", currentA: 2, durationS: 3600 }, { kind: "rest", durationS: 600 }] }],
    ["pulse profile", { ...DEFAULT_CONFIG, steps: [{ kind: "profile", segments: [{ currentA: 3, durationS: 60 }, { currentA: 0.4, durationS: 240 }, { currentA: -1, durationS: 300 }, { currentA: 0, durationS: 300 }] }] }],
    ["identical cells", { ...DEFAULT_CONFIG, cells: "identical", balancingOhm: 39 }],
  ];
  for (const [name, b1] of cases) {
    it(name, () => {
      const single = runPackTwin(b1);
      const bench = runNetwork(cfg({ packCount: 1, soc: b1.initialSoc[0], cells: b1.cells, common: { balancingOhm: b1.balancingOhm } as never, steps: b1.steps, dtS: b1.dtS }));
      invariants(bench);
      expect(bench.samples.length).toBe(single.samples.length);
      single.samples.forEach((s, i) => {
        const p = bench.samples[i]!.packs[0]!;
        expect(bench.samples[i]!.tS).toBe(s.tS);
        expect(p.iA).toBe(s.iA);
        expect(p.soc).toEqual(s.soc);
        expect(p.v1V).toEqual(s.v1V);
        expect(p.cellV).toEqual(s.cellV);
        expect(p.balancing).toEqual(s.balancing);
        expect(p.mode).toBe(s.mode);
      });
      expect(bench.ledgers.P1).toEqual(single.ledger);
      const kinds = (e: { tS: number; kind: string }[]) => e.filter((x) => !["isolated", "all-packs-isolated"].includes(x.kind)).map((x) => `${x.tS}:${x.kind}`);
      expect(kinds(bench.events)).toEqual(kinds(single.events));
    });
  }
});

describe("identical packs share equally (analytical: I_k = I_bus / N)", () => {
  for (const n of [2, 3, 4]) {
    it(`${n} packs`, () => {
      const iBus = 1.4 * n;
      const r = runNetwork(cfg({ packCount: n, cells: "identical", soc: 0.9, steps: [{ kind: "discharge", currentA: iBus, durationS: 1800 }, { kind: "rest", durationS: 300 }] }));
      invariants(r);
      const single = runPackTwin({ ...DEFAULT_CONFIG, cells: "identical", steps: [{ kind: "discharge", currentA: 1.4, durationS: 1800 }, { kind: "rest", durationS: 300 }] });
      r.samples.forEach((s, i) => {
        for (const p of s.packs) {
          expect(Math.abs(p.iA - s.busA / n)).toBeLessThan(1e-12);
          expect(Math.abs(p.soc[0]! - single.samples[i]!.soc[0]!)).toBeLessThan(1e-13);
        }
      });
      // Every pack's energy equals the single pack's at I_bus/N; the bus delivered N times that.
      for (const p of r.packs) expect(Math.abs(r.ledgers[p.id]!.terminalJ - single.ledger.terminalJ)).toBeLessThan(1e-7);
      expect(Math.abs(r.bus.deliveredJ - n * single.ledger.terminalJ)).toBeLessThan(1e-6);
      expect(r.bus.internalTransferJ).toBeLessThan(1e-9);
      expect(r.samples.every((s) => s.socBench === s.socLowest || Math.abs(s.socBench - s.socLowest) < 1e-12)).toBe(true);
    });
  }
});

describe("mismatched packs against independent solutions", () => {
  it("resistance mismatch: first-step sharing equals the closed-form linear split", () => {
    // Within one OCV segment, from rest, the step-average voltage is exactly affine in I:
    // V̄_k = E − I R̄_k, R̄_k = Σ_cells [R0 + R1 (1 − τ(1 − e^{−h/τ})/h) + m h / (2 Q)], m the segment slope.
    const k = 40, soc0 = 0.5 * (REFERENCE_OCV.soc[k]! + REFERENCE_OCV.soc[k + 1]!);
    const h = 1, iBus = 3;
    const r = runNetwork(cfg({ packCount: 3, cells: "identical", soc: soc0, dtS: h, overrides: { ...packOverride("P2", { r0Ohm: 0.07 }), ...packOverride("P3", { r0Ohm: 0.025 }) }, steps: [{ kind: "discharge", currentA: iBus, durationS: h }] }));
    invariants(r);
    const c = REFERENCE_CELL_ECM, tau = c.r1Ohm * c.c1F, m = ocvSlope(REFERENCE_OCV, soc0);
    const Rbar = [0.04, 0.07, 0.025].map((r0) => 2 * (r0 + c.r1Ohm * (1 - (tau * (1 - Math.exp(-h / tau))) / h) + (m * h) / (2 * 3600 * c.capacityAh)));
    const G = Rbar.reduce((a, x) => a + 1 / x, 0);
    r.samples[1]!.packs.forEach((p, j) => expect(Math.abs(p.iA - iBus / Rbar[j]! / G)).toBeLessThan(1e-11));
    expect(r.samples[1]!.packs[1]!.iA).toBeLessThan(r.samples[1]!.packs[0]!.iA);
  });

  const mixed = cfg({ packCount: 3, cells: "identical", soc: 0.5,
    overrides: { ...packOverride("P2", { initialSoc: 0.45, r0Ohm: 0.06 }), "P3.B1": { capacityAh: 2.0 }, "P3.B2": { capacityAh: 2.0, initialSoc: 0.52 } } });
  it("SOC, resistance and capacity mismatch under load converge to the continuous-time reference (first order in h)", () => {
    const ref = reference(mixed, 4.2, 600, 0.005);
    const err = [5, 1, 0.25].map((dt) => {
      const r = runNetwork({ ...mixed, dtS: dt, steps: [{ kind: "discharge", currentA: 4.2, durationS: 600 }] });
      invariants(r);
      return errorsAgainst(r, ref);
    });
    expect(err[0]!.current).toBeLessThan(2e-3);
    expect(err[2]!.current).toBeLessThan(1e-4);
    expect(err[0]!.current / err[1]!.current).toBeGreaterThan(3.5);
    expect(err[1]!.current / err[2]!.current).toBeGreaterThan(3.5);
    expect(err[2]!.soc).toBeLessThan(1e-8);
  });
  it("SOC mismatch at rest: circulating current, nothing external, transfer counted once", () => {
    const rest = cfg({ packCount: 2, cells: "identical", soc: 0.55, overrides: packOverride("P2", { initialSoc: 0.5 }), dtS: 0.5, steps: [{ kind: "rest", durationS: 600 }] });
    const r = runNetwork(rest);
    invariants(r);
    const ref = reference(rest, 0, 600, 0.005);
    expect(errorsAgainst(r, ref).current).toBeLessThan(1e-4);
    expect(r.samples[1]!.packs[0]!.iA).toBeGreaterThan(0.3);
    expect(Math.abs(r.samples[1]!.packs[0]!.iA + r.samples[1]!.packs[1]!.iA)).toBeLessThan(1e-12);
    expect(r.bus.deliveredJ + r.bus.receivedJ).toBeLessThan(1e-6);
    expect(r.bus.internalTransferJ).toBeGreaterThan(100);
    expect(Math.abs(r.bus.packOutJ - r.bus.internalTransferJ)).toBeLessThan(1e-6);
    // The giving pack's chemical energy went to the receiving pack and to heat: nothing is double counted.
    const [g, t] = [r.ledgers.P1!, r.ledgers.P2!];
    expect(Math.abs(g.terminalJ + t.terminalJ)).toBeLessThan(1e-6);
    expect(Math.abs(g.chemicalJ + t.chemicalJ - (r.aggregate.heatR0J + r.aggregate.heatR1J + r.aggregate.rcStoredJ + r.aggregate.balanceJ))).toBeLessThan(1e-6);
    const gap = r.samples.map((s) => s.packs[0]!.socLimiting - s.packs[1]!.socLimiting);
    // The SOC gap closes monotonically (the circulating current decays with the OCV difference).
    expect(gap.every((g, i) => i === 0 || g <= gap[i - 1]! + 1e-15)).toBe(true);
    expect(gap[gap.length - 1]!).toBeLessThan(0.5 * gap[0]!);
  });
  it("capacity mismatch: the smaller pack carries less as it empties; delivered charge follows capacity", () => {
    // 3.6 Ah from 4.56 Ah available: stops before either pack reaches under-voltage.
    const r = runNetwork(cfg({ packCount: 2, cells: "identical", soc: 0.95, overrides: packOverride("P2", { capacityAh: 2.0 }), steps: [{ kind: "discharge", currentA: 2.4, durationS: 5400 }] }));
    invariants(r);
    expect(r.events).toEqual([]);
    const first = r.samples[1]!, s = r.samples[r.samples.length - 1]!;
    expect(Math.abs(first.packs[0]!.iA - first.packs[1]!.iA)).toBeLessThan(0.01);
    expect(s.packs[1]!.iA).toBeLessThan(0.8 * s.packs[0]!.iA);
    const q = r.packs.map((p) => r.ledgers[p.id]!.chargeC[0]! / 3600);
    expect(Math.abs(q[0]! + q[1]! - 3.6)).toBeLessThan(1e-9);
    expect(q[1]! / q[0]!).toBeGreaterThan(0.6);
    expect(q[1]! / q[0]!).toBeLessThan(2.0 / 2.8 + 0.05);
    // Parallel packs settle by voltage: with one OCV curve their SOCs stay close although their capacities differ.
    expect(Math.abs(s.packs[0]!.soc[0]! - s.packs[1]!.soc[0]!)).toBeLessThan(0.05);
  });
});

describe("protection, isolation and redistribution", () => {
  // In parallel a pack with a low SOC is held up by the others; a pack with a weak cell (intra-pack imbalance) is
  // the one that reaches its cell under-voltage first.
  it("an under-voltage pack is isolated and the others carry its current", () => {
    const r = runNetwork(cfg({ packCount: 3, cells: "identical", soc: 0.5, overrides: { "P3.B1": { initialSoc: 0.1 } }, steps: [{ kind: "discharge", currentA: 6, durationS: 1500 }] }));
    invariants(r);
    expect(r.samples[0]!.packs[2]!.iA).toBeLessThan(0); // P3 is charged by P1 and P2 at first
    const uv = r.events.find((e) => e.kind === "underVoltage")!;
    expect(uv.pack).toBe("P3");
    expect(r.events).toContainEqual({ tS: uv.tS, pack: "P3", kind: "isolated" });
    const after = r.samples.filter((s) => s.tS > uv.tS + 1e-9);
    expect(after.length).toBeGreaterThan(10);
    for (const s of after) {
      expect(s.packs[2]!.connected).toBe(false);
      expect(s.packs[2]!.iA).toBe(0);
      expect(s.activePacks).toBe(2);
      expect(Math.abs(s.packs[0]!.iA + s.packs[1]!.iA - 6)).toBeLessThan(1e-12);
      expect(s.unservedA).toBeCloseTo(0, 12);
    }
    expect(r.samples[r.samples.length - 1]!.packs[2]!.faults).toEqual(["underVoltage"]);
  });
  it("redistribution trips over-current in the remaining packs at the same instant, in pack order, then all are isolated", () => {
    const r = runNetwork(cfg({ packCount: 3, cells: "identical", soc: 0.5, overrides: { "P3.B1": { initialSoc: 0.25 } }, steps: [{ kind: "discharge", currentA: 9, durationS: 1500 }] }));
    invariants(r);
    const uv = r.events.find((e) => e.kind === "underVoltage")!;
    const at = r.events.filter((e) => e.tS === uv.tS).map((e) => `${e.pack}:${e.kind}`);
    expect(at).toEqual(["P3:underVoltage", "P3:isolated", "P1:overCurrentDischarge", "P1:isolated", "P2:overCurrentDischarge", "P2:isolated", "bus:all-packs-isolated"]);
    const last = r.samples[r.samples.length - 1]!;
    expect(last).toMatchObject({ state: "all-isolated", busV: null, busA: 0, activePacks: 0, unservedA: 9, busPowerW: 0 });
  });
  it("simultaneous protection of identical packs is deterministic and ordered by pack", () => {
    const c = cfg({ packCount: 2, cells: "identical", soc: 0.08, steps: [{ kind: "discharge", currentA: 3, durationS: 900 }, { kind: "rest", durationS: 300 }] });
    const a = runNetwork(c, () => 0), b = runNetwork(c, () => 0);
    invariants(a);
    const uv = a.events.filter((e) => e.kind === "underVoltage");
    expect(uv.map((e) => e.pack)).toEqual(["P1", "P2"]);
    expect(uv[0]!.tS).toBe(uv[1]!.tS);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // No automatic reconnection: under-voltage releases only under charge current, which an isolated pack never gets.
    expect(a.events.some((e) => e.kind === "reconnected")).toBe(false);
    expect(a.samples[a.samples.length - 1]!.activePacks).toBe(0);
  });
  it("per-cell temperature: a hot cell isolates its pack (over-temperature), a cold cell blocks its charge FET", () => {
    const hot = runNetwork(cfg({ packCount: 2, overrides: { "P2.B1": { temperatureC: 65 } }, steps: [{ kind: "discharge", currentA: 2, durationS: 600 }] }));
    invariants(hot);
    expect(hot.events.slice(0, 2)).toEqual([{ tS: 0, pack: "P2", kind: "overTemperature" }, { tS: 0, pack: "P2", kind: "isolated" }]);
    expect(hot.samples.every((s) => Math.abs(s.packs[0]!.iA - 2) < 1e-12)).toBe(true);
    const cold = runNetwork(cfg({ packCount: 2, overrides: { "P1.B2": { temperatureC: -5 } }, steps: [{ kind: "discharge", currentA: 2, durationS: 600 }] }));
    expect(cold.events[0]).toEqual({ tS: 0, pack: "P1", kind: "underTemperatureCharge" });
    expect(cold.samples[1]!.packs[0]!).toMatchObject({ connected: false, chargeFet: false, dischargeFet: true, iA: 0 });
  });
  it("the per-cell temperature rule is bmsEvaluate's rule on the combined faults", () => {
    const b = REFERENCE_BMS, v = [3.7, 3.7];
    const both = evaluatePackBms(b, initialBms(), v, 1, [70, -10]);
    expect(both.faults).toMatchObject({ overTemperature: true, underTemperatureCharge: true });
    expect([both.chargeFet, both.dischargeFet, both.mode]).toEqual([false, false, "fault"]);
    const same = evaluatePackBms(b, initialBms(), v, 1, [25, 25]);
    expect([same.chargeFet, same.dischargeFet, same.mode]).toEqual([true, true, "discharging"]);
  });
});

describe("charging", () => {
  it("bench CC/CV: CC per connected pack, CV holds the highest cell at 4.2 V, terminates, ledgers close", () => {
    const r = runNetwork(cfg({ packCount: 2, soc: 0.4, overrides: packOverride("P2", { initialSoc: 0.45 }), steps: [{ kind: "charge-cccv", durationS: 4 * 3600 }, { kind: "rest", durationS: 600 }] }));
    invariants(r);
    expect(r.events.filter((e) => e.pack === "bus").map((e) => e.kind)).toEqual(["charge-start", "cv-reached", "charge-terminated"]);
    const cc = r.samples.filter((s) => s.state === "charging-cc");
    expect(cc.every((s) => Math.abs(s.busA + 2.8) < 1e-12)).toBe(true);
    const cv = r.samples.filter((s) => s.state === "charging-cv");
    expect(cv.length).toBeGreaterThan(100);
    // At each CV sub-step start the highest cell sits at 4.2 V under its current; it rises < 1 mV within the 1 s sub-step.
    expect(Math.max(...cv.flatMap((s) => s.packs.flatMap((p) => p.cellV)))).toBeLessThan(4.201);
    expect(r.samples.every((s) => s.packs.every((p) => p.iA > -REFERENCE_BMS.ocChargeA))).toBe(true);
    expect(r.bus.receivedJ).toBeGreaterThan(30000);
    expect(r.bus.deliveredJ).toBeLessThan(1e-6);
  });
  it("constant-current bench charge splits unequally between unequal packs", () => {
    const r = runNetwork(cfg({ packCount: 2, cells: "identical", soc: 0.3, overrides: packOverride("P2", { r0Ohm: 0.08 }), steps: [{ kind: "charge", currentA: 2.4, durationS: 1800 }] }));
    invariants(r);
    const s = r.samples[10]!;
    expect(s.packs[0]!.iA).toBeLessThan(s.packs[1]!.iA);
    expect(Math.abs(s.busA + 2.4)).toBeLessThan(1e-12);
  });
  it("too large a mismatch trips the charge over-current of the emptier pack (physical, not a solver failure)", () => {
    const r = runNetwork(cfg({ packCount: 2, soc: 0.3, overrides: packOverride("P2", { initialSoc: 0.5 }), steps: [{ kind: "charge-cccv", durationS: 3600 }] }));
    invariants(r);
    expect(r.events.slice(0, 3).map((e) => `${e.pack}:${e.kind}`)).toEqual(["bus:charge-start", "P1:overCurrentCharge", "P1:isolated"]);
  });
});

describe("pulse loads, energy accounting and reproducibility", () => {
  it("pulsed bench load on four packs keeps KCL, KVL and every ledger closed", () => {
    const pulses = Array.from({ length: 12 }, (_, i) => ({ currentA: i % 2 ? 0.8 : 11, durationS: i % 2 ? 120 : 30 }));
    const r = runNetwork(cfg({ packCount: 4, soc: 0.8, steps: [{ kind: "profile", segments: [...pulses, { currentA: 0, durationS: 600 }] }] }));
    invariants(r);
    expect(r.residuals.maxNewtonIterations).toBeLessThanOrEqual(5);
    // Delivered energy is what left the packs minus pack-to-pack transfer; losses stay inside the pack ledgers.
    expect(Math.abs(r.bus.deliveredJ - (r.bus.packOutJ - r.bus.internalTransferJ))).toBeLessThan(1e-6);
    const chem = Object.values(r.ledgers).reduce((a, l) => a + l.chemicalJ, 0);
    expect(Math.abs(chem - (r.bus.deliveredJ - r.bus.receivedJ) - (r.aggregate.heatR0J + r.aggregate.heatR1J + r.aggregate.rcStoredJ + r.aggregate.balanceJ))).toBeLessThan(1e-6);
  });
  it("a run is reproducible and its identifier depends only on the configuration", () => {
    const c = cfg({ packCount: 3, overrides: { "P2.B1": { r0Ohm: 0.05 } } });
    const a = runNetwork(c, () => 0), b = runNetwork(structuredClone(c), () => 0);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.record.runId).toBe(networkRunId({ ...c, overrides: { "P2.B1": { r0Ohm: 0.05 } } }));
    expect(networkRunId(cfg({ packCount: 2 }))).not.toBe(networkRunId(cfg({ packCount: 3 })));
    expect(a.record).toMatchObject({ schema: "cubetwin.battery-network-run/1", provenance: "SIMULATED", topology: { kind: "parallel", bus: "virtual laboratory bench", spacecraftPack: "P1" } });
    expect(a.record.assumptions).toBe(BENCH_ASSUMPTIONS);
  });
});
