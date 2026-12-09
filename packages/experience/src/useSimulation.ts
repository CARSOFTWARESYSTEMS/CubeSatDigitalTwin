"use client";
import { trackOperation } from "../../analytics/src";
// Runs the engine in a Web Worker (main thread fallback) and caches results by
// their parameters, so slides and lessons share runs and never block rendering.
// The cache is bounded by the number of stored samples (a 14-day run holds about
// 122,000), not by the number of runs.
import { useEffect, useState } from "react";
import { scenarioParameters, simulate, type MissionParameters, type SimulationResult } from "@cubetwin/core";
import { decimate, type RunResult } from "./decimate";

const SAMPLE_BUDGET = 400_000;
const cache = new Map<string, { p: Promise<RunResult>; samples: number }>();
let seq = 0;
const pending = new Map<number, { resolve: (r: RunResult) => void; fallback: () => void; slot: Slot }>();

/** A small pool of workers so comparison runs (four simulations) execute in parallel. */
interface Slot { w: Worker; jobs: number; dead: boolean }
let pool: Slot[] | null | undefined;

function getPool(): Slot[] | null {
  if (pool !== undefined) return pool;
  const size = Math.max(1, Math.min(4, (typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 2 : 2) - 1));
  try {
    pool = Array.from({ length: size }, () => {
      const slot: Slot = { w: new Worker(new URL("./simulation.worker.ts", import.meta.url), { type: "module" }), jobs: 0, dead: false };
      slot.w.onmessage = (e: MessageEvent<{ id: number; result?: RunResult; error?: string }>) => {
        const cb = pending.get(e.data.id);
        pending.delete(e.data.id);
        if (!cb) return;
        cb.slot.jobs--;
        if (e.data.result) cb.resolve(e.data.result);
        else cb.fallback(); // the worker reported an error: run on the main thread, which throws the same error visibly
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

function pickSlot(): Slot | null {
  const live = getPool()?.filter((s) => !s.dead) ?? [];
  if (!live.length) return null;
  return live.reduce((a, b) => (b.jobs < a.jobs ? b : a));
}

function evict() {
  let total = 0;
  for (const v of cache.values()) total += v.samples;
  for (const [k, v] of cache) {
    if (total <= SAMPLE_BUDGET || cache.size <= 1) break;
    cache.delete(k);
    total -= v.samples;
  }
}

/** Runs (or reuses) a simulation. `stride` > 1 keeps every stride-th sample for charts (see decimate). */
export function runSimulation(params: MissionParameters, stride = 1): Promise<RunResult> {
  const key = `${stride}|${JSON.stringify(params)}`;
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key); // refresh recency
    cache.set(key, hit);
    return hit.p;
  }
  const local = () => decimate(simulate(params), stride);
  const slot = typeof window !== "undefined" ? pickSlot() : null;
  const p = trackOperation(() => slot
    ? new Promise<RunResult>((resolve, reject) => {
        const id = ++seq;
        const fallback = () => { try { resolve(local()); } catch (err) { reject(err); } };
        pending.set(id, { resolve, fallback, slot });
        slot.jobs++;
        slot.w.postMessage({ id, params, stride });
        // Fallback if the worker never answers (e.g. blocked by a CSP). Long runs get more time.
        const wait = 8000 + params.simulation.duration / 86400 * 4000;
        setTimeout(() => { if (pending.has(id)) { pending.delete(id); slot.jobs--; fallback(); } }, wait);
      })
    : new Promise<RunResult>((resolve) => resolve(local())), "mission-l1");
  const entry = { p, samples: Math.ceil(params.simulation.duration / params.simulation.step / Math.max(1, stride)) };
  cache.set(key, entry);
  p.then((r) => { entry.samples = r.samples.length; evict(); }, () => cache.delete(key));
  evict();
  return p;
}

export function useSimulation(params: MissionParameters | null): SimulationResult | null {
  const [result, setResult] = useState<SimulationResult | null>(null);
  const key = params ? JSON.stringify(params) : "";
  useEffect(() => {
    if (!params) return;
    let alive = true;
    runSimulation(params).then((r) => { if (alive) setResult(r); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return result;
}

export function useScenario(id: string, extra: Record<string, Record<string, unknown>> = {}) {
  const key = id + JSON.stringify(extra);
  const [params] = useState(() => new Map<string, MissionParameters>());
  if (!params.has(key)) params.set(key, scenarioParameters(id, extra));
  return useSimulation(params.get(key)!);
}
