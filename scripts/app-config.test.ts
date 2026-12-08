// app.config.json drives scripts/package.mjs (Mac, Windows and web packages). A configuration that the
// packager would reject fails here first, in CI.
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020";

const read = (p: string) => JSON.parse(readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const config = read("app.config.json");
const schema = read("scripts/app.config.schema.json");

describe("app.config.json", () => {
  it("matches scripts/app.config.schema.json", () => {
    const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
    expect(validate(config), JSON.stringify(validate.errors)).toBe(true);
  });

  it("names icon files that exist and a window that fits its own minimum", () => {
    for (const f of [config.icon.svg, config.icon.png]) expect(existsSync(new URL(`../${f}`, import.meta.url)), f).toBe(true);
    expect(config.window.minWidth).toBeLessThanOrEqual(config.window.width);
    expect(config.window.minHeight).toBeLessThanOrEqual(config.window.height);
  });

  it("offers exactly the site's brands", async () => {
    const source = readFileSync(new URL("../packages/experience/src/design/brand.ts", import.meta.url), "utf8");
    const brands = JSON.parse(source.match(/const BRANDS: readonly Brand\[\] = (\[[^\]]*\])/)![1]!);
    expect([...schema.properties.brand.enum].sort()).toEqual([...brands].sort());
  });

  it("keeps the default build's brand (decision D25)", () => {
    expect(config.brand).toBe("evengineer");
  });
});
