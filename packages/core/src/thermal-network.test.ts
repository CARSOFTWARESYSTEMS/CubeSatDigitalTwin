import { describe, expect, test } from "vitest";
import { STEFAN_BOLTZMANN as SIGMA } from "./constants";
import { MATERIALS, materialById, plateNetwork, radiativeConductance, runNetwork, steadyState, type ThermalNetwork } from "./thermal-network";

const space = { id: "space", label: "Space", capacityJPerK: 0, fixedK: 0 };

describe("thermal-network.ts (lessons 22–24)", () => {
  test("one node, conduction to a boundary: the exact exponential, and RK4's fourth order", () => {
    const C = 900, G = 0.6, Tb = 250, q = 12, T0 = 320;
    const net: ThermalNetwork = { nodes: [{ id: "n", label: "n", capacityJPerK: C }, { id: "b", label: "b", capacityJPerK: 0, fixedK: Tb }], links: [{ kind: "conduction", a: "n", b: "b", conductanceWPerK: G }] };
    const Tinf = Tb + q / G, tau = C / G, D = 3 * tau;
    const exact = Tinf + (T0 - Tinf) * Math.exp(-D / tau);
    const err = (dt: number) => Math.abs(runNetwork(net, { T0K: [T0, Tb], durationS: D, dtS: dt, heat: () => [q, 0] }).samples.at(-1)!.T[0]! - exact);
    expect(err(10)).toBeLessThan(1e-9);
    const order = Math.log2(err(100) / err(50)); // h/τ ≈ 0.07 → 0.03: the asymptotic range
    expect(order).toBeGreaterThan(3.8); expect(order).toBeLessThan(4.2);
  });

  test("one node radiating to deep space: the exact cooling law T(t) = (T₀⁻³ + 3σR t / C)^(−1/3)", () => {
    const C = 3600, R = 0.85 * 0.1562, T0 = 300, D = 6 * 3600;
    const net: ThermalNetwork = { nodes: [{ id: "n", label: "n", capacityJPerK: C }, space], links: [{ kind: "radiation", a: "n", b: "space", exchangeM2: R }] };
    const run = runNetwork(net, { T0K: T0, durationS: D, dtS: 10, heat: () => [0, 0], recordEveryS: 600 });
    for (const s of run.samples) {
      const exact = (T0 ** -3 + (3 * SIGMA * R * s.t) / C) ** (-1 / 3);
      expect(Math.abs(s.T[0]! / exact - 1)).toBeLessThan(1e-9);
    }
  });

  test("the energy ledger closes on every run: stored = heat in − heat to the boundaries (round-off)", () => {
    // a radiating, conducting three-node network with an eclipse square wave
    const net: ThermalNetwork = {
      nodes: [{ id: "a", label: "a", capacityJPerK: 500 }, { id: "b", label: "b", capacityJPerK: 2000 }, { id: "c", label: "c", capacityJPerK: 300 }, space],
      links: [
        { kind: "conduction", a: "a", b: "b", conductanceWPerK: 0.8 }, { kind: "conduction", a: "b", b: "c", conductanceWPerK: 0.2 },
        { kind: "radiation", a: "a", b: "space", exchangeM2: 0.03 }, { kind: "radiation", a: "c", b: "space", exchangeM2: 0.05 }, { kind: "radiation", a: "a", b: "c", exchangeM2: 0.01 },
      ],
    };
    const P = 5677;
    const run = runNetwork(net, { T0K: 280, durationS: 5 * P, dtS: 7, heat: (t) => [(t % P) < 0.62 * P ? 30 : 0, 3, 0, 0] });
    expect(Math.abs(run.ledger.closureJ)).toBeLessThan(1e-9 * run.ledger.inJ);
    expect(run.ledger.inJ).toBeGreaterThan(0);
    expect(run.ledger.toBoundaryJ).toBeGreaterThan(0);
  });

  test("two nodes, linear: the steady state equals the closed form, and the transient reaches it", () => {
    // q into node 1; G12 between; G1b and G2b to a boundary at Tb
    const q = 10, G12 = 0.5, G1b = 0.1, G2b = 0.3, Tb = 200;
    const net: ThermalNetwork = {
      nodes: [{ id: "1", label: "1", capacityJPerK: 400 }, { id: "2", label: "2", capacityJPerK: 600 }, { id: "b", label: "b", capacityJPerK: 0, fixedK: Tb }],
      links: [{ kind: "conduction", a: "1", b: "2", conductanceWPerK: G12 }, { kind: "conduction", a: "1", b: "b", conductanceWPerK: G1b }, { kind: "conduction", a: "2", b: "b", conductanceWPerK: G2b }],
    };
    // (G12+G1b) u1 − G12 u2 = q ; −G12 u1 + (G12+G2b) u2 = 0, with u = T − Tb
    const det = (G12 + G1b) * (G12 + G2b) - G12 * G12;
    const u1 = (q * (G12 + G2b)) / det, u2 = (q * G12) / det;
    const ss = steadyState(net, [q, 0, 0]);
    expect(ss.T[0]).toBeCloseTo(Tb + u1, 9); expect(ss.T[1]).toBeCloseTo(Tb + u2, 9);
    expect(ss.iterations).toBeLessThanOrEqual(3); // linear: Newton is exact in one step
    const run = runNetwork(net, { T0K: Tb, durationS: 40 * 3600, dtS: 30, heat: () => [q, 0, 0] });
    expect(Math.abs(run.samples.at(-1)!.T[0]! - ss.T[0]!)).toBeLessThan(1e-6);
  });

  test("the plate: a thick conductor is isothermal at the two-sided radiative equilibrium; an insulated back drives it to α S / (ε σ)", () => {
    const sun = 1361, A = 0.01;
    const f = { alpha: 0.9, epsilon: 0.85 };
    const al = plateNetwork({ areaM2: A, thicknessM: 0.002, material: materialById("al6061"), front: f, back: f, sunCos: 1, solarWm2: sun });
    const ssAl = steadyState(al.net, al.heat());
    const twoSided = ((0.9 * sun) / (SIGMA * (0.85 + 0.85))) ** 0.25;
    expect(Math.abs(ssAl.T[0]! - twoSided)).toBeLessThan(0.05); // 2 mm aluminium: a few hundredths of a kelvin across
    expect(ssAl.T[0]! - ssAl.T[1]!).toBeGreaterThan(0);
    // energy: the absorbed sunlight leaves by the two faces
    expect(Math.abs(ssAl.flows[1]! + ssAl.flows[2]! - 0.9 * sun * A)).toBeLessThan(1e-9);
    // a back of zero emittance (perfect insulation): the plate sits at (α S / (ε σ))^¼ on both faces
    const ins = plateNetwork({ areaM2: A, thicknessM: 0.002, material: materialById("fr4"), front: f, back: { alpha: 0, epsilon: 0 }, sunCos: 1, solarWm2: sun });
    const ssIns = steadyState(ins.net, ins.heat());
    const oneSided = ((0.9 * sun) / (SIGMA * 0.85)) ** 0.25;
    expect(ssIns.T[0]).toBeCloseTo(oneSided, 9); expect(ssIns.T[1]).toBeCloseTo(oneSided, 9);
    // a poor conductor with an emitting back: a real gradient, between the two limits
    const fr4 = plateNetwork({ areaM2: A, thicknessM: 0.002, material: materialById("fr4"), front: f, back: f, sunCos: 1, solarWm2: sun });
    const ssF = steadyState(fr4.net, fr4.heat());
    // what crosses the plate is what the back radiates: G (T_f − T_b) = ε_b σ A T_b⁴
    expect(Math.abs(fr4.G * (ssF.T[0]! - ssF.T[1]!) - 0.85 * SIGMA * A * ssF.T[1]! ** 4)).toBeLessThan(1e-9);
    expect(ssF.T[0]! - ssF.T[1]!).toBeGreaterThan(300 * (ssAl.T[0]! - ssAl.T[1]!)); // glass-epoxy vs aluminium: k ratio ≈ 560
    expect(ssF.T[0]!).toBeLessThan(oneSided); expect(ssF.T[0]!).toBeGreaterThan(twoSided);
  });

  test("TR-BDF2 for stiff networks: second order, a closed ledger, and a stiff aluminium panel matched to a fine RK4 run", () => {
    // second order on the exact exponential
    const C = 900, G = 0.6, Tb = 250, q = 12, T0 = 320;
    const one: ThermalNetwork = { nodes: [{ id: "n", label: "n", capacityJPerK: C }, { id: "b", label: "b", capacityJPerK: 0, fixedK: Tb }], links: [{ kind: "conduction", a: "n", b: "b", conductanceWPerK: G }] };
    const Tinf = Tb + q / G, D = 3 * C / G;
    const exact = Tinf + (T0 - Tinf) * Math.exp(-D * G / C);
    const err = (dt: number) => Math.abs(runNetwork(one, { T0K: [T0, Tb], durationS: D, dtS: dt, heat: () => [q, 0], method: "trbdf2" }).samples.at(-1)!.T[0]! - exact);
    const order = Math.log2(err(100) / err(50));
    expect(order).toBeGreaterThan(1.8); expect(order).toBeLessThan(2.2);
    // a 1.6 mm aluminium panel: through-thickness time constant ≈ 20 ms, radiative ≈ minutes
    const f = { alpha: 0.9, epsilon: 0.85 };
    const pn = plateNetwork({ areaM2: 0.01, thicknessM: 0.0016, material: materialById("al6061"), front: f, back: { alpha: 0.18, epsilon: 0.9 }, sunCos: 1, solarWm2: 1361 });
    expect((pn.C / 2) / pn.G).toBeLessThan(0.05);
    const imp = runNetwork(pn.net, { T0K: [293.15, 293.15, 0], durationS: 120, dtS: 2, heat: () => pn.heat(), method: "trbdf2" });
    const ref = runNetwork(pn.net, { T0K: [293.15, 293.15, 0], durationS: 120, dtS: 0.005, heat: () => pn.heat() });
    expect(Math.abs(imp.samples.at(-1)!.T[0]! - ref.samples.at(-1)!.T[0]!)).toBeLessThan(0.05);
    expect(Math.abs(imp.ledger.closureJ)).toBeLessThan(1e-9 * imp.ledger.inJ);
    // RK4 at the same 2 s step is unstable on this network
    const bad = runNetwork(pn.net, { T0K: [293.15, 293.15, 0], durationS: 20, dtS: 2, heat: () => pn.heat() }).samples.at(-1)!.T[0]!;
    expect(Number.isFinite(bad) && Math.abs(bad - ref.samples.at(-1)!.T[0]!) < 1).toBe(false);
    // and over a long sunlit run it settles on the Newton steady state
    const long = runNetwork(pn.net, { T0K: [293.15, 293.15, 0], durationS: 6 * 3600, dtS: 5, heat: () => pn.heat(), method: "trbdf2" });
    const ss = steadyState(pn.net, pn.heat());
    expect(Math.abs(long.samples.at(-1)!.T[0]! - ss.T[0]!)).toBeLessThan(1e-6);
  });

  test("conduction against radiation: the linearised radiative conductance 4σεA T³, and sensible materials", () => {
    expect(radiativeConductance(1, 300)).toBeCloseTo(4 * SIGMA * 27e6, 9); // ≈ 6.1 W/(m² K)
    for (const m of MATERIALS) { expect(m.conductivity).toBeGreaterThan(0); expect(m.density * m.specificHeat).toBeGreaterThan(1e6); }
    expect(() => steadyState({ nodes: [{ id: "x", label: "x", capacityJPerK: 1 }, space], links: [] }, [1, 0])).toThrow(/Singular/);
  });

  test("breaks: a square-wave input integrated across its jumps is first order; stepping on the jumps restores second order", () => {
    // one node conducting to a boundary, linear so the exact answer is known: C dT/dt = q(t) − G (T − Tb)
    const C = 300, G = 2, Tb = 250, P = 600, on = 380, q0 = 40, T0 = 270;
    const net: ThermalNetwork = { nodes: [{ id: "n", label: "n", capacityJPerK: C }, { id: "b", label: "b", capacityJPerK: 0, fixedK: Tb }], links: [{ kind: "conduction", a: "n", b: "b", conductanceWPerK: G }] };
    const qOf = (t: number) => ((t % P) < on ? q0 : 0);
    const D = 3 * P, tau = C / G;
    let Te = T0; // exact: piecewise exponentials
    for (let t = 0; t < D - 1e-9;) { const end = Math.min(D, Math.floor(t / P) * P + ((t % P) < on ? on : P)); const Tinf = Tb + qOf(t) / G; Te = Tinf + (Te - Tinf) * Math.exp(-(end - t) / tau); t = end; }
    const breaks = [1, 2, 3].flatMap((k) => [(k - 1) * P + on, k * P]);
    const err = (dt: number, withBreaks: boolean) => {
      const r = runNetwork(net, { T0K: T0, durationS: D, dtS: dt, heat: (t) => [qOf(t), 0], method: "trbdf2", ...(withBreaks ? { breaksS: breaks } : {}) });
      expect(Math.abs(r.ledger.closureJ)).toBeLessThan(1e-9 * Math.max(1, r.ledger.inJ));
      return Math.abs(r.samples.at(-1)!.T[0]! - Te);
    };
    // dt chosen so the jumps fall inside steps when there are no breaks (380 and 600 are not multiples of 7 or 3.5)
    const smear = err(7, false) / err(3.5, false), clean = err(7, true) / err(3.5, true);
    expect(smear).toBeLessThan(2.6); // ≈ 2: first order
    expect(clean).toBeGreaterThan(3.5); // ≈ 4: second order
    expect(err(7, true)).toBeLessThan(err(7, false));
  });
});
