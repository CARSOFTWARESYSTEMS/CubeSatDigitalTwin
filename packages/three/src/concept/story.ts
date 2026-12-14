// The results behind the film's recurring story, computed by packages/experience/src/concept/data.ts with CubeTwin's own
// engine. Time is counted in orbits: x = 0 is the start of a steady orbit of the reference mission.
import type { CinemaData } from "../cinema/stage";
import { clamp01, lerp } from "../cinema/timeline";
import type { Valley } from "./valley-field";

/** Evenly spaced samples of one run. */
export interface Trace { x0: number; dx: number; soc: number[]; tempC: number[]; pvW: number[]; loadW: number[]; /** 1 in eclipse, while the payload works, during a contact, in safe mode, heater on. */ shadow: number[]; payload: number[]; contact: number[]; safe: number[]; heater: number[] }
export type TraceKey = Exclude<keyof Trace, "x0" | "dx">;
export interface Hypothesis { id: "sun" | "age" | "cold" | "sensor" | "load"; trace: Trace; /** Root-mean-square distance to the received values, in points of charge. */ rms: number }
export interface Option { id: "nothing" | "reduce" | "safe"; trace: Trace; minSoc: number }
export interface Story {
  /** Values of the first contact: what the model predicts, and simulated telemetry. */
  hello: { name: string; unit: string; digits: number; predicted: number; received: number }[];
  periodS: number;
  /** Mission time of x = 0 in the nominal run. */
  startS: number;
  reserve: number; safeSoc: number;
  /** The unexpected load, W, and the orbit at which it begins. */
  extraW: number; onset: number;
  expected: Trace; drain: Trace;
  /** The drain run carried on with nothing done. */
  received: { x: number; soc: number }[]; now: number;
  hypotheses: Hypothesis[];
  /** Orbit at which the options begin. */
  act: number; options: Option[];
  rehearsal: { cold: Trace; panel: Trace; panelFactor: number };
  trade: { payloadW: number; balanceWh: number; minSoc: number; meanLoadW: number }[];
  limits: { sunMin: number; eclipseMin: number; passMin: number; passesPerDay: number; massKg: number };
}
export interface FilmData extends CinemaData { story: Story; valley: Valley }

export function valueAt(tr: Trace, key: TraceKey, x: number): number {
  const a = tr[key], i = Math.max(0, Math.min(a.length - 1.0001, (x - tr.x0) / tr.dx)), k = Math.floor(i);
  return lerp(a[k]!, a[Math.min(a.length - 1, k + 1)]!, i - k);
}
export const endOf = (tr: Trace) => tr.x0 + tr.dx * (tr.soc.length - 1);
/** Mission time, s, of a moment of the story. */
export const missionS = (s: Story, x: number) => s.startS + x * s.periodS;
export const progress = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
