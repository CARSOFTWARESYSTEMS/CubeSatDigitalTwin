// The published L2 EPS parameter file (regenerate: UPDATE_EPS_SPEC=1 npx vitest run packages/core/src/eps).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { HARDWARE_REFERENCES } from "../hardware/catalog";
import { EPS_L2_PARAMETERS } from "./parameters";

const SPEC = fileURLToPath(new URL("../../../../spec/parameters/eps-l2.json", import.meta.url));

test("spec/parameters/eps-l2.json is current", () => {
  const text = `${JSON.stringify(EPS_L2_PARAMETERS, null, 2)}\n`;
  if (process.env.UPDATE_EPS_SPEC) writeFileSync(SPEC, text);
  expect(existsSync(SPEC), "run UPDATE_EPS_SPEC=1 npx vitest run packages/core/src/eps").toBe(true);
  expect(readFileSync(SPEC, "utf8") === text, "spec/parameters/eps-l2.json is stale: regenerate it").toBe(true);
});

test("every parameter has a unit, a source class and a note; cited values name a known reference", () => {
  const refs = new Set(Object.keys(HARDWARE_REFERENCES));
  for (const [group, entries] of Object.entries(EPS_L2_PARAMETERS)) {
    if (typeof entries !== "object") continue;
    for (const [name, p] of Object.entries(entries as Record<string, { value: number; unit: string; source: string; ref?: string; note: string }>)) {
      expect(Number.isFinite(p.value), `${group}.${name}`).toBe(true);
      expect(p.unit.length, `${group}.${name}`).toBeGreaterThan(0);
      expect(["assumption", "cited", "derived", "measured"]).toContain(p.source);
      expect(p.note.length, `${group}.${name}`).toBeGreaterThan(10);
      if (p.source === "cited") expect(refs.has(p.ref!), `${group}.${name} cites ${p.ref}`).toBe(true);
    }
  }
});
