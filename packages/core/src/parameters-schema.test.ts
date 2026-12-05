// The versioned parameter schema (spec/parameters/reference-3u.schema.json) is checked
// with a real JSON Schema 2020-12 validator (ajv) and against the TypeScript loader,
// so the schema, the parameter file and validateParameters() cannot drift apart.
import { describe, expect, it } from "vitest";
import Ajv2020 from "ajv/dist/2020";
import schema from "../../../spec/parameters/reference-3u.schema.json";
import file from "../../../spec/parameters/reference-3u.json";
import scenarios from "../../../spec/parameters/reference-3u.scenarios.json";
import { applyOverrides, loadParameters, type ParameterFile } from "./mission";

const ajv = new Ajv2020({ allErrors: true, strict: true, strictTypes: false, strictRequired: false });
ajv.addVocabulary(["x-schemaVersion", "x-parameterFileVersions"]);
const validate = ajv.compile(schema);

type Doc = Record<string, unknown> & Record<string, Record<string, Record<string, unknown>>>;
const copy = (): Doc => structuredClone(file) as unknown as Doc;
const errorsOf = (d: unknown) => (validate(d) ? [] : (validate.errors ?? []).map((e) => `${e.instancePath} ${e.message}`));

describe("parameter schema", () => {
  it("is a valid 2020-12 schema with a versioned identifier", () => {
    expect(schema.$schema).toBe("https://json-schema.org/draft/2020-12/schema");
    expect(schema.$id).toMatch(/^urn:cubetwin:schema:mission-parameters:\d+\.\d+\.\d+$/);
    expect(schema["x-schemaVersion"]).toBe(schema.$id.split(":").at(-1));
  });

  it("accepts the reference parameter file", () => {
    expect(errorsOf(file)).toEqual([]);
  });

  it("lists exactly the sections and keys the loader produces", () => {
    const params = loadParameters(file as unknown as ParameterFile) as unknown as Record<string, unknown>;
    const sections = Object.keys(params).filter((k) => typeof params[k] === "object");
    const props = schema.properties as Record<string, { properties?: Record<string, unknown> }>;
    expect(Object.keys(props).filter((k) => props[k]!.properties).sort()).toEqual(sections.sort());
    for (const s of sections) expect(Object.keys(props[s]!.properties!).sort(), s).toEqual(Object.keys(params[s] as object).sort());
  });

  it("fixes the unit of every value to the one in the reference file", () => {
    const props = schema.properties as Record<string, { properties?: Record<string, { allOf: { properties?: { unit?: { const: string } } }[] }> }>;
    for (const [s, sec] of Object.entries(props)) {
      if (!sec.properties) continue;
      for (const [k, def] of Object.entries(sec.properties)) expect(def.allOf[1]!.properties!.unit!.const, `${s}.${k}`).toBe((file as unknown as Doc)[s]![k]!.unit);
    }
  });

  // Structural and provenance rules: the schema rejects them (the loader reads values only).
  it.each<[string, (d: Doc) => void, RegExp]>([
    ["missing key", (d) => { delete d.orbit!.altitude; }, /must have required property 'altitude'/],
    ["missing section", (d) => { delete d.thermal; }, /must have required property 'thermal'/],
    ["unknown key", (d) => { d.battery!.capacity = { value: 20, unit: "Wh", source: "assumption" }; }, /must NOT have additional properties/],
    ["wrong unit", (d) => { d.orbit!.altitude!.unit = "km"; }, /\/orbit\/altitude\/unit must be equal to constant/],
    ["unknown provenance source", (d) => { d.solar!.cellEfficiency!.source = "guess"; }, /source must be equal to one of the allowed values/],
    ["cited value without a reference", (d) => { delete d.environment!.solarIrradiance!.ref; }, /must have required property 'ref'/],
    ["value missing", (d) => { delete d.initial!.soh!.value; }, /must have required property 'value'/],
    ["bad version", (d) => { (d as Record<string, unknown>).version = "1.0"; }, /\/version must match pattern/],
  ])("rejects a file with a %s", (_, mutate, msg) => {
    const d = copy();
    mutate(d);
    expect(errorsOf(d).join("\n")).toMatch(msg);
  });

  // Value rules: both the schema and the loader reject them.
  it.each<[string, (d: Doc) => void]>([
    ["altitude below LEO", (d) => { d.orbit!.altitude!.value = 100e3; }],
    ["altitude above LEO", (d) => { d.orbit!.altitude!.value = 2500e3; }],
    ["inclination above 180°", (d) => { d.orbit!.inclination!.value = 181; }],
    ["beta outside ±90°", (d) => { d.environment!.betaAngle!.value = 95; }],
    ["ephemeris Sun with a beta angle", (d) => { d.environment!.sunModel!.value = "ephemeris"; }],
    ["beta Sun with distance scaling", (d) => { d.environment!.scaleIrradianceWithDistance!.value = true; }],
    ["negative irradiance", (d) => { d.environment!.solarIrradiance!.value = -1; }],
    ["albedo above 1", (d) => { d.environment!.albedo!.value = 1.2; }],
    ["two dimensions", (d) => { d.structure!.dimensions!.value = [0.1, 0.1]; }],
    ["cell efficiency 0.6", (d) => { d.solar!.cellEfficiency!.value = 0.6; }],
    ["zero battery energy", (d) => { d.battery!.nominalEnergy!.value = 0; }],
    ["charge efficiency above 1", (d) => { d.battery!.chargeEfficiency!.value = 1.01; }],
    ["zero heat capacity", (d) => { d.thermal!.heatCapacity!.value = 0; }],
    ["heater flag as text", (d) => { d.thermal!.heaterEnabled!.value = "no"; }],
    ["load above 100 W", (d) => { d.loads!.payload!.value = 150; }],
    ["unknown attitude", (d) => { d.operations!.attitude!.value = "spin"; }],
    ["fractional passes per day", (d) => { d.operations!.passesPerDay!.value = 2.5; }],
    ["SOH above 1", (d) => { d.initial!.soh!.value = 1.1; }],
    ["step of 1000 s", (d) => { d.simulation!.step!.value = 1000; }],
    ["15-day duration", (d) => { d.simulation!.duration!.value = 15 * 86400; }],
    ["negative eclipse override", (d) => { d.simulation!.eclipseOverride!.value = -5; }],
  ])("rejects %s in both the schema and the loader", (_, mutate) => {
    const d = copy();
    mutate(d);
    expect(errorsOf(d).length).toBeGreaterThan(0);
    expect(() => loadParameters(d as unknown as ParameterFile)).toThrow(/Invalid parameter/);
  });

  it("keeps every published scenario inside the schema", () => {
    const base = loadParameters(file as unknown as ParameterFile) as unknown as Record<string, Record<string, unknown>>;
    for (const sc of scenarios.scenarios) {
      const p = applyOverrides(base as never, sc.overrides as Record<string, Record<string, unknown>>) as unknown as Record<string, Record<string, unknown>>;
      const d = copy();
      for (const [s, values] of Object.entries(p)) {
        if (typeof values !== "object") continue;
        for (const [k, v] of Object.entries(values)) d[s]![k]!.value = v;
      }
      expect(errorsOf(d), sc.id).toEqual([]);
    }
  });
});
