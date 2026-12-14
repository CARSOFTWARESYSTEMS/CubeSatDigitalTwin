// Every moving quantity in the presentation's scenes comes from here: runs of CubeTwin's own engine (packages/core),
// computed on the device, deterministic, with the reference mission's parameters. Nothing is typed by hand or fetched.
import {
  DEG, attitudeMatrix, circularOrbit, geometryContext, quatFromMat, quaternionAt, runPackTwin, sampleIndexAt, scenarioParameters, stateAt, sunAt, type ProtocolStep, type SimulationResult,
} from "@cubetwin/core";
import { bdotGain, inertiaOf, qConj, qMul, qNormalize, qPropagate, registryInertia, simulateAttitude, type AttitudeRun, type Quat } from "../../../core/src/attitude-dynamics";
import { obcConfig, simulateSchedule } from "../../../core/src/obc";
import { DEFAULT_BODY, runBody } from "../../../core/src/thermal-3u";
import type { CinemaRuns } from "../../../three/src/cinema/stage";

/** Deployer tip-off rates of lesson 25, deg/s. */
export const TIPOFF_DEG = [4, -6, 8] as const;
/** Scene 26: the spin is drawn at 5 × the engine's body rate while mission time runs much faster. */
export const DETUMBLE = { drawS: 9, spinGain: 5, stepS: 1 / 60 } as const;

/** Scene 26: the slews start this far after orbit noon, so that the Sun lights the spacecraft from the side. */
export const SLEW_PHASE_DEG = 48;

const at = <T,>(a: readonly T[], t: readonly number[], x: number) => {
  let lo = 0, hi = t.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m]! <= x) lo = m; else hi = m; }
  return a[x >= t[hi]! ? hi : lo]!;
};

export function computeRuns(nominal: SimulationResult): CinemaRuns {
  const params = scenarioParameters("nominal"), ctx = geometryContext(params), inertia = registryInertia(), torques = { gravityGradient: true, residualDipole: true };

  // Detumbling: the B-dot controller from the tip-off rates over two orbits (L2).
  const durationS = Math.round((2 * ctx.periodS) / 20) * 20;
  const detumble = simulateAttitude(params, {
    durationS, dtS: 0.5, controlPeriodS: 1, q0: [0, 0, 0, 1], w0: TIPOFF_DEG.map((x) => x * DEG), torques, controller: "bdot", bdotGain: bdotGain(params, inertia), recordEveryS: 20, inertia,
  });
  const rate = detumble.w.map((w) => Math.hypot(...w) / DEG);
  let k = rate.length - 1; while (k > 0 && rate[k - 1]! < 0.5) k--;
  const detumbledS = detumble.t[k]!;
  // What is drawn: the engine's body rate at that moment, integrated at `spinGain` times real time.
  const n = Math.round(DETUMBLE.drawS / DETUMBLE.stepS) + 1;
  const drawQ: Quat[] = [], drawMissionS: number[] = [];
  let q: Quat = qNormalize([0.18, 0.32, -0.12, 0.92]);
  for (let i = 0; i < n; i++) {
    const missionS = detumbledS * (i / (n - 1)) ** 1.35;
    drawQ.push(q); drawMissionS.push(missionS);
    q = qNormalize(qPropagate(q, at(detumble.w, detumble.t, missionS), DETUMBLE.spinGain * DETUMBLE.stepS));
  }

  // Pointing: the reaction wheels take a long face to the Sun, then the payload end (−Z) to the Earth (L2, lesson 25's
  // controller), in afternoon light: the runs start SLEW_PHASE_DEG after orbit noon.
  const start = { ...params, orbit: { ...params.orbit, argumentOfLatitudeAtEpoch: params.orbit.argumentOfLatitudeAtEpoch + SLEW_PHASE_DEG } }, sctx = geometryContext(start);
  const slewStartS = (SLEW_PHASE_DEG / 360) * ctx.periodS;
  const pointing = { naturalFreqRadS: 0.2, damping: 0.9, useKnowledge: false, desaturate: true };
  const { r, v } = circularOrbit(sctx.elements, 0), sunDir = sunAt(sctx, 0).dir;
  const sunQ = quatFromMat(attitudeMatrix("sun-face", { r, v, sunDir, orbitNormal: sctx.normal }, 0));
  const slew = (q0: Quat, target: AttitudeRunTarget, body = inertia) => simulateAttitude(start, { durationS: 160, dtS: 0.1, controlPeriodS: 0.5, q0, w0: [0, 0, 0], torques, controller: "point", target, pointing, recordEveryS: 0.5, inertia: body });
  const toSun = slew(drawQ.at(-1)!, { kind: "inertial", q: sunQ });
  // The engine's nadir target puts its axis 1 on the Earth. The payload looks along −Z, so the same body is described
  // with relabelled axes (1 = −Z, 2 = Y, 3 = X; inertia tensor rotated with them) and the result is turned back.
  const M = [[0, 0, -1], [0, 1, 0], [1, 0, 0]], R = quatFromMat(M as never), back = (a: readonly number[]) => [a[2]!, a[1]!, -a[0]!] as [number, number, number];
  const I = M.map((row) => M.map((col) => row.reduce((sum, x, i) => sum + x * col.reduce((c, y, j) => c + inertia.I[i as 0]![j as 0]! * y, 0), 0)));
  const e = slew(qNormalize(qMul(toSun.q.at(-1)!, qConj(R))), { kind: "nadir" }, inertiaOf(I));
  const toEarth: AttitudeRun = { ...e, q: e.q.map((q) => qMul(q, R)), w: e.w.map(back), h: e.h.map(back) };

  // Temperatures: the eight-node body network over the reference mission; the scene draws its last complete orbit.
  const body = runBody(params, DEFAULT_BODY, nominal, { dtS: 20, recordEveryS: 30 });

  // The battery pack through one orbit of the mission: the Operate workspace's circuit and BMS model, driven by the
  // mission's own battery power. Starts at the state of charge at which the last orbit enters eclipse.
  const T = ctx.periodS, orbit = nominal.orbits.at(-2) ?? nominal.orbits[0]!;
  let t0 = orbit.startS;
  for (let i = sampleIndexAt(nominal.samples, orbit.startS); i < nominal.samples.length; i++) if (nominal.samples[i]!.shadow && !nominal.samples[i - 1]?.shadow) { t0 = nominal.samples[i]!.t; break; }
  const segments: { currentA: number; durationS: number }[] = [], dt = 60, volts = 7.4;
  for (let s = 0; s < T; s += dt) { const x = nominal.samples[sampleIndexAt(nominal.samples, t0 + s)]!; segments.push({ currentA: (x.dischargeW - x.chargeW) / volts, durationS: dt }); }
  const soc = Math.min(0.97, stateAt(nominal, t0).soc);
  const steps: ProtocolStep[] = [{ kind: "profile", segments }];
  const pack = runPackTwin({ initialSoc: [soc, soc], temperatureC: 20, cells: "reference", balancingOhm: 100, steps, dtS: 5 }, () => 0);

  // Flight software: the same task set with a priority-inversion fault (the watchdog resets the computer) and healthy.
  const fault = simulateSchedule(obcConfig({ protocol: "none", phasing: "pathfinder", payloadScale: 1, fatalAdcsMiss: true }));
  const healthy = simulateSchedule(obcConfig({ protocol: "inheritance", phasing: "pathfinder", payloadScale: 1, fatalAdcsMiss: false }));
  return { detumble, detumbledS, drawQ, drawMissionS, toSun, toEarth, slewStartS, body, pack, packStartS: t0, fault, healthy };
}
type AttitudeRunTarget = NonNullable<Parameters<typeof simulateAttitude>[1]["target"]>;

/** Nothing here needs the network; `quaternionAt` is re-exported for the tests that compare drawn and engine attitudes. */
export { quaternionAt };
export type { AttitudeRun };
