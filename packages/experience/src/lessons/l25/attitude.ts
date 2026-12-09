import { trackOperation } from "../../../../analytics/src";
// Study 25's runs: the engine's rigid-body attitude (attitude-dynamics.ts), summarised to what the
// page draws and run in Web Workers so the page never waits on them. The same functions run on the
// main thread when workers are unavailable, and in the tests.
import { DEG, circularOrbit, geometryContext, quatFromMat, scenarioParameters } from "@cubetwin/core";
import {
  ADCS_DEFAULTS, DIPOLE_B0_T, IGRF13_DIPOLE, bangBangSlew, bdotGain, dipoleFieldEcef, intermediateAxisGrowth, nutationRate, pitchLibration, qAngleDeg, qConj, qFromAxisAngle,
  qMul, qRotate, qRotateInv, registryInertia, simulateAttitude, triad, type AdcsHardware, type AttitudeRun, type AttitudeSpec, type Inertia, type Quat,
} from "../../../../core/src/attitude-dynamics";

export const BASE = scenarioParameters("nominal");
export const INERTIA: Inertia = registryInertia();
const CTX = geometryContext(BASE);
export const PERIOD_S = CTX.periodS;
export const MEAN_MOTION = CTX.meanMotion;
export const BDOT_GAIN = bdotGain(BASE, INERTIA);
/** The deployer tip-off of the study: about 10.8 °/s, a little about every axis. */
export const TIPOFF_DEG: readonly [number, number, number] = [4, -6, 8];
export const DETUMBLED_DEG = 0.5;

// ---- setups ---------------------------------------------------------------------------------------
export type Spin = "z" | "y" | "x" | "tipoff";
export interface FreeSetup { spin: Spin; rateDeg: number; wobbleDeg: number }
export interface DetumbleSetup { gainMul: number }
export type GyroGrade = "tactical" | "mems" | "mems-raw";
export const GYRO_GRADES: Record<GyroGrade, { label: string; short: string; biasDegS: number; arwDegSqrtH: number }> = {
  tactical: { label: "Tactical-grade gyro (1 °/h bias)", short: "tactical", biasDegS: 1 / 3600, arwDegSqrtH: 0.05 },
  mems: { label: "MEMS gyro, calibrated on the ground (36 °/h)", short: "MEMS, calibrated", biasDegS: 0.01, arwDegSqrtH: 0.2 },
  "mems-raw": { label: "MEMS gyro, uncalibrated (0.1 °/s)", short: "MEMS, raw", biasDegS: 0.1, arwDegSqrtH: 0.2 },
};
export interface KnowSetup { grade: GyroGrade }
export type Axis = "x" | "y" | "z";
export interface SlewSetup { angleDeg: number; axis: Axis; hMaxMnms: number; tauMaxMnm: number; knowledge: boolean; grade: GyroGrade }
export const WHEEL_SIZES = [0.25, 0.5, 1, 2, 4] as const;
export const POINT_WN = 0.2, POINT_ZETA = 0.9;

export type Job =
  | { kind: "free"; setup: FreeSetup }
  | { kind: "detumble"; setup: DetumbleSetup }
  | { kind: "know"; setup: KnowSetup }
  | { kind: "slew"; setup: SlewSetup }
  | { kind: "trade"; setup: SlewSetup }
  | { kind: "checks" };

export const jobKey = (j: Job) => `${j.kind}|${"setup" in j ? Object.values(j.setup).join("|") : ""}`;

/** The gyro's bias as a body vector of the grade's size (a fixed direction, so runs compare). */
const gyroHw = (g: GyroGrade): AdcsHardware => {
  const d = [0.6, -0.4, 0.7], n = Math.hypot(...d), b = GYRO_GRADES[g].biasDegS * DEG;
  return { ...ADCS_DEFAULTS, gyroBiasRadS: d.map((x) => (x / n) * b) as [number, number, number], gyroNoiseRadS: (GYRO_GRADES[g].arwDegSqrtH / 60) * DEG };
};

const pAxis = (k: 0 | 1 | 2) => INERTIA.axes[k];
/** Body rate for a spin about a principal axis with a wobble toward another (least → greatest, intermediate → greatest, greatest → least). */
export function spinRate(s: FreeSetup): [number, number, number] {
  if (s.spin === "tipoff") { const k = s.rateDeg / Math.hypot(...TIPOFF_DEG); return TIPOFF_DEG.map((x) => x * k * DEG) as [number, number, number]; }
  const [main, side] = s.spin === "z" ? [0, 2] as const : s.spin === "y" ? [1, 2] as const : [2, 0] as const;
  const W = s.rateDeg * DEG, a = s.wobbleDeg * DEG;
  return [0, 1, 2].map((i) => W * (Math.cos(a) * pAxis(main)[i]! + Math.sin(a) * pAxis(side)[i]!)) as [number, number, number];
}

const intervals = (t: readonly number[], on: readonly boolean[]): [number, number][] => {
  const out: [number, number][] = [];
  let a: number | null = null;
  for (let i = 0; i < t.length; i++) {
    if (on[i] && a === null) a = t[i]!;
    if (!on[i] && a !== null) { out.push([a, t[i]!]); a = null; }
  }
  if (a !== null) out.push([a, t.at(-1)!]);
  return out;
};
/** Components in the principal frame (least, intermediate, greatest). */
export const toPrincipal = (v: readonly number[]): [number, number, number] => [0, 1, 2].map((k) => pAxis(k as 0 | 1 | 2).reduce((s, a, i) => s + a * v[i]!, 0)) as [number, number, number];

// ---- free motion ----------------------------------------------------------------------------------
export interface FreeSummary {
  key: string;
  t: number[];
  q: Quat[];
  /** Body rates, deg/s, body frame. */
  wDeg: [number, number, number][];
  /** The angular momentum's direction in the principal frame (least, intermediate, greatest), unit. */
  hP: [number, number, number][];
  /** ω's direction in ECI (for the 3D arrow), unit; H's direction in ECI at the start. */
  wEci: [number, number, number][];
  hEci0: [number, number, number];
  /** Angle between the body's long axis and H, deg. */
  coneDeg: number[];
  energyJ: number;
  hNms: number;
  /** Conservation: largest relative change of energy and |H|, largest turn of H in ECI (deg), largest quaternion-norm drift. */
  maxEnergyRel: number; maxHRel: number; hTurnDeg: number; normDrift: number;
  /** Times the spin's intermediate-axis component changed sign (flips). */
  flips: number[];
  /** Linear theory for this spin: wobble growth rate (1/s, intermediate) or wobble rate (rad/s, least or greatest). */
  theory: { growth: number | null; nutation: number | null };
  durationS: number;
  elapsedMs: number;
}

export function runFree(s: FreeSetup): FreeSummary {
  const t0 = performance.now();
  const durationS = Math.round(Math.min(3600, Math.max(900, 9000 / Math.max(1, s.rateDeg))) / 10) * 10;
  const recordEveryS = durationS > 1800 ? 1 : 0.5;
  const run = simulateAttitude(BASE, { durationS, dtS: 0.1, controlPeriodS: recordEveryS, q0: [0, 0, 0, 1], w0: spinRate(s), torques: { gravityGradient: false, residualDipole: false }, controller: "none", recordEveryS, inertia: INERTIA });
  const H0 = run.hEci[0]!, h0 = Math.hypot(...H0), E0 = run.energyJ[0]!;
  const hP = run.w.map((w) => { const Iw = [0, 1, 2].map((i) => INERTIA.I[i]!.reduce((a, x, j) => a + x * w[j]!, 0)); const p = toPrincipal(Iw); const n = Math.hypot(...p); return p.map((x) => x / n) as [number, number, number]; });
  const flips: number[] = [];
  for (let i = 1; i < hP.length; i++) if (Math.sign(hP[i]![1]) !== Math.sign(hP[i - 1]![1]) && Math.abs(hP[i]![1] - hP[i - 1]![1]) > 1e-9) flips.push(run.t[i]!);
  const W = s.rateDeg * DEG;
  return {
    key: jobKey({ kind: "free", setup: s }), t: run.t, q: run.q,
    wDeg: run.w.map((w) => w.map((x) => x / DEG) as [number, number, number]), hP,
    wEci: run.q.map((q, i) => { const v = qRotate(q, run.w[i]!), n = Math.hypot(...v) || 1; return v.map((x) => x / n) as [number, number, number]; }),
    hEci0: H0.map((x) => x / h0) as [number, number, number],
    coneDeg: run.q.map((q) => { const z = qRotate(q, [0, 0, 1]); return (Math.acos(Math.max(-1, Math.min(1, (z[0] * H0[0] + z[1] * H0[1] + z[2] * H0[2]) / h0))) / DEG); }),
    energyJ: E0, hNms: h0,
    maxEnergyRel: Math.max(...run.energyJ.map((e) => Math.abs(e / E0 - 1))),
    maxHRel: Math.max(...run.hEci.map((h) => Math.abs(Math.hypot(...h) / h0 - 1))),
    hTurnDeg: Math.max(...run.hEci.map((h) => Math.acos(Math.max(-1, Math.min(1, (h[0] * H0[0] + h[1] * H0[1] + h[2] * H0[2]) / (Math.hypot(...h) * h0)))) / DEG)),
    normDrift: run.normDrift, flips,
    theory: { growth: s.spin === "y" ? intermediateAxisGrowth(INERTIA.principal, W) : null, nutation: s.spin === "z" ? nutationRate(INERTIA.principal, W, 0) : s.spin === "x" ? nutationRate(INERTIA.principal, W, 2) : null },
    durationS, elapsedMs: performance.now() - t0,
  };
}

// ---- detumbling -----------------------------------------------------------------------------------
export interface DetumbleSummary {
  key: string;
  gain: number;
  t: number[];
  rateDeg: number[];
  /** Largest axis's share of its dipole limit, 0…1. */
  dipoleUse: number[];
  energyJ: number[];
  shadow: [number, number][];
  /** First time the rate falls below 0.5 °/s for good (null: not within the run). */
  detumbledS: number | null;
  finalRateDeg: number;
  /** Mean dipole use while above 0.5 °/s. */
  meanUse: number;
  durationS: number;
  elapsedMs: number;
}

export function runDetumble(s: DetumbleSetup): DetumbleSummary {
  const t0 = performance.now();
  const durationS = Math.round(3 * PERIOD_S / 20) * 20;
  const gain = BDOT_GAIN * s.gainMul;
  const run = simulateAttitude(BASE, { durationS, dtS: 0.5, controlPeriodS: 1, q0: [0, 0, 0, 1], w0: TIPOFF_DEG.map((x) => x * DEG), torques: { gravityGradient: true, residualDipole: true }, controller: "bdot", bdotGain: gain, recordEveryS: 20, inertia: INERTIA });
  const rateDeg = run.w.map((w) => Math.hypot(...w) / DEG);
  let k = rateDeg.length - 1; while (k > 0 && rateDeg[k - 1]! < DETUMBLED_DEG) k--;
  const detumbledS = rateDeg[k]! < DETUMBLED_DEG && k > 0 ? run.t[k]! : null;
  const use = run.dipole.map((m) => Math.max(...m.map((x, i) => Math.abs(x) / ADCS_DEFAULTS.mMaxAm2[i]!)));
  const last = run.t.map((t, i) => (t > durationS - PERIOD_S ? rateDeg[i]! : NaN)).filter((x) => !Number.isNaN(x));
  const busy = use.filter((_, i) => rateDeg[i]! >= DETUMBLED_DEG);
  return {
    key: jobKey({ kind: "detumble", setup: s }), gain, t: run.t, rateDeg, dipoleUse: use, energyJ: run.energyJ, shadow: intervals(run.t, run.shadow),
    detumbledS, finalRateDeg: last.reduce((a, b) => a + b, 0) / last.length, meanUse: busy.length ? busy.reduce((a, b) => a + b, 0) / busy.length : 0,
    durationS, elapsedMs: performance.now() - t0,
  };
}

// ---- knowledge ------------------------------------------------------------------------------------
export interface KnowSummary {
  key: string;
  t: number[];
  errDeg: number[];
  source: ("triad" | "gyro" | "none")[];
  /** Angle between the Sun and the field, deg (TRIAD needs them apart). */
  sunFieldDeg: number[];
  shadow: [number, number][];
  rmsSunlitDeg: number; maxSunlitDeg: number;
  /** The error when the Sun comes back (end of eclipse) and the eclipse's length. */
  eclipseEndDeg: number; eclipseS: number;
  elapsedMs: number;
}

const nadirStart = (): { q: Quat; w: [number, number, number] } => {
  const { r, v } = circularOrbit(CTX.elements, 0);
  const x = r.map((c) => -c / Math.hypot(...r)), hh = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]], hn = Math.hypot(...hh);
  const z = v.map((c) => c / Math.hypot(...v)), y = hh.map((c) => c / hn);
  const q = quatFromMat([[x[0]!, y[0]!, z[0]!], [x[1]!, y[1]!, z[1]!], [x[2]!, y[2]!, z[2]!]]);
  return { q, w: qRotateInv(q, y.map((c) => c * MEAN_MOTION)) };
};

export function runKnow(s: KnowSetup): KnowSummary {
  const t0 = performance.now();
  const st = nadirStart();
  const run = simulateAttitude(BASE, {
    durationS: Math.round(PERIOD_S / 10) * 10, dtS: 0.5, controlPeriodS: 1, q0: st.q, w0: st.w, torques: { gravityGradient: true, residualDipole: true },
    controller: "point", target: { kind: "nadir" }, pointing: { naturalFreqRadS: POINT_WN, damping: POINT_ZETA, useKnowledge: false, desaturate: true }, estimate: true, hw: gyroHw(s.grade), recordEveryS: 10, inertia: INERTIA,
  });
  const lit = run.knowErrDeg.filter((_, i) => run.source[i] === "triad");
  const gy = run.source.map((x, i) => (x === "gyro" ? i : -1)).filter((i) => i >= 0);
  return {
    key: jobKey({ kind: "know", setup: s }), t: run.t, errDeg: run.knowErrDeg, source: run.source,
    sunFieldDeg: run.sunBody.map((sb, i) => { const b = run.bBody[i]!; return Math.acos(Math.max(-1, Math.min(1, (sb[0] * b[0] + sb[1] * b[1] + sb[2] * b[2]) / (Math.hypot(...sb) * Math.hypot(...b))))) / DEG; }),
    shadow: intervals(run.t, run.shadow),
    rmsSunlitDeg: Math.sqrt(lit.reduce((a, e) => a + e * e, 0) / Math.max(1, lit.length)), maxSunlitDeg: Math.max(...lit),
    eclipseEndDeg: gy.length ? run.knowErrDeg[gy.at(-1)!]! : 0, eclipseS: gy.length ? run.t[gy.at(-1)!]! - run.t[gy[0]!]! + 10 : 0,
    elapsedMs: performance.now() - t0,
  };
}

// ---- slews ----------------------------------------------------------------------------------------
const AXES: Record<Axis, [number, number, number]> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
export const axisInertia = (a: Axis) => INERTIA.I[a === "x" ? 0 : a === "y" ? 1 : 2]![a === "x" ? 0 : a === "y" ? 1 : 2]!;
/** The fastest rest-to-rest slew with a torque and a momentum limit: accelerate, coast at the momentum limit, brake. */
export function fastestSlewS(I: number, theta: number, tauMax: number, hMax: number): number {
  const a = tauMax / I, wl = hMax / I;
  return theta > (wl * wl) / a ? theta / wl + wl / a : 2 * Math.sqrt(theta / a);
}
export interface SlewSummary {
  key: string;
  t: number[];
  errDeg: number[];
  /** Wheel momentum (mN·m·s) and wheel torque on the body (mN·m), per axis. */
  h: [number[], number[], number[]];
  tau: [number[], number[], number[]];
  rateDeg: number[];
  knowErrDeg: number[] | null;
  /** Time to stay within 1° and within 0.1° (null: not within the run). */
  settle1S: number | null; settle01S: number | null;
  finalErrDeg: number;
  peakHMnms: number; peakTauMnm: number;
  /** The fastest slew these limits allow (accelerate, coast, brake), and the bang-bang torque and momentum for that time. */
  fastestS: number;
  durationS: number;
  elapsedMs: number;
}

const settleAt = (e: readonly number[], t: readonly number[], tol: number) => { let k = e.length - 1; if (e[k]! >= tol) return null; while (k > 0 && e[k - 1]! < tol) k--; return t[k]!; };

export function runSlew(s: SlewSetup): SlewSummary {
  const t0 = performance.now();
  const hw: AdcsHardware = { ...gyroHw(s.grade), wheelHMaxNms: s.hMaxMnms * 1e-3, wheelTauMaxNm: s.tauMaxMnm * 1e-3 };
  const I = axisInertia(s.axis), th = s.angleDeg * DEG;
  const fastestS = fastestSlewS(I, th, hw.wheelTauMaxNm, 0.8 * hw.wheelHMaxNms);
  const durationS = Math.round(Math.min(900, Math.max(120, 3 * fastestS + 60)) / 10) * 10;
  const target = qFromAxisAngle(AXES[s.axis], th);
  const spec: AttitudeSpec = {
    durationS, dtS: 0.1, controlPeriodS: 0.5, q0: [0, 0, 0, 1], w0: [0, 0, 0], torques: { gravityGradient: true, residualDipole: true }, controller: "point", target: { kind: "inertial", q: target },
    pointing: { naturalFreqRadS: POINT_WN, damping: POINT_ZETA, useKnowledge: s.knowledge, desaturate: false }, estimate: s.knowledge, hw, recordEveryS: durationS > 300 ? 1 : 0.5, inertia: INERTIA,
  };
  const run: AttitudeRun = simulateAttitude(BASE, spec);
  const pick = (k: 0 | 1 | 2, a: readonly (readonly number[])[]) => a.map((v) => v[k]! * 1e3);
  return {
    key: jobKey({ kind: "slew", setup: s }), t: run.t, errDeg: run.pointErrDeg,
    h: [pick(0, run.h), pick(1, run.h), pick(2, run.h)], tau: [pick(0, run.wheelTorque), pick(1, run.wheelTorque), pick(2, run.wheelTorque)],
    rateDeg: run.w.map((w) => Math.hypot(...w) / DEG), knowErrDeg: s.knowledge ? run.knowErrDeg : null,
    settle1S: settleAt(run.pointErrDeg, run.t, 1), settle01S: settleAt(run.pointErrDeg, run.t, 0.1), finalErrDeg: run.pointErrDeg.at(-1)!,
    peakHMnms: Math.max(...run.h.map((h) => Math.max(...h.map(Math.abs)))) * 1e3, peakTauMnm: Math.max(...run.wheelTorque.map((u) => Math.max(...u.map(Math.abs)))) * 1e3,
    fastestS, durationS, elapsedMs: performance.now() - t0,
  };
}

export interface TradePoint { hMaxMnms: number; settle1S: number | null; fastestS: number; peakHMnms: number }
export function runTrade(s: SlewSetup): { key: string; points: TradePoint[] } {
  return {
    key: jobKey({ kind: "trade", setup: s }),
    points: WHEEL_SIZES.map((hMax) => { const r = runSlew({ ...s, hMaxMnms: hMax, knowledge: false }); return { hMaxMnms: hMax, settle1S: r.settle1S, fastestS: r.fastestS, peakHMnms: r.peakHMnms }; }),
  };
}

// ---- the live checks ------------------------------------------------------------------------------
export interface ChecksResult {
  free: { energyRel: number; hRel: number; hTurnDeg: number; normDrift: number; seconds: number };
  growth: { measured: number; theory: number };
  nutation: { measured: number; theory: number };
  libration: { measuredS: number; theoryS: number };
  halving: { coarseDeg: number; fineDeg: number; ratio: number };
  wheels: { hRel: number; finalErrDeg: number };
  triadDeg: number;
  dipole: { pole: number; equator: number; divergenceRel: number };
  elapsedMs: number;
}

const zeroUps = (t: readonly number[], c: readonly number[]) => {
  const ups: number[] = [];
  for (let i = 1; i < c.length; i++) if (c[i - 1]! < 0 && c[i]! >= 0) ups.push(t[i - 1]! + (t[i]! - t[i - 1]!) * (-c[i - 1]! / (c[i]! - c[i - 1]!)));
  return (ups.at(-1)! - ups[0]!) / (ups.length - 1);
};

export function runChecks(): ChecksResult {
  const t0 = performance.now();
  const free = (w0: readonly number[], durationS: number, dtS: number, rec = 1, q0: Quat = [0, 0, 0, 1]) => simulateAttitude(BASE, { durationS, dtS, controlPeriodS: rec, q0, w0, torques: { gravityGradient: false, residualDipole: false }, controller: "none", recordEveryS: rec, inertia: INERTIA });
  const along = (k: 0 | 1 | 2, s: number) => pAxis(k).map((x) => x * s);
  // 1 · conservation over 20 minutes of the tip-off tumble
  const f = free(TIPOFF_DEG.map((x) => x * DEG), 1200, 0.1);
  const H0 = f.hEci[0]!, h0 = Math.hypot(...H0);
  // 2 · intermediate axis
  const W = 10 * DEG, g = free(along(1, W).map((x, i) => x + along(2, 1e-6)[i]!), 300, 0.05);
  const pr = (w: readonly number[], k: 0 | 1 | 2) => w[0]! * pAxis(k)[0] + w[1]! * pAxis(k)[1] + w[2]! * pAxis(k)[2];
  const off = g.w.map((w) => Math.hypot(pr(w, 0), pr(w, 2)));
  // 3 · nutation about the long axis
  const n = free(along(0, W).map((x, i) => x + along(2, 0.01 * W)[i]!), 600, 0.05);
  // 4 · gravity-gradient pitch libration: least axis to nadir, greatest along track
  const { r, v } = circularOrbit(CTX.elements, 0), un = (a: readonly number[]) => a.map((x) => x / Math.hypot(...a));
  const lv = (rr: readonly number[], vv: readonly number[]) => { const z = un(rr.map((x) => -x)), x = un(vv), y = [z[1]! * x[2]! - z[2]! * x[1]!, z[2]! * x[0]! - z[0]! * x[2]!, z[0]! * x[1]! - z[1]! * x[0]!]; return quatFromMat([[x[0]!, y[0]!, z[0]!], [x[1]!, y[1]!, z[1]!], [x[2]!, y[2]!, z[2]!]]); };
  const lib = simulateAttitude(BASE, { durationS: 3 * PERIOD_S, dtS: 1, controlPeriodS: 5, q0: qMul(lv(r, v), qFromAxisAngle([0, 1, 0], 2 * DEG)), w0: [0, -MEAN_MOTION, 0], torques: { gravityGradient: true, residualDipole: false }, controller: "none", recordEveryS: 5, inertia: INERTIA });
  const pitch = lib.t.map((t, i) => { const s = circularOrbit(CTX.elements, t), e = qMul(qConj(lv(s.r, s.v)), lib.q[i]!); return 2 * Math.asin(e[1] * Math.sign(e[3])); });
  // 5 · step halving
  const w0 = along(1, W).map((x, i) => x + along(2, 0.2 * DEG)[i]!);
  const end = (dt: number) => free(w0, 240, dt, 1).q.at(-1)!;
  const qa = end(0.4), qb = end(0.2), qc = end(0.1);
  // 6 · wheels: total momentum through a slew with no outside torque
  const sl = simulateAttitude(BASE, { durationS: 120, dtS: 0.1, controlPeriodS: 0.5, q0: [0, 0, 0, 1], w0: [1 * DEG, -0.5 * DEG, 2 * DEG], torques: { gravityGradient: false, residualDipole: false }, controller: "point", target: { kind: "inertial", q: qFromAxisAngle([1, 1, 0], 70 * DEG) }, pointing: { naturalFreqRadS: POINT_WN, damping: POINT_ZETA, useKnowledge: false, desaturate: false }, recordEveryS: 0.5, inertia: INERTIA });
  const S0 = sl.hEci[0]!, s0 = Math.hypot(...S0);
  // 7 · TRIAD without noise
  const qt = qFromAxisAngle([0.3, -1, 0.4], 2.1), sv = [0.2, 0.9, -0.3], bv = [-0.5, 0.1, 0.8];
  // 8 · the dipole
  const { g10, g11, h11, radiusM: a } = IGRF13_DIPOLE, m = [g11, h11, g10], mn = Math.hypot(...m), mh = m.map((x) => x / mn), eqd = Math.hypot(mh[0]!, mh[1]!);
  const rr = [5.1e6, -3.2e6, 3.9e6];
  const div = [0, 1, 2].reduce((acc, k) => { const p = [...rr], q = [...rr]; p[k]! += 1; q[k]! -= 1; return acc + (dipoleFieldEcef(p)[k]! - dipoleFieldEcef(q)[k]!) / 2; }, 0);
  return {
    free: {
      energyRel: Math.max(...f.energyJ.map((e) => Math.abs(e / f.energyJ[0]! - 1))), hRel: Math.max(...f.hEci.map((h) => Math.hypot(h[0] - H0[0], h[1] - H0[1], h[2] - H0[2]) / h0)),
      hTurnDeg: Math.max(...f.hEci.map((h) => Math.acos(Math.max(-1, Math.min(1, (h[0] * H0[0] + h[1] * H0[1] + h[2] * H0[2]) / (Math.hypot(...h) * h0)))) / DEG)), normDrift: f.normDrift, seconds: 1200,
    },
    growth: { measured: Math.log(off[250]! / off[100]!) / 150, theory: intermediateAxisGrowth(INERTIA.principal, W) },
    nutation: { measured: (2 * Math.PI) / zeroUps(n.t, n.w.map((w) => pr(w, 2))), theory: nutationRate(INERTIA.principal, W, 0) },
    libration: { measuredS: zeroUps(lib.t, pitch), theoryS: (2 * Math.PI) / pitchLibration(MEAN_MOTION, INERTIA.I[0][0], INERTIA.I[1][1], INERTIA.I[2][2]) },
    halving: { coarseDeg: qAngleDeg(qa, qb), fineDeg: qAngleDeg(qb, qc), ratio: qAngleDeg(qa, qb) / qAngleDeg(qb, qc) },
    wheels: { hRel: Math.max(...sl.hEci.map((h) => Math.hypot(h[0] - S0[0], h[1] - S0[1], h[2] - S0[2]) / s0)), finalErrDeg: sl.pointErrDeg.at(-1)! },
    triadDeg: qAngleDeg(qt, triad(qRotateInv(qt, sv), qRotateInv(qt, bv), sv, bv)),
    dipole: {
      pole: Math.hypot(...dipoleFieldEcef(mh.map((x) => x * a))) / (2 * DIPOLE_B0_T), equator: Math.hypot(...dipoleFieldEcef([(mh[1]! * a) / eqd, (-mh[0]! * a) / eqd, 0])) / DIPOLE_B0_T,
      divergenceRel: Math.abs(div) / (Math.hypot(...dipoleFieldEcef(rr)) / Math.hypot(...rr)),
    },
    elapsedMs: performance.now() - t0,
  };
}

export { bangBangSlew };

export function runJob(j: Job): unknown {
  switch (j.kind) {
    case "free": return runFree(j.setup);
    case "detumble": return runDetumble(j.setup);
    case "know": return runKnow(j.setup);
    case "slew": return runSlew(j.setup);
    case "trade": return runTrade(j.setup);
    case "checks": return runChecks();
  }
}

// ---- the worker pool ------------------------------------------------------------------------------
interface Slot { w: Worker; jobs: number; dead: boolean }
let pool: Slot[] | null | undefined;
let seq = 0;
const pending = new Map<number, { resolve: (r: unknown) => void; fallback: () => void; slot: Slot }>();
const cache = new Map<string, Promise<unknown>>();
const CACHE_MAX = 48;

function getPool(): Slot[] | null {
  if (pool !== undefined) return pool;
  if (typeof window === "undefined" || typeof Worker === "undefined") return (pool = null);
  const size = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  try {
    pool = Array.from({ length: size }, () => {
      const slot: Slot = { w: new Worker(new URL("./attitude.worker.ts", import.meta.url), { type: "module" }), jobs: 0, dead: false };
      slot.w.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
        const cb = pending.get(e.data.id);
        pending.delete(e.data.id);
        if (!cb) return;
        cb.slot.jobs--;
        if (e.data.result !== undefined) cb.resolve(e.data.result);
        else cb.fallback();
      };
      slot.w.onerror = () => {
        slot.dead = true;
        for (const [id, cb] of pending) if (cb.slot === slot) { pending.delete(id); cb.fallback(); }
      };
      return slot;
    });
  } catch {
    pool = null;
  }
  return pool;
}

/** Runs (or reuses) a job; results are cached by the job's key. */
export function submit<T>(job: Job): Promise<T> {
  const key = jobKey(job);
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit as Promise<T>; }
  const local = () => new Promise<unknown>((resolve, reject) => setTimeout(() => { try { resolve(runJob(job)); } catch (err) { reject(err); } }, 0));
  const live = getPool()?.filter((x) => !x.dead) ?? [];
  const slot = live.length ? live.reduce((a, b) => (b.jobs < a.jobs ? b : a)) : null;
  const p = trackOperation(() => slot
    ? new Promise<unknown>((resolve, reject) => {
        const id = ++seq;
        const fallback = () => { local().then(resolve, reject); };
        pending.set(id, { resolve, fallback, slot });
        slot.jobs++;
        slot.w.postMessage({ id, job });
        setTimeout(() => { if (pending.has(id)) { pending.delete(id); slot.jobs--; fallback(); } }, 30_000);
      })
    : local(), "attitude-dynamics");
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return p as Promise<T>;
}
