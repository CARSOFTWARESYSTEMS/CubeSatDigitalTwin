// Value traceability: every number the browser displayed for a flagship run
// (documentation/evidence/e2e/traceability.json, written by scripts/e2e.mjs) is
// recomputed here by running the engine in Node with the configuration the page
// exported. First-eclipse depth of discharge and effective capacity are recomputed
// independently from the samples and parameters rather than read from UI code.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { J_PER_WH, networkToJson, runNetwork, simulate, type MultiPackConfig, type NetworkRun, type SimulationResult } from "@cubetwin/core";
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

// Battery Digital Twin bench (B2): the values the page exported (events, ledgers, residuals, every 30th sample and the
// last) agree with a Node run of the configuration the export carries, and the bench circuit the page showed at t = 0
// states that run's bus voltage and branch currents. Both run the same code; the browser's and Node's JavaScript
// engines may differ in the last bits of Math.exp and Math.expm1 (the RC-branch update), hence the tolerance of close().
const BENCH = DIR + "battery-bench-trace.json";
interface BenchSpot { samples: (NetworkRun["samples"][number] & { i: number })[]; sampleCount: number; events: NetworkRun["events"]; ledgers: unknown; aggregate: unknown; bus: unknown; residuals: unknown }
interface BenchCase { label: string; config: MultiPackConfig; runId: string; spot: BenchSpot; dom: { circuitAtStart: string | null } }
/** Every leaf of a against b: numbers with close(), anything else exactly. Accumulates the values compared, the bit-identical ones and the largest differences. */
function compareTree(a: unknown, b: unknown, path: string, acc = { n: 0, same: 0, maxRel: 0, maxAbs: 0 }) {
  if (typeof a === "number" && typeof b === "number") {
    acc.n++;
    if (a === b) acc.same++; else { acc.maxAbs = Math.max(acc.maxAbs, Math.abs(a - b)); if (Math.abs(b) > 1e-9) acc.maxRel = Math.max(acc.maxRel, Math.abs(a - b) / Math.abs(b)); }
    expect(close(a, b), `${path}: page ${a} vs Node ${b}`).toBe(true);
  } else if (a && typeof a === "object") {
    expect(Object.keys(a as object).sort(), path).toEqual(Object.keys(b as object).sort());
    for (const k of Object.keys(a as object)) compareTree((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`, acc);
  } else expect(a, path).toEqual(b);
  return acc;
}
describe("battery bench values trace back to the engine", () => {
  it("has a Chromium bench record", () => { expect(existsSync(BENCH)).toBe(true); });
  if (!existsSync(BENCH)) return;
  for (const c of (JSON.parse(readFileSync(BENCH, "utf8")) as { cases: BenchCase[] }).cases) {
    it(`battery-bench-trace.json: ${c.label}`, () => {
      const run = runNetwork(c.config, () => 0);
      expect(run.record.runId).toBe(c.runId);
      const node = JSON.parse(networkToJson(run)) as NetworkRun;
      expect(c.spot.sampleCount).toBe(node.samples.length);
      expect(c.spot.events.map((e) => `${e.pack}:${e.kind}`)).toEqual(node.events.map((e) => `${e.pack}:${e.kind}`));
      const acc = compareTree({ events: c.spot.events, ledgers: c.spot.ledgers, aggregate: c.spot.aggregate, bus: c.spot.bus, residuals: c.spot.residuals },
        { events: node.events, ledgers: node.ledgers, aggregate: node.aggregate, bus: node.bus, residuals: node.residuals }, "run");
      for (const { i, ...s } of c.spot.samples) compareTree(s, node.samples[i], `samples[${i}]`, acc);
      const s0 = node.samples[0]!;
      expect(c.dom.circuitAtStart).toContain(`virtual bus at ${s0.busV!.toFixed(3)} V; bus current ${s0.busA.toFixed(2)} A.`);
      for (const p of s0.packs) expect(c.dom.circuitAtStart).toContain(`${p.id} ${p.iA.toFixed(2)} A`);
      console.log(`battery bench · ${c.label}: ${acc.same}/${acc.n} exported values bit-identical to Node; max relative difference ${acc.maxRel.toExponential(2)} (values above 1e-9), max absolute ${acc.maxAbs.toExponential(2)}; ${node.events.length} events in the same order`);
    }, 60_000);
  }
});
