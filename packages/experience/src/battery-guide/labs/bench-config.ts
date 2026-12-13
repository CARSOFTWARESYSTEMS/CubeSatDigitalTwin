// The bench labs' presets and the configuration they hand to the twin's network runner (pure: no React), so the
// guide's tests can check that every preset's defaults show what its lesson says they show.
import { DEFAULT_NETWORK_CONFIG, type MultiPackConfig } from "../../../../core/src/battery-twin/network";

export type BenchPreset = "sharing" | "solver" | "isolation";

export interface BenchForm { packs: number; busA: number; minutes: number; restMin: number; weakSoc: number; weakR0: number }

/** Every cell starts here unless the form says otherwise (the network configuration's default). */
export const BENCH_DEFAULT_SOC = 0.9;

/**
 * Defaults per lesson, chosen with the runner (the guide's tests re-check them):
 * - sharing (lesson 10): the last pack at 70 % SOC. At connection about 1.8 A circulates into it, under the BMS's
 *   2 A charge limit, so both packs stay connected; under load the fuller pack carries more.
 * - solver (lesson 15): the last pack's cells at 80 mΩ, no trip.
 * - isolation (lesson 32): one cell (B1) of the last pack at 50 % SOC. That cell reaches under-voltage first, its BMS
 *   isolates the pack mid-discharge, and the remaining packs carry the whole bus current. A whole pack at a low SOC
 *   would instead trip at connection, on charge over-current, before any discharge.
 */
export const BENCH_DEFAULTS: Record<BenchPreset, BenchForm> = {
  sharing: { packs: 2, busA: 2.8, minutes: 30, restMin: 15, weakSoc: 0.7, weakR0: 0 },
  solver: { packs: 3, busA: 4.2, minutes: 30, restMin: 0, weakSoc: BENCH_DEFAULT_SOC, weakR0: 0.08 },
  isolation: { packs: 3, busA: 4.2, minutes: 90, restMin: 10, weakSoc: 0.5, weakR0: 0 },
};

/** Which cells of the last pack the SOC field sets. */
export const WEAK_CELLS: Record<BenchPreset, readonly ("B1" | "B2")[]> = { sharing: ["B1", "B2"], solver: ["B1", "B2"], isolation: ["B1"] };

/** A 10-minute rest before the discharge shows the circulating current at no load (lesson 10 only). */
const LEAD_REST: Record<BenchPreset, boolean> = { sharing: true, solver: false, isolation: false };

export function benchConfig(f: BenchForm, preset: BenchPreset): MultiPackConfig {
  const last = `P${f.packs}`;
  const o: MultiPackConfig["overrides"] = {};
  for (const c of ["B1", "B2"] as const) {
    o[`${last}.${c}`] = {
      ...(f.weakSoc !== BENCH_DEFAULT_SOC && WEAK_CELLS[preset].includes(c) ? { initialSoc: f.weakSoc } : {}),
      ...(f.weakR0 > 0 ? { r0Ohm: f.weakR0 } : {}),
    };
  }
  const steps: MultiPackConfig["steps"] = [
    ...(LEAD_REST[preset] && f.weakSoc !== BENCH_DEFAULT_SOC ? [{ kind: "rest" as const, durationS: 600 }] : []),
    { kind: "discharge", currentA: f.busA, durationS: Math.round(f.minutes * 12) * 5 },
    ...(f.restMin > 0 ? [{ kind: "rest" as const, durationS: Math.round(f.restMin * 12) * 5 }] : []),
  ];
  return { ...DEFAULT_NETWORK_CONFIG, packCount: f.packs, overrides: Object.fromEntries(Object.entries(o).filter(([, v]) => Object.keys(v).length)), steps };
}
