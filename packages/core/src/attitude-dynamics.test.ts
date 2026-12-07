import { describe, expect, test } from "vitest";
import {
  ADCS_DEFAULTS, DIPOLE_B0_T, IGRF13_DIPOLE, bangBangSlew, dipoleFieldEcef, gravityGradientTorque, intermediateAxisGrowth, nutationRate, pitchLibration,
  qAngleDeg, qConj, qFromAxisAngle, qMul, qRotate, qRotateInv, registryInertia, simulateAttitude, symmetricEigen3, triad, type AttitudeSpec, type Quat,
} from "./attitude-dynamics";
import { DEG } from "./constants";
import { massProperties } from "./hardware/registry";
import { circularOrbit } from "./orbit";
import { geometryContext } from "./geometry";
import { scenarioParameters } from "./reference";
import { attitudeMatrix } from "./spacecraft";
import { quatFromMat } from "./vec";

const P = scenarioParameters("nominal");
const I = registryInertia();
const free = (w0: readonly number[], durationS: number, dtS = 0.1, q0: Quat = [0, 0, 0, 1], extra: Partial<AttitudeSpec> = {}) =>
  simulateAttitude(P, { durationS, dtS, controlPeriodS: 1, q0, w0, torques: { gravityGradient: false, residualDipole: false }, controller: "none", recordEveryS: 1, ...extra });
const along = (k: 0 | 1 | 2, s: number) => I.axes[k].map((x) => x * s);

describe("attitude dynamics (lesson 25)", () => {
  test("the inertia tensor: bottom-up from the registry, laminates included; a 1.384 kg box would give the same transverse moments", () => {
    const mp = massProperties();
    expect(mp.massKg).toBeGreaterThan(1.3);
    // a uniform box of the same mass and envelope: m (b² + c²) / 12
    const [a, b, c] = mp.cds.envelopeMm.map((v) => v / 1000) as [number, number, number];
    expect(I.I[0][0] / ((mp.massKg * (b * b + c * c)) / 12)).toBeGreaterThan(0.9);
    expect(I.I[0][0] / ((mp.massKg * (b * b + c * c)) / 12)).toBeLessThan(1.1);
    // the long axis carries the least, and more than a uniform box (mass at the walls)
    expect(I.principal[0]).toBeGreaterThan((mp.massKg * (a * a + b * b)) / 12);
    expect(Math.abs(I.axes[0][2])).toBeGreaterThan(0.999);
    // eigen-decomposition: I v = λ v
    for (const k of [0, 1, 2] as const) {
      const v = I.axes[k], Iv = [0, 1, 2].map((i) => I.I[i]![0]! * v[0] + I.I[i]![1]! * v[1] + I.I[i]![2]! * v[2]);
      for (let i = 0; i < 3; i++) expect(Iv[i]!).toBeCloseTo(I.principal[k] * v[i]!, 12);
    }
    const e = symmetricEigen3([[2, 1, 0], [1, 2, 0], [0, 0, 5]]);
    expect(e.values[0]).toBeCloseTo(1, 12); expect(e.values[1]).toBeCloseTo(3, 12); expect(e.values[2]).toBeCloseTo(5, 12);
  });

  test("quaternions: rotation, composition and the engine's convention (the columns of R are the body axes in ECI)", () => {
    const q = qFromAxisAngle([1, 2, 3], 1.1), p = qFromAxisAngle([-2, 0.5, 1], 0.7), v = [0.3, -1.2, 2.5];
    const a = qRotate(qMul(q, p), v), b = qRotate(q, qRotate(p, v));
    for (let i = 0; i < 3; i++) expect(a[i]!).toBeCloseTo(b[i]!, 14);
    const back = qRotateInv(q, qRotate(q, v));
    for (let i = 0; i < 3; i++) expect(back[i]!).toBeCloseTo(v[i]!, 14);
    // the engine's nadir attitude: +X towards Earth
    const ctx = geometryContext(P), { r, v: vel } = circularOrbit(ctx.elements, 1234);
    const m = attitudeMatrix("nadir", { r, v: vel, sunDir: [1, 0, 0], orbitNormal: ctx.normal }, 1234), qn = quatFromMat(m);
    const x = qRotate(qn, [1, 0, 0]), rn = Math.hypot(...r);
    for (let i = 0; i < 3; i++) expect(x[i]!).toBeCloseTo(-r[i]! / rn, 12);
    expect(qAngleDeg(q, q)).toBeLessThan(1e-12);
    expect(qAngleDeg(q, qMul(q, qFromAxisAngle([0, 0, 1], 30 * DEG)))).toBeCloseTo(30, 9);
  });

  test("torque-free: kinetic energy and the angular momentum vector in ECI stay put; the quaternion stays unit", () => {
    const run = free([0.4 * DEG, 10 * DEG, 0.7 * DEG], 1200);
    const E0 = run.energyJ[0]!, H0 = run.hEci[0]!, h0 = Math.hypot(...H0);
    expect(Math.max(...run.energyJ.map((e) => Math.abs(e / E0 - 1)))).toBeLessThan(1e-10);
    expect(Math.max(...run.hEci.map((h) => Math.hypot(h[0] - H0[0], h[1] - H0[1], h[2] - H0[2]) / h0))).toBeLessThan(1e-9);
    expect(run.normDrift).toBeLessThan(1e-12);
  });

  test("the intermediate axis is unstable: a 10⁻⁶ wobble grows at Ω√((I₂−I₁)(I₃−I₂)/(I₁I₃)), within 1 %", () => {
    const W = 10 * DEG, run = free(along(1, W).map((x, i) => x + along(2, 1e-6)[i]!), 300, 0.05);
    const pr = (w: readonly number[], k: 0 | 2) => w[0]! * I.axes[k][0] + w[1]! * I.axes[k][1] + w[2]! * I.axes[k][2];
    const off = run.w.map((w) => Math.hypot(pr(w, 0), pr(w, 2)));
    // after the decaying mode has gone (≈ 100 s) and while the wobble is still small (linear)
    const lam = Math.log(off[250]! / off[100]!) / 150;
    expect(off[250]!).toBeLessThan(0.01 * W);
    expect(lam / intermediateAxisGrowth(I.principal, W)).toBeGreaterThan(0.99);
    expect(lam / intermediateAxisGrowth(I.principal, W)).toBeLessThan(1.01);
  });

  test("the least and greatest axes are stable: a small wobble turns at the nutation rate in the body, within 1 %", () => {
    const W = 10 * DEG, run = free(along(0, W).map((x, i) => x + along(2, 0.01 * W)[i]!), 600, 0.05);
    const c = run.w.map((w) => w[0] * I.axes[2][0] + w[1] * I.axes[2][1] + w[2] * I.axes[2][2]);
    const ups: number[] = [];
    for (let i = 1; i < c.length; i++) if (c[i - 1]! < 0 && c[i]! >= 0) ups.push(run.t[i - 1]! + (run.t[i]! - run.t[i - 1]!) * (-c[i - 1]! / (c[i]! - c[i - 1]!)));
    const period = (ups.at(-1)! - ups[0]!) / (ups.length - 1);
    expect((2 * Math.PI) / period / nutationRate(I.principal, W, 0)).toBeCloseTo(1, 2);
    expect(Math.max(...c.map(Math.abs))).toBeLessThan(0.0105 * W * 1.6);
  });

  test("RK4 is fourth order: halving the step cuts the attitude error about 16-fold", () => {
    const w0 = along(1, 10 * DEG).map((x, i) => x + along(2, 0.2 * DEG)[i]!);
    const end = (dt: number) => free(w0, 240, dt).q.at(-1)!;
    const a = end(0.4), b = end(0.2), c = end(0.1);
    const ratio = qAngleDeg(a, b) / qAngleDeg(b, c);
    expect(ratio).toBeGreaterThan(12);
    expect(ratio).toBeLessThan(20);
  });

  test("Earth's dipole: B₀ on its magnetic equator, 2B₀ at its pole, falling as 1/r³, divergence-free", () => {
    const { g10, g11, h11, radiusM: a } = IGRF13_DIPOLE, m = [g11, h11, g10], mn = Math.hypot(...m), mh = m.map((x) => x / mn);
    const pole = dipoleFieldEcef(mh.map((x) => x * a)), eq = dipoleFieldEcef([mh[1]! * a, -mh[0]! * a, 0].map((x) => x / Math.hypot(mh[0]!, mh[1]!)));
    expect(Math.hypot(...pole) / (2 * DIPOLE_B0_T)).toBeCloseTo(1, 12);
    expect(Math.hypot(...eq) / DIPOLE_B0_T).toBeCloseTo(1, 12);
    expect(Math.hypot(...dipoleFieldEcef(mh.map((x) => 2 * x * a))) / Math.hypot(...pole)).toBeCloseTo(1 / 8, 12);
    // horizontal and northward on the geographic equator at longitude 0 (north is +Z): the field points north
    expect(dipoleFieldEcef([a, 0, 0])[2]).toBeGreaterThan(25e-6);
    const r = [5.1e6, -3.2e6, 3.9e6], d = 1;
    const div = [0, 1, 2].reduce((s, k) => { const p = [...r], q = [...r]; p[k]! += d; q[k]! -= d; return s + (dipoleFieldEcef(p)[k]! - dipoleFieldEcef(q)[k]!) / (2 * d); }, 0);
    expect(Math.abs(div) / (Math.hypot(...dipoleFieldEcef(r)) / Math.hypot(...r))).toBeLessThan(1e-6);
  });

  test("gravity gradient: zero along a principal axis; pitch libration about the orbit normal at n√(3(I_x−I_z)/I_y), within 1 %", () => {
    expect(Math.hypot(...gravityGradientTorque(I.axes[0].map((x) => x * 7e6), I.I))).toBeLessThan(1e-15);
    const ctx = geometryContext(P), n = ctx.meanMotion, { r, v } = circularOrbit(ctx.elements, 0);
    // LVLH: body Z (least) to nadir, body X (most) along track, body Y = Z × X = −orbit normal
    const z = r.map((x) => -x / Math.hypot(...r)), xv = v.map((x) => x / Math.hypot(...v)), y = [z[1]! * xv[2]! - z[2]! * xv[1]!, z[2]! * xv[0]! - z[0]! * xv[2]!, z[0]! * xv[1]! - z[1]! * xv[0]!];
    const q0 = quatFromMat([[xv[0]!, y[0]!, z[0]!], [xv[1]!, y[1]!, z[1]!], [xv[2]!, y[2]!, z[2]!]]);
    const off = qMul(q0, qFromAxisAngle([0, 1, 0], 2 * DEG));
    const run = simulateAttitude(P, { durationS: 3 * ctx.periodS, dtS: 1, controlPeriodS: 1, q0: off, w0: [0, -n, 0], torques: { gravityGradient: true, residualDipole: false }, controller: "none", recordEveryS: 5 });
    // pitch: rotation about body Y relative to the orbiting LVLH frame
    const pitch = run.t.map((t, i) => {
      const s = circularOrbit(ctx.elements, t), zz = s.r.map((x) => -x / Math.hypot(...s.r)), xx = s.v.map((x) => x / Math.hypot(...s.v));
      const yy = [zz[1]! * xx[2]! - zz[2]! * xx[1]!, zz[2]! * xx[0]! - zz[0]! * xx[2]!, zz[0]! * xx[1]! - zz[1]! * xx[0]!];
      const e = qMul(qConj(quatFromMat([[xx[0]!, yy[0]!, zz[0]!], [xx[1]!, yy[1]!, zz[1]!], [xx[2]!, yy[2]!, zz[2]!]])), run.q[i]!);
      return 2 * Math.asin(e[1] * Math.sign(e[3]));
    });
    const ups: number[] = [];
    for (let i = 1; i < pitch.length; i++) if (pitch[i - 1]! < 0 && pitch[i]! >= 0) ups.push(run.t[i - 1]! + (run.t[i]! - run.t[i - 1]!) * (-pitch[i - 1]! / (pitch[i]! - pitch[i - 1]!)));
    const period = (ups.at(-1)! - ups[0]!) / (ups.length - 1);
    expect((2 * Math.PI) / period / pitchLibration(n, I.I[0][0], I.I[1][1], I.I[2][2])).toBeCloseTo(1, 2);
    expect(Math.max(...pitch.map(Math.abs))).toBeLessThan(2.2 * DEG);
  });

  test("wheels: a slew moves momentum between body and wheels; the total in ECI does not change", () => {
    const run = simulateAttitude(P, {
      durationS: 120, dtS: 0.1, controlPeriodS: 0.5, q0: [0, 0, 0, 1], w0: [1 * DEG, -0.5 * DEG, 2 * DEG], torques: { gravityGradient: false, residualDipole: false },
      controller: "point", target: { kind: "inertial", q: qFromAxisAngle([1, 1, 0], 70 * DEG) }, pointing: { naturalFreqRadS: 0.2, damping: 0.9, useKnowledge: false, desaturate: false }, recordEveryS: 0.5,
    });
    const H0 = run.hEci[0]!, h0 = Math.hypot(...H0);
    expect(Math.max(...run.hEci.map((h) => Math.hypot(h[0] - H0[0], h[1] - H0[1], h[2] - H0[2]) / h0))).toBeLessThan(1e-9);
    expect(run.pointErrDeg.at(-1)!).toBeLessThan(1);
    expect(Math.max(...run.h.map((h) => Math.max(...h.map(Math.abs))))).toBeLessThanOrEqual(ADCS_DEFAULTS.wheelHMaxNms * 1.0001);
    expect(Math.max(...run.wheelTorque.map((u) => Math.max(...u.map(Math.abs))))).toBeLessThanOrEqual(ADCS_DEFAULTS.wheelTauMaxNm * (1 + 1e-12));
  });

  test("B-dot: the spin energy only falls while the body turns fast; 10.8 °/s detumbles below 0.5 °/s within an orbit", () => {
    const ctx = geometryContext(P);
    const run = simulateAttitude(P, { durationS: 1.5 * ctx.periodS, dtS: 0.5, controlPeriodS: 1, q0: [0, 0, 0, 1], w0: [4 * DEG, -6 * DEG, 8 * DEG], torques: { gravityGradient: true, residualDipole: true }, controller: "bdot", recordEveryS: 10 });
    const fast = run.energyJ.slice(0, 100);
    for (let i = 1; i < fast.length; i++) expect(fast[i]!).toBeLessThan(fast[i - 1]!);
    const rate = run.w.map((w) => Math.hypot(...w) / DEG);
    let k = rate.length - 1; while (k > 0 && rate[k - 1]! < 0.5) k--;
    expect(run.t[k]!).toBeLessThan(ctx.periodS);
    expect(Math.max(...run.dipole.map((m) => Math.max(...m.map(Math.abs))))).toBeLessThanOrEqual(0.2 + 1e-12);
  });

  test("knowledge: TRIAD is exact without noise; a gyro's bias b leaves an error growing about b·t through eclipse", () => {
    const q = qFromAxisAngle([0.3, -1, 0.4], 2.1), s = [0.2, 0.9, -0.3], b = [-0.5, 0.1, 0.8];
    const est = triad(qRotateInv(q, s), qRotateInv(q, b), s, b);
    expect(qAngleDeg(q, est)).toBeLessThan(1e-9);
    const ctx = geometryContext(P), qn = quatFromMat(attitudeMatrix("nadir", { ...circularOrbit(ctx.elements, 0), sunDir: [1, 0, 0], orbitNormal: ctx.normal }, 0));
    const spec = (bias: number): AttitudeSpec => ({
      durationS: ctx.periodS, dtS: 0.5, controlPeriodS: 1, q0: qn, w0: [0, 0, -ctx.meanMotion], torques: { gravityGradient: true, residualDipole: true },
      controller: "point", target: { kind: "nadir" }, pointing: { naturalFreqRadS: 0.2, damping: 0.9, useKnowledge: false, desaturate: true }, estimate: true, recordEveryS: 10,
      // the bias along body Y, the axis the nadir-pointing body turns about, so it adds up undiluted
      hw: { ...ADCS_DEFAULTS, sunNoise: 0, magNoiseT: 0, gyroNoiseRadS: 0, gyroBiasRadS: [0, bias, 0] },
    });
    const clean = simulateAttitude(P, spec(0));
    expect(Math.max(...clean.knowErrDeg)).toBeLessThan(1e-3);
    const biased = simulateAttitude(P, spec(0.01 * DEG));
    const ecl = biased.source.map((x, i) => (x === "gyro" ? i : -1)).filter((i) => i >= 0);
    const span = biased.t[ecl.at(-1)!]! - biased.t[ecl[0]!]! + 10;
    expect(biased.knowErrDeg[ecl.at(-1)!]! / (0.01 * span)).toBeGreaterThan(0.95);
    expect(biased.knowErrDeg[ecl.at(-1)!]! / (0.01 * span)).toBeLessThan(1.05);
  });

  test("the slew L07 asked about: 90° in 60 s about X needs 4Iθ/T² of torque and 2Iθ/T of momentum", () => {
    const s = bangBangSlew(I.I[0][0], Math.PI / 2, 60);
    expect(s.torqueNm * 1e6).toBeGreaterThan(20);
    expect(s.torqueNm * 1e6).toBeLessThan(30);
    expect(s.peakMomentumNms / ADCS_DEFAULTS.wheelHMaxNms).toBeLessThan(1);
  });
});
