// Multi-pack export: round trip, identities, provenance, schema; the single-pack format is unchanged (B2).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import { parseRunCsv } from "./export";
import { DEFAULT_NETWORK_CONFIG, runNetwork } from "./network";
import { NETWORK_PACK_COLUMNS, networkCsvColumns, networkToCsv, networkToJson } from "./network-export";

const run = runNetwork({ ...DEFAULT_NETWORK_CONFIG, packCount: 3, overrides: { "P2.B1": { r0Ohm: 0.06 }, "P3.B2": { initialSoc: 0.7, temperatureC: 30 } },
  steps: [{ kind: "discharge", currentA: 4.2, durationS: 300 }, { kind: "rest", durationS: 60 }] }, () => 0);
const schema = (name: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../../spec/datasets/${name}`, import.meta.url)), "utf8"));

describe("multi-pack export", () => {
  it("CSV carries identities, seeds, research overrides, assumptions and every value per pack", () => {
    const back = parseRunCsv(networkToCsv(run));
    expect(back.meta.schema).toBe("cubetwin.battery-network-run/1");
    expect(back.meta.provenance).toMatch(/^SIMULATED/);
    expect(back.meta.topology).toMatch(/^parallel, virtual laboratory bench, packs P1 P2 P3 \(P1 = spacecraft pack/);
    expect(back.meta.packs).toContain("P2 seed=20261207");
    expect(back.meta.packs).toContain("research_overrides=P2.B1");
    expect(back.meta.cells).toContain("P3.B2 Q=");
    expect(back.meta.assumption_3).toMatch(/either open it carries no current/);
    expect(back.columns).toEqual(networkCsvColumns(["P1", "P2", "P3"]).map(([c]) => c));
    expect(back.rows.length).toBe(run.samples.length);
    const w = NETWORK_PACK_COLUMNS.length;
    run.samples.forEach((s, k) => {
      const row = back.rows[k]!;
      expect(row.slice(0, 3)).toEqual([s.tS, s.busV, s.busA]);
      s.packs.forEach((p, j) => {
        const g = row.slice(12 + j * w, 12 + (j + 1) * w);
        expect(g.slice(1, 4)).toEqual([p.iA, p.terminalV, p.powerW]);
        expect(g.slice(6, 8)).toEqual(p.soc);
        expect(g[13]).toBe(p.mode);
      });
    });
  });
  it("JSON is lossless and conforms to spec/datasets/battery-network-run.schema.json", () => {
    const doc = JSON.parse(networkToJson(run));
    expect(doc.samples).toEqual(JSON.parse(JSON.stringify(run.samples)));
    expect(doc.ledgers).toEqual(JSON.parse(JSON.stringify(run.ledgers)));
    expect(doc.initialConditions[2].cells[1]).toEqual({ id: "P3.B2", soc: 0.7, v1V: 0, temperatureC: 30 });
    const validate = new Ajv2020({ strict: false }).compile(schema("battery-network-run.schema.json"));
    expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    expect(validate({ ...doc, record: { ...doc.record, topology: { ...doc.record.topology, kind: "series" } } })).toBe(false);
  });
  it("an all-isolated run exports an empty bus voltage, and a repeated run exports identical bytes", () => {
    const iso = runNetwork({ ...DEFAULT_NETWORK_CONFIG, overrides: { "P1.B1": { temperatureC: 70 }, "P2.B1": { temperatureC: 70 } }, steps: [{ kind: "discharge", currentA: 1, durationS: 30 }] }, () => 0);
    const back = parseRunCsv(networkToCsv(iso));
    expect(back.rows[1]![1]).toBe("");
    expect(back.rows[1]![11]).toBe("all-isolated");
    const again = runNetwork(structuredClone({ ...DEFAULT_NETWORK_CONFIG, packCount: 3, overrides: { "P2.B1": { r0Ohm: 0.06 }, "P3.B2": { initialSoc: 0.7, temperatureC: 30 } },
      steps: [{ kind: "discharge", currentA: 4.2, durationS: 300 }, { kind: "rest", durationS: 60 }] }), () => 0);
    expect(networkToCsv(again)).toBe(networkToCsv(run));
    expect(networkToJson(again)).toBe(networkToJson(run));
  });
  it("the exported configuration reproduces the run: re-running the JSON's config gives identical bytes", () => {
    const doc = JSON.parse(networkToJson(run));
    expect(doc.config.packCount).toBe(3);
    expect(doc.config.overrides).toEqual({ "P2.B1": { r0Ohm: 0.06 }, "P3.B2": { initialSoc: 0.7, temperatureC: 30 } });
    expect(networkToJson(runNetwork(doc.config, () => 0))).toBe(networkToJson(run));
  });
});
