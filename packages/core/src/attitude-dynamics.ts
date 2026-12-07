// Rigid-body attitude for CT-REF-3U (lesson 25): what the kinematic modes of lessons 1–24 skip.
//
// The engine's L1 attitude (spacecraft.ts) puts the body where a mode says, instantly. Here the body
// turns only as torques make it: Euler's equations with the inertia tensor from the hardware
// registry (massProperties), the orientation a unit quaternion advanced by q̇ = ½ q ⊗ ω. Quaternions
// are the engine's: [x, y, z, w], scalar last, body → ECI (v_ECI = R(q) v_body).
//
// Torques: gravity gradient; magnetorquers in Earth's field, here a tilted dipole from IGRF-13's
// first-degree coefficients (epoch 2020) turned with the Earth rotation angle; a residual dipole (the
// spacecraft's own stray magnetism); reaction wheels, which exchange momentum with the body.
// Sensors (stated noise, seeded): six coarse sun sensors, a three-axis magnetometer, a three-axis gyro.
// Knowledge: TRIAD from the Sun and field directions in sunlight; the gyro's rates integrated in
// eclipse. Control: B-dot detumbling (Avanzini and Giulietti's gain); quaternion feedback on the
// wheels with rate and torque limits and wheels that stop at their momentum limit; magnetic
// momentum dumping. Integration: classical RK4 with a fixed step; sensing and control at a fixed
// period, held between samples (zero-order hold).
import { DEG, MU_EARTH } from "./constants";
import { earthRotationAngle } from "./frames";
import { geometryContext, shadowAt, sunAt, type GeometryContext } from "./geometry";
import { massProperties } from "./hardware/registry";
import type { MissionParameters } from "./mission";
import { circularOrbit } from "./orbit";
import { xoshiro128ss } from "./prng";
import { attitudeMatrix } from "./spacecraft";
import { quatFromMat, type Mat3, type Vec3 } from "./vec";

export type Quat = readonly [number, number, number, number];
type V = [number, number, number];
type M = [V, V, V];

// ---- vectors and quaternions ---------------------------------------------------------------------
const dot3 = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross3 = (a: readonly number[], b: readonly number[]): V => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const len3 = (a: readonly number[]) => Math.sqrt(dot3(a, a));
const unit3 = (a: readonly number[]): V => { const n = len3(a) || 1; return [a[0]! / n, a[1]! / n, a[2]! / n]; };
const mv = (m: readonly (readonly number[])[], v: readonly number[]): V => [dot3(m[0]!, v), dot3(m[1]!, v), dot3(m[2]!, v)];

// #region excerpt:quaternion
/** Hamilton product a ⊗ b, scalar last. Composes rotations: (a ⊗ b) rotates by b, then by a. */
export function qMul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}
export const qConj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export const qNorm = (q: Quat) => Math.hypot(q[0], q[1], q[2], q[3]);
export const qNormalize = (q: Quat): Quat => { const n = qNorm(q); return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]; };
/** Body → ECI: R(q) v. */
export function qRotate(q: Quat, v: readonly number[]): V {
  const [x, y, z, w] = q, t = cross3([x, y, z], v), t2: V = [2 * t[0], 2 * t[1], 2 * t[2]], u = cross3([x, y, z], t2);
  return [v[0]! + w * t2[0] + u[0], v[1]! + w * t2[1] + u[1], v[2]! + w * t2[2] + u[2]];
}
/** ECI → body: R(q)ᵀ v. */
export const qRotateInv = (q: Quat, v: readonly number[]): V => qRotate(qConj(q), v);
/** Kinematics: q̇ = ½ q ⊗ [ω, 0], with ω the body rate in the body frame (rad/s). */
export function qDot(q: Quat, w: readonly number[]): Quat {
  const d = qMul(q, [w[0]!, w[1]!, w[2]!, 0]);
  return [0.5 * d[0], 0.5 * d[1], 0.5 * d[2], 0.5 * d[3]];
}
// #endregion excerpt:quaternion

export function qFromAxisAngle(axis: readonly number[], angle: number): Quat {
  const a = unit3(axis), s = Math.sin(angle / 2);
  return [a[0] * s, a[1] * s, a[2] * s, Math.cos(angle / 2)];
}
/** Exact update for a rate held constant over h: q ⊗ exp(½ ω h). */
export function qPropagate(q: Quat, w: readonly number[], h: number): Quat {
  const r = len3(w) * h;
  if (r < 1e-12) return q;
  return qNormalize(qMul(q, qFromAxisAngle(w, r)));
}
/** The angle of the rotation that takes attitude a to b, degrees (0…180). */
export function qAngleDeg(a: Quat, b: Quat): number {
  const d = qMul(qConj(a), b);
  return (2 * Math.atan2(Math.hypot(d[0], d[1], d[2]), Math.abs(d[3]))) / DEG;
}
export const qToMat = (q: Quat): Mat3 => {
  const c0 = qRotate(q, [1, 0, 0]), c1 = qRotate(q, [0, 1, 0]), c2 = qRotate(q, [0, 0, 1]);
  return [[c0[0], c1[0], c2[0]], [c0[1], c1[1], c2[1]], [c0[2], c1[2], c2[2]]];
};
export const qFromMat = (m: Mat3): Quat => quatFromMat(m);

// ---- the body ------------------------------------------------------------------------------------
export interface Inertia {
  /** Inertia tensor about the centre of mass, body axes, kg·m². */
  I: M;
  inv: M;
  /** Principal moments, ascending (min, intermediate, max), and their axes (body frame, unit). */
  principal: V;
  axes: [V, V, V];
}

function inv3(m: M): M {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, -(b * i - c * h) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, -(a * f - c * d) / det], [C / det, -(a * h - b * g) / det, (a * e - b * d) / det]];
}

/** Eigenvalues and eigenvectors of a symmetric 3×3 by Jacobi rotations; ascending. */
export function symmetricEigen3(m: readonly (readonly number[])[]): { values: V; vectors: [V, V, V] } {
  const a = m.map((r) => [...r]) as number[][];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = a[0]![1]! ** 2 + a[0]![2]! ** 2 + a[1]![2]! ** 2;
    if (off < 1e-30 * (a[0]![0]! ** 2 + a[1]![1]! ** 2 + a[2]![2]! ** 2)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (Math.abs(a[p]![q]!) < 1e-300) continue;
      const th = (a[q]![q]! - a[p]![p]!) / (2 * a[p]![q]!);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) { const akp = a[k]![p]!, akq = a[k]![q]!; a[k]![p] = c * akp - s * akq; a[k]![q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p]![k]!, aqk = a[q]![k]!; a[p]![k] = c * apk - s * aqk; a[q]![k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k]![p]!, vkq = v[k]![q]!; v[k]![p] = c * vkp - s * vkq; v[k]![q] = s * vkp + c * vkq; }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[i]![i]! - a[j]![j]!);
  const values = order.map((i) => a[i]![i]!) as V;
  const vectors = order.map((i) => { const u: V = [v[0]![i]!, v[1]![i]!, v[2]![i]!]; const k = [0, 1, 2].reduce((b, j) => (Math.abs(u[j]!) > Math.abs(u[b]!) ? j : b), 0); return (u[k]! < 0 ? u.map((x) => -x) : u) as V; }) as [V, V, V];
  return { values, vectors };
}

export function inertiaOf(I: readonly (readonly number[])[]): Inertia {
  const s = I.map((r) => [...r]) as M;
  for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) { const m = (s[i]![j]! + s[j]![i]!) / 2; s[i]![j] = m; s[j]![i] = m; }
  const e = symmetricEigen3(s);
  return { I: s, inv: inv3(s), principal: e.values, axes: e.vectors };
}

/** CT-REF-3U's inertia tensor about its centre of mass, bottom-up from the hardware registry. */
export const registryInertia = (): Inertia => inertiaOf(massProperties().inertiaKgM2);

// ---- the environment -----------------------------------------------------------------------------
/** IGRF-13 first-degree Gauss coefficients, epoch 2020.0 (nT), and the reference radius (m). */
export const IGRF13_DIPOLE = { g10: -29404.8, g11: -1450.9, h11: 4652.5, epoch: 2020.0, radiusM: 6371.2e3 } as const;
/** The dipole's field at the reference radius on its magnetic equator, T. */
export const DIPOLE_B0_T = Math.hypot(IGRF13_DIPOLE.g10, IGRF13_DIPOLE.g11, IGRF13_DIPOLE.h11) * 1e-9;

// #region excerpt:dipole
/** Earth's field as the tilted dipole of IGRF's first-degree terms, Earth-fixed frame, tesla.
 *  B = (a/r)³ [3 (m·r̂) r̂ − m], m = (g₁¹, h₁¹, g₁⁰): it points north at the equator and down in the north. */
export function dipoleFieldEcef(r: readonly number[]): V {
  const { g10, g11, h11, radiusM } = IGRF13_DIPOLE;
  const d = len3(r), k = (radiusM / d) ** 3 * 1e-9, u: V = [r[0]! / d, r[1]! / d, r[2]! / d];
  const m: V = [g11, h11, g10], mu = dot3(m, u);
  return [k * (3 * mu * u[0] - m[0]), k * (3 * mu * u[1] - m[1]), k * (3 * mu * u[2] - m[2])];
}
// #endregion excerpt:dipole

/** The dipole field at an ECI position, turned with the Earth rotation angle (no precession or nutation). */
export function geomagneticFieldEci(r: readonly number[], jd: number): V {
  const th = earthRotationAngle(jd), c = Math.cos(th), s = Math.sin(th);
  const b = dipoleFieldEcef([c * r[0]! + s * r[1]!, -s * r[0]! + c * r[1]!, r[2]!]);
  return [c * b[0] - s * b[1], s * b[0] + c * b[1], b[2]];
}

// #region excerpt:gravity-gradient
/** Gravity-gradient torque on a body at r (body frame, m from Earth's centre): 3μ/r⁵ (r × I r). */
export function gravityGradientTorque(rBody: readonly number[], I: readonly (readonly number[])[]): V {
  const d = len3(rBody), k = (3 * MU_EARTH) / d ** 5;
  const c = cross3(rBody, mv(I, rBody));
  return [k * c[0], k * c[1], k * c[2]];
}
// #endregion excerpt:gravity-gradient

// ---- hardware (assumptions, stated) --------------------------------------------------------------
export interface AdcsHardware {
  /** Magnetorquer dipole limit per body axis, A·m² (two rods on X and Y, an air-core coil on Z). */
  mMaxAm2: V;
  /** Reaction-wheel momentum limit, each wheel, N·m·s; and motor torque limit, N·m. */
  wheelHMaxNms: number;
  wheelTauMaxNm: number;
  /** The spacecraft's own residual magnetic dipole (harness and battery current loops), body frame, A·m². */
  residualDipoleAm2: V;
  /** Coarse sun sensor current noise, as a fraction of full scale (1σ). */
  sunNoise: number;
  /** Magnetometer noise per axis, T (1σ). */
  magNoiseT: number;
  /** Gyro white noise per sample at the control period, rad/s (1σ); constant bias, body frame, rad/s. */
  gyroNoiseRadS: number;
  gyroBiasRadS: V;
}

export const ADCS_DEFAULTS: AdcsHardware = {
  mMaxAm2: [0.2, 0.2, 0.15],
  wheelHMaxNms: 1.0e-3,
  wheelTauMaxNm: 0.2e-3,
  residualDipoleAm2: [0, 0, 0.004],
  sunNoise: 0.01,
  magNoiseT: 300e-9,
  gyroNoiseRadS: 0.003 * DEG,
  gyroBiasRadS: [0.006 * DEG, -0.004 * DEG, 0.007 * DEG],
};

/** Where each default comes from (shown with the numbers). */
export const ADCS_ASSUMPTIONS: Record<keyof AdcsHardware, string> = {
  mMaxAm2: "assumed; CubeSat torque rods are typically 0.1–0.4 A·m², air-core coils somewhat less",
  wheelHMaxNms: "assumed for the registry's 40 g, 25 mm wheels; small CubeSat wheels store about 0.5–2 mN·m·s",
  wheelTauMaxNm: "assumed; small CubeSat wheels give about 0.1–0.3 mN·m",
  residualDipoleAm2: "assumed; measured CubeSat residual dipoles are about 0.001–0.01 A·m²",
  sunNoise: "assumed; photodiode coarse sun sensors, before Earth albedo (not modelled)",
  magNoiseT: "assumed; COTS MEMS magnetometers, about 0.1–0.5 µT per axis",
  gyroNoiseRadS: "assumed; MEMS angle random walk about 0.2°/√h",
  gyroBiasRadS: "assumed; a ground-calibrated MEMS gyro's residual bias, about 0.01°/s (36°/h)",
};

// ---- sensing and knowledge -----------------------------------------------------------------------
const FACE_NORMALS: readonly V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

/** Standard normal from a uniform generator (Box–Muller). */
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());

/** Six coarse sun sensors (one per face, current ∝ cos θ, clipped at 0, noisy): the Sun direction, body frame. */
export function sunSensorDirection(sBody: readonly number[], noise: number, rnd: () => number): V {
  const I = FACE_NORMALS.map((n) => Math.max(0, dot3(n, sBody)) + noise * gauss(rnd));
  return unit3([I[0]! - I[1]!, I[2]! - I[3]!, I[4]! - I[5]!]);
}

// #region excerpt:triad
/** TRIAD: the attitude (body → ECI) from two directions known in both frames. The first is trusted
 *  fully; the second only fixes the rotation about it. */
export function triad(s1Body: readonly number[], s2Body: readonly number[], s1Eci: readonly number[], s2Eci: readonly number[]): Quat {
  const frame = (a: readonly number[], b: readonly number[]) => { const t1 = unit3(a), t2 = unit3(cross3(a, b)), t3 = cross3(t1, t2); return [t1, t2, t3] as const; };
  const B = frame(s1Body, s2Body), R = frame(s1Eci, s2Eci);
  // R_body→ECI = Σ_k r_k b_kᵀ
  const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => R[0][i]! * B[0][j]! + R[1][i]! * B[1][j]! + R[2][i]! * B[2][j]!)) as unknown as Mat3;
  return quatFromMat(m);
}
// #endregion excerpt:triad

// ---- the run -------------------------------------------------------------------------------------
export type Controller = "none" | "bdot" | "point";
export type Target = { kind: "inertial"; q: Quat } | { kind: "nadir" };

export interface AttitudeSpec {
  durationS: number;
  /** Integration step, s. */
  dtS: number;
  /** Sensing and control period, s (a whole number of steps). */
  controlPeriodS: number;
  q0: Quat;
  /** Initial body rate, body frame, rad/s. */
  w0: readonly number[];
  /** Initial wheel momentum, body frame, N·m·s. */
  h0?: readonly number[];
  torques: { gravityGradient: boolean; residualDipole: boolean };
  controller: Controller;
  /** B-dot gain, kg·m²/s (default: Avanzini and Giulietti's). */
  bdotGain?: number;
  target?: Target;
  pointing?: { naturalFreqRadS: number; damping: number; useKnowledge: boolean; desaturate: boolean; desatGainPerS?: number };
  /** Run the estimator (sun sensors, magnetometer, gyro → TRIAD or gyro propagation). */
  estimate?: boolean;
  hw?: AdcsHardware;
  seed?: number;
  /** Record every this many seconds (a whole number of control periods). */
  recordEveryS?: number;
  inertia?: Inertia;
}

export interface AttitudeRun {
  t: number[];
  q: Quat[];
  /** Body rate, body frame, rad/s. */
  w: V[];
  /** Wheel momentum, body frame, N·m·s. */
  h: V[];
  /** Rotational kinetic energy of the body, ½ ωᵀ I ω, J. */
  energyJ: number[];
  /** Total angular momentum (body and wheels) in ECI, N·m·s. */
  hEci: V[];
  /** Commanded dipole, A·m²; wheel torque on the body, N·m; the field in the body frame, T. */
  dipole: V[];
  wheelTorque: V[];
  bBody: V[];
  sunBody: V[];
  shadow: boolean[];
  /** Estimator outputs (when run): attitude, error against the truth (°), source of the fix. */
  qEst: Quat[];
  knowErrDeg: number[];
  source: ("triad" | "gyro" | "none")[];
  /** Pointing error against the target (°), when there is one. */
  pointErrDeg: number[];
  /** max |‖q‖ − 1| before each step's renormalisation. */
  normDrift: number;
  steps: number;
  inertia: Inertia;
  periodS: number;
  meanMotion: number;
}

/** Avanzini and Giulietti's B-dot gain: 2n (1 + sin ξ) I_min, ξ the orbit's inclination to the geomagnetic equator (here: the orbit's inclination). */
export function bdotGain(params: MissionParameters, inertia: Inertia): number {
  const ctx = geometryContext(params);
  return 2 * ctx.meanMotion * (1 + Math.sin(params.orbit.inclination * DEG)) * inertia.principal[0];
}

/** Target attitude (body → ECI) and its angular velocity (ECI, rad/s) at time t. */
function targetAt(target: Target, ctx: GeometryContext, t: number): { q: Quat; wEci: V } {
  if (target.kind === "inertial") return { q: target.q, wEci: [0, 0, 0] };
  const { r, v } = circularOrbit(ctx.elements, t);
  const sun = sunAt(ctx, t);
  const m = attitudeMatrix("nadir", { r, v, sunDir: sun.dir, orbitNormal: ctx.normal }, t);
  const hHat = unit3(cross3(r, v));
  return { q: quatFromMat(m), wEci: [ctx.meanMotion * hHat[0], ctx.meanMotion * hHat[1], ctx.meanMotion * hHat[2]] };
}

const clampUniform = (v: V, lim: readonly number[]): V => {
  let k = 1;
  for (let i = 0; i < 3; i++) if (Math.abs(v[i]!) > lim[i]!) k = Math.min(k, lim[i]! / Math.abs(v[i]!));
  return [v[0] * k, v[1] * k, v[2] * k];
};

export function simulateAttitude(params: MissionParameters, spec: AttitudeSpec): AttitudeRun {
  const ctx = geometryContext(params);
  const inertia = spec.inertia ?? registryInertia();
  const { I, inv } = inertia;
  const hw = spec.hw ?? ADCS_DEFAULTS;
  const rnd = xoshiro128ss(spec.seed ?? 25);
  const dt = spec.dtS, nCtl = Math.max(1, Math.round(spec.controlPeriodS / dt)), Tc = nCtl * dt;
  const nRec = Math.max(1, Math.round((spec.recordEveryS ?? Tc) / Tc));
  const steps = Math.round(spec.durationS / dt);
  const kB = spec.bdotGain ?? bdotGain(params, inertia);
  const jd0 = ctx.jd0;

  let q: Quat = qNormalize(spec.q0);
  let w: V = [spec.w0[0]!, spec.w0[1]!, spec.w0[2]!];
  let h: V = spec.h0 ? [spec.h0[0]!, spec.h0[1]!, spec.h0[2]!] : [0, 0, 0];
  // held over each control period
  let dipole: V = [0, 0, 0], wheelTorque: V = [0, 0, 0];
  let prevB: V | null = null;
  let qEst: Quat = q, haveFix = false, src: "triad" | "gyro" | "none" = "none";
  let normDrift = 0;

  const out: AttitudeRun = { t: [], q: [], w: [], h: [], energyJ: [], hEci: [], dipole: [], wheelTorque: [], bBody: [], sunBody: [], shadow: [], qEst: [], knowErrDeg: [], source: [], pointErrDeg: [], normDrift: 0, steps, inertia, periodS: ctx.periodS, meanMotion: ctx.meanMotion };

  // #region excerpt:attitude-euler
  /** The state's rates: Euler's equations with wheels, I ω̇ = τ_ext + τ_w − ω × (I ω + h), ḣ = −τ_w;
   *  a wheel at its momentum limit cannot take more, so its torque stops. */
  const deriv = (tt: number, qq: Quat, ww: V, hh: V): [Quat, V, V] => {
    const tau: V = [0, 0, 0];
    const { r } = circularOrbit(ctx.elements, tt);
    if (spec.torques.gravityGradient) { const g = gravityGradientTorque(qRotateInv(qq, r), I); tau[0] += g[0]; tau[1] += g[1]; tau[2] += g[2]; }
    const m: V = spec.torques.residualDipole ? [dipole[0] + hw.residualDipoleAm2[0], dipole[1] + hw.residualDipoleAm2[1], dipole[2] + hw.residualDipoleAm2[2]] : dipole;
    if (m[0] || m[1] || m[2]) { const b = qRotateInv(qq, geomagneticFieldEci(r, jd0 + tt / 86400)); const c = cross3(m, b); tau[0] += c[0]; tau[1] += c[1]; tau[2] += c[2]; }
    const tw: V = [...wheelTorque];
    for (let i = 0; i < 3; i++) if ((hh[i]! >= hw.wheelHMaxNms && tw[i]! < 0) || (hh[i]! <= -hw.wheelHMaxNms && tw[i]! > 0)) tw[i] = 0;
    const Hb = mv(I, ww), gyro = cross3(ww, [Hb[0] + hh[0]!, Hb[1] + hh[1]!, Hb[2] + hh[2]!]);
    const wdot = mv(inv, [tau[0] + tw[0] - gyro[0], tau[1] + tw[1] - gyro[1], tau[2] + tw[2] - gyro[2]]);
    return [qDot(qq, ww), wdot, [-tw[0], -tw[1], -tw[2]]];
  };
  // #endregion excerpt:attitude-euler

  const record = (tt: number, shadow: boolean, bB: V, sB: V) => {
    const Hb = mv(I, w);
    out.t.push(tt); out.q.push(q); out.w.push(w); out.h.push(h);
    out.energyJ.push(0.5 * dot3(w, Hb));
    out.hEci.push(qRotate(q, [Hb[0] + h[0], Hb[1] + h[1], Hb[2] + h[2]]));
    out.dipole.push(dipole); out.wheelTorque.push(wheelTorque); out.bBody.push(bB); out.sunBody.push(sB); out.shadow.push(shadow);
    if (spec.estimate) { out.qEst.push(qEst); out.knowErrDeg.push(qAngleDeg(q, qEst)); out.source.push(src); }
    if (spec.target) out.pointErrDeg.push(qAngleDeg(q, targetAt(spec.target, ctx, tt).q));
  };

  for (let k = 0; k <= steps; k++) {
    const t = k * dt;
    if (k % nCtl === 0) {
      // ---- sense, know, decide (zero-order hold until the next control instant) ----
      const { r } = circularOrbit(ctx.elements, t);
      const sun = sunAt(ctx, t), shadow = shadowAt(ctx, t, r, sun);
      const bEci = geomagneticFieldEci(r, jd0 + t / 86400), bBody = qRotateInv(q, bEci), sBody = qRotateInv(q, sun.dir);
      const bMeas: V = [bBody[0] + hw.magNoiseT * gauss(rnd), bBody[1] + hw.magNoiseT * gauss(rnd), bBody[2] + hw.magNoiseT * gauss(rnd)];
      const wMeas: V = [w[0] + hw.gyroBiasRadS[0] + hw.gyroNoiseRadS * gauss(rnd), w[1] + hw.gyroBiasRadS[1] + hw.gyroNoiseRadS * gauss(rnd), w[2] + hw.gyroBiasRadS[2] + hw.gyroNoiseRadS * gauss(rnd)];
      if (spec.estimate) {
        if (!shadow) { qEst = triad(sunSensorDirection(sBody, hw.sunNoise, rnd), bMeas, sun.dir, bEci); haveFix = true; src = "triad"; }
        else if (haveFix) { src = "gyro"; } else src = "none";
      }
      if (k < steps && spec.controller === "bdot") {
        // #region excerpt:bdot
        // B-dot: oppose the change of the field's direction seen in the body, m = −(k/|B|) d(b̂)/dt.
        const bHat = unit3(bMeas);
        if (prevB) {
          const g = kB / len3(bMeas);
          dipole = clampUniform([-g * (bHat[0] - prevB[0]) / Tc, -g * (bHat[1] - prevB[1]) / Tc, -g * (bHat[2] - prevB[2]) / Tc], hw.mMaxAm2);
        }
        prevB = bHat;
        // #endregion excerpt:bdot
      } else if (k < steps && spec.controller === "point" && spec.target && spec.pointing) {
        // #region excerpt:pointing
        // Quaternion feedback on the wheels: a rate command toward the target (limited so the wheels
        // can hold it), a rate loop, the gyroscopic term cancelled, the torque limited.
        const P = spec.pointing, know = P.useKnowledge && spec.estimate && haveFix;
        const qNow = know ? qEst : q, wNow: V = know ? wMeas : w;
        const tg = targetAt(spec.target, ctx, t);
        const qe = qMul(qConj(tg.q), qNow), sgn = qe[3] < 0 ? -1 : 1;
        const wT = qRotateInv(qNow, tg.wEci), we: V = [wNow[0] - wT[0], wNow[1] - wT[1], wNow[2] - wT[2]];
        const lam = P.naturalFreqRadS / (2 * P.damping);
        const wLim = [0, 1, 2].map((i) => (0.8 * hw.wheelHMaxNms) / I[i]![i]!);
        const wCmd = clampUniform([-2 * lam * sgn * qe[0], -2 * lam * sgn * qe[1], -2 * lam * sgn * qe[2]], wLim);
        const Hb = mv(I, wNow), gy = cross3(wNow, [Hb[0] + h[0], Hb[1] + h[1], Hb[2] + h[2]]);
        const u: V = [0, 1, 2].map((i) => -2 * P.damping * P.naturalFreqRadS * I[i]![i]! * (we[i]! - wCmd[i]!) + gy[i]!) as V;
        wheelTorque = clampUniform(u, [hw.wheelTauMaxNm, hw.wheelTauMaxNm, hw.wheelTauMaxNm]);
        // #endregion excerpt:pointing
        // #region excerpt:desaturate
        // Momentum dumping: a dipole m = (k/|B|²)(h × B) gives the torque −k h⊥, pushing the stored
        // momentum out through Earth's field (only the part across the field can go).
        if (P.desaturate) {
          const kd = (P.desatGainPerS ?? 2e-3) / dot3(bMeas, bMeas), c = cross3(h, bMeas);
          dipole = clampUniform([kd * c[0], kd * c[1], kd * c[2]], hw.mMaxAm2);
        } else dipole = [0, 0, 0];
        // #endregion excerpt:desaturate
      }
      if (k % (nCtl * nRec) === 0 || k === steps) record(t, shadow, bBody, sBody);
      // the estimate, carried to the next instant on the gyro's rates (a sunlit instant replaces it)
      if (spec.estimate && haveFix) qEst = qPropagate(qEst, wMeas, Tc);
    }
    if (k === steps) break;
    // ---- one RK4 step ----
    // #region excerpt:attitude-rk4
    const [q1, w1, h1] = deriv(t, q, w, h);
    const s2 = (a: readonly number[], b: readonly number[], c: number) => a.map((x, i) => x + c * b[i]!);
    const [q2, w2, h2] = deriv(t + dt / 2, s2(q, q1, dt / 2) as unknown as Quat, s2(w, w1, dt / 2) as V, s2(h, h1, dt / 2) as V);
    const [q3, w3, h3] = deriv(t + dt / 2, s2(q, q2, dt / 2) as unknown as Quat, s2(w, w2, dt / 2) as V, s2(h, h2, dt / 2) as V);
    const [q4, w4, h4] = deriv(t + dt, s2(q, q3, dt) as unknown as Quat, s2(w, w3, dt) as V, s2(h, h3, dt) as V);
    const comb = (x: readonly number[], a: readonly number[], b: readonly number[], c: readonly number[], d: readonly number[]) => x.map((v, i) => v + (dt / 6) * (a[i]! + 2 * b[i]! + 2 * c[i]! + d[i]!));
    const qn = comb(q, q1, q2, q3, q4) as unknown as Quat;
    normDrift = Math.max(normDrift, Math.abs(qNorm(qn) - 1));
    q = qNormalize(qn);
    w = comb(w, w1, w2, w3, w4) as V;
    h = comb(h, h1, h2, h3, h4) as V;
    // #endregion excerpt:attitude-rk4
  }
  out.normDrift = normDrift;
  return out;
}

// ---- closed forms the lesson checks against --------------------------------------------------------
/** Growth rate of a small wobble when spinning at Ω about the intermediate axis (I₁ < I₂ < I₃), 1/s. */
export const intermediateAxisGrowth = (p: readonly number[], omega: number) => Math.abs(omega) * Math.sqrt(((p[1]! - p[0]!) * (p[2]! - p[1]!)) / (p[0]! * p[2]!));
/** Small-wobble (nutation) frequency in the body when spinning at Ω about the min or max axis k, rad/s. */
export function nutationRate(p: readonly number[], omega: number, axis: 0 | 2): number {
  const [a, b] = axis === 0 ? [1, 2] : [0, 1];
  return Math.abs(omega) * Math.sqrt(((p[a]! - p[axis]!) * (p[b]! - p[axis]!)) / (p[a]! * p[b]!));
}
/** Gravity-gradient pitch libration with the min axis to nadir and the max axis along track (pitch about the orbit normal), rad/s. */
export const pitchLibration = (n: number, along: number, normal: number, nadir: number) => n * Math.sqrt((3 * (along - nadir)) / normal);
/** Rest-to-rest slew of θ in T with the torque reversed half-way: the torque and the peak momentum it needs. */
export const bangBangSlew = (I: number, theta: number, T: number) => ({ torqueNm: (4 * I * theta) / (T * T), peakMomentumNms: (2 * I * theta) / T });
