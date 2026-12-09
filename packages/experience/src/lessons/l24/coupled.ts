import { trackOperation } from "../../../../analytics/src";
// Study 24's runs: one day of the engine and the battery-split body network stepped together
// (thermal-coupled.ts), summarised to what the page draws, and run in Web Workers so the page never
// waits on them (a day takes a few hundred milliseconds). The same functions run on the main thread
// when workers are unavailable, and in the tests.
import { applyOverrides, scenarioParameters, simulate, type AttitudeMode, type MissionParameters, type Sample } from "@cubetwin/core";
import { COUPLED_NODES, DEFAULT_COUPLING, OPEN_LOOPS, pvTemperatureFactor, runCoupled, type CoupledNodeId, type CoupledRun, type CouplingSpec } from "../../../../core/src/thermal-coupled";

export const BASE = scenarioParameters("nominal");
/** The heater's thermostat band: off this far above its on threshold (the engine's own 0 / 3 °C). */
export const HYSTERESIS_K = BASE.thermal.heaterOffAbove - BASE.thermal.heaterOnBelow;
const LONG_FACES = ["+X", "-X", "+Y", "-Y"] as const;

export interface Loops { pvTemperature: boolean; heaterOnBattery: boolean; batteryResistance: boolean }
export const ALL_OPEN: Loops = { ...OPEN_LOOPS };
export const ALL_CLOSED: Loops = { pvTemperature: true, heaterOnBattery: true, batteryResistance: true };
export interface Setup { attitude: AttitudeMode; setC: number; heaterW: number; mountWPerK: number; loops: Loops }

export const setupParams = (s: Setup): MissionParameters => applyOverrides(BASE, {
  operations: { attitude: s.attitude },
  thermal: { heaterEnabled: true, heaterPower: s.heaterW, heaterOnBelow: s.setC, heaterOffAbove: s.setC + HYSTERESIS_K },
});
export const setupSpec = (s: Setup): CouplingSpec => ({ ...DEFAULT_COUPLING, batteryMountWPerK: s.mountWPerK, ...s.loops });
/** A stable key: the same setup always gives the same string. */
export const setupKey = (s: Setup) => [s.attitude, s.setC, s.heaterW, s.mountWPerK, +s.loops.pvTemperature, +s.loops.heaterOnBattery, +s.loops.batteryResistance].join("|");

export interface Summary {
  key: string;
  /** Record times, s (every 60 s over the day). */
  t: number[];
  T: Record<CoupledNodeId, number[]>;
  /** The engine's one node at the record times, K (what the thermostat reads when its loop is open). */
  engineK: number[];
  soc: number[]; pvW: number[]; heaterW: number[]; batteryW: number[]; loadW: number[];
  /** Each long face's cell factor and output at the record times (the factor is 1 with the loop open). */
  face: Record<(typeof LONG_FACES)[number], { k: number[]; w: number[] }>;
  extraOhm: number[];
  shadow: [number, number][]; safe: [number, number][]; heater: [number, number][];
  ledger: CoupledRun["ledger"];
  energy: { pvJ: number; heaterJ: number; batteryHeatJ: number; curtailedJ: number; unmetJ: number; servedJ: number; busJ: number; loadDemandJ: number; electricalResidualJ: number; heatIdentityMaxRelError: number };
  metrics: { minSoc: number; finalSoc: number; timeInSafeS: number; safeEntries: number; heaterDuty: number; periodS: number };
  /** Mean of (battery power / nominal voltage)² over the day, A²: the current the resistance loop works with. */
  meanI2: number;
  /** The cells' temperature weighted by the energy they produced, K. */
  cellTempK: number;
  /** Energy-weighted factor on the cells (their temperature against 28 °C): what the loop gives or takes, to first order. */
  cellGain: number;
  /** Battery and inside: day minimum and maximum, K. */
  battery: { min: number; max: number; mean: number }; inside: { min: number; max: number; mean: number };
  capacity: Record<CoupledNodeId, number>;
  batteryMassG: number;
  elapsedMs: number;
}

const intervals = (s: readonly Sample[], on: (x: Sample) => boolean): [number, number][] => {
  const out: [number, number][] = [];
  let a: number | null = null;
  for (const x of s) {
    if (on(x) && a === null) a = x.t;
    if (!on(x) && a !== null) { out.push([a, x.t]); a = null; }
  }
  const last = s.at(-1);
  if (a !== null && last) out.push([a, last.t + last.dt]);
  return out;
};
const range = (v: readonly number[]) => ({ min: Math.min(...v), max: Math.max(...v), mean: v.reduce((x, y) => x + y, 0) / v.length });

/** A coupled day, reduced to what the study draws and states. */
export function summarise(c: CoupledRun, key: string, loops: Loops, elapsedMs = 0): Summary {
  const s = c.run.samples, p = c.run.params;
  // the sample in force at each record time
  const at: Sample[] = [];
  let j = 0;
  for (const t of c.t) {
    while (j < s.length - 1 && s[j + 1]!.t <= t + 1e-9) j++;
    at.push(s[j]!);
  }
  const heaterOf = (x: Sample) => (x.heaterOn ? p.thermal.heaterPower * (x.servedW / Math.max(x.loadW, 1e-300)) : 0);
  const face = Object.fromEntries(LONG_FACES.map((f) => {
    const fi = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"].indexOf(f);
    return [f, { k: c.pvFactor[f].slice(), w: at.map((x) => x.pvPerFaceW[fi]!) }];
  })) as Summary["face"];
  // the cells' energy-weighted temperature, and the factor that temperature gives them
  let e = 0, eT = 0, e0 = 0, ek = 0;
  c.t.forEach((_, i) => LONG_FACES.forEach((f) => {
    const w = face[f].w[i]!; if (!(w > 0)) return;
    const k = loops.pvTemperature ? face[f].k[i]! : pvTemperatureFactor(c.T[f][i]! - 273.15);
    const w0 = loops.pvTemperature ? w / k : w;
    e += w; eT += w * c.T[f][i]!; e0 += w0; ek += w0 * k;
  }));
  let i2 = 0, dur = 0;
  for (const x of s) { const a = (x.chargeW + x.dischargeW) / p.battery.nominalVoltage; i2 += a * a * x.dt; dur += x.dt; }
  const L = c.run.ledger, m = c.run.metrics;
  return {
    key, t: c.t.slice(), T: Object.fromEntries(COUPLED_NODES.map((n) => [n, c.T[n].slice()])) as Summary["T"],
    engineK: at.map((x) => x.temperatureK),
    soc: at.map((x) => x.soc), pvW: at.map((x) => x.pvW), heaterW: at.map(heaterOf), batteryW: at.map((x) => x.batteryHeatW + heaterOf(x)), loadW: at.map((x) => x.servedW),
    face, extraOhm: c.extraOhm.slice(),
    shadow: intervals(s, (x) => x.shadow), safe: intervals(s, (x) => x.mode === "safe"), heater: intervals(s, (x) => x.heaterOn),
    ledger: { ...c.ledger },
    energy: { pvJ: L.pvJ, heaterJ: L.heaterJ, batteryHeatJ: L.batteryHeatJ, curtailedJ: L.curtailedJ, unmetJ: L.unmetJ, servedJ: L.servedJ, busJ: L.busJ, loadDemandJ: L.loadDemandJ, electricalResidualJ: L.electricalResidualJ, heatIdentityMaxRelError: L.heatIdentityMaxRelError },
    metrics: { minSoc: m.minSoc, finalSoc: m.finalSoc, timeInSafeS: m.timeInSafeS, safeEntries: m.safeEntries, heaterDuty: m.heaterDuty, periodS: m.periodS },
    meanI2: i2 / Math.max(dur, 1e-9),
    cellTempK: e > 0 ? eT / e : NaN, cellGain: e0 > 0 ? ek / e0 : 1,
    battery: range(c.T.battery), inside: range(c.T.inside),
    capacity: { ...c.model.capacity }, batteryMassG: c.model.batteryMassG,
    elapsedMs,
  };
}

export type Job =
  | { kind: "run"; setup: Setup; dtS?: number }
  | { kind: "identity"; setup: Setup }
  | { kind: "halving"; setup: Setup };
export interface IdentityResult { samples: number; maxEnergyDiffJ: number; maxTempDiffK: number; heaterMismatches: number; maxNodeGapK: number }
export interface HalvingResult { nodeDiffK: number; heaterJ: [number, number]; batteryMin: [number, number]; batteryMax: [number, number]; switching: boolean }

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** One job, start to finish (in a worker, or on the main thread as a fallback). */
export function runJob(job: Job): Summary | IdentityResult | HalvingResult {
  const p = setupParams(job.setup), spec = setupSpec(job.setup);
  if (job.kind === "run") {
    const t0 = now();
    const c = runCoupled(p, spec, { dtS: job.dtS ?? 20 });
    return summarise(c, setupKey(job.setup), job.setup.loops, now() - t0);
  }
  if (job.kind === "identity") {
    // every loop open: the engine's run must be simulate's own, bit for bit; with the battery welded to
    // the inside, the battery node must ride on the inside node
    const alone = simulate(p);
    const c = runCoupled(p, { ...spec, ...OPEN_LOOPS, batteryMountWPerK: 1e4 }, { dtS: 20 });
    let dE = 0, dT = 0, mis = 0;
    alone.samples.forEach((x, i) => {
      const y = c.run.samples[i];
      if (!y) { mis++; return; }
      dE = Math.max(dE, Math.abs(x.energyJ - y.energyJ)); dT = Math.max(dT, Math.abs(x.temperatureK - y.temperatureK));
      if (x.heaterOn !== y.heaterOn) mis++;
    });
    if (alone.samples.length !== c.run.samples.length) mis++;
    const gap = Math.max(...c.T.battery.map((x, i) => Math.abs(x - c.T.inside[i]!)));
    return { samples: alone.samples.length, maxEnergyDiffJ: dE, maxTempDiffK: dT, heaterMismatches: mis, maxNodeGapK: gap };
  }
  // halving: the engine's step and the network's, both halved. A thermostat is a switch, so with
  // the heater switching compare what it does (energy, the battery's range), not when.
  const a = runCoupled(p, spec, { dtS: 10 });
  const b = runCoupled(applyOverrides(p, { simulation: { step: p.simulation.step / 2 } }), spec, { dtS: 5 });
  let d = 0;
  for (const n of COUPLED_NODES) a.T[n].forEach((x, i) => { d = Math.max(d, Math.abs(x - b.T[n][i]!)); });
  return {
    nodeDiffK: d, heaterJ: [a.run.ledger.heaterJ, b.run.ledger.heaterJ],
    batteryMin: [Math.min(...a.T.battery), Math.min(...b.T.battery)], batteryMax: [Math.max(...a.T.battery), Math.max(...b.T.battery)],
    switching: a.run.ledger.heaterJ > 0 || a.run.metrics.safeEntries > 0,
  };
}

// ---- the worker pool ----------------------------------------------------------------------------
interface Slot { w: Worker; jobs: number; dead: boolean }
let pool: Slot[] | null | undefined;
let seq = 0;
const pending = new Map<number, { resolve: (r: unknown) => void; fallback: () => void; slot: Slot }>();
const cache = new Map<string, Promise<unknown>>();
const CACHE_MAX = 48;

function getPool(): Slot[] | null {
  if (pool !== undefined) return pool;
  if (typeof window === "undefined" || typeof Worker === "undefined") return (pool = null);
  const size = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  try {
    pool = Array.from({ length: size }, () => {
      const slot: Slot = { w: new Worker(new URL("./coupled.worker.ts", import.meta.url), { type: "module" }), jobs: 0, dead: false };
      slot.w.onmessage = (e: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
        const cb = pending.get(e.data.id);
        pending.delete(e.data.id);
        if (!cb) return;
        cb.slot.jobs--;
        if (e.data.result !== undefined) cb.resolve(e.data.result);
        else cb.fallback();
      };
      slot.w.onerror = () => {
        slot.dead = true;
        for (const [id, cb] of pending) if (cb.slot === slot) { pending.delete(id); cb.fallback(); }
      };
      return slot;
    });
  } catch {
    pool = null;
  }
  return pool;
}

export const jobKey = (j: Job) => `${j.kind}|${setupKey(j.setup)}|${j.kind === "run" ? j.dtS ?? 20 : ""}`;

/** Runs (or reuses) a job; results are cached by the job's key. */
export function submit<T extends Summary | IdentityResult | HalvingResult>(job: Job): Promise<T> {
  const key = jobKey(job);
  const hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit as Promise<T>; }
  const local = () => new Promise<unknown>((resolve, reject) => setTimeout(() => { try { resolve(runJob(job)); } catch (err) { reject(err); } }, 0));
  const live = getPool()?.filter((x) => !x.dead) ?? [];
  const slot = live.length ? live.reduce((a, b) => (b.jobs < a.jobs ? b : a)) : null;
  const p = trackOperation(() => slot
    ? new Promise<unknown>((resolve, reject) => {
        const id = ++seq;
        const fallback = () => { local().then(resolve, reject); };
        pending.set(id, { resolve, fallback, slot });
        slot.jobs++;
        slot.w.postMessage({ id, job });
        setTimeout(() => { if (pending.has(id)) { pending.delete(id); slot.jobs--; fallback(); } }, 30_000);
      })
    : local(), "coupled-thermal");
  cache.set(key, p);
  p.catch(() => cache.delete(key));
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return p as Promise<T>;
}
