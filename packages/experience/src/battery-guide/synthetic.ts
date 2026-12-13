// The synthetic pack recording of lessons 36 and 37 (validation and calibration), as a pure module: the guide's lab
// and the standalone package's sample dataset (datasets/synthetic-pack-recording.csv) come from this one function,
// so the file a learner downloads in the lab and the file shipped in the package are the same bytes.
// SYNTHETIC: exact ECM steps of a hidden cell that differs from the reference, plus seeded Gaussian noise. It
// exercises the validation and calibration methods; it is not a measurement of any battery.
import { REFERENCE_CELL_ECM, cellStep, cellTerminalVoltage, type CellEcmParams, type CellEcmState } from "../../../core/src/eps/battery-ecm";
import { gaussian } from "../../../core/src/ecm-estimation";
import { xoshiro128ss } from "../../../core/src/prng";
import type { Point } from "./metrics";

const CELL = REFERENCE_CELL_ECM;

/** The hidden cell: R0 +25 %, R1 +40 %, τ +60 % and capacity −4 % against the reference. */
export const TRUTH: CellEcmParams = { ...CELL, r0Ohm: CELL.r0Ohm * 1.25, r1Ohm: CELL.r1Ohm * 1.4, c1F: (CELL.r1Ohm * CELL.c1F * 1.6) / (CELL.r1Ohm * 1.4), capacityAh: CELL.capacityAh * 0.96 };
export const SYNTHETIC_SEED = 21;
export const SYNTHETIC_NOISE_MV = 4;

/** Pack voltage predicted for a recorded current (2 identical cells in series), stepped exactly between the rows. */
export function replay(p: CellEcmParams, time: readonly number[], current: readonly number[], soc0: number): Point[] {
  let s: CellEcmState = { soc: soc0, v1V: 0 };
  const out: Point[] = [{ t: time[0]!, v: 2 * cellTerminalVoltage(p, s, current[0]!) }];
  for (let k = 0; k + 1 < time.length; k++) {
    s = cellStep(p, s, current[k]!, time[k + 1]! - time[k]!).state;
    out.push({ t: time[k + 1]!, v: 2 * cellTerminalVoltage(p, s, current[k]!) });
  }
  return out;
}

/** A synthetic "recording": a 0.7 A / 2.8 A square load (300 s each) for an hour through the hidden cell, plus noise. */
export function synthetic(seed: number, noiseMv: number, truth: CellEcmParams = TRUTH) {
  const n = gaussian(xoshiro128ss(seed));
  const time: number[] = [], current: number[] = [];
  for (let t = 0; t <= 3600; t += 2) { time.push(t); current.push(Math.floor(t / 300) % 2 ? 2.8 : 0.7); }
  const voltage = replay(truth, time, current, 0.9).map((p) => p.v + (noiseMv / 1000) * n());
  return { time, current, voltage };
}

/** CSV with "# key: value" provenance lines (read back by parseTimeSeriesCsv). */
export function provenanceCsv(meta: Record<string, string>, header: string[], rows: (number | string)[][]): string {
  return [...Object.entries(meta).map(([k, v]) => `# ${k}: ${v}`), header.join(","), ...rows.map((r) => r.join(","))].join("\n") + "\n";
}

/** The synthetic recording as the CSV the lab downloads and the package ships. */
export function syntheticRecordingCsv(noiseMv = SYNTHETIC_NOISE_MV, seed = SYNTHETIC_SEED): string {
  const d = synthetic(seed, noiseMv);
  return provenanceCsv({
    provenance: "SYNTHETIC", generator: "CubeTwin battery guide, lesson 36 (exact ECM steps of a hidden cell + seeded Gaussian noise)", pack: "two identical cells in series (not a measured pack)",
    hidden_cell: "R0 +25 %, R1 +40 %, tau +60 %, capacity -4 % against the reference", noise_sigma_mV: String(noiseMv), seed: String(seed), sign_convention: "current positive in discharge",
  }, ["time_s", "pack_current_A", "pack_voltage_V"], d.time.map((t, k) => [t, d.current[k]!, d.voltage[k]!.toFixed(6)]));
}
