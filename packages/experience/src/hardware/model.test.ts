// Geometry basis (physical-fidelity class) of the HW-A registry: derived from recorded fields only.
import { describe, expect, it } from "vitest";
import { HARDWARE, hardwareById } from "@cubetwin/core";
import { GEOMETRY_BASIS, geometryBasis, type GeometryBasis } from "./model";

const hw = HARDWARE.records.filter((r) => r.level >= 2 && !r.id.startsWith("phen:") && !r.id.startsWith("sys:"));

describe("geometry basis", () => {
  it("classifies every assembly, part and construction feature into one of the six classes", () => {
    for (const r of hw) expect(Object.keys(GEOMETRY_BASIS)).toContain(geometryBasis(r));
  });

  it("claims verified manufacturer geometry for no part (no manufacturer CAD is used in HW-A)", () => {
    expect(hw.filter((r) => geometryBasis(r) === "manufacturer")).toHaveLength(0);
  });

  it("follows the recorded geometry source, package and references", () => {
    for (const r of hw) {
      const b = geometryBasis(r);
      if (r.geometry.source === "none") expect(b).toBe("insufficient");
      if (b === "placeholder") expect(r.conceptual || r.geometry.source === "conceptual").toBe(true);
      if (b === "datasheet") expect(!!r.geometry.package || (r.kind === "solar-cell" && r.referenceSources.some((s) => s.key === "AZUR-3G30-4x8"))).toBe(true);
    }
  });

  it("places known parts where their documentation puts them", () => {
    const cell = hw.find((r) => r.id === "solar-px/cell-1")!;
    expect(geometryBasis(cell)).toBe("datasheet");
    expect(geometryBasis(hardwareById("eps:U801")!)).toBe("datasheet");
    expect(geometryBasis(hardwareById("eps")!)).toBe("reference-design");
  });

  it("matches the audited distribution (update with the audit if the registry changes)", () => {
    const n: Partial<Record<GeometryBasis, number>> = {};
    for (const r of hw) n[geometryBasis(r)] = (n[geometryBasis(r)] ?? 0) + 1;
    expect(n).toEqual({ datasheet: 273, "reference-design": 66, approximation: 111, placeholder: 39, insufficient: 6 });
  });
});
