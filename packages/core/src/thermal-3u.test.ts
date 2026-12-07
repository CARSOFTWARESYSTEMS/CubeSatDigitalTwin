import { describe, expect, test } from "vitest";
import { R_EARTH, STEFAN_BOLTZMANN as SIGMA } from "./constants";
import { sphereViewFactorToEarth } from "./eclipse";
import { massProperties } from "./hardware/registry";
import { semiMajorAxis } from "./orbit";
import { xoshiro128ss } from "./prng";
import { applyOverrides } from "./mission";
import { scenarioParameters } from "./reference";
import { simulate } from "./simulate";
import { steadyState } from "./thermal-network";
import { FACE_IDS } from "./spacecraft";
import { BODY_NODES, DEFAULT_BODY, bodyEnvironment, bodyFlows, bodyView, bodyNetwork, capacityShares, inputJumps, plateViewFactorToSphere, runBody, thermalModes, type BodySpec } from "./thermal-3u";

const base = scenarioParameters("nominal");
const r500 = semiMajorAxis(base.orbit.altitude);

/** Fraction of cosine-weighted rays from a plate (normal λ from nadir) that hit the sphere. */
function monteCarloF(r: number, lam: number, n: number, seed: number): number {
  const rnd = xoshiro128ss(seed);
  const P = [0, 0, r];
  // plate frame: normal nrm = (sin λ, 0, −cos λ); tangents t1 = (cos λ, 0, sin λ), t2 = (0, 1, 0)
  const nrm = [Math.sin(lam), 0, -Math.cos(lam)], t1 = [Math.cos(lam), 0, Math.sin(lam)], t2 = [0, 1, 0];
  let hit = 0;
  for (let i = 0; i < n; i++) {
    const u = rnd(), v = rnd();
    const sr = Math.sqrt(u), ph = 2 * Math.PI * v, cz = Math.sqrt(1 - u);
    const d = [0, 1, 2].map((k) => sr * Math.cos(ph) * t1[k]! + sr * Math.sin(ph) * t2[k]! + cz * nrm[k]!);
    const pd = P[0]! * d[0]! + P[1]! * d[1]! + P[2]! * d[2]!;
    if (pd < 0 && r * r - pd * pd < R_EARTH * R_EARTH) hit++;
  }
  return hit / n;
}

describe("thermal-3u.ts (lesson 23)", () => {
  test("flat plate to a sphere: the closed form against Monte Carlo rays, continuity, and nadir/zenith", () => {
    for (const deg of [0, 30, 60, 75, 90, 105, 120, 150]) {
      const lam = (deg * Math.PI) / 180;
      const F = plateViewFactorToSphere(r500, lam);
      const mc = monteCarloF(r500, lam, 200_000, 7 + deg);
      expect(Math.abs(F - mc)).toBeLessThan(0.004); // ≈ 4 standard errors
    }
    const H = r500 / R_EARTH, lim = Math.acos(1 / H);
    for (const edge of [lim, Math.PI - lim]) expect(Math.abs(plateViewFactorToSphere(r500, edge - 1e-9) - plateViewFactorToSphere(r500, edge + 1e-9))).toBeLessThan(1e-8);
    expect(plateViewFactorToSphere(r500, 0)).toBeCloseTo((R_EARTH / r500) ** 2, 14);
    expect(plateViewFactorToSphere(r500, Math.PI)).toBe(0);
  });

  test("averaged over all orientations, the plate factor is the sphere factor the one-node engine uses", () => {
    for (const alt of [300e3, 500e3, 2000e3, 36000e3]) {
      const r = semiMajorAxis(alt), H = r / R_EARTH, lim = Math.acos(1 / H);
      // ½ ∫ F(λ) sin λ dλ, Simpson on each smooth piece
      const simpson = (a: number, b: number, n = 4000) => { const h = (b - a) / n; let s = 0; for (let k = 0; k <= n; k++) { const x = a + k * h; s += (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * plateViewFactorToSphere(r, x) * Math.sin(x); } return (s * h) / 3; };
      const avg = 0.5 * (simpson(0, lim) + simpson(lim, Math.PI - lim));
      expect(avg).toBeCloseTo(sphereViewFactorToEarth(r), 9);
    }
  });

  test("heat capacities: shares of the registry's masses, summing to the engine's 3600 J/K", () => {
    const { share, massG, totalG } = capacityShares();
    expect(totalG).toBeCloseTo(massProperties().massKg * 1000, 9);
    expect(BODY_NODES.reduce((s, n) => s + share[n], 0)).toBeCloseTo(1, 12);
    for (const n of BODY_NODES) expect(massG[n]).toBeGreaterThan(0);
    expect(share["+X"]).toBeCloseTo(share["-Y"], 12); // four identical panels
    const m = bodyNetwork(base, DEFAULT_BODY);
    expect(BODY_NODES.reduce((s, n) => s + m.capacity[n], 0)).toBeCloseTo(base.thermal.heatCapacity, 9);
  });

  test("Earth face by face: nadir pointing puts (R/r)² on the nadir face, nothing on the zenith face, the edge-on value on the four sides", () => {
    const p = applyOverrides(base, { operations: { attitude: "nadir" } });
    const run = simulate(p);
    const env = bodyEnvironment(p, DEFAULT_BODY, run);
    const h = env.at(1234);
    const r = Math.hypot(...run.samples[0]!.r);
    expect(h.faces["+X"].viewFactor).toBeCloseTo((R_EARTH / r) ** 2, 9);
    expect(h.faces["-X"].viewFactor).toBe(0);
    for (const f of ["+Y", "-Y", "+Z", "-Z"] as const) expect(h.faces[f].viewFactor).toBeCloseTo(plateViewFactorToSphere(r, Math.PI / 2), 9);
    expect(h.faces["+X"].infraredW).toBeCloseTo(p.thermal.emissivity * p.environment.earthInfrared * 0.1 * 0.3405 * (R_EARTH / r) ** 2, 9);
  });

  test("the one-node limit: stiff joints and the engine's sphere factor reproduce the engine's own temperature", () => {
    const run = simulate(base);
    const stiff: BodySpec = { ...DEFAULT_BODY, jointWPerK: 1e4, stackWPerK: 1e4, earth: "sphere" };
    const body = runBody(base, stiff, run, { dtS: 10, recordEveryS: 60 });
    const eng = run.samples;
    let j = 0, worst = 0, spread = 0;
    body.t.forEach((t, i) => {
      while (j < eng.length - 2 && eng[j + 1]!.t <= t) j++;
      const a = eng[j]!, b = eng[j + 1]!;
      const Te = a.temperatureK + ((b.temperatureK - a.temperatureK) * (t - a.t)) / Math.max(1e-9, b.t - a.t);
      worst = Math.max(worst, Math.abs(body.meanK[i]! - Te));
      const Ts = BODY_NODES.map((n) => body.T[n][i]!);
      spread = Math.max(spread, Math.max(...Ts) - Math.min(...Ts));
    });
    expect(worst).toBeLessThan(0.05);
    expect(spread).toBeLessThan(0.05);
    // the heat delivered over the day is the engine's heat (both integrate the same inputs)
    const engJ = eng.reduce((s, x) => s + x.heatGeneratedW * x.dt, 0);
    expect(Math.abs(body.ledger.inJ - engJ) / engJ).toBeLessThan(0.005);
  }, 60_000);

  test("the default body: ledger closes, halving the step changes no node by more than 0.005 K, faces differ", () => {
    const run = simulate(base);
    const a = runBody(base, DEFAULT_BODY, run, { dtS: 10, recordEveryS: 60 });
    const b = runBody(base, DEFAULT_BODY, run, { dtS: 5, recordEveryS: 60 });
    expect(Math.abs(a.ledger.closureJ)).toBeLessThan(1e-9 * a.ledger.inJ);
    let d = 0;
    for (const n of BODY_NODES) a.T[n].forEach((x, i) => { d = Math.max(d, Math.abs(x - b.T[n][i]!)); });
    expect(d).toBeLessThan(0.005);
    // with real joints, the sunlit face runs warmer than the shaded one and the inside lags
    const last = a.t.length - 1;
    expect(a.T["+X"][last]! - a.T["-X"][last]!).toBeGreaterThan(5);
  }, 60_000);

  test("breaking only at the input jumps (eclipse edges, switching) matches stepping on every engine sub-step", () => {
    for (const attitude of ["sun-face", "nadir"]) {
      const p = applyOverrides(base, { operations: { attitude } });
      const run = simulate(p);
      const ref = runBody(p, DEFAULT_BODY, run, { dtS: 5, breaks: "every-substep" });
      const fast = runBody(p, DEFAULT_BODY, run, { dtS: 20 });
      let d = 0;
      for (const n of BODY_NODES) fast.T[n].forEach((x, i) => { d = Math.max(d, Math.abs(x - ref.T[n][i]!)); });
      expect(d).toBeLessThan(0.02);
      expect(inputJumps(run).length).toBeLessThan(run.samples.length / 50);
    }
  }, 60_000);

  test("flows at an instant balance every node at steady state; the Sun sits on +X in the engine's sun-facing attitude", () => {
    const run = simulate(base);
    const model = bodyNetwork(base, DEFAULT_BODY);
    const env = bodyEnvironment(base, DEFAULT_BODY, run, model);
    const q = env.heat(1000);
    const ss = steadyState(model.net, q, 280);
    const T = Object.fromEntries(BODY_NODES.map((n, j) => [n, ss.T[j]!])) as Record<(typeof BODY_NODES)[number], number>;
    const fl = bodyFlows(model, T);
    FACE_IDS.forEach((f, j) => expect(Math.abs(q[j]! - fl.toSpace[f] - fl.joint[f] - fl.toInside[f])).toBeLessThan(1e-8));
    expect(Math.abs(FACE_IDS.reduce((s, f) => s + fl.joint[f], 0) - fl.stack)).toBeLessThan(1e-8);
    expect(Math.abs(q[BODY_NODES.indexOf("inside")]! + FACE_IDS.reduce((s, f) => s + fl.toInside[f], 0) + fl.stack)).toBeLessThan(1e-8);
    const v = bodyView(base, run, 1000);
    expect(v.sun[0]).toBeCloseTo(1, 12);
    expect(Math.hypot(...v.nadir)).toBeCloseTo(1, 12);
  });

  test("modes: the slowest is the whole body (the one-node time constant), and the decomposition is exact", () => {
    const T = 280;
    const stiff = bodyNetwork(base, { ...DEFAULT_BODY, jointWPerK: 1e5, stackWPerK: 1e5 });
    const m = thermalModes(stiff, T);
    const oneNode = base.thermal.heatCapacity / FACE_IDS.reduce((s, f) => s + 4 * SIGMA * stiff.optics[f].epsilon * stiff.areaM2[f] * T ** 3, 0);
    expect(m.tauS[0]! / oneNode).toBeCloseTo(1, 3);
    for (const n of BODY_NODES) expect(m.shapes[0]![n]).toBeCloseTo(1, 3); // every node moves together
    // trace(C⁻¹L) = Σ 1/τ: an invariant the rotations must keep
    const model = bodyNetwork(base, DEFAULT_BODY);
    const md = thermalModes(model, T);
    const idx = new Map(BODY_NODES.map((n, i) => [n, i] as const));
    let trace = 0;
    for (const l of model.net.links) {
      const g = l.kind === "conduction" ? l.conductanceWPerK : 4 * SIGMA * l.exchangeM2 * T ** 3;
      for (const e of [l.a, l.b]) if (idx.has(e as never)) trace += g / model.capacity[e as (typeof BODY_NODES)[number]];
    }
    expect(md.tauS.reduce((s, t) => s + 1 / t, 0) / trace).toBeCloseTo(1, 10);
    for (let i = 1; i < md.tauS.length; i++) expect(md.tauS[i]!).toBeLessThanOrEqual(md.tauS[i - 1]! * (1 + 1e-12));
  });
});
