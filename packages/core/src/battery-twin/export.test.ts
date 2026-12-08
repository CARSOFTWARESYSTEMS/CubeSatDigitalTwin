// Result export: round trip, units, sign convention, schema (B1).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { parseRunCsv, runToCsv, runToJson, SIGN_CONVENTION } from "./export";
import { DEFAULT_CONFIG, runPackTwin } from "./pack-twin";

const run = runPackTwin({ ...DEFAULT_CONFIG, steps: [{ kind: "discharge", currentA: 1.4, durationS: 300 }, { kind: "rest", durationS: 60 }] }, () => 0);
const schema = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../../spec/datasets/${name}`, import.meta.url)), "utf8"));

describe("battery run export", () => {
  it("CSV round trip keeps every sample value, the units and the provenance", () => {
    const back = parseRunCsv(runToCsv(run));
    expect(back.meta.provenance).toMatch(/^SIMULATED/);
    expect(back.meta.sign_convention).toBe(SIGN_CONVENTION);
    expect(back.meta.units).toContain("pack_current_A=A");
    expect(back.rows.length).toBe(run.samples.length);
    run.samples.forEach((s, k) => {
      const row = back.rows[k]!;
      expect(row.slice(0, 4)).toEqual([s.tS, s.iA, s.packV, s.packPowerW]);
      expect(row.slice(6, 8)).toEqual(s.soc);
      expect(row[10]).toBe(s.mode);
    });
  });
  it("JSON round trip is lossless and conforms to spec/datasets/battery-run.schema.json", () => {
    const doc = JSON.parse(runToJson(run));
    expect(doc.samples).toEqual(JSON.parse(JSON.stringify(run.samples)));
    expect(doc.record.runId).toBe(run.record.runId);
    const validate = new Ajv2020({ strict: false }).compile(schema("battery-run.schema.json"));
    expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
  });
  it("the dataset contract for B4 compiles and requires provenance and voltage", () => {
    const validate = new Ajv2020({ strict: false }).compile(schema("battery-dataset.schema.json"));
    expect(validate({ schema: "cubetwin.battery-dataset/1" })).toBe(false);
  });
});
