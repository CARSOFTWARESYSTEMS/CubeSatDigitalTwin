// Replay, seeking and telemetry resampling over a stored trajectory.
// Seeking reads stored samples; it never reverses an animation.
import type { Sample, SimulationResult } from "./simulate";

/** Index of the sample whose interval [t, t + dt) contains time t (binary search). */
export function sampleIndexAt(samples: readonly Sample[], t: number): number {
  if (samples.length === 0) throw new Error("Empty trajectory.");
  let lo = 0, hi = samples.length - 1;
  if (t <= samples[0]!.t) return 0;
  if (t >= samples[hi]!.t) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.t <= t) lo = mid; else hi = mid;
  }
  return lo;
}

export interface StateAt {
  t: number;
  sample: Sample;
  /** Continuous states, linearly interpolated within the sub-step. */
  soc: number;
  energyJ: number;
  temperatureK: number;
  /** Fraction of the way through the sub-step. */
  alpha: number;
}

export function stateAt(result: SimulationResult, t: number): StateAt {
  const i = sampleIndexAt(result.samples, t);
  const a = result.samples[i]!;
  const b = result.samples[Math.min(i + 1, result.samples.length - 1)]!;
  const alpha = a.dt > 0 ? Math.min(1, Math.max(0, (t - a.t) / a.dt)) : 0;
  const lerp = (x: number, y: number) => x + (y - x) * alpha;
  return { t, sample: a, alpha, soc: lerp(a.soc, b.soc), energyJ: lerp(a.energyJ, b.energyJ), temperatureK: lerp(a.temperatureK, b.temperatureK) };
}

export interface TelemetryRecord {
  assetId: string;
  tMissionS: number;
  channel: string;
  value: number | string | boolean;
  unit: string;
  origin: "SIMULATED";
  delivery: "RECORDED";
  quality: "VALID";
  samplePeriodS: number;
}

const CHANNELS: { channel: string; unit: string; get: (s: StateAt) => number | string | boolean }[] = [
  { channel: "battery.soc", unit: "-", get: (s) => s.soc },
  { channel: "battery.energy", unit: "Wh", get: (s) => s.energyJ / 3600 },
  { channel: "thermal.node_temperature", unit: "degC", get: (s) => s.temperatureK - 273.15 },
  { channel: "eps.bus_power_from_array", unit: "W", get: (s) => s.sample.busW },
  { channel: "eps.load_served", unit: "W", get: (s) => s.sample.servedW },
  { channel: "environment.shadow", unit: "-", get: (s) => s.sample.shadow },
  { channel: "obc.mode", unit: "-", get: (s) => s.sample.mode },
];

/** Uniform-rate simulated telemetry: zero-order hold for discrete and rate values, linear for continuous states. */
export function resampleTelemetry(result: SimulationResult, periodS: number, assetId = "CT-REF-3U-SIM"): TelemetryRecord[] {
  if (!(periodS > 0)) throw new Error("Sample period must be positive.");
  const end = result.samples.at(-1)!.t;
  const out: TelemetryRecord[] = [];
  for (let k = 0; k * periodS <= end + 1e-9; k++) {
    const st = stateAt(result, k * periodS);
    for (const c of CHANNELS)
      out.push({ assetId, tMissionS: k * periodS, channel: c.channel, value: c.get(st), unit: c.unit, origin: "SIMULATED", delivery: "RECORDED", quality: "VALID", samplePeriodS: periodS });
  }
  return out;
}

/**
 * Position at time t from the stored trajectory: spherical interpolation between
 * the two neighbouring samples' position vectors. For the L1 circular orbit this
 * reproduces the engine's own geometry between samples; the renderer uses it so
 * it never computes orbits itself.
 */
export function positionAt(result: SimulationResult, t: number): [number, number, number] {
  const i = sampleIndexAt(result.samples, t);
  const a = result.samples[i]!;
  const b = result.samples[Math.min(i + 1, result.samples.length - 1)]!;
  if (a === b || a.dt <= 0) return [...a.r];
  const alpha = Math.min(1, Math.max(0, (t - a.t) / a.dt));
  const ra = Math.hypot(...a.r), rb = Math.hypot(...b.r);
  const ua = a.r.map((x) => x / ra), ub = b.r.map((x) => x / rb);
  const cosw = Math.min(1, Math.max(-1, ua[0]! * ub[0]! + ua[1]! * ub[1]! + ua[2]! * ub[2]!));
  const w = Math.acos(cosw);
  const mag = ra + (rb - ra) * alpha;
  if (w < 1e-12) return [a.r[0] + (b.r[0] - a.r[0]) * alpha, a.r[1] + (b.r[1] - a.r[1]) * alpha, a.r[2] + (b.r[2] - a.r[2]) * alpha];
  const s0 = Math.sin((1 - alpha) * w) / Math.sin(w), s1 = Math.sin(alpha * w) / Math.sin(w);
  return [0, 1, 2].map((k) => mag * (s0 * ua[k]! + s1 * ub[k]!)) as [number, number, number];
}

/** Attitude quaternion at time t: normalised linear interpolation (shortest arc) between samples. */
export function quaternionAt(result: SimulationResult, t: number): [number, number, number, number] {
  const i = sampleIndexAt(result.samples, t);
  const a = result.samples[i]!;
  const b = result.samples[Math.min(i + 1, result.samples.length - 1)]!;
  const alpha = a.dt > 0 ? Math.min(1, Math.max(0, (t - a.t) / a.dt)) : 0;
  const qa = a.quaternion;
  let qb = b.quaternion;
  if (qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3] < 0) qb = [-qb[0], -qb[1], -qb[2], -qb[3]];
  const q = [0, 1, 2, 3].map((k) => qa[k]! + (qb[k]! - qa[k]!) * alpha);
  const n = Math.hypot(...q);
  return q.map((x) => x / n) as [number, number, number, number];
}
