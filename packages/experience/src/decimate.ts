import type { SimulationResult } from "@cubetwin/core";

/** A result whose `samples` may be a subset of the engine's samples. */
export type RunResult = SimulationResult & { sampleStride?: number };

/**
 * Keeps every stride-th engine sample and the last one. The kept samples are the
 * engine's own (no interpolation); metrics, ledger, orbits and events are untouched
 * because the engine computed them from the full run.
 */
export function decimate(r: SimulationResult, stride: number): RunResult {
  if (!(stride > 1)) return r;
  const n = r.samples.length;
  return { ...r, samples: r.samples.filter((_, i) => i % stride === 0 || i === n - 1), sampleStride: stride };
}
