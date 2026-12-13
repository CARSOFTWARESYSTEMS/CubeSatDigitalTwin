// Examples for a reader of the package (lesson 20 of the guide points here): the engine's public functions, called the
// way the twin calls them, with the physical checks a battery engineer would make. They also check that the shipped
// sample datasets are what the engine produces (a byte-for-byte match is expected; a last-digit difference in a
// floating-point value is tolerated at a relative 1e-9, so a different JavaScript engine does not fail the check).
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, DEFAULT_NETWORK_CONFIG, runNetwork, runPackTwin } from "@cubetwin/core";
import { parseTimeSeriesCsv } from "@repo/packages/experience/src/battery-guide/metrics";
import { DATASETS } from "./datasets";

describe("examples", () => {
  it("runs a one-hour 1.4 A discharge of one pack and closes its energy ledger", () => {
    const run = runPackTwin({ ...DEFAULT_CONFIG, steps: [{ kind: "discharge", currentA: 1.4, durationS: 3600 }] });
    expect(run.record.status).toBe("completed");
    const last = run.samples.at(-1)!;
    // 1.4 A for one hour removes 1.4 Ah from each 2.8 Ah cell in series: about half of the charge.
    for (const soc of last.soc) expect(soc).toBeGreaterThan(0.38), expect(soc).toBeLessThan(0.42);
    // Chemical energy released = energy at the terminals + heat + energy still stored in the RC pairs + balancing.
    expect(Math.abs(run.ledgerResidualJ)).toBeLessThan(1e-6);
    expect(run.ledger.terminalJ).toBeGreaterThan(0);
  });

  it("shares a bus current between two parallel packs so that the branch currents add up (KCL)", () => {
    const net = runNetwork(DEFAULT_NETWORK_CONFIG);
    expect(net.record.status).toBe("completed");
    for (const s of net.samples) expect(Math.abs(s.packs.reduce((a, p) => a + p.iA, 0) - s.busA)).toBeLessThan(1e-9);
    expect(net.residuals.maxKclA).toBeLessThan(1e-9);
  });
});

const close = (a: string, b: string) => {
  if (a === b) return true;
  const x = Number(a), y = Number(b);
  return a.trim() !== "" && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
};
const sameCsv = (made: string, shipped: string) => {
  const m = made.split("\n"), s = shipped.replace(/\r\n/g, "\n").split("\n");
  if (m.length !== s.length) return `line count ${m.length} ≠ ${s.length}`;
  for (let i = 0; i < m.length; i++) {
    if (m[i] === s[i]) continue;
    const a = m[i]!.split(/([,= ;])/), b = s[i]!.split(/([,= ;])/);
    if (a.length !== b.length || a.some((x, k) => !close(x, b[k]!))) return `line ${i + 1} differs`;
  }
  return null;
};

describe("sample datasets", () => {
  for (const d of DATASETS) {
    it(`${d.file} is what the engine produces, with its provenance`, () => {
      const url = new URL(`../datasets/${d.file}`, import.meta.url);
      const made = d.make();
      if (process.env.UPDATE_DATASETS === "1") writeFileSync(url, made);
      const shipped = readFileSync(url, "utf8");
      expect(sameCsv(made, shipped)).toBeNull();
      expect(shipped).toMatch(new RegExp(`^# (schema|provenance): `, "m"));
      expect(shipped).toContain(d.provenance);
      if (d.importable) expect(parseTimeSeriesCsv(shipped).time.length).toBeGreaterThan(100);
    });
  }
});
