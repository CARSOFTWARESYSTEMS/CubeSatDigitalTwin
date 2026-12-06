// Writes (CUBETWIN_WRITE_CROSSRUNTIME=1) or checks spec/fixtures/crossruntime-reference.json:
// TypeScript outputs that the Python implementation must reproduce. This is an AGREEMENT test
// between two implementations, not independent verification (13-SCIENTIFIC-CORRECTIONS §13.7).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { DEFAULT_BYPASS, HAZARDS, HW_A_INHIBITS, LAUNCH_CONFIGURATION, LOAD_SWITCHES, MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS, REFERENCE_BUCK, REFERENCE_REGULATORS, type PackRequest, launchSafetyStep, openInhibits, preLaunchState, referencePack, regulatorMap, runLoadSwitch, runPack, averagedAtInputVoltage, averagedSteadyState, batteryLoad, buckSteadyStatePeriod, perturbAndObserve, pvString, referenceCell, scenarioParameters, simulate, stringAtCurrent, stringCurrent, stringCurve, stringMaxima, stringVoc, xoshiro128ss } from "@cubetwin/core";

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

// --- L2 EPS (H2): spec/fixtures/crossruntime-eps.json, same write/check convention -------------------------
const epsFile = fileURLToPath(new URL("../spec/fixtures/crossruntime-eps.json", import.meta.url));

export const EPS_STRINGS: { id: string; cells: { gWm2: number; tC: number }[]; bypass: boolean }[] = [
  { id: "uniform-reference", cells: Array.from({ length: 6 }, () => ({ gWm2: 1367, tC: 28 })), bypass: true },
  { id: "two-half-shaded", cells: [1, 1, 1, 1, 0.5, 0.5].map((m) => ({ gWm2: 1367 * m, tC: 28 })), bypass: true },
  { id: "staircase-hot", cells: [1, 0.8, 0.6, 0.4, 0.2, 0].map((m) => ({ gWm2: 1367 * m, tC: 70 })), bypass: true },
  { id: "one-shaded-no-bypass", cells: [1, 1, 1, 1, 1, 0.2].map((m) => ({ gWm2: 1367 * m, tC: 28 })), bypass: false },
  { id: "cold-oblique", cells: Array.from({ length: 6 }, (_, k) => ({ gWm2: 1367 * Math.cos((35 * Math.PI) / 180), tC: -40 + 4 * k })), bypass: true },
];

function buildEps() {
  const cell = referenceCell();
  const uniform = pvString(cell, EPS_STRINGS[0]!.cells);
  const mpp = stringMaxima(uniform)[0]!;
  const ideal = { kind: "voltage" as const, vV: 14.5, rOhm: 0 };
  const sw = buckSteadyStatePeriod(REFERENCE_BUCK, ideal, batteryLoad(7.4), 0.52);
  const pick = <T extends object>(o: T, keys: (keyof T)[]) => Object.fromEntries(keys.map((k) => [k, o[k]]));
  const buck = {
    switchingIdeal: { inputs: { vInV: 14.5, duty: 0.52, vBatV: 7.4 }, ...pick(sw, ["start", "meanILA", "meanVOutV", "iLMinA", "iLMaxA", "vOutMinV", "vOutMaxV", "sourceJ", "loadJ", "losses"]) },
    averagedIdeal: averagedSteadyState(REFERENCE_BUCK, ideal, batteryLoad(7.4), 0.52),
    averagedPv: averagedSteadyState(REFERENCE_BUCK, { kind: "pv", string: uniform }, batteryLoad(7.4), 0.5),
    // The flat maximum's location differs between runtimes at ~1e-8, so the inputs are stored.
    atMppInputs: { vInV: mpp.vV, iSourceA: stringCurrent(uniform, mpp.vV) },
    atMpp: averagedAtInputVoltage(REFERENCE_BUCK, stringCurrent(uniform, mpp.vV), mpp.vV, batteryLoad(7.4)),
    pando: perturbAndObserve(() => uniform, () => mpp.pW, { durationS: 0.5, vStartV: 15.8 }).vRefV,
  };
  // Battery: the seeded 2S pack from SOC 0.5 (with its offsets): 2 A discharge, rest, CC/CV charge.
  const rp = referencePack();
  const packRequest = (t: number): PackRequest => (t < 1800 ? { kind: "current", iA: 2 } : t < 2400 ? { kind: "rest" } : { kind: "cccv" });
  const run = runPack(rp.params, rp.socOffsets.map((o) => ({ soc: 0.5 + o, v1V: 0 })), { durationS: 4 * 3600, request: packRequest });
  const battery = {
    pack: { cells: rp.params.cells.map((c) => ({ capacityAh: c.capacityAh, r0Ohm: c.r0Ohm })), socOffsets: rp.socOffsets },
    run: {
      events: run.events, ledger: run.ledger, state: run.state, sampleCount: run.samples.length,
      samples: run.samples.filter((_, k) => k % 25 === 0).map((s) => ({ tS: s.tS, iA: s.iA, packV: s.packV, soc: s.soc, mode: s.mode })),
    },
  };
  // Distribution: regulator maps, two load-switch runs, inhibit counts and the launch-safety events.
  const lsw3 = runLoadSwitch(LOAD_SWITCHES.LSW3, { durationS: 1, dtS: 1e-3, railV: () => 5, command: (t) => !(t >= 0.5 && t < 0.6), loadOhm: (t) => (t >= 0.1 && t < 0.3 ? 2 : 5 / 0.3) });
  const lsw1 = runLoadSwitch(LOAD_SWITCHES.LSW1, { durationS: 1.2, dtS: 1e-3, railV: () => 3.3, command: () => true, loadOhm: (t) => (t < 0.6 ? 0 : 3.3 / 0.12) });
  let safety = preLaunchState();
  const safetyEvents: { tS: number; kind: string }[] = [];
  for (let k = 0; k < 10002; k++) {
    const r = launchSafetyStep(safety, 0.5, !(k >= 4000 && k < 4002));
    safety = r.state;
    for (const e of r.events) safetyEvents.push({ tS: k * 0.5 + e.tS, kind: e.kind });
  }
  const distribution = {
    regulators: Object.values(REFERENCE_REGULATORS).map((r) => regulatorMap(r, MAP_INPUT_VOLTAGES, MAP_LOAD_CURRENTS)),
    loadSwitches: [lsw3, lsw1].map((r) => ({ events: r.events, ledger: r.ledger, state: r.state })),
    inhibits: Object.fromEntries(Object.entries(HAZARDS).map(([h, f]) => [h, openInhibits(HW_A_INHIBITS, f, LAUNCH_CONFIGURATION)])),
    safetyEvents,
  };
  return {
    buck,
    battery,
    distribution,
    fit: { rsOhm: cell.rsOhm, rshOhm: cell.rshOhm, iphRefA: cell.iphRefA, i0RefA: cell.i0RefA },
    strings: EPS_STRINGS.map((c) => {
      const s = pvString(cell, c.cells, c.bypass ? DEFAULT_BYPASS : null);
      const curve = stringCurve(s, 81);
      return {
        id: c.id, cells: c.cells, bypass: c.bypass, vocV: stringVoc(s), iscA: stringCurrent(s, 0), maxima: stringMaxima(s, curve),
        // The Python side evaluates V at these currents (the sampling itself is not compared).
        curve: curve.iA.map((i, k) => ({ iA: i, vV: curve.vV[k] })),
        cellsAtHalfIsc: stringAtCurrent(s, 0.5 * stringCurrent(s, 0)).cells.map(({ vV, cellA, bypassA }) => ({ vV, cellA, bypassA })),
      };
    }),
  };
}

test("cross-runtime EPS reference is current with the TypeScript engine", () => {
  const eps = buildEps();
  if (process.env.CUBETWIN_WRITE_CROSSRUNTIME === "1" || !existsSync(epsFile)) {
    writeFileSync(epsFile, JSON.stringify({ id: "crossruntime-eps", independent: false, purpose: "Agreement between the TypeScript and Python EPS implementations; NOT independent verification.", producedBy: "scripts/crossruntime.test.ts", ...eps }, null, 1) + "\n");
  }
  const stored = JSON.parse(readFileSync(epsFile, "utf8"));
  expect(stored.strings.length).toBe(eps.strings.length);
  expect(stored.fit.rsOhm).toBe(eps.fit.rsOhm);
  eps.strings.forEach((s, k) => expect(stored.strings[k].maxima).toEqual(s.maxima));
  expect(stored.buck.switchingIdeal.meanILA).toBe((eps.buck.switchingIdeal as unknown as { meanILA: number }).meanILA);
  expect(stored.buck.atMpp.duty).toBe(eps.buck.atMpp.duty);
  expect(stored.battery.run.events).toEqual(eps.battery.run.events);
  expect(stored.battery.run.ledger).toEqual(eps.battery.run.ledger);
  expect(stored.distribution).toEqual(JSON.parse(JSON.stringify(eps.distribution)));
});
