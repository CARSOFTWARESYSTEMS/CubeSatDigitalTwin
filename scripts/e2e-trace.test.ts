// Value traceability: every number the browser displayed for a flagship run
// (documentation/evidence/e2e/traceability.json, written by scripts/e2e.mjs) is
// recomputed here by running the engine in Node with the configuration the page
// exported. First-eclipse depth of discharge and effective capacity are recomputed
// independently from the samples and parameters rather than read from UI code.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { J_PER_WH, simulate, type SimulationResult } from "@cubetwin/core";
import { paramsFor, type FlagshipConfig } from "../packages/experience/src/flagship/config";

const DIR = fileURLToPath(new URL("../documentation/evidence/e2e/", import.meta.url));
// traceability.json (Chromium e2e) and any traceability-<engine>.json written by other runs.
const FILES = readdirSync(DIR).filter((f) => /^traceability(-[a-z0-9-]+)?\.json$/.test(f)).sort();
interface Case { label: string; config: FlagshipConfig; dom: Record<string, number>; csvDataRows?: number; runMetrics?: Record<string, number> }

function expected(r: SimulationResult): Record<string, number> {
  const p = r.params, m = r.metrics;
  const capJ = p.battery.nominalEnergy * J_PER_WH * p.initial.soh;
  let drawJ = 0, inside = false;
  for (const s of r.samples) { if (s.shadow) { inside = true; drawJ += Math.max(0, -s.storedW) * s.dt; } else if (inside) break; }
  return {
    firstEclipseDodPct: (drawJ / capJ) * 100, meanOrbitBalanceWh: m.meanOrbitBalanceWh, meanBusW: m.meanBusW, meanServedW: m.meanServedW,
    minSocPct: m.minSoc * 100, safeEntries: m.safeEntries, unmetWh: m.unmetWh, curtailedWh: m.curtailedWh, effectiveWh: p.battery.nominalEnergy * p.initial.soh,
  };
}
const close = (a: number, b: number) => a === b || Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b)) || Math.abs(a - b) < 1e-12;

describe("browser values trace back to the engine", () => {
  it("has a Chromium record", () => { expect(FILES).toContain("traceability.json"); });
  for (const file of FILES) {
    const doc = JSON.parse(readFileSync(DIR + file, "utf8")) as { cases: Case[]; engine?: string };
    for (const c of doc.cases) {
      it(`${file}: ${c.label}`, () => {
        const r = simulate(paramsFor(c.config));
        const exp = expected(r);
        const keys = Object.keys(c.dom);
        expect(keys.sort()).toEqual(Object.keys(exp).sort());
        for (const k of keys) expect(close(c.dom[k]!, exp[k]!), `${k}: page ${c.dom[k]} vs engine ${exp[k]}`).toBe(true);
        const identical = keys.filter((k) => c.dom[k] === exp[k]).length;
        const maxRel = Math.max(...keys.map((k) => (c.dom[k] === exp[k] ? 0 : Math.abs(c.dom[k]! - exp[k]!) / Math.max(Math.abs(exp[k]!), 1e-300))));
        console.log(`${file} · ${c.label}: ${identical}/${keys.length} values bit-identical to Node; max relative difference ${maxRel.toExponential(2)}`);
        if (c.csvDataRows !== undefined) expect(c.csvDataRows).toBe(r.samples.length);
        if (c.runMetrics) for (const [k, v] of Object.entries(c.runMetrics)) if (typeof v === "number") expect(close(v, (r.metrics as unknown as Record<string, number>)[k]!), k).toBe(true);
      }, 60_000);
    }
  }
});
