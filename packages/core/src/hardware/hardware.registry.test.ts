// CT-REF-3U HW-A hardware registry: structural integrity, board layout rules, the CDS
// envelope, mass properties, fidelity honesty, and the versioned JSON document in
// spec/hardware (regenerate with UPDATE_HARDWARE_SPEC=1 npx vitest run packages/core/src/hardware).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020";
import { describe, expect, it } from "vitest";
import schema from "../../../../spec/hardware/ct-ref-3u.hardware.schema.json";
import { COMPONENTS } from "../components";
import { HARDWARE_REFERENCES, PACKAGES } from "./catalog";
import { expandRegistryDocument, registryDocument, serializeRegistryDocument, TEMPLATE_REF, type RegistryDocument } from "./document";
import { BOARDS, CDS, PC104, PC104_HOLES, STRUCTURE } from "./layout";
import { HARDWARE, hardwareById, massProperties, partFootprint } from "./registry";

const root = fileURLToPath(new URL("../../../../", import.meta.url));
const SPEC = join(root, "spec/hardware/ct-ref-3u.hardware.json");
const records = HARDWARE.records;
const ids = new Set(records.map((r) => r.id));

describe("registry integrity", () => {
  it("has unique record and interface IDs", () => {
    expect(ids.size).toBe(records.length);
    expect(new Set(HARDWARE.interfaces.map((i) => i.id)).size).toBe(HARDWARE.interfaces.length);
    expect(records.length).toBeGreaterThan(500);
  });

  it("links every record to an existing parent, subsystem and group, one level up or more", () => {
    const r1 = new Set(COMPONENTS.map((c) => c.id));
    const bad: string[] = [];
    for (const r of records) {
      if (r.id === "ct-ref-3u") { if (r.parent !== null || r.level !== 0) bad.push("root"); continue; }
      // Phenomena are knowledge nodes (linked from models), not physical parts.
      if (r.id.startsWith("phen:")) { if (r.parent !== null || r.kind !== "phenomenon" || r.geometry.source !== "none") bad.push(`${r.id}: phenomenon`); continue; }
      const p = r.parent ? hardwareById(r.parent) : null;
      // An R1 assembly may sit on another assembly's board (the BMS and heater on the battery board).
      const hosted = p && p.level === r.level && r1.has(r.id) && r1.has(p.id);
      if (!p) bad.push(`${r.id}: parent ${r.parent}`);
      else if (p.level >= r.level && !hosted) bad.push(`${r.id}: parent level ${p.level} ≥ ${r.level}`);
      if (r.subsystem && !(ids.has(r.subsystem) && r.subsystem.startsWith("sys:"))) bad.push(`${r.id}: subsystem ${r.subsystem}`);
      if (r.group && !ids.has(r.group)) bad.push(`${r.id}: group ${r.group}`);
    }
    expect(bad).toEqual([]);
  });

  it("has no cycles in the physical tree", () => {
    for (const r of records) {
      const seen = new Set<string>();
      for (let x: string | null = r.id; x; x = hardwareById(x)?.parent ?? null) {
        expect(seen.has(x), `${r.id} cycles at ${x}`).toBe(false);
        seen.add(x);
      }
    }
  });

  it("resolves every R1 component ID", () => {
    expect(COMPONENTS.map((c) => c.id).filter((id) => !ids.has(id))).toEqual([]);
  });

  it("connects every interface to existing parts, and every record's interface IDs exist", () => {
    const ifIds = new Set(HARDWARE.interfaces.map((i) => i.id));
    const bad: string[] = [];
    for (const i of HARDWARE.interfaces) {
      if (!i.id.startsWith(`IF-${i.kind}-`)) bad.push(`${i.id}: kind ${i.kind}`);
      for (const e of [i.from, i.to]) if (!ids.has(e.component)) bad.push(`${i.id}: endpoint ${e.component}`);
    }
    for (const r of records) for (const i of r.interfaces) if (!ifIds.has(i)) bad.push(`${r.id}: interface ${i}`);
    expect(bad).toEqual([]);
  });

  it("gives every placed board part a record with its package and nets", () => {
    const bad: string[] = [];
    for (const b of BOARDS) {
      const refs = b.parts.map((p) => p.ref);
      if (new Set(refs).size !== refs.length) bad.push(`${b.id}: duplicate reference designators`);
      for (const p of b.parts) {
        const r = hardwareById(`${b.id}:${p.ref}`);
        if (!r) { bad.push(`${b.id}:${p.ref} missing`); continue; }
        if (r.geometry.package !== p.pkg || !PACKAGES[p.pkg]) bad.push(`${r.id}: package`);
        if (JSON.stringify(r.nets) !== JSON.stringify(p.nets)) bad.push(`${r.id}: nets`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("cites only sources in the reference list, and points at files that exist", () => {
    const bad: string[] = [];
    for (const r of records) {
      for (const s of r.referenceSources) if (!HARDWARE_REFERENCES[s.key]) bad.push(`${r.id}: reference ${s.key}`);
      for (const f of [...r.sourceFiles, r.geometry.asset].filter(Boolean)) if (!existsSync(join(root, f.split("#")[0]!))) bad.push(`${r.id}: ${f}`);
      for (const v of r.verification) if (!existsSync(join(root, "packages/core/src/hardware", v))) bad.push(`${r.id}: verification ${v}`);
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  it("labels ENGINE telemetry only with channels the L1 engine produces", () => {
    const engine = new Set(COMPONENTS.flatMap((c) => c.telemetry));
    const bad = records.flatMap((r) => r.telemetry.filter((t) => t.origin === "ENGINE" && !engine.has(t.id)).map((t) => `${r.id}: ${t.id}`));
    expect(bad).toEqual([]);
  });
});

describe("fidelity honesty", () => {
  const rank = (s: string) => Number(s.slice(1));
  it("never claims experimental validation (B5) or a verified as-built model (V4)", () => {
    const bad = records.filter((r) => [r.fidelity.behavioral, r.fidelity.targetBehavioral].includes("B5") || [r.fidelity.visual, r.fidelity.targetVisual].includes("V4"));
    expect(bad.map((r) => r.id)).toEqual([]);
  });

  it("keeps the current fidelity at or below the target", () => {
    const bad = records.filter((r) => rank(r.fidelity.visual) > rank(r.fidelity.targetVisual) || rank(r.fidelity.behavioral) > rank(r.fidelity.targetBehavioral));
    expect(bad.map((r) => r.id)).toEqual([]);
  });

  it("marks conceptual parts as conceptual geometry", () => {
    const bad = records.filter((r) => r.conceptual && r.geometry.source !== "conceptual");
    expect(bad.map((r) => r.id)).toEqual([]);
  });
});

describe("board layouts (PC/104 rules)", () => {
  const rects = (b: (typeof BOARDS)[number]) => b.parts.map((p) => {
    const [fx, fy] = partFootprint(p);
    return { p, x0: p.x - fx / 2, x1: p.x + fx / 2, y0: p.y - fy / 2, y1: p.y + fy / 2, side: p.side ?? "top" };
  });

  it("keeps every part inside its board outline", () => {
    const bad: string[] = [];
    for (const b of BOARDS) {
      const hx = b.outline === "pc104" ? PC104.lengthMm / 2 : 41.5, hy = b.outline === "pc104" ? PC104.widthMm / 2 : 41.5;
      for (const r of rects(b)) if (r.x0 < -hx || r.x1 > hx || r.y0 < -hy || r.y1 > hy) bad.push(`${b.id}:${r.p.ref}`);
    }
    expect(bad).toEqual([]);
  });

  it("has no overlapping footprints on the same side (shield cans excepted over their shielded parts)", () => {
    const bad: string[] = [];
    for (const b of BOARDS) {
      const rs = rects(b);
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i]!, c = rs[j]!;
        if (a.side !== c.side) continue;
        const shield = (q: typeof a, s: typeof a) => q.p.pkg.startsWith("SHIELD") && !!s.p.shielded;
        if (shield(a, c) || shield(c, a)) continue;
        const ox = Math.min(a.x1, c.x1) - Math.max(a.x0, c.x0), oy = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0);
        if (ox > 0.05 && oy > 0.05) bad.push(`${b.id}: ${a.p.ref} × ${c.p.ref}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("keeps parts off the mounting-hole pads", () => {
    const bad: string[] = [];
    for (const b of BOARDS.filter((x) => x.outline === "pc104")) for (const r of rects(b)) for (const [hx, hy] of PC104_HOLES) {
      const d = Math.hypot(Math.max(r.x0 - hx, 0, hx - r.x1), Math.max(r.y0 - hy, 0, hy - r.y1));
      if (d < PC104.padDiameterMm / 2) bad.push(`${b.id}:${r.p.ref}`);
    }
    expect(bad).toEqual([]);
  });

  it("respects the stack component heights (8.5 mm top, 4.5 mm bottom)", () => {
    const bad: string[] = [];
    for (const b of BOARDS.filter((x) => x.outline === "pc104")) for (const p of b.parts) {
      const h = PACKAGES[p.pkg]!.body[2];
      if (h > ((p.side ?? "top") === "top" ? PC104.topHeightMm : PC104.bottomHeightMm)) bad.push(`${b.id}:${p.ref} ${h} mm`);
    }
    expect(bad).toEqual([]);
  });

  it("stacks the bus boards at the 16 mm pitch without collisions", () => {
    const bus = BOARDS.filter((b) => b.slot !== null).sort((a, b) => a.z - b.z);
    for (const b of bus) expect(b.z - BOARDS.find((x) => x.slot === 0)!.z).toBe(b.slot! * PC104.pitchMm);
    // Tallest top part of one board clears the bottom parts of the next board up.
    for (let i = 0; i + 1 < bus.length; i++) {
      const lo = bus[i]!, hi = bus[i + 1]!;
      const top = Math.max(0, ...lo.parts.filter((p) => (p.side ?? "top") === "top").map((p) => PACKAGES[p.pkg]!.body[2]));
      const bottom = Math.max(0, ...hi.parts.filter((p) => p.side === "bottom").map((p) => PACKAGES[p.pkg]!.body[2]));
      expect(lo.z + top, `${lo.id} → ${hi.id}`).toBeLessThanOrEqual(hi.z - PC104.thicknessMm - bottom + 1e-9);
    }
  });
});

describe("CDS envelope and mass properties", () => {
  const half = STRUCTURE.halfOuter, halfZ = CDS.envelopeMm[2] / 2;
  const placed = records.filter((r) => r.level >= 3 && r.geometry.positionMm && r.geometry.dimensionsMm);

  it("keeps the stowed spacecraft inside the rail envelope plus the 6.5 mm protrusion allowance", () => {
    const bad: string[] = [];
    for (const r of placed) {
      if (r.kind === "antenna-element") continue; // deployed geometry; checked below
      const p = r.geometry.positionMm!, d = r.geometry.dimensionsMm!;
      const lateral = Math.max(Math.abs(p[0]) + d[0] / 2, Math.abs(p[1]) + d[1] / 2) - half;
      const axial = Math.abs(p[2]) + d[2] / 2 - halfZ;
      if (lateral > CDS.maxProtrusionMm + 1e-9) bad.push(`${r.id}: ${lateral.toFixed(2)} mm beyond the rail faces`);
      // Only the plunger switches and separation springs stand proud of the rail ends (released state).
      if (axial > 1e-9 && !(["deploy-switch", "sep-spring"].includes(r.kind) && axial <= 5)) bad.push(`${r.id}: ${axial.toFixed(2)} mm beyond the rail ends`);
    }
    expect(bad).toEqual([]);
  });

  it("models the antenna elements deployed, beyond the envelope only after release", () => {
    const el = placed.filter((r) => r.kind === "antenna-element");
    expect(el).toHaveLength(4);
    for (const r of el) expect(r.role).toMatch(/^Deployed/);
  });

  it("is within the CDS 3U mass and centre-of-mass limits", () => {
    const m = massProperties();
    expect(m.massKg).toBeGreaterThan(1);
    expect(m.massKg).toBeLessThanOrEqual(CDS.massLimitKg3U);
    expect(Math.abs(m.comMm[0])).toBeLessThanOrEqual(CDS.comLimitXYMm);
    expect(Math.abs(m.comMm[1])).toBeLessThanOrEqual(CDS.comLimitXYMm);
    expect(Math.abs(m.comMm[2])).toBeLessThanOrEqual(CDS.comLimitZMm);
  });

  it("has a symmetric, positive-definite inertia tensor", () => {
    const I = massProperties().inertiaKgM2;
    for (let i = 0; i < 3; i++) {
      expect(I[i]![i]!).toBeGreaterThan(0);
      for (let j = 0; j < 3; j++) expect(I[i]![j]!).toBeCloseTo(I[j]![i]!, 10);
    }
    // A long 3U body: the transverse moments exceed the roll moment.
    expect(I[0]![0]!).toBeGreaterThan(I[2]![2]!);
    expect(I[1]![1]!).toBeGreaterThan(I[2]![2]!);
  });
});

describe("registry document (spec/hardware)", () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false });
  const validate = ajv.compile(schema);
  const doc = registryDocument();
  const text = serializeRegistryDocument(doc);

  it("is a versioned 2020-12 schema", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.$id).toBe(`urn:cubetwin:schema:hardware-registry:${HARDWARE.schemaVersion}`);
  });

  it("validates against the schema", () => {
    expect(validate(JSON.parse(text)) ? [] : validate.errors).toEqual([]);
  });

  it("rejects a record with an unknown field or a bad fidelity level", () => {
    const bad = JSON.parse(text) as RegistryDocument;
    (bad.records[0] as unknown as Record<string, unknown>).colour = "red";
    expect(validate(bad)).toBe(false);
    const b5 = JSON.parse(text) as RegistryDocument;
    (b5.records[1]!.fidelity as { behavioral: string }).behavioral = "B6";
    expect(validate(b5)).toBe(false);
  });

  it("expands back to exactly the registry", () => {
    expect(expandRegistryDocument(JSON.parse(text))).toEqual({ ...HARDWARE });
  });

  it("shares template text instead of repeating it", () => {
    const refs = doc.records.filter((r) => r.principles === TEMPLATE_REF).length;
    expect(refs).toBeGreaterThan(doc.records.length / 2);
  });

  it("matches the committed file", () => {
    if (process.env.UPDATE_HARDWARE_SPEC) writeFileSync(SPEC, text);
    expect(existsSync(SPEC), "run UPDATE_HARDWARE_SPEC=1 npx vitest run packages/core/src/hardware").toBe(true);
    expect(readFileSync(SPEC, "utf8") === text, "spec/hardware/ct-ref-3u.hardware.json is stale: regenerate it").toBe(true);
  });
});
