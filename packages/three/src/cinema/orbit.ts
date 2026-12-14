// Engine trajectory → scene. Positions, attitude, the Sun's direction and the eclipse come from the stored run
// (packages/core); this file only changes axes and scales, and finds the moments the scenes start from.
import { Color, type Group, Matrix4, Quaternion, Vector3 } from "three";
import { positionAt, quaternionAt, R_EARTH, sampleIndexAt, type SimulationResult } from "@cubetwin/core";
import { bodyQuaternionToScene, eciToScene } from "../frames";
import { clamp01, lerp } from "./timeline";
import { globeUnder } from "./sky";
import type { Stage } from "./stage";

export interface OrbitFrame {
  /** Position, Earth radii, scene axes. */
  r: Vector3;
  up: Vector3;
  along: Vector3;
  right: Vector3;
  sun: Vector3;
  q: Quaternion;
  shadow: boolean;
  /** Sunlight reaching the spacecraft, 0–1, and its colour through the limb (drawing only; the engine's shadow is a cylinder). */
  lit: number;
  colour: Color;
  /** Local frame (right, up, −along) → scene. */
  local: Matrix4;
}

const DEEP = new Color("#ff9a4d"), WHITE = new Color("#fff7ee");

export function orbitFrame(res: SimulationResult, t: number): OrbitFrame {
  const p = positionAt(res, t), p2 = positionAt(res, t + 1), s = res.samples[sampleIndexAt(res.samples, t)]!;
  const r = eciToScene(p, 1 / R_EARTH), up = r.clone().normalize();
  const along = eciToScene([p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]]); along.addScaledVector(up, -along.dot(up)).normalize();
  const right = new Vector3().crossVectors(along, up);
  const sun = eciToScene(s.sunDir).normalize();
  const d = r.dot(sun), miss = d >= 0 ? 2 : Math.sqrt(Math.max(0, r.lengthSq() - d * d));
  const lit = clamp01((miss - 1.0) / 0.0055);
  return {
    r, up, along, right, sun, q: bodyQuaternionToScene(quaternionAt(res, t)), shadow: s.shadow, lit,
    colour: DEEP.clone().lerp(WHITE, clamp01((miss - 1.001) / 0.008)), local: new Matrix4().makeBasis(right, up, along.clone().multiplyScalar(-1)),
  };
}

/** Moments the engine's shadow flag changes: [t, entering]. */
export function eclipseEdges(res: SimulationResult): { t: number; entering: boolean }[] {
  const out: { t: number; entering: boolean }[] = [];
  for (let i = 1; i < res.samples.length; i++) if (res.samples[i]!.shadow !== res.samples[i - 1]!.shadow) out.push({ t: res.samples[i]!.t, entering: res.samples[i]!.shadow });
  return out;
}

/** Puts the stage in orbit at true scale: the spacecraft at the origin, Earth below at its real size and distance. */
export function inOrbit(s: Stage, f: OrbitFrame, strength = 3.6) {
  s.sky.on = true;
  s.sky.origin.copy(f.r);
  s.sky.metresPerUnit = 1;
  s.sky.sun.copy(f.sun);
  s.light.orbit(f.sun, f.up, f.lit, strength);
  s.light.key.color.copy(f.colour);
}

/** The engine's sample at mission time t. */
export const sampleAt = (res: SimulationResult, t: number) => res.samples[sampleIndexAt(res.samples, t)]!;

/**
 * Camera fixed to the spacecraft: azimuth about the body axis that faces the Sun (0: +Y side, 90°: antenna end),
 * elevation above that plane, distance (m), aimed at the point `zc` (m) on the long axis.
 */
export function bodyCam(s: Stage, q: Quaternion, azDeg: number, elDeg: number, dist: number, zc: number) {
  const a = (azDeg * Math.PI) / 180, e = (elDeg * Math.PI) / 180;
  s.cam.look.set(0, 0, zc).applyQuaternion(q);
  s.cam.pos.set(Math.sin(e), Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a)).multiplyScalar(dist).applyQuaternion(q).add(s.cam.look);
  s.camUp.set(1, 0, 0).applyQuaternion(q);
}

/** Turns the globe so that (lon, lat) lies under the direction `up` at a scene's reference moment. */
export const setGlobe = (s: Stage, up: Vector3, north: Vector3, lon: number, lat: number) => { s.sky.toEarth.copy(globeUnder(up, north, lon, lat)); };

/** Turns the globe about its own axis only, so that longitude `lon` lies under `up`; latitude and the orbit's inclination stay the engine's. */
export const setGlobeAt = (s: Stage, up: Vector3, lon: number) => setGlobe(s, up, POLE, lon, (Math.asin(Math.max(-1, Math.min(1, up.y))) * 180) / Math.PI);
const POLE = new Vector3(0, 1, 0);

/** The engine's positions from t0 to t1, Earth radii, with the shadow flag of each. */
export function orbitPoints(res: SimulationResult, t0: number, t1: number, n = 360): { p: Vector3; shadow: boolean; t: number }[] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = lerp(t0, t1, i / n); return { t, p: eciToScene(positionAt(res, t), 1 / R_EARTH), shadow: res.samples[sampleIndexAt(res.samples, t)]!.shadow }; });
}

/**
 * Any distance between the spacecraft and the whole Earth in one move. The spacecraft stays at the scene's origin and
 * one unit stands for `metres`, so the camera is always a unit or so away. `space` holds geometry in Earth radii.
 */
export function zoomed(s: Stage, f: OrbitFrame, metres: number, space: Group, strength = 4.2) {
  inOrbit(s, f, strength);
  s.sky.metresPerUnit = metres;
  const k = R_EARTH / metres;
  space.scale.setScalar(k); space.position.copy(f.r).multiplyScalar(-k);
  s.craft.state.scale = 1 / metres;
}
/**
 * Camera offset from the spacecraft (metres) between a close view and a distant one. The distance changes on a
 * logarithmic scale, and most of the time is given to the two parts in which the picture changes: while the spacecraft
 * still has a size, and once the Earth begins to. The direction turns over the second half, above the horizon.
 */
export function between(a: Vector3, b: Vector3, k: number, out = new Vector3()) {
  const la = a.length(), lb = b.length(), d = a.clone().divideScalar(la), to = b.clone().divideScalar(lb);
  d.applyQuaternion(new Quaternion().slerp(new Quaternion().setFromUnitVectors(d, to), smooth(k, 0.46, 1)));
  const A = Math.log(la), P = Math.log(120), Q = Math.log(1.2e5), B = Math.log(lb), [p, q] = [0.36, 0.48]; // 120 m, 120 km
  return out.copy(d).normalize().multiplyScalar(Math.exp(k < p ? lerp(A, P, (k / p) ** 1.3) : k < q ? lerp(P, Q, (k - p) / (q - p)) : lerp(Q, B, 1 - (1 - (k - q) / (1 - q)) ** 1.25)));
}
const smooth = (x: number, a: number, b: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** The first moment after `from` when the sunlit spacecraft passes latitude `lat` (degrees). */
export function dayPassAt(res: SimulationResult, lat: number, from = 0): number {
  const y = Math.sin((lat * Math.PI) / 180), at = (t: number) => orbitFrame(res, t);
  for (let t = from; t < from + 2 * res.metrics.periodS; t += 10) {
    const a = at(t), b = at(t + 10);
    if ((a.up.y - y) * (b.up.y - y) <= 0 && a.up.dot(a.sun) > 0.2) return t;
  }
  return from;
}
