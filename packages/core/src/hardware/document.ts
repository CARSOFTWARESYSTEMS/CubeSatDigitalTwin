// The hardware registry as a versioned JSON document (spec/hardware/ct-ref-3u.hardware.json).
// Fields a record takes unchanged from its class template are written once under
// `templates`; the record names its template in "$template" and each such field holds the
// string "$template". This keeps the file small and reviewable. expandRegistryDocument()
// restores the full records (python/cubesat_twin/hardware.py does the same).
import { CLASS_TEMPLATES } from "./catalog";
import { HARDWARE, type HardwareRecord, type HardwareRegistry, type InterfaceRecord } from "./registry";

export const TEMPLATE_FIELDS = ["principles", "equations", "failureModes", "behaviour", "firmware", "construction", "operatingRanges"] as const;
type TemplateField = (typeof TEMPLATE_FIELDS)[number];
export type TemplateBlock = Pick<HardwareRecord, TemplateField>;
export const TEMPLATE_REF = "$template";

/** The template-derived fields of a class, shaped exactly as the registry builds them. */
export function templateBlock(cls: string): TemplateBlock | null {
  const t = CLASS_TEMPLATES[cls];
  if (!t) return null;
  return {
    principles: t.principles, equations: t.equations, failureModes: t.failureModes, behaviour: t.behaviour, firmware: t.firmware ?? null,
    construction: t.construction ?? null,
    operatingRanges: Object.fromEntries(Object.entries(t.operating).map(([k, v]) => [k, { value: v.value, provenance: v.provenance, ...(v.note ? { note: v.note } : {}) }])),
  };
}

const TRIVIAL = new Set(["[]", "{}", "null", '""']);

/** Identity fields first, so each line of the file starts with what the record is. */
const lead = (r: HardwareRecord) => ({ id: r.id, name: r.name, level: r.level, kind: r.kind, parent: r.parent, subsystem: r.subsystem, group: r.group });

export interface RegistryDocument {
  $schema: string;
  schemaVersion: string;
  spacecraft: string;
  hardwareRevision: string;
  status: string;
  license: string;
  generatedBy: string;
  templates: Record<string, TemplateBlock>;
  records: (Omit<HardwareRecord, TemplateField> & Partial<Record<TemplateField, unknown>> & { $template?: string })[];
  interfaces: InterfaceRecord[];
}

export function registryDocument(reg: HardwareRegistry = HARDWARE): RegistryDocument {
  // A record's class is not always its kind (a nickel strip uses the cable template), so
  // match on content: the template sharing the most fields, preferring the one named by kind.
  const blocks = Object.keys(CLASS_TEMPLATES).map((cls) => {
    const b = templateBlock(cls)!;
    return { cls, b, json: Object.fromEntries(TEMPLATE_FIELDS.map((f) => [f, JSON.stringify(b[f])])) as Record<TemplateField, string> };
  });
  const templates: Record<string, TemplateBlock> = {};
  const records = reg.records.map((r) => {
    const mine = Object.fromEntries(TEMPLATE_FIELDS.map((f) => [f, JSON.stringify(r[f])])) as Record<TemplateField, string>;
    let best: (typeof blocks)[number] | null = null, score = 0;
    for (const c of [...blocks.filter((x) => x.cls === r.kind), ...blocks]) {
      // Empty values ([], {}, null, "") match everything, so they do not count.
      const n = TEMPLATE_FIELDS.filter((f) => mine[f] === c.json[f] && !TRIVIAL.has(mine[f])).length;
      if (n > score) { best = c; score = n; }
    }
    // Two shared non-empty fields at least: one alone could be coincidence.
    if (!best || score < 2) return { ...lead(r), ...r };
    const out: Record<string, unknown> = { ...lead(r), $template: best.cls, ...r };
    for (const f of TEMPLATE_FIELDS) if (mine[f] === best.json[f]) out[f] = TEMPLATE_REF;
    templates[best.cls] = best.b;
    return out as RegistryDocument["records"][number];
  });
  const sorted = Object.fromEntries(Object.keys(templates).sort().map((k) => [k, templates[k]!]));
  return {
    $schema: "./ct-ref-3u.hardware.schema.json",
    schemaVersion: reg.schemaVersion, spacecraft: reg.spacecraft, hardwareRevision: reg.hardwareRevision, status: reg.status, license: reg.license,
    generatedBy: "packages/core/src/hardware/document.ts (regenerate: UPDATE_HARDWARE_SPEC=1 npx vitest run packages/core/src/hardware)",
    templates: sorted, records, interfaces: reg.interfaces,
  };
}

export function expandRegistryDocument(doc: RegistryDocument): HardwareRegistry {
  const records = doc.records.map((r) => {
    const { $template, ...rest } = r;
    const out: Record<string, unknown> = rest;
    for (const f of TEMPLATE_FIELDS) {
      if (out[f] !== TEMPLATE_REF) continue;
      const t = $template ? doc.templates[$template] : undefined;
      if (!t) throw new Error(`${r.id}: ${f} refers to the missing template "${$template ?? ""}"`);
      out[f] = t[f];
    }
    return out as unknown as HardwareRecord;
  });
  return {
    schemaVersion: doc.schemaVersion, spacecraft: doc.spacecraft, hardwareRevision: doc.hardwareRevision, status: doc.status, license: doc.license,
    records, interfaces: doc.interfaces,
  } as HardwareRegistry;
}

/**
 * The document as written to spec/hardware: top-level keys pretty-printed, then one line
 * per template, record and interface, so a change to one part is a one-line diff.
 */
export function serializeRegistryDocument(doc: RegistryDocument): string {
  const lines: string[] = ["{"];
  const head = ["$schema", "schemaVersion", "spacecraft", "hardwareRevision", "status", "license", "generatedBy"] as const;
  for (const k of head) lines.push(`  ${JSON.stringify(k)}: ${JSON.stringify(doc[k])},`);
  const block = (key: string, rows: string[], last: boolean, open = "[", close = "]") => {
    lines.push(`  ${JSON.stringify(key)}: ${open}`);
    rows.forEach((r, i) => lines.push(`    ${r}${i < rows.length - 1 ? "," : ""}`));
    lines.push(`  ${close}${last ? "" : ","}`);
  };
  block("templates", Object.entries(doc.templates).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`), false, "{", "}");
  block("records", doc.records.map((r) => JSON.stringify(r)), false);
  block("interfaces", doc.interfaces.map((i) => JSON.stringify(i)), true);
  lines.push("}");
  return `${lines.join("\n")}\n`;
}
