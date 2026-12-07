// Lesson 26 · On-board computer, scheduling and mission state machines.
//
// Two models of the decisions the spacecraft's computer takes by itself.
//
// 1. A fixed-priority pre-emptive scheduler, simulated event by event in whole microseconds (so every
//    time is exact): periodic tasks with worst-case execution times, priorities and deadlines; one
//    shared bus guarded by a lock, taken with or without priority inheritance; a hardware watchdog
//    kicked by the lowest-priority task; and a check that resets the computer when a chosen task misses
//    its deadline (the check that reset Mars Pathfinder in 1997). Verified against the Liu–Layland
//    utilisation bound (1973) and exact response-time analysis (Joseph & Pandya 1986; Audsley et al.
//    1993), with blocking bounded as Sha, Rajkumar & Lehoczky (1990) prove for priority inheritance.
// 2. The mission mode manager as an explicit statechart table (Harel 1987): three regions (power,
//    payload, radio) that run side by side, whose rules are the engine's own (simulate.ts). Replayed on
//    the engine's telemetry it must reproduce every mode the engine flew, sample for sample; and it is
//    checked exhaustively for determinism, reachability, no dead ends and its safety invariants.
//
// The task set is a reference budget (assumptions, labelled as such), not a measured flight build.
import type { MissionParameters } from "./mission";
import type { MissionMode, SimulationResult } from "./simulate";
import { LOAD_SWITCHES } from "./eps/load-switch";
import { xoshiro128ss } from "./prng";

/* ================================================================== scheduler */

// #region excerpt:obc-scheduler
export type Protocol = "none" | "inheritance";

export interface TaskSpec {
  id: string;
  name: string;
  periodUs: number;
  /** Worst-case execution time, µs. */
  wcetUs: number;
  /** 1 is the highest; every task has its own. */
  priority: number;
  /** Relative deadline, µs (default: the period). */
  deadlineUs?: number;
  /** First release, µs after boot. */
  offsetUs?: number;
  /** One critical section on a shared resource: it starts after `atUs` of execution and lasts `lengthUs`. */
  cs?: { resource: string; atUs: number; lengthUs: number };
}

export interface ScheduleConfig {
  tasks: readonly TaskSpec[];
  horizonUs: number;
  protocol: Protocol;
  /** A hardware watchdog: it resets the computer unless `kickTask` completes a job within `timeoutUs`. */
  watchdog?: { kickTask: string; timeoutUs: number };
  /** A deadline miss by this task is treated as fatal and resets the computer. */
  fatalMissOf?: string;
  /** Time from a reset until the tasks start again, µs. */
  rebootUs?: number;
}

/** CPU time given to one job without interruption. */
export interface Segment { task: string; job: number; startUs: number; endUs: number; holds: boolean; boosted: boolean }
/** Time a job spent waiting for the lock (`granted` false: still waiting when the computer reset or the run ended). */
export interface Wait { task: string; job: number; startUs: number; endUs: number; holder: string; granted: boolean }
export interface JobRecord {
  task: string; job: number; releaseUs: number; deadlineUs: number;
  startUs: number | null; finishUs: number | null; responseUs: number | null;
  missed: boolean; aborted: boolean; abortedUs: number | null; waitedUs: number;
}
export interface ResetRecord { atUs: number; cause: "watchdog" | "deadline"; task: string; bootUntilUs: number }

export interface ScheduleRun {
  config: ScheduleConfig;
  segments: Segment[];
  waits: Wait[];
  jobs: JobRecord[];
  resets: ResetRecord[];
  kicks: number[];
  busyUs: number;
}

interface Job {
  task: TaskSpec; n: number; release: number; deadline: number; done: number;
  holds: boolean; csDone: boolean; blockedOn: string | null; blockedSince: number; holderAtBlock: string; missed: boolean; rec: JobRecord;
}

export function validateTasks(tasks: readonly TaskSpec[]): void {
  const prios = new Set<number>();
  for (const k of tasks) {
    for (const v of [k.periodUs, k.wcetUs, k.deadlineUs ?? 1, k.offsetUs ?? 0]) if (!Number.isInteger(v) || v < 0) throw new Error(`${k.id}: times must be whole, non-negative microseconds.`);
    if (k.periodUs <= 0 || k.wcetUs <= 0) throw new Error(`${k.id}: period and execution time must be positive.`);
    if (prios.has(k.priority)) throw new Error(`${k.id}: priority ${k.priority} is used twice.`);
    prios.add(k.priority);
    if (k.cs && (k.cs.lengthUs <= 0 || k.cs.atUs < 0 || k.cs.atUs + k.cs.lengthUs > k.wcetUs || !Number.isInteger(k.cs.atUs) || !Number.isInteger(k.cs.lengthUs)))
      throw new Error(`${k.id}: the critical section must lie inside the job.`);
  }
}

/**
 * Runs the scheduler. At every instant the ready job of highest (effective) priority runs; a job that
 * reaches its critical section while another holds the lock waits, and under priority inheritance the
 * holder runs at the waiter's priority until it lets go. Locks are handed to the highest-priority waiter.
 */
export function simulateSchedule(cfg: ScheduleConfig): ScheduleRun {
  validateTasks(cfg.tasks);
  const tasks = [...cfg.tasks].sort((a, b) => a.priority - b.priority);
  const H = cfg.horizonUs, reboot = cfg.rebootUs ?? 0, wd = cfg.watchdog;
  const out: ScheduleRun = { config: cfg, segments: [], waits: [], jobs: [], resets: [], kicks: [], busyUs: 0 };
  const next = new Map(tasks.map((k) => [k.id, k.offsetUs ?? 0]));
  const count = new Map(tasks.map((k) => [k.id, 0]));
  const owner = new Map<string, Job>();
  let ready: Job[] = [];
  let lastKick = 0;

  // Effective priority: a holder inherits the priority of the most urgent job waiting for its lock.
  const eff = (j: Job) => {
    let p = j.task.priority;
    if (cfg.protocol === "inheritance" && j.holds) for (const w of ready) if (w.blockedOn !== null && owner.get(w.blockedOn) === j) p = Math.min(p, w.task.priority);
    return p;
  };
  const pick = () => {
    let best: Job | null = null;
    for (const j of ready) if (j.blockedOn === null && (!best || eff(j) < eff(best) || (eff(j) === eff(best) && j.release < best.release))) best = j;
    return best;
  };
  const openWaits = (at: number) => {
    for (const j of ready) if (j.blockedOn !== null && at > j.blockedSince) out.waits.push({ task: j.task.id, job: j.n, startUs: j.blockedSince, endUs: at, holder: j.holderAtBlock, granted: false });
  };
  const reset = (at: number, cause: ResetRecord["cause"], task: string) => {
    openWaits(at);
    for (const j of ready) { j.rec.aborted = true; j.rec.abortedUs = at; }
    ready = []; owner.clear();
    const until = Math.min(H, at + reboot);
    out.resets.push({ atUs: at, cause, task, bootUntilUs: until });
    for (const k of tasks) next.set(k.id, until + (k.offsetUs ?? 0));
    lastKick = until;
    return until;
  };
  const unlock = (j: Job, at: number) => {
    const res = j.task.cs!.resource;
    j.holds = false; j.csDone = true; owner.delete(res);
    const w = ready.filter((x) => x.blockedOn === res).sort((a, b) => a.task.priority - b.task.priority || a.release - b.release)[0];
    if (w) {
      w.blockedOn = null; w.holds = true; owner.set(res, w);
      out.waits.push({ task: w.task.id, job: w.n, startUs: w.blockedSince, endUs: at, holder: w.holderAtBlock, granted: true });
      w.rec.waitedUs += at - w.blockedSince;
    }
  };

  let t = 0, guard = 0;
  while (t < H) {
    if (++guard > 5_000_000) throw new Error("Scheduler guard: too many events.");
    // 1. Deadlines that have passed; a fatal miss resets the computer (before anything is released now).
    let fatal: Job | null = null;
    for (const j of ready) if (!j.missed && j.deadline <= t) { j.missed = true; j.rec.missed = true; if (cfg.fatalMissOf === j.task.id && !fatal) fatal = j; }
    if (fatal) { t = reset(t, "deadline", fatal.task.id); continue; }
    // 2. The watchdog.
    if (wd && t >= lastKick + wd.timeoutUs) { t = reset(t, "watchdog", wd.kickTask); continue; }
    // 3. Releases due now.
    for (const k of tasks) {
      let r = next.get(k.id)!;
      while (r <= t) {
        const n = count.get(k.id)! + 1;
        count.set(k.id, n);
        const D = k.deadlineUs ?? k.periodUs;
        const rec: JobRecord = { task: k.id, job: n, releaseUs: r, deadlineUs: r + D, startUs: null, finishUs: null, responseUs: null, missed: false, aborted: false, abortedUs: null, waitedUs: 0 };
        out.jobs.push(rec);
        ready.push({ task: k, n, release: r, deadline: r + D, done: 0, holds: false, csDone: false, blockedOn: null, blockedSince: 0, holderAtBlock: "", missed: false, rec });
        r += k.periodUs;
      }
      next.set(k.id, r);
    }
    // 4. Choose the job to run; lock requests take no time.
    let run: Job | null = null;
    for (;;) {
      run = pick();
      const cs = run?.task.cs;
      if (!run || !cs || run.holds || run.csDone || run.done !== cs.atUs) break;
      const o = owner.get(cs.resource);
      if (!o) { owner.set(cs.resource, run); run.holds = true; break; }
      run.blockedOn = cs.resource; run.blockedSince = t; run.holderAtBlock = o.task.id;
    }
    // 5. The next instant anything can change.
    let t1 = H;
    for (const k of tasks) t1 = Math.min(t1, next.get(k.id)!);
    for (const j of ready) if (!j.missed) t1 = Math.min(t1, j.deadline);
    if (wd) t1 = Math.min(t1, lastKick + wd.timeoutUs);
    if (run) {
      const cs = run.task.cs;
      t1 = Math.min(t1, t + run.task.wcetUs - run.done);
      if (cs && run.holds) t1 = Math.min(t1, t + cs.atUs + cs.lengthUs - run.done);
      else if (cs && !run.csDone && run.done < cs.atUs) t1 = Math.min(t1, t + cs.atUs - run.done);
    }
    if (!(t1 > t)) throw new Error(`Scheduler made no progress at ${t} µs.`);
    // 6. Run the chosen job until then.
    if (run) {
      const boosted = eff(run) < run.task.priority, holds = run.holds;
      run.done += t1 - t; out.busyUs += t1 - t;
      if (run.rec.startUs === null) run.rec.startUs = t;
      const last = out.segments.at(-1);
      if (last && last.task === run.task.id && last.job === run.n && last.endUs === t && last.holds === holds && last.boosted === boosted) last.endUs = t1;
      else out.segments.push({ task: run.task.id, job: run.n, startUs: t, endUs: t1, holds, boosted });
      const cs = run.task.cs;
      if (cs && run.holds && run.done === cs.atUs + cs.lengthUs) unlock(run, t1);
      if (run.done === run.task.wcetUs) {
        run.rec.finishUs = t1; run.rec.responseUs = t1 - run.release;
        ready = ready.filter((j) => j !== run);
        if (wd && run.task.id === wd.kickTask) { lastKick = t1; out.kicks.push(t1); }
      }
    }
    t = t1;
  }
  for (const j of ready) if (!j.missed && j.deadline <= H) j.rec.missed = true;
  openWaits(H);
  for (const j of ready) if (j.blockedOn !== null) j.rec.waitedUs += H - j.blockedSince;
  return out;
}
// #endregion excerpt:obc-scheduler

/** Per task: finished jobs, deadline misses, worst observed response, and the worst time a job of it
 *  spent ready while a job of lower base priority ran (its observed blocking). */
export function scheduleStats(run: ScheduleRun) {
  const prio = new Map(run.config.tasks.map((k) => [k.id, k.priority]));
  return run.config.tasks.map((k) => {
    const js = run.jobs.filter((j) => j.task === k.id);
    let worstR = 0, worstBlock = 0;
    for (const j of js) {
      if (j.responseUs !== null) worstR = Math.max(worstR, j.responseUs);
      const end = j.finishUs ?? j.abortedUs ?? run.config.horizonUs;
      let b = 0;
      for (const s of run.segments) if (prio.get(s.task)! > k.priority) b += Math.max(0, Math.min(end, s.endUs) - Math.max(j.releaseUs, s.startUs));
      worstBlock = Math.max(worstBlock, b);
    }
    return { id: k.id, released: js.length, finished: js.filter((j) => j.finishUs !== null).length, missed: js.filter((j) => j.missed).length, worstResponseUs: worstR, worstBlockingUs: worstBlock };
  });
}

/* ================================================================== analysis */

// #region excerpt:obc-rta
export const utilisation = (tasks: readonly TaskSpec[]) => tasks.reduce((s, k) => s + k.wcetUs / k.periodUs, 0);

/** Liu & Layland (1973): n tasks with deadlines equal to periods always meet them under rate-monotonic
 *  priorities if U ≤ n(2^(1/n) − 1). Sufficient, not necessary. */
export const liuLaylandBound = (n: number) => n * (Math.pow(2, 1 / n) - 1);

/** The longest a job of `task` can wait for lower-priority jobs. With inheritance (Sha, Rajkumar &
 *  Lehoczky 1990), one resource: the longest critical section of a lower-priority task on a resource
 *  that some task of equal or higher priority also uses. Without a protocol there is no bound once a
 *  task of middle priority can pre-empt the holder; that case returns Infinity. */
export function blockingBound(tasks: readonly TaskSpec[], task: TaskSpec, protocol: Protocol): number {
  let B = 0;
  for (const low of tasks) {
    if (low.priority <= task.priority || !low.cs) continue;
    const ceiling = Math.min(...tasks.filter((k) => k.cs?.resource === low.cs!.resource).map((k) => k.priority));
    if (protocol === "inheritance") { if (ceiling <= task.priority) B = Math.max(B, low.cs.lengthUs); continue; }
    if (task.cs?.resource !== low.cs.resource) continue; // without inheritance there is no push-through blocking
    const middle = tasks.some((m) => m.priority > task.priority && m.priority < low.priority);
    B = middle ? Infinity : Math.max(B, low.cs.lengthUs);
  }
  return B;
}

export interface Rta { id: string; R: number; B: number; D: number; ok: boolean; iterations: number }

/** Exact response time (Joseph & Pandya 1986): R = C + B + Σ_{higher j} ⌈R / T_j⌉ C_j, iterated from
 *  R = C + B to the fixed point, or until R passes the deadline. */
export function responseTimes(tasks: readonly TaskSpec[], protocol: Protocol): Rta[] {
  return tasks.map((k) => {
    const D = k.deadlineUs ?? k.periodUs, B = blockingBound(tasks, k, protocol);
    if (!Number.isFinite(B)) return { id: k.id, R: Infinity, B, D, ok: false, iterations: 0 };
    const hp = tasks.filter((j) => j.priority < k.priority);
    let R = k.wcetUs + B, it = 0;
    for (;;) {
      it++;
      const next = k.wcetUs + B + hp.reduce((s, j) => s + Math.ceil(R / j.periodUs) * j.wcetUs, 0);
      if (next === R || next > D) { R = next; break; }
      R = next;
    }
    return { id: k.id, R, B, D, ok: R <= D, iterations: it };
  });
}
// #endregion excerpt:obc-rta

/** The largest factor on one task's execution time (or every task's) that exact analysis still accepts. */
export function breakdownFactor(tasks: readonly TaskSpec[], protocol: Protocol, only?: string): number {
  const scaled = (f: number) => tasks.map((k) => (only && k.id !== only ? k : { ...k, wcetUs: Math.max(1, Math.round(k.wcetUs * f)), cs: k.cs && { ...k.cs, lengthUs: Math.max(1, Math.round(k.cs.lengthUs * (only ? 1 : f))), atUs: Math.round(k.cs.atUs * (only ? 1 : f)) } }));
  const ok = (f: number) => responseTimes(scaled(f), protocol).every((r) => r.ok);
  if (!ok(1)) return 1;
  let lo = 1, hi = 2;
  while (ok(hi)) { lo = hi; hi *= 2; if (hi > 1e3) return Infinity; }
  for (let i = 0; i < 40; i++) { const m = 0.5 * (lo + hi); if (ok(m)) lo = m; else hi = m; }
  return lo;
}

/* ================================================================== reference computer */

const MS = 1000;

/**
 * A reference flight-software budget for CT-REF-3U's computer (assumptions). The ADCS loop runs at the
 * same 0.5 s control period as lesson 25's pointing controller; priorities are rate-monotonic (shorter
 * period, higher priority), with the watchdog kick placed last on purpose. ADCS and housekeeping share
 * the I²C sensor bus.
 */
export const OBC_TASKS: readonly TaskSpec[] = [
  { id: "adcs", name: "ADCS control loop", periodUs: 500 * MS, wcetUs: 40 * MS, priority: 1, cs: { resource: "i2c", atUs: 0, lengthUs: 8 * MS } },
  { id: "radio", name: "Radio and telecommands", periodUs: 1000 * MS, wcetUs: 60 * MS, priority: 2 },
  { id: "payload", name: "Payload image processing", periodUs: 2000 * MS, wcetUs: 900 * MS, priority: 3 },
  { id: "hk", name: "Housekeeping and mode manager", periodUs: 4000 * MS, wcetUs: 200 * MS, priority: 4, cs: { resource: "i2c", atUs: 0, lengthUs: 120 * MS } },
  { id: "kick", name: "Watchdog kick", periodUs: 4000 * MS, wcetUs: 1 * MS, priority: 5 },
];
/** First releases that put housekeeping on the bus when the payload job starts: Pathfinder's pattern. */
export const PATHFINDER_OFFSETS: Readonly<Record<string, number>> = { adcs: 0, radio: 0, payload: 200 * MS, hk: 120 * MS, kick: 0 };
export const OBC_WATCHDOG = { kickTask: "kick", timeoutUs: 6000 * MS };
export const OBC_REBOOT_US = 500 * MS;
export const OBC_HORIZON_US = 8000 * MS;

export interface ObcScenario { protocol: Protocol; phasing: "synchronous" | "pathfinder"; payloadScale: number; fatalAdcsMiss: boolean }

export function obcTasks(s: Pick<ObcScenario, "phasing" | "payloadScale">): TaskSpec[] {
  return OBC_TASKS.map((k) => ({
    ...k,
    wcetUs: k.id === "payload" ? Math.round(k.wcetUs * s.payloadScale) : k.wcetUs,
    offsetUs: s.phasing === "pathfinder" ? PATHFINDER_OFFSETS[k.id] ?? 0 : 0,
  }));
}

export function obcConfig(s: ObcScenario): ScheduleConfig {
  return { tasks: obcTasks(s), horizonUs: OBC_HORIZON_US, protocol: s.protocol, watchdog: OBC_WATCHDOG, fatalMissOf: s.fatalAdcsMiss ? "adcs" : undefined, rebootUs: OBC_REBOOT_US };
}

/** Random first releases (seeded): the worst any of them shows must stay within the analysis. */
export function randomPhasings(tasks: readonly TaskSpec[], protocol: Protocol, count: number, seed = 26, hyperperiods = 2) {
  const rnd = xoshiro128ss(seed);
  const hyper = tasks.reduce((l, k) => lcm(l, k.periodUs), 1);
  const worst = new Map(tasks.map((k) => [k.id, { R: 0, B: 0, misses: 0 }]));
  for (let i = 0; i < count; i++) {
    const tk = tasks.map((k) => ({ ...k, offsetUs: Math.floor(rnd() * k.periodUs / MS) * MS }));
    const run = simulateSchedule({ tasks: tk, horizonUs: hyperperiods * hyper + Math.max(...tk.map((k) => k.offsetUs)), protocol });
    for (const st of scheduleStats(run)) {
      const w = worst.get(st.id)!;
      w.R = Math.max(w.R, st.worstResponseUs); w.B = Math.max(w.B, st.worstBlockingUs); w.misses += st.missed;
    }
  }
  return { hyperperiodUs: hyper, worst };
}
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const lcm = (a: number, b: number) => (a / gcd(a, b)) * b;

/* ================================================================== mode manager */

// #region excerpt:obc-modes
export type PowerState = "ok" | "safe" | "dwell";
export type PayloadState = "off" | "on" | "deferred";
export type RadioState = "listen" | "downlink" | "beacon";
export type Region = "power" | "payload" | "radio";

export interface MachineState { power: PowerState; payload: PayloadState; radio: RadioState; dwellStartS: number | null; windowStartS: number | null }
/** What the manager reads each step: the time, the battery's state of charge, whether a ground station is
 *  in view, and the payload window of the operations plan. */
export interface MachineInputs { tS: number; soc: number; contact: boolean; window: { inside: boolean; startS: number } }
export interface Thresholds { safeEntrySoc: number; recoverySoc: number; recoveryDwell: number; reserveSoc: number }

interface Ctx { s: MachineState; x: MachineInputs; th: Thresholds; newWindow: boolean; held: boolean }
export interface Rule { id: string; region: Region; from: readonly string[]; to: string; label: string; guard: (c: Ctx) => boolean }

const TOL = 1e-9; // the engine locates threshold crossings; the sample at a crossing sits on the threshold
const notOk = (c: Ctx) => c.s.power !== "ok";

/** The table. Regions are evaluated in order (power, then payload, then radio), each seeing the regions
 *  before it already updated: one run-to-completion step per sample. */
export const RULES: readonly Rule[] = [
  { id: "P1", region: "power", from: ["ok"], to: "safe", label: "SOC ≤ safe entry", guard: (c) => c.x.soc <= c.th.safeEntrySoc + TOL },
  { id: "P2", region: "power", from: ["safe"], to: "dwell", label: "SOC ≥ recovery", guard: (c) => c.x.soc >= c.th.recoverySoc - TOL },
  { id: "P3", region: "power", from: ["dwell"], to: "safe", label: "SOC < recovery", guard: (c) => c.x.soc < c.th.recoverySoc - TOL },
  { id: "P4", region: "power", from: ["dwell"], to: "ok", label: "held for the dwell", guard: (c) => c.held && c.x.soc >= c.th.recoverySoc - TOL },
  { id: "L1", region: "payload", from: ["off", "on", "deferred"], to: "on", label: "window opens · power OK · SOC ≥ reserve", guard: (c) => c.newWindow && !notOk(c) && c.x.soc >= c.th.reserveSoc },
  { id: "L2", region: "payload", from: ["off", "on", "deferred"], to: "deferred", label: "window opens · safe or SOC < reserve", guard: (c) => c.newWindow && (notOk(c) || c.x.soc < c.th.reserveSoc) },
  { id: "L3", region: "payload", from: ["on", "deferred"], to: "off", label: "window closes", guard: (c) => !c.x.window.inside },
  { id: "L4", region: "payload", from: ["on"], to: "deferred", label: "power leaves OK", guard: (c) => c.x.window.inside && !c.newWindow && notOk(c) },
  { id: "R1", region: "radio", from: ["listen", "beacon"], to: "downlink", label: "pass · power OK", guard: (c) => c.x.contact && !notOk(c) },
  { id: "R2", region: "radio", from: ["downlink", "beacon"], to: "listen", label: "no pass · power OK", guard: (c) => !c.x.contact && !notOk(c) },
  { id: "R3", region: "radio", from: ["listen", "downlink"], to: "beacon", label: "power leaves OK", guard: notOk },
];

export const INITIAL_MACHINE: MachineState = { power: "ok", payload: "off", radio: "listen", dwellStartS: null, windowStartS: null };

/** The mode the spacecraft reports: safe first, then a pass, then the payload. */
export const modeOf = (s: MachineState): MissionMode => (s.power !== "ok" ? "safe" : s.radio === "downlink" ? "downlink" : s.payload === "on" ? "payload" : "nominal");

/** One step. Each region, in order, takes transitions until none is enabled (run to completion: with a
 *  zero dwell, SOC reaching the recovery threshold leaves safe mode in the same step, as the engine does).
 *  Returns the next state, the rules that fired, and any region where more than one rule was enabled. */
export function machineStep(s0: MachineState, x: MachineInputs, th: Thresholds): { s: MachineState; fired: string[]; conflicts: Region[] } {
  const s: MachineState = { ...s0 };
  const fired: string[] = [], conflicts: Region[] = [];
  for (const region of ["power", "payload", "radio"] as const) {
    for (let micro = 0; micro < 4; micro++) {
      const c: Ctx = {
        s, x, th,
        newWindow: x.window.inside && s.windowStartS !== x.window.startS,
        held: s.dwellStartS !== null && x.tS - s.dwellStartS >= th.recoveryDwell - 1e-9,
      };
      const on = RULES.filter((r) => r.region === region && r.from.includes(s[region]) && r.guard(c));
      if (on.length > 1 && !conflicts.includes(region)) conflicts.push(region);
      if (region === "payload") s.windowStartS = x.window.inside ? x.window.startS : null;
      const r = on[0];
      if (!r) break;
      fired.push(r.id);
      const before = s[region];
      if (region === "power") {
        s.power = r.to as PowerState;
        s.dwellStartS = r.id === "P2" ? x.tS : null;
      } else if (region === "payload") s.payload = r.to as PayloadState;
      else s.radio = r.to as RadioState;
      if (s[region] === before) break;
    }
  }
  return { s, fired, conflicts };
}
// #endregion excerpt:obc-modes

export const thresholdsOf = (p: MissionParameters): Thresholds => ({
  safeEntrySoc: p.operations.safeEntrySoc, recoverySoc: p.operations.recoverySoc, recoveryDwell: p.operations.recoveryDwell, reserveSoc: p.operations.reserveSoc,
});

/** The payload window of the operations plan at time t (simulate.ts's rule, written again here). */
export function payloadWindow(p: MissionParameters, periodS: number, tS: number): { inside: boolean; startS: number } {
  const start = p.operations.payloadPhase * periodS, width = p.operations.payloadDuty * periodS;
  const k = Math.floor((tS - start) / periodS), ws = k * periodS + start;
  return { inside: width > 0 && tS >= ws - 1e-9 && tS < ws + width - 1e-9, startS: ws };
}

export interface ReplayStep { tS: number; s: MachineState; mode: MissionMode; engineMode: MissionMode; fired: string[] }

/** Feeds the engine's own telemetry (time, SOC, contact) through the table, sample by sample, and
 *  compares the table's mode and payload switch with what the engine flew. */
export function replayModes(p: MissionParameters, run: SimulationResult) {
  const th = thresholdsOf(p);
  let s = INITIAL_MACHINE;
  const steps: ReplayStep[] = [];
  let modeMismatches = 0, payloadMismatches = 0, conflicts = 0;
  const fired: Record<string, number> = Object.fromEntries(RULES.map((r) => [r.id, 0]));
  for (const smp of run.samples) {
    if (smp.dt <= 0) continue; // the closing zero-length sample carries no decision
    const st = machineStep(s, { tS: smp.t, soc: smp.soc, contact: smp.contact, window: payloadWindow(p, run.metrics.periodS, smp.t) }, th);
    s = st.s;
    conflicts += st.conflicts.length;
    for (const f of st.fired) fired[f]!++;
    const mode = modeOf(s);
    if (mode !== smp.mode) modeMismatches++;
    if ((s.payload === "on") !== smp.payloadActive) payloadMismatches++;
    steps.push({ tS: smp.t, s, mode, engineMode: smp.mode, fired: st.fired });
  }
  return { steps, modeMismatches, payloadMismatches, conflicts, fired };
}

/** Exhaustive check of the table over every abstract state and a covering set of inputs (each threshold,
 *  just above and below it, both ends; pass or not; window outside, the same, or a new one; dwell held
 *  or not). Counts conflicts and invariant breaches, and checks reachability and the way back. */
export function verifyMachine(th: Thresholds) {
  const cuts = [th.safeEntrySoc, th.reserveSoc, th.recoverySoc];
  const socs = [...new Set([0, 1, ...cuts.flatMap((v) => [v - 1e-6, v, v + 1e-6])])].sort((a, b) => a - b);
  type Abs = { power: PowerState; payload: PayloadState; radio: RadioState; win: boolean };
  const key = (a: Abs) => `${a.power}|${a.payload}|${a.radio}|${a.win ? 1 : 0}`;
  const succ = (a: Abs) => {
    const outs: { a: Abs; conflicts: number }[] = [];
    for (const soc of socs) for (const contact of [false, true]) for (const w of ["outside", "same", "new"] as const) for (const held of [false, true]) {
      if (w === "same" && !a.win) continue;
      if (held && a.power !== "dwell") continue;
      const s0: MachineState = { power: a.power, payload: a.payload, radio: a.radio, dwellStartS: a.power === "dwell" ? 0 : null, windowStartS: a.win ? 0 : null };
      const x: MachineInputs = { tS: held ? th.recoveryDwell : 0, soc, contact, window: { inside: w !== "outside", startS: w === "new" ? 1 : 0 } };
      const r = machineStep(s0, x, th);
      outs.push({ a: { power: r.s.power, payload: r.s.payload, radio: r.s.radio, win: r.s.windowStartS !== null }, conflicts: r.conflicts.length });
    }
    return outs;
  };
  const start: Abs = { power: "ok", payload: "off", radio: "listen", win: false };
  const seen = new Map<string, Abs>([[key(start), start]]);
  const edges = new Map<string, Set<string>>();
  const queue = [start];
  let conflicts = 0, transitionsChecked = 0;
  const breaches: string[] = [];
  while (queue.length) {
    const a = queue.shift()!;
    const set = new Set<string>();
    for (const o of succ(a)) {
      transitionsChecked++;
      conflicts += o.conflicts;
      const k = key(o.a);
      set.add(k);
      if (o.a.power !== "ok" && o.a.payload === "on") breaches.push(`payload on in ${o.a.power}`);
      if (o.a.power !== "ok" && o.a.radio === "downlink") breaches.push(`downlink in ${o.a.power}`);
      if (o.a.power === "ok" && o.a.radio === "beacon") breaches.push("beacon with power OK");
      if (!o.a.win && o.a.payload !== "off") breaches.push("payload not off outside its window");
      if (!seen.has(k)) { seen.set(k, o.a); queue.push(o.a); }
    }
    edges.set(key(a), set);
  }
  // From every reachable state, can the machine get back to the start (power OK, payload off, listening)?
  const back = (from: string) => {
    const vis = new Set([from]), q = [from];
    while (q.length) { const k = q.shift()!; if (k === key(start)) return true; for (const n of edges.get(k) ?? []) if (!vis.has(n)) { vis.add(n); q.push(n); } }
    return false;
  };
  const states = [...seen.values()];
  const deadEnds = [...seen.keys()].filter((k) => !back(k)).length;
  const regionStates = {
    power: new Set(states.map((s) => s.power)).size, payload: new Set(states.map((s) => s.payload)).size, radio: new Set(states.map((s) => s.radio)).size,
  };
  const used = new Set<string>();
  for (const a of states) for (const soc of socs) for (const contact of [false, true]) for (const w of ["outside", "same", "new"] as const) for (const held of [false, true]) {
    if ((w === "same" && !a.win) || (held && a.power !== "dwell")) continue;
    const s0: MachineState = { power: a.power, payload: a.payload, radio: a.radio, dwellStartS: a.power === "dwell" ? 0 : null, windowStartS: a.win ? 0 : null };
    for (const f of machineStep(s0, { tS: held ? th.recoveryDwell : 0, soc, contact, window: { inside: w !== "outside", startS: w === "new" ? 1 : 0 } }, th).fired) used.add(f);
  }
  return { reachable: states.length, regionStates, transitionsChecked, conflicts, breaches: [...new Set(breaches)], deadEnds, rulesNeverFired: RULES.map((r) => r.id).filter((id) => !used.has(id)) };
}

/* ================================================================== who decides */

export interface Decider { id: string; who: string; decides: string; timeS: number; how: string }

/** How fast each layer of authority acts: the load switch, the scheduler, the mode manager, the ground. */
export function decisionLadder(p: MissionParameters, tasks: readonly TaskSpec[] = OBC_TASKS): Decider[] {
  const rta = responseTimes(tasks, "inheritance");
  const hk = tasks.find((k) => k.id === "hk")!, adcs = tasks.find((k) => k.id === "adcs")!;
  const passGap = p.operations.passesPerDay > 0 ? 86400 / p.operations.passesPerDay - p.operations.passDuration : Infinity;
  return [
    { id: "switch", who: "Load switch (EPS)", decides: "cuts a load drawing too much current", timeS: LOAD_SWITCHES.LSW3.faultDelayS, how: "fault delay of the payload channel, LSW3 (lesson 19)" },
    { id: "scheduler", who: "Scheduler (OBC)", decides: "which task runs now", timeS: rta.find((r) => r.id === "adcs")!.R / 1e6, how: `worst response of the ${adcs.periodUs / 1e6} s ADCS loop, response-time analysis` },
    { id: "modes", who: "Mode manager (OBC)", decides: "payload off, safe mode", timeS: (hk.periodUs + rta.find((r) => r.id === "hk")!.R) / 1e6, how: "housekeeping period + its worst response" },
    { id: "dwell", who: "Mode manager (OBC)", decides: "leaves safe mode", timeS: p.operations.recoveryDwell, how: "recovery dwell of the operations plan" },
    { id: "ground", who: "Operators (ground)", decides: "anything else", timeS: passGap, how: `longest wait for the next of ${p.operations.passesPerDay} passes a day` },
  ];
}
