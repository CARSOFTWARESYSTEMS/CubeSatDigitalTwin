"use client";
// Words and drawings over the film. They are page elements, so they stay crisp at any size, and they move only when the
// canvas has drawn a frame: the film's clock is the one time that everything follows.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { Vector3 } from "three";
import type { FilmFrame } from "../../../three/src/concept/FilmCanvas";
import { seg } from "../../../three/src/cinema/timeline";

export type FrameFn = (f: FilmFrame) => void;
export class FrameBus {
  private readonly fns = new Set<FrameFn>();
  last: FilmFrame | null = null;
  emit = (f: FilmFrame) => { this.last = f; this.fns.forEach((x) => x(f)); };
  on(fn: FrameFn) { this.fns.add(fn); return () => { this.fns.delete(fn); }; }
}
export const BusContext = createContext<FrameBus>(new FrameBus());
/** Calls `fn` with every drawn frame, and once with the last one when the element appears. */
export function useFrames(n: number, fn: FrameFn) {
  const bus = useContext(BusContext), ref = useRef(fn);
  useLayoutEffect(() => { ref.current = fn; });
  useEffect(() => { const f: FrameFn = (x) => { if (x.n === n) ref.current(x); }; if (bus.last) f(bus.last); return bus.on(f); }, [bus, n]);
}

export const show = (e: HTMLElement | SVGElement | null, a: number) => { if (!e) return; e.style.opacity = a < 0.002 ? "0" : a > 0.998 ? "1" : a.toFixed(3); e.style.visibility = a < 0.002 ? "hidden" : "visible"; };
/** In at `a`, out at `b`. */
export const during = (t: number, a: number, b = 1e9, rise = 0.8, fall = 0.5) => seg(t, a, a + rise) * (b > 1e8 ? 1 : 1 - seg(t, b - fall, b));

/** Something that appears at `a`, rising a little, and leaves at `b`. */
export function At({ n, a, b, rise = 14, as: Tag = "div", className, style, children }: { n: number; a: number; b?: number; rise?: number; as?: "div" | "span" | "p"; className?: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useFrames(n, (f) => { const e = ref.current; if (!e) return; const k = seg(f.t, a, a + 0.9), o = during(f.t, a, b, 0.75); show(e, o); e.style.transform = rise && k < 1 ? `translate3d(0, ${((1 - k) * rise * f.u).toFixed(2)}px, 0)` : "none"; });
  return <Tag ref={ref as never} className={className} style={{ ...style, opacity: 0 }}>{children}</Tag>;
}

const P = { x: 0, y: 0, on: false };
/** A point of the picture in CSS pixels; `on` is false behind the camera. */
export function project(f: FilmFrame, v: Vector3) { v.project(f.stage.camera); P.x = (v.x * 0.5 + 0.5) * f.W; P.y = (0.5 - v.y * 0.5) * f.H; P.on = v.z < 1 && v.z > -1; return P; }
