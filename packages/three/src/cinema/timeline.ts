// Timeline helpers of the presentation's scenes. Every scene is a pure function of its own time t (seconds), so
// pause, replay and seeking always give the same picture. No physics here: scenes read the engine's results.
import { MathUtils, Vector3 } from "three";

export type V3 = readonly [number, number, number];

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = MathUtils.lerp;
/** Minimum-jerk progress of t through [a, b]: zero velocity and acceleration at both ends. */
export function seg(t: number, a: number, b: number): number {
  const x = clamp01((t - a) / (b - a || 1e-9));
  return x * x * x * (x * (6 * x - 15) + 10);
}
/** Linear progress of t through [a, b]. */
export const lin = (t: number, a: number, b: number) => clamp01((t - a) / (b - a || 1e-9));
/** Rises over [a, b], holds, falls over [c, d]. */
export const pulse = (t: number, a: number, b: number, c: number, d: number) => seg(t, a, b) * (1 - seg(t, c, d));
/** Fast start, long settle: for mechanical parts that come to rest. */
export const settle = (x: number) => 1 - (1 - clamp01(x)) ** 4;
export const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export interface CamKey { t: number; pos: V3; look: V3; fov?: number; roll?: number }
export interface CamState { pos: Vector3; look: Vector3; fov: number; roll: number }

/**
 * Camera path through keys with continuous velocity (cubic Hermite, finite-difference tangents limited so that a
 * channel never overshoots its neighbouring keys). Before the first key and after the last the camera rests there.
 */
export function cameraTrack(keys: readonly CamKey[]): (t: number, out: CamState) => CamState {
  const ch = keys.map((k) => [...k.pos, ...k.look, k.fov ?? 30, k.roll ?? 0]);
  const n = keys.length, dims = ch[0]!.length;
  const slope = (i: number, d: number) => (ch[i + 1]![d]! - ch[i]![d]!) / Math.max(1e-6, keys[i + 1]!.t - keys[i]!.t);
  const tan = ch.map((_, i) => Array.from({ length: dims }, (_, d) => {
    if (i === 0 || i === n - 1) return 0;
    const a = slope(i - 1, d), b = slope(i, d);
    if (a * b <= 0) return 0;
    const m = (a + b) / 2, lim = 3 * Math.min(Math.abs(a), Math.abs(b));
    return Math.sign(m) * Math.min(Math.abs(m), lim);
  }));
  return (t, out) => {
    let i = 0;
    while (i < n - 2 && t > keys[i + 1]!.t) i++;
    const v = (d: number): number => {
      if (n === 1 || t <= keys[0]!.t) return ch[0]![d]!;
      if (t >= keys[n - 1]!.t) return ch[n - 1]![d]!;
      const h = keys[i + 1]!.t - keys[i]!.t, s = (t - keys[i]!.t) / h, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * ch[i]![d]! + (s3 - 2 * s2 + s) * h * tan[i]![d]! + (-2 * s3 + 3 * s2) * ch[i + 1]![d]! + (s3 - s2) * h * tan[i + 1]![d]!;
    };
    out.pos.set(v(0), v(1), v(2));
    out.look.set(v(3), v(4), v(5));
    out.fov = v(6);
    out.roll = v(7);
    return out;
  };
}

export const camState = (): CamState => ({ pos: new Vector3(), look: new Vector3(), fov: 30, roll: 0 });

/** Small deterministic generator for layouts (never for results). */
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
