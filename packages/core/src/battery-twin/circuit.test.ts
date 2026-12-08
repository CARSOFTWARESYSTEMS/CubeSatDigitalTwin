// Electrical connectivity verification for the battery pack (B0.1 correction C-01, decision D28).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HARDWARE, hardwareById } from "../hardware";
import { batteryCircuitDocument, balancingPaths, CLOSED, currentPath, MECHANICAL_LINKS, POWER_BRANCHES, powerPathClosed, SIGNAL_LINKS, THERMAL_LINKS, UNSPECIFIED } from "./circuit";

const SPEC = fileURLToPath(new URL("../../../../spec/hardware/ct-ref-3u.battery-circuit.json", import.meta.url));
const nets = (id: string) => hardwareById(id)?.nets ?? [];

describe("battery circuit: traceability to the registry", () => {
  it("names only existing registry records", () => {
    const ids = [...POWER_BRANCHES.map((b) => b.part), ...SIGNAL_LINKS.flatMap((l) => [l.from, l.to]).filter((x) => x.includes(":") || x.includes("/")),
      ...THERMAL_LINKS.flatMap((l) => [l.from, l.to]), ...MECHANICAL_LINKS.flatMap((l) => [l.part, l.holds])];
    for (const id of ids) expect(hardwareById(id), id).toBeTruthy();
  });

  it("uses only net names that exist in the registry (no invented nodes)", () => {
    const all = new Set(HARDWARE.records.flatMap((r) => r.nets));
    for (const b of POWER_BRANCHES) for (const n of [b.a, b.b]) expect(all.has(n), `${b.part}: ${n}`).toBe(true);
    for (const l of SIGNAL_LINKS) if (l.net) expect(all.has(l.net), l.net).toBe(true);
  });

  it("documented power branches match their part's registry nets exactly", () => {
    for (const b of POWER_BRANCHES.filter((x) => x.class === "documented" && x.kind !== "port")) {
      expect([...nets(b.part)].sort(), b.part).toEqual([b.a, b.b].sort());
    }
  });

  it("every inferred or documented connection states its evidence; unspecified items are listed, not used", () => {
    for (const x of [...POWER_BRANCHES, ...SIGNAL_LINKS, ...THERMAL_LINKS, ...MECHANICAL_LINKS]) expect(x.evidence.length, JSON.stringify(x)).toBeGreaterThan(10);
    expect([...POWER_BRANCHES, ...SIGNAL_LINKS].some((x) => x.class === "unspecified")).toBe(false);
    expect(UNSPECIFIED.length).toBeGreaterThan(0);
  });

  it("keeps layers apart: no part is both a power branch and a signal, and signals never carry current", () => {
    const signalOnly = new Set(SIGNAL_LINKS.map((l) => l.to).filter((t) => t.startsWith("battery:J1") || t === "battery:J902"));
    for (const b of POWER_BRANCHES) expect(signalOnly.has(b.part)).toBe(false);
    for (const part of currentPath(CLOSED)) expect(POWER_BRANCHES.find((b) => b.part === part)?.dc, part).toBe(true);
  });
});

describe("battery circuit: continuity", () => {
  it("closes the main loop through both cells when the FETs are on and the fuse is intact", () => {
    expect(powerPathClosed(CLOSED)).toBe(true);
    const path = currentPath(CLOSED);
    expect(path).toEqual(["battery:Q2", "battery:Q1", "battery:R1", "battery/strip-2", "battery:B1", "battery/strip-1", "battery:B2", "battery/strip-3", "battery:F1"]);
    // Consecutive branches share a node: the path is a chain, from GND to VBAT.
    let node = "GND";
    for (const part of path) { const b = POWER_BRANCHES.find((x) => x.part === part)!; expect([b.a, b.b], part).toContain(node); node = b.a === node ? b.b : b.a; }
    expect(node).toBe("VBAT");
  });

  it("opening either protection FET, or a blown fuse, interrupts the path", () => {
    for (const k of ["chargeFet", "dischargeFet", "fuse"] as const) {
      expect(powerPathClosed({ ...CLOSED, [k]: false }), k).toBe(false);
      expect(currentPath({ ...CLOSED, [k]: false }), k).toEqual([]);
    }
  });

  it("does not treat the decoupling capacitor or the balancing bleed as a pack path", () => {
    expect(powerPathClosed({ ...CLOSED, chargeFet: false, balance1: true, balance2: true })).toBe(false);
  });

  it("balancing bleeds only across its own cell, only while its switch is on", () => {
    expect(balancingPaths(CLOSED)).toEqual([]);
    expect(balancingPaths({ ...CLOSED, balance1: true })).toEqual([["battery:R2", "battery:Q3"]]);
    const r2 = POWER_BRANCHES.find((b) => b.part === "battery:R2")!, q3 = POWER_BRANCHES.find((b) => b.part === "battery:Q3")!;
    const b1 = POWER_BRANCHES.find((b) => b.part === "battery:B1")!;
    expect(new Set([r2.a, q3.b])).toEqual(new Set([b1.a, b1.b]));
  });

  it("the heater is a separate EPS-supplied circuit, not part of the pack loop", () => {
    expect(currentPath(CLOSED)).not.toContain("battery:HTR1");
  });
});

describe("battery circuit document (spec/hardware)", () => {
  const text = JSON.stringify(batteryCircuitDocument(), null, 1) + "\n";
  it("matches the committed file", () => {
    if (process.env.UPDATE_BATTERY_CIRCUIT || !existsSync(SPEC)) writeFileSync(SPEC, text);
    expect(readFileSync(SPEC, "utf8") === text, "spec/hardware/ct-ref-3u.battery-circuit.json is stale: regenerate it").toBe(true);
  });
});
