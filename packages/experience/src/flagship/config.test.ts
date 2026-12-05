import { describe, expect, it } from "vitest";
import { J_PER_WH, simulate } from "@cubetwin/core";
import {
  capacitySummary, CONFIG_SCHEMA, configExport, durationS, MAX_DAYS, paramsFor, presetConfig, RUN_SCHEMA, runExport, samplesCsv, validateImport,
} from "./config";
import { decimate } from "../decimate";

const base = () => presetConfig("nominal", 1);

describe("flagship configuration", () => {
  it("round-trips a configuration export through the validator", () => {
    const c = { ...base(), attitude: "nadir" as const, payloadDuty: 0.4, days: 7, compare: "scenarios" as const };
    const r = simulate(paramsFor({ ...c, days: null, orbits: 1 }));
    const doc = JSON.parse(JSON.stringify(configExport(c, r)));
    expect(doc.schema).toBe(CONFIG_SCHEMA);
    const v = validateImport(doc);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.config).toEqual(c);
  });

  it("accepts a run export and reproduces the same metrics", () => {
    const c = base();
    const r = simulate(paramsFor(c));
    const doc = JSON.parse(JSON.stringify(runExport(c, r)));
    expect(doc.schema).toBe(RUN_SCHEMA);
    const v = validateImport(doc);
    expect(v.ok).toBe(true);
    if (v.ok) expect(simulate(paramsFor(v.config)).metrics).toEqual(r.metrics);
  });

  it.each([
    [null, /not a JSON object/],
    [[], /not a JSON object/],
    [{ schema: "other/1", config: {} }, /Unknown schema/],
    [{ schema: CONFIG_SCHEMA }, /Missing "config"/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), scenario: "mars" } }, /config.scenario/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), attitude: "spin" } }, /config.attitude/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), soh: 1.2 } }, /config.soh must be a number from 0.3 to 1/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), payloadDuty: "high" } }, /config.payloadDuty/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), capacityWh: Number.NaN } }, /config.capacityWh/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), days: 30 } }, /config.days/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), orbits: 2.5 } }, /config.orbits/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), orbits: 500 } }, /longer than 14 days/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), eclipseOverrideMin: 90 } }, /config.eclipseOverrideMin/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), compare: "everything" } }, /config.compare/],
    [{ schema: CONFIG_SCHEMA, config: { ...base(), socc0: 0.5 } }, /Unknown field config.socc0/],
  ])("rejects invalid input %#", (doc, msg) => {
    const v = validateImport(doc);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors.join(" ")).toMatch(msg);
  });

  it("caps durations at the engine limit and uses the engine's orbital period", () => {
    expect(durationS({ ...base(), days: MAX_DAYS })).toBe(MAX_DAYS * 86400);
    const one = durationS(base());
    expect(one).toBeGreaterThan(5600);
    expect(one).toBeLessThan(5700);
    expect(durationS({ ...base(), orbits: 50 })).toBeCloseTo(50 * one, 6);
  });

  it("scenario comparison keeps each scenario's own settings", () => {
    const c = { ...base(), soh: 0.9, payloadDuty: 0.1 };
    expect(paramsFor(c, { scenario: "degraded-battery" }).initial.soh).toBe(0.6);
    expect(paramsFor(c, { scenario: "nadir-science" }).operations.payloadDuty).toBe(0.6);
    expect(paramsFor(c).initial.soh).toBe(0.9);
  });

  it("writes one CSV row per engine sample, labelled as simulated", () => {
    const c = base();
    const r = simulate(paramsFor(c));
    const lines = samplesCsv(c, r).trimEnd().split("\n");
    expect(lines[0]).toMatch(/^# origin=SIMULATED .*not measured data$/);
    expect(lines.length).toBe(r.samples.length + 2);
    const cols = lines[1]!.split(",");
    const row = lines[2]!.split(",");
    expect(cols).toContain("cos_theta_+X");
    expect(+row[cols.indexOf("soc")]!).toBeCloseTo(r.samples[0]!.soc, 6);
    expect(+row[cols.indexOf("bus_w")]!).toBeCloseTo(r.samples[0]!.busW, 6);
  });

  it("capacity summary follows the engine's capacity semantics", () => {
    const p = paramsFor({ ...base(), soh: 0.6, capacityWh: 20 });
    const k = capacitySummary(p);
    expect(k.effectiveWh).toBeCloseTo(12, 12);
    expect(k.usableWh).toBeCloseTo(12 * (p.battery.socMax - p.battery.socMin), 12);
    const r = simulate(p);
    expect(r.ledger.storedStartJ / J_PER_WH).toBeCloseTo(k.effectiveWh * p.initial.soc, 9);
  });

  it("decimation keeps engine samples only and leaves metrics untouched", () => {
    const r = simulate(paramsFor({ ...base(), orbits: 3 }));
    const d = decimate(r, 7);
    expect(d.sampleStride).toBe(7);
    expect(d.samples.at(-1)).toBe(r.samples.at(-1));
    for (const s of d.samples) expect(r.samples).toContain(s);
    expect(d.metrics).toBe(r.metrics);
    expect(decimate(r, 1)).toBe(r);
  });
});
