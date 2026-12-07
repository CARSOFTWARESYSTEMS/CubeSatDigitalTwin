import { describe, expect, test } from "vitest";
import { scenarioParameters } from "./reference";
import { applyOverrides } from "./mission";
import { simulate } from "./simulate";
import {
  OBC_TASKS, OBC_WATCHDOG, RULES, blockingBound, breakdownFactor, decisionLadder, liuLaylandBound, obcConfig, obcTasks, randomPhasings,
  replayModes, responseTimes, scheduleStats, simulateSchedule, thresholdsOf, utilisation, validateTasks, verifyMachine, type TaskSpec,
} from "./obc";

const MS = 1000;
const ms = (v: number) => v * MS;

describe("obc.ts scheduler (lesson 26)", () => {
  test("a hand-traced task set: the simulation and the response-time iteration agree to the microsecond", () => {
    // (C, T) = (1, 4), (2, 6), (3, 12) ms. By hand: R3 = 3 → 6 → 7 → 9 → 10 → 10 ms.
    const tasks: TaskSpec[] = [
      { id: "a", name: "a", periodUs: ms(4), wcetUs: ms(1), priority: 1 },
      { id: "b", name: "b", periodUs: ms(6), wcetUs: ms(2), priority: 2 },
      { id: "c", name: "c", periodUs: ms(12), wcetUs: ms(3), priority: 3 },
    ];
    const rta = responseTimes(tasks, "inheritance");
    expect(rta.map((r) => r.R / MS)).toEqual([1, 3, 10]);
    expect(rta[2]!.iterations).toBe(5);
    const run = simulateSchedule({ tasks, horizonUs: ms(24), protocol: "inheritance" });
    const first = (id: string) => run.jobs.find((j) => j.task === id && j.job === 1)!.responseUs! / MS;
    expect([first("a"), first("b"), first("c")]).toEqual([1, 3, 10]);
    // c's first job runs in the gaps: [3,4), [5,6), [9,10)
    expect(run.segments.filter((s) => s.task === "c" && s.job === 1).map((s) => [s.startUs / MS, s.endUs / MS])).toEqual([[3, 4], [5, 6], [9, 10]]);
    expect(run.busyUs).toBe(ms(24 * (1 / 4 + 2 / 6 + 3 / 12)));
  });

  test("the timeline is exact and consistent: whole microseconds, one job at a time, every finished job ran its WCET", () => {
    for (const protocol of ["none", "inheritance"] as const) for (const phasing of ["synchronous", "pathfinder"] as const) {
      const run = simulateSchedule(obcConfig({ protocol, phasing, payloadScale: 1, fatalAdcsMiss: true }));
      let prevEnd = 0;
      for (const s of run.segments) {
        expect(Number.isInteger(s.startUs) && Number.isInteger(s.endUs)).toBe(true);
        expect(s.startUs).toBeGreaterThanOrEqual(prevEnd);
        expect(s.endUs).toBeGreaterThan(s.startUs);
        prevEnd = s.endUs;
      }
      const wcet = new Map(run.config.tasks.map((k) => [k.id, k.wcetUs]));
      for (const j of run.jobs.filter((x) => x.finishUs !== null)) {
        const ran = run.segments.filter((s) => s.task === j.task && s.job === j.job).reduce((a, s) => a + s.endUs - s.startUs, 0);
        expect(ran).toBe(wcet.get(j.task));
      }
      expect(run.segments.reduce((a, s) => a + s.endUs - s.startUs, 0)).toBe(run.busyUs);
    }
  });

  test("Liu–Layland bound: 1, 0.828, 0.743 for 1, 2, 5 tasks, falling towards ln 2", () => {
    expect(liuLaylandBound(1)).toBeCloseTo(1, 12);
    expect(liuLaylandBound(2)).toBeCloseTo(2 * (Math.SQRT2 - 1), 12);
    expect(liuLaylandBound(5)).toBeCloseTo(0.7435, 4);
    expect(liuLaylandBound(1e6)).toBeCloseTo(Math.LN2, 5);
  });

  test("the reference computer: U = 64 %, under the bound; exact analysis by hand", () => {
    expect(utilisation(OBC_TASKS)).toBeCloseTo(0.08 + 0.06 + 0.45 + 0.05 + 0.00025, 12);
    expect(utilisation(OBC_TASKS)).toBeLessThan(liuLaylandBound(5));
    // R_adcs = 40 + 120; R_radio = 60 + 120 + 1·40 = 220; R_payload = 900 + 120 + 3·40 + 2·60 = 1260;
    // R_hk = 200 + 3·40 + 2·60 + 1·900 = 1340; R_kick = 1341 ms.
    const r = responseTimes(OBC_TASKS, "inheritance");
    expect(r.map((x) => x.R / MS)).toEqual([160, 220, 1260, 1340, 1341]);
    expect(r.map((x) => x.B / MS)).toEqual([120, 120, 120, 0, 0]);
    expect(r.every((x) => x.ok)).toBe(true);
    // Without a protocol the ADCS loop has no bound (radio and payload sit between it and housekeeping).
    expect(blockingBound(OBC_TASKS, OBC_TASKS[0]!, "none")).toBe(Infinity);
    expect(responseTimes(OBC_TASKS, "none")[0]!.ok).toBe(false);
  });

  test("synchronous release without the lock is the critical instant: the first jobs' responses equal the analysis", () => {
    const tasks = obcTasks({ phasing: "synchronous", payloadScale: 1 }).map((k) => ({ ...k, cs: undefined }));
    const run = simulateSchedule({ tasks, horizonUs: ms(4000), protocol: "inheritance" });
    const rta = responseTimes(tasks, "inheritance");
    for (const r of rta) expect(run.jobs.find((j) => j.task === r.id && j.job === 1)!.responseUs).toBe(r.R);
  });

  test("Pathfinder: without inheritance the ADCS loop misses its deadline and the computer resets, again and again", () => {
    const run = simulateSchedule(obcConfig({ protocol: "none", phasing: "pathfinder", payloadScale: 1, fatalAdcsMiss: true }));
    expect(run.resets[0]).toMatchObject({ atUs: ms(1000), cause: "deadline", task: "adcs" });
    expect(run.resets.length).toBeGreaterThanOrEqual(4);
    // the second ADCS job waited for the bus from its release until the reset, and never got it
    expect(run.waits.find((x) => x.task === "adcs")).toMatchObject({ startUs: ms(500), endUs: ms(1000), holder: "hk", granted: false });
    const adcs2 = run.jobs.find((j) => j.task === "adcs" && j.job === 2)!;
    expect(adcs2.missed && adcs2.aborted).toBe(true);
    const payloadDuring = run.segments.filter((s) => s.task === "payload" && s.endUs > ms(500) && s.startUs < ms(1000)).reduce((a, s) => a + Math.min(s.endUs, ms(1000)) - Math.max(s.startUs, ms(500)), 0);
    expect(payloadDuring).toBe(ms(500)); // the whole half-second went to the payload
  });

  test("Pathfinder: with inheritance housekeeping finishes its bus access at ADCS priority; blocking stays within the bound", () => {
    const run = simulateSchedule(obcConfig({ protocol: "inheritance", phasing: "pathfinder", payloadScale: 1, fatalAdcsMiss: true }));
    expect(run.resets).toEqual([]);
    expect(run.jobs.filter((j) => j.missed)).toEqual([]);
    const boosted = run.segments.filter((s) => s.boosted);
    expect(boosted.length).toBeGreaterThan(0);
    expect(boosted.every((s) => s.task === "hk" && s.holds)).toBe(true);
    expect(boosted[0]).toMatchObject({ startUs: ms(500), endUs: ms(540) });
    const st = scheduleStats(run);
    const rta = responseTimes(run.config.tasks, "inheritance");
    for (const s of st) {
      const r = rta.find((x) => x.id === s.id)!;
      expect(s.worstResponseUs).toBeLessThanOrEqual(r.R);
      expect(s.worstBlockingUs).toBeLessThanOrEqual(r.B);
    }
    expect(st[0]!.worstBlockingUs).toBe(ms(40));
  });

  test("200 random phasings: nothing ever exceeds the analysis, nothing misses", () => {
    const rp = randomPhasings(OBC_TASKS, "inheritance", 200);
    expect(rp.hyperperiodUs).toBe(ms(4000));
    const rta = responseTimes(OBC_TASKS, "inheritance");
    for (const r of rta) {
      const w = rp.worst.get(r.id)!;
      expect(w.misses).toBe(0);
      expect(w.R).toBeLessThanOrEqual(r.R);
      expect(w.B).toBeLessThanOrEqual(r.B);
      expect(w.R).toBeGreaterThan(0.7 * r.R); // and not far above what really happens
    }
  }, 60_000);

  test("overload: payload ×2 starves the watchdog kick and the watchdog resets the computer; ADCS and radio miss nothing", () => {
    const tasks = obcTasks({ phasing: "synchronous", payloadScale: 2 });
    expect(utilisation(tasks)).toBeGreaterThan(1);
    const run = simulateSchedule(obcConfig({ protocol: "inheritance", phasing: "synchronous", payloadScale: 2, fatalAdcsMiss: true }));
    expect(run.kicks).toEqual([]);
    expect(run.resets[0]).toMatchObject({ atUs: OBC_WATCHDOG.timeoutUs, cause: "watchdog" });
    const st = scheduleStats(run);
    expect(st.find((s) => s.id === "adcs")!.missed).toBe(0);
    expect(st.find((s) => s.id === "radio")!.missed).toBe(0);
    expect(st.find((s) => s.id === "hk")!.finished).toBe(0);
  });

  test("between the bounds: payload ×1.5 is above Liu–Layland yet exact analysis and simulation both say it is safe", () => {
    const tasks = obcTasks({ phasing: "synchronous", payloadScale: 1.5 });
    expect(utilisation(tasks)).toBeGreaterThan(liuLaylandBound(5));
    expect(responseTimes(tasks, "inheritance").every((r) => r.ok)).toBe(true);
    for (const phasing of ["synchronous", "pathfinder"] as const) {
      const run = simulateSchedule(obcConfig({ protocol: "inheritance", phasing, payloadScale: 1.5, fatalAdcsMiss: true }));
      expect(run.jobs.filter((j) => j.missed)).toEqual([]);
      expect(run.resets).toEqual([]);
    }
    const f = breakdownFactor(OBC_TASKS, "inheritance", "payload");
    expect(f).toBeGreaterThan(1.75);
    expect(f).toBeLessThan(1.8);
    const at = (k: number) => responseTimes(obcTasks({ phasing: "synchronous", payloadScale: k }), "inheritance").every((r) => r.ok);
    expect(at(f)).toBe(true);
    expect(at(f * 1.002)).toBe(false);
  });

  test("bad task sets are refused", () => {
    const a: TaskSpec = { id: "a", name: "a", periodUs: 10, wcetUs: 2, priority: 1 };
    expect(() => validateTasks([a, { ...a, id: "b" }])).toThrow(/priority/);
    expect(() => validateTasks([{ ...a, cs: { resource: "x", atUs: 1, lengthUs: 5 } }])).toThrow(/critical section/);
    expect(() => validateTasks([{ ...a, wcetUs: 1.5 }])).toThrow(/whole/);
  });
});

describe("obc.ts mode manager (lesson 26)", () => {
  const day = (id: string, ops: Record<string, number> = {}) => applyOverrides(scenarioParameters(id), { simulation: { duration: 86400 }, operations: ops });

  test("fed the engine's own telemetry, the table reproduces every mode and payload switch the engine flew", () => {
    const cases: [string, Record<string, number>][] = [
      ["nominal", {}], ["nadir-science", {}], ["degraded-battery", {}],
      ["degraded-battery", { recoverySoc: 0.301, recoveryDwell: 0 }], ["degraded-battery", { payloadDuty: 1 }], ["nadir-science", { recoverySoc: 0.35, recoveryDwell: 1200 }],
    ];
    let safeSeen = 0;
    for (const [id, ops] of cases) {
      const p = day(id, ops);
      const run = simulate(p);
      const rep = replayModes(p, run);
      expect(rep.steps.length).toBe(run.samples.length - 1);
      expect(rep.modeMismatches).toBe(0);
      expect(rep.payloadMismatches).toBe(0);
      expect(rep.conflicts).toBe(0);
      expect(rep.fired.P1).toBe(run.events.filter((e) => e.kind === "safe-entry").length);
      expect(rep.fired.P4).toBe(run.events.filter((e) => e.kind === "safe-exit").length);
      safeSeen += rep.fired.P1!;
    }
    expect(safeSeen).toBeGreaterThan(10);
  }, 60_000);

  test("checked exhaustively: deterministic, every state reachable, no dead end, and the safety invariants hold", () => {
    const v = verifyMachine(thresholdsOf(scenarioParameters("nominal")));
    expect(v.conflicts).toBe(0);
    expect(v.breaches).toEqual([]);
    expect(v.deadEnds).toBe(0);
    expect(v.regionStates).toEqual({ power: 3, payload: 3, radio: 3 });
    expect(v.rulesNeverFired).toEqual([]);
    expect(v.reachable).toBe(10);
    expect(RULES.length).toBe(11);
  });

  test("hysteresis: without a band and a dwell the degraded spacecraft chatters in and out of safe mode", () => {
    const entries = (ops: Record<string, number>) => simulate(day("degraded-battery", ops)).events.filter((e) => e.kind === "safe-entry").length;
    const ref = entries({});
    const none = entries({ recoverySoc: 0.301, recoveryDwell: 0 });
    expect(ref).toBeGreaterThan(0);
    expect(none).toBeGreaterThan(5 * ref);
  }, 60_000);

  test("who decides: each layer acts orders of magnitude slower than the one below it", () => {
    const L = decisionLadder(scenarioParameters("nominal"));
    expect(L.map((x) => x.id)).toEqual(["switch", "scheduler", "modes", "dwell", "ground"]);
    for (let i = 1; i < L.length; i++) expect(L[i]!.timeS).toBeGreaterThan(5 * L[i - 1]!.timeS);
    expect(L[0]!.timeS).toBe(0.008);
    expect(L[1]!.timeS).toBeCloseTo(0.16, 12);
    expect(L[2]!.timeS).toBeCloseTo(4 + 1.34, 12);
    expect(L[4]!.timeS).toBe(86400 / 4 - 600);
  });
});
