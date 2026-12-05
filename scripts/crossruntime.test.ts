// Writes (CUBETWIN_WRITE_CROSSRUNTIME=1) or checks spec/fixtures/crossruntime-reference.json:
// TypeScript outputs that the Python implementation must reproduce. This is an AGREEMENT test
// between two implementations, not independent verification (13-SCIENTIFIC-CORRECTIONS §13.7).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { scenarioParameters, simulate, xoshiro128ss } from "@cubetwin/core";

const file = fileURLToPath(new URL("../spec/fixtures/crossruntime-reference.json", import.meta.url));

export const CROSS_CASES: { id: string; scenario: string; extra: Record<string, Record<string, unknown>> }[] = [
  { id: "nominal-24h", scenario: "nominal", extra: {} },
  { id: "nadir-science-24h", scenario: "nadir-science", extra: {} },
  { id: "degraded-battery-24h", scenario: "degraded-battery", extra: {} },
  { id: "reduced-load-24h", scenario: "reduced-load", extra: {} },
  { id: "sun-edge-beta45", scenario: "nominal", extra: { operations: { attitude: "sun-edge" }, environment: { betaAngle: 45 }, simulation: { duration: 21600 } } },
  { id: "tumbling-ephemeris", scenario: "nominal", extra: { operations: { attitude: "tumbling" }, environment: { sunModel: "ephemeris", betaAngle: null }, simulation: { duration: 21600 } } },
  { id: "heater-illustration", scenario: "nadir-science", extra: { thermal: { heaterEnabled: true }, simulation: { duration: 21600 } } },
  { id: "override-30min", scenario: "nominal", extra: { simulation: { eclipseOverride: 1800, duration: 21600 } } },
];

function build() {
  return CROSS_CASES.map((c) => {
    const r = simulate(scenarioParameters(c.scenario, c.extra));
    const keep = ["t", "soc", "energyJ", "temperatureK", "busW", "pvW", "servedW", "loadW", "curtailedW", "unmetW", "storedW", "absorbedW", "albedoW", "infraredW", "heatGeneratedW", "radiatedW"] as const;
    const samples = r.samples.filter((_, i) => i % 40 === 0 || i === r.samples.length - 1).map((s) => ({
      ...Object.fromEntries(keep.map((k) => [k, s[k]])), shadow: s.shadow, mode: s.mode, attitude: s.attitude,
    }));
    return {
      id: c.id, scenario: c.scenario, extra: c.extra, sampleCount: r.samples.length,
      metrics: r.metrics, ledger: r.ledger, events: r.events.map((e) => ({ t: e.t, kind: e.kind, timing: e.timing })), samples,
    };
  });
}

test("cross-runtime reference is current with the TypeScript engine", () => {
  const cases = build();
  if (process.env.CUBETWIN_WRITE_CROSSRUNTIME === "1" || !existsSync(file)) {
    writeFileSync(file, JSON.stringify({ id: "crossruntime-reference", independent: false, purpose: "Agreement between the TypeScript and Python implementations; NOT independent verification.", producedBy: "scripts/crossruntime.test.ts", prng: { seed: 20261204, first: Array.from({ length: 8 }, xoshiro128ss(20261204)) }, cases }, null, 1) + "\n");
  }
  const stored = JSON.parse(readFileSync(file, "utf8"));
  expect(stored.cases.length).toBe(cases.length);
  for (let i = 0; i < cases.length; i++) {
    expect(stored.cases[i].sampleCount).toBe(cases[i]!.sampleCount);
    expect(stored.cases[i].metrics.finalSoc).toBe(cases[i]!.metrics.finalSoc);
  }
});
