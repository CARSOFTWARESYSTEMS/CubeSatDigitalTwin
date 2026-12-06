// SYNTHETIC measurements: engine output passed through a STATED sensor model
// (Gaussian noise, optional bias) to exercise estimation and validation methods.
// They are not measurements and are labelled origin "SYNTHETIC" everywhere.
import { xoshiro128ss } from "./prng";
import type { SimulationResult } from "./simulate";
import { stateAt } from "./trajectory";

export interface SyntheticPoint {
  t: number;
  value: number;
  /** Standard deviation of the stated noise model. */
  sigma: number;
  /** The model value the noise was added to. */
  truth: number;
  origin: "SYNTHETIC";
}

export interface SensorModel {
  periodS: number;
  sigma: number;
  bias?: number;
  seed: number;
}

/** Standard normal deviates by Box-Muller from the seeded xoshiro128** stream. */
export function gaussian(seed: number): () => number {
  const u = xoshiro128ss(seed);
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let a = 0;
    while (a <= 1e-300) a = u();
    const b = u();
    const r = Math.sqrt(-2 * Math.log(a));
    spare = r * Math.sin(2 * Math.PI * b);
    return r * Math.cos(2 * Math.PI * b);
  };
}

// #region excerpt:synthetic
export function syntheticSoc(result: SimulationResult, m: SensorModel): SyntheticPoint[] {
  const g = gaussian(m.seed);
  const end = result.samples.at(-1)!.t;
  const out: SyntheticPoint[] = [];
  for (let t = 0; t <= end + 1e-9; t += m.periodS) {
    const truth = stateAt(result, t).soc;
    out.push({ t, truth, value: truth + (m.bias ?? 0) + m.sigma * g(), sigma: m.sigma, origin: "SYNTHETIC" });
  }
  return out;
}
// #endregion excerpt:synthetic
