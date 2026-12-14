// Integrity of the battery engineering guide: the curriculum (39 lessons, 6 stages, unique addresses), every lesson's
// body, sources, citations and code excerpts, the telemetry checks and comparison metrics the labs use, and the
// numbers the lesson texts quote from the engine, and that each bench lab's defaults show what its lesson describes. Runs in the repository and inside the standalone package.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, runPackTwin } from "../../../core/src/battery-twin/pack-twin";
import { runToCsv } from "../../../core/src/battery-twin/export";
import { eclipseFraction } from "../../../core/src/eclipse";
import { orbitalPeriod, semiMajorAxis } from "../../../core/src/orbit";
import { REFERENCE_BMS, REFERENCE_CELL_ECM } from "../../../core/src/eps/battery-ecm";
import { runNetwork } from "../../../core/src/battery-twin/network";
import excerpts from "../generated/battery-excerpts.json";
import { GUIDE_PATH, LESSONS, STAGES, lessonBySlug, lessonHref, lessonsOf, neighbours, routeOf, twinHref } from "./curriculum";
import { BENCH_DEFAULTS, benchConfig } from "./labs/bench-config";
import { compare, interpolate, parseTimeSeriesCsv, segmentsOf } from "./metrics";
import { GUIDE_REFERENCES, guideReference } from "./references";
import { TRUTH, replay, synthetic, syntheticRecordingCsv } from "./synthetic";
import { TELEMETRY_SCHEMA, classifyStream, telemetryTopic, validateTelemetry, type BatteryTelemetry } from "./telemetry";

const here = fileURLToPath(new URL(".", import.meta.url));
// The repository root, or the package root inside the standalone package (both have packages/ at the top).
const ROOT = resolve(here, "../../../..");
/** A repository path, also when this runs inside the standalone package (whose own files sit at its top). */
const repoPath = (p: string) => {
  const direct = resolve(ROOT, p);
  return existsSync(direct) || !p.startsWith("standalone/battery/") ? direct : resolve(ROOT, p.slice("standalone/battery/".length));
};
const STAGE_FILES = ["understand", "explore", "model", "build", "experiment", "validate"] as const;

describe("curriculum", () => {
  it("has six stages and 39 lessons numbered 1–39 in stage order, each with a unique address", () => {
    expect(STAGES.map((s) => s.id)).toEqual([...STAGE_FILES]);
    expect(LESSONS).toHaveLength(39);
    expect(LESSONS.map((l) => l.n)).toEqual(Array.from({ length: 39 }, (_, i) => i + 1));
    expect(new Set(LESSONS.map((l) => l.slug)).size).toBe(39);
    const order = LESSONS.map((l) => STAGES.findIndex((s) => s.id === l.stage));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const s of STAGES) expect(lessonsOf(s.id).length, s.id).toBeGreaterThan(0);
    for (const l of LESSONS) {
      expect(l.slug, l.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(l.objective.length, l.slug).toBeGreaterThan(30);
      expect(l.why.length, l.slug).toBeGreaterThan(30);
      expect(l.evidence.length, l.slug).toBeGreaterThan(0);
      // Scientific integrity: nothing here is experimentally validated.
      expect(l.evidence as readonly string[], l.slug).not.toContain("EXPERIMENTALLY VALIDATED");
    }
  });

  it("routes overview, lesson and unknown addresses, and keeps the bench size in links", () => {
    expect(routeOf(GUIDE_PATH)).toEqual({ kind: "overview" });
    expect(routeOf(`${GUIDE_PATH}/`)).toEqual({ kind: "overview" });
    const l = LESSONS[7]!;
    expect(routeOf(lessonHref(l))).toEqual({ kind: "lesson", lesson: l });
    expect(routeOf(`${GUIDE_PATH}/no-such-lesson`)).toEqual({ kind: "missing", slug: "no-such-lesson" });
    expect(lessonBySlug(l.slug)).toBe(l);
    expect(lessonHref(l, "?packs=3")).toBe(`${GUIDE_PATH}/${l.slug}?packs=3`);
    expect(twinHref("operate", 3)).toBe("/subsystems/battery?ws=operate&packs=3");
    expect(twinHref("hardware", null, "battery:Q1")).toBe("/subsystems/battery?ws=hardware#battery%3AQ1");
    expect(neighbours(LESSONS[0]!.slug).prev).toBeNull();
    expect(neighbours(LESSONS[38]!.slug).next).toBeNull();
    expect(neighbours(LESSONS[10]!.slug)).toEqual({ prev: LESSONS[9], next: LESSONS[11] });
  });

  it("names repository files that exist, references that resolve and registry parts that exist", async () => {
    const { hardwareById } = await import("../../../core/src/hardware/registry");
    for (const l of LESSONS) {
      for (const s of l.sources) expect(existsSync(repoPath(s)), `${l.slug}: ${s}`).toBe(true);
      for (const k of l.refs ?? []) expect(guideReference(k), `${l.slug}: [${k}]`).not.toBeNull();
      for (const p of l.parts ?? []) expect(hardwareById(p), `${l.slug}: ${p}`).toBeTruthy();
    }
    for (const r of GUIDE_REFERENCES) expect(r.citation.length, r.key).toBeGreaterThan(20);
  });
});

describe("lesson bodies", () => {
  // Lesson bodies are functions L01…L39 in lessons/<stage>.tsx, exported as { slug: L01, … }.
  const bodies = STAGE_FILES.map((f) => ({ stage: f, src: readFileSync(resolve(here, `lessons/${f}.tsx`), "utf8") }));
  const fnOf = (src: string) => {
    const map = /export default \{([^}]*)\}/.exec(src)?.[1] ?? "";
    return Object.fromEntries([...map.matchAll(/"([a-z0-9-]+)":\s*(L\d+)/g)].map((m) => [m[1]!, m[2]!]));
  };
  const bodyOf = (src: string, fn: string) => {
    const start = src.indexOf(`function ${fn}(`);
    const next = src.slice(start + 1).search(/\nfunction L\d+\(|\nexport default/);
    return src.slice(start, next < 0 ? undefined : start + 1 + next);
  };

  it("exist for every lesson of each stage, and only for those", () => {
    for (const { stage, src } of bodies) {
      expect(Object.keys(fnOf(src)).sort(), stage).toEqual(lessonsOf(stage).map((l) => l.slug).sort());
    }
  });

  it("cite only references listed for the lesson (so every citation has its entry in the lesson's reference list)", () => {
    for (const { stage, src } of bodies) {
      for (const [slug, fn] of Object.entries(fnOf(src))) {
        const l = lessonBySlug(slug)!;
        const cited = [...bodyOf(src, fn).matchAll(/<Cite k="([^"]+)"/g)].map((m) => m[1]!);
        for (const k of cited) expect(l.refs ?? [], `${stage}/${slug} cites [${k}]`).toContain(k);
      }
    }
  });

  it("show code excerpts that are still the current source", () => {
    for (const [k, e] of Object.entries(excerpts)) {
      const src = readFileSync(resolve(ROOT, e.ts.path), "utf8").split(/\r?\n/); // a Windows checkout may have CRLF line ends
      const n = e.ts.code.split("\n").length;
      expect(src.slice(e.ts.firstLine - 1, e.ts.firstLine - 1 + n).join("\n"), k).toBe(e.ts.code);
    }
  });
});

describe("numbers quoted in the lessons", () => {
  it("eclipse at 500 km and β = 0: about 38 % of a 94.6-minute orbit, about 36 minutes", () => {
    const a = semiMajorAxis(500e3);
    const f = eclipseFraction(a, 0);
    const T = orbitalPeriod(a);
    expect(f).toBeGreaterThan(0.375); expect(f).toBeLessThan(0.385);
    expect(T / 60).toBeGreaterThan(94.4); expect(T / 60).toBeLessThan(94.8);
    expect((f * T) / 60).toBeGreaterThan(35.5); expect((f * T) / 60).toBeLessThan(36.5);
  });
  it("cell RC time constant 30 s and BMS thresholds as written", () => {
    expect(REFERENCE_CELL_ECM.r1Ohm * REFERENCE_CELL_ECM.c1F).toBeCloseTo(30, 9);
    expect(REFERENCE_CELL_ECM.capacityAh).toBe(2.8);
    expect([REFERENCE_BMS.uvV, REFERENCE_BMS.chargeVoltageV, REFERENCE_BMS.chargeCurrentA]).toEqual([2.8, 4.2, 1.4]);
  });
});

describe("telemetry contract (draft) and stream checks", () => {
  const msg = (seq: number, utc: string, over: Partial<BatteryTelemetry> = {}): BatteryTelemetry => ({
    schema: TELEMETRY_SCHEMA, batteryId: "CT-REF-3U/P1", utc, seq, source: { id: "bench-1", kind: "SIMULATED" },
    pack: { voltageV: 8.0, currentA: 1.4 }, cells: [{ id: "B1", voltageV: 4.0 }, { id: "B2", voltageV: 4.0 }],
    temperatures: [{ sensor: "RT1", valueC: 21 }], bms: { chargeFet: true, dischargeFet: true, faults: [] },
    units: { voltage: "V", current: "A", temperature: "degC" }, calibration: null, quality: "good", ...over,
  });
  const t0 = Date.parse("2026-12-13T10:00:00Z");
  const at = (s: number) => new Date(t0 + s * 1000).toISOString();

  it("accepts a valid message and rejects wrong units, ranges and an inconsistent pack voltage", () => {
    expect(validateTelemetry(msg(0, at(0)))).toEqual([]);
    expect(validateTelemetry(msg(0, at(0), { units: { voltage: "mV" as "V", current: "A", temperature: "degC" } })).join()).toMatch(/units/);
    expect(validateTelemetry(msg(0, at(0), { cells: [{ id: "B1", voltageV: 6 }, { id: "B2", voltageV: 4 }] })).join()).toMatch(/B1/);
    expect(validateTelemetry(msg(0, at(0), { pack: { voltageV: 7.0, currentA: 1.4 } })).join()).toMatch(/differs from Σ cells/);
    expect(validateTelemetry(msg(0, "2026-12-13 10:00"))).toContain("timestamp is not UTC ISO 8601");
  });

  it("classifies duplicates, reordering, gaps and stale messages", () => {
    const stream = [
      { message: msg(0, at(0)), receivedAtMs: t0 + 200 },
      { message: msg(1, at(1)), receivedAtMs: t0 + 1200 },
      { message: msg(1, at(1)), receivedAtMs: t0 + 1300 }, // duplicate
      { message: msg(4, at(4)), receivedAtMs: t0 + 4200 }, // two missing
      { message: msg(3, at(3)), receivedAtMs: t0 + 4300 }, // late
      { message: msg(5, at(5)), receivedAtMs: t0 + 60_000 }, // stale
    ];
    expect(classifyStream(stream).map((c) => c.status)).toEqual(["accepted", "accepted", "duplicate", "accepted", "out-of-order", "stale"]);
    expect(classifyStream(stream)[3]!.missingBefore).toBe(2);
    expect(telemetryTopic(msg(0, at(0)))).toBe("cubetwin/battery/CT-REF-3U_P1/simulated/telemetry");
  });
});

describe("comparison metrics and the synthetic recording", () => {
  it("compares series on the measured time base", () => {
    const a = [0, 1, 2, 3].map((t) => ({ t, v: t }));
    expect(compare(a, a)).toMatchObject({ n: 4, rmse: 0, mae: 0, maxAbs: 0, bias: 0 });
    const b = a.map((p) => ({ t: p.t, v: p.v + 0.5 }));
    expect(compare(b, a)).toMatchObject({ rmse: 0.5, mae: 0.5, bias: 0.5 });
    expect(interpolate([{ t: 0, v: 0 }, { t: 10, v: 1 }], 2.5)).toBeCloseTo(0.25, 12);
  });

  it("reads the twin's own CSV export back (time, current, voltage and provenance)", () => {
    const run = runPackTwin(DEFAULT_CONFIG);
    const ts = parseTimeSeriesCsv(runToCsv(run));
    expect(ts.time).toHaveLength(run.samples.length);
    expect(ts.meta.provenance).toMatch(/^SIMULATED/);
    expect(ts.voltage[0]).toBeCloseTo(run.samples[0]!.packV, 12);
    expect(segmentsOf(ts).reduce((a, s) => a + s.durationS, 0)).toBeCloseTo(ts.time.at(-1)! - ts.time[0]!, 9);
  });

  it("is reproducible, differs from the reference cell, and equals the hidden cell without noise", () => {
    expect(syntheticRecordingCsv()).toBe(syntheticRecordingCsv());
    const quiet = synthetic(21, 0);
    const hidden = replay(TRUTH, quiet.time, quiet.current, 0.9);
    expect(Math.max(...hidden.map((p, k) => Math.abs(p.v - quiet.voltage[k]!)))).toBe(0);
    const ref = replay(REFERENCE_CELL_ECM, quiet.time, quiet.current, 0.9);
    expect(compare(hidden, ref).rmse).toBeGreaterThan(0.01);
    const parsed = parseTimeSeriesCsv(syntheticRecordingCsv());
    expect(parsed.meta.provenance).toBe("SYNTHETIC");
    expect(parsed.time).toHaveLength(1801);
  });
});

describe("bench labs: the defaults show what their lessons describe", () => {
  const run = (preset: "sharing" | "solver" | "isolation") => runNetwork(benchConfig(BENCH_DEFAULTS[preset], preset), () => 0);
  const packI = (r: ReturnType<typeof run>, tS: number) => r.samples.find((x) => x.tS >= tS)!.packs.map((p) => p.iA);

  it("lesson 10: unequal sharing, current into the emptier pack at rest, no trip", () => {
    const r = run("sharing");
    expect(r.events.filter((e) => e.kind === "isolated")).toEqual([]);
    const [p1Rest, p2Rest] = packI(r, 5);
    expect(p2Rest!).toBeLessThan(-1); // into P2 at no load…
    expect(-p2Rest!).toBeLessThan(REFERENCE_BMS.ocChargeA); // …but under its 2 A charge limit
    expect(p1Rest!).toBeCloseTo(-p2Rest!, 6);
    const [p1, p2] = packI(r, 630); // just after the discharge starts
    expect(p1!).toBeGreaterThan(p2! + 0.5);
  });

  it("lesson 15: a higher-resistance pack carries less, no trip", () => {
    const r = run("solver");
    expect(r.events.filter((e) => e.kind === "isolated")).toEqual([]);
    const [p1, , p3] = packI(r, 30);
    expect(p3!).toBeLessThan(p1!);
  });

  it("lesson 32: P3 isolates on its weak cell at about 83 min; about five minutes later P1 (under-voltage), then P2 (over-current)", () => {
    const r = run("isolation");
    const iso = r.events.filter((e) => e.kind === "isolated");
    expect(iso.map((e) => e.pack)).toEqual(["P3", "P1", "P2"]);
    const t = iso.map((e) => e.tS / 60);
    expect(t[0]!).toBeGreaterThan(80);
    expect(t[0]!).toBeLessThan(86);
    expect(t[1]! - t[0]!).toBeGreaterThan(4);
    expect(t[1]! - t[0]!).toBeLessThan(7);
    const kinds = (pack: string) => r.events.filter((e) => e.pack === pack && e.tS <= iso.find((x) => x.pack === pack)!.tS).map((e) => e.kind);
    expect(kinds("P3")).toContain("underVoltage");
    expect(kinds("P1")).toContain("underVoltage");
    expect(kinds("P2")).toContain("overCurrentDischarge");
    // Between the two trips the remaining packs carry the whole bus current.
    const mid = packI(r, (t[0]! + 1) * 60);
    expect(mid[2]).toBe(0);
    expect(mid[0]! + mid[1]!).toBeCloseTo(BENCH_DEFAULTS.isolation.busA, 6);
  });
});
