"use client";
import { trackEvent } from "../../../analytics/src";
// Interactive-laboratory controls shared by every lesson (master brief §13):
// play, pause, reset, step forward, timeline scrubbing and simulation speed.
//
// Playback time and simulation time are separate: the engine computes a complete trajectory
// first (deterministic, worker-backed); playback only chooses which stored instant to show.
// Changing the speed therefore never changes a physical result, only how fast the stored
// trajectory is replayed. Reduced motion: playback does not start on its own.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import type { SimulationResult } from "@cubetwin/core";
import { Icon } from "../design/icons";

export const SPEEDS = [30, 60, 120, 300] as const; // simulated seconds per real second

/** A replay clock over [0, end] seconds of simulation time. */
export function usePlayback(end: number, opts: { initial?: number; speed?: number; autoplay?: boolean; loop?: boolean } = {}) {
  const [t, setT] = useState(opts.initial ?? 0);
  const [playing, setPlaying] = useState(!!opts.autoplay);
  const [speed, setSpeed] = useState<number>(opts.speed ?? 120);
  const endRef = useRef(end);
  useEffect(() => { endRef.current = end; }, [end]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); // a background tab never jumps
      last = now;
      setT((x) => {
        const y = x + dt * speed;
        if (y <= endRef.current) return y;
        if (opts.loop !== false) return 0;
        setPlaying(false);
        return endRef.current;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, opts.loop]);
  return { t: Math.min(t, end), setT, playing, setPlaying, speed, setSpeed };
}

/** Eclipse intervals of a run, in seconds. */
export function eclipseBands(r: SimulationResult | null): { from: number; to: number }[] {
  if (!r) return [];
  const out: { from: number; to: number }[] = [];
  let s0: number | null = null;
  for (const s of r.samples) {
    if (s.shadow && s0 === null) s0 = s.t;
    if (!s.shadow && s0 !== null) { out.push({ from: s0, to: s.t }); s0 = null; }
  }
  if (s0 !== null) out.push({ from: s0, to: r.samples.at(-1)!.t });
  return out;
}

/** The common timeline dock: play/pause, step, reset, scrubber with eclipse bands, speed. */
export function Timeline({ t, end, setT, playing, setPlaying, speed, setSpeed, bands, step = 60, label = "Simulation time", reducedMotion, speeds = SPEEDS, format, after }: {
  t: number; end: number; setT: (t: number) => void; playing: boolean; setPlaying: (p: boolean) => void; speed: number; setSpeed: (s: number) => void;
  bands?: { from: number; to: number }[]; step?: number; label?: string; reducedMotion?: boolean;
  /** Playback speeds offered (simulated seconds per second); long runs pass faster ones. */
  speeds?: readonly number[];
  /** Time label (default T+ minutes). */
  format?: (t: number) => string;
  /** Extra controls at the end of the dock, after the speed (e.g. the stage's full-screen button). */
  after?: ReactNode;
}) {
  const fill = `${(t / (end || 1)) * 100}%`;
  return (
    <div className="ct-dock ct-glass strong" role="group" aria-label={`${label} controls`}>
      <button data-analytics-id="lab-button-1" data-analytics-event="feature_use" type="button" className="ct-icon-btn" onClick={() => { trackEvent(playing ? "simulation_pause" : "simulation_resume", { simulation_type: "playback" }); setPlaying(!playing); }} aria-label={playing ? "Pause" : "Play"} aria-pressed={playing} title={reducedMotion ? "Reduced motion: playback starts only on request" : undefined}>
        {playing ? <Icon.Pause /> : <Icon.Play />}
      </button>
      <button data-analytics-id="lab-button-2" data-analytics-event="feature_use" type="button" className="ct-icon-btn" onClick={() => { setPlaying(false); setT(Math.min(end, t + step)); }} aria-label={`Step forward ${step} s`}><Icon.Step /></button>
      <button data-analytics-id="lab-button-3" data-analytics-event="feature_use" type="button" className="ct-icon-btn" onClick={() => { trackEvent("simulation_reset", { simulation_type: "playback" }); setPlaying(false); setT(0); }} aria-label="Reset to the start"><Icon.Reset /></button>
      <div className="ct-scrub">
        <div className="ct-scrub-bands" aria-hidden="true">
          {(bands ?? []).map((b, i) => <span key={i} style={{ left: `${(b.from / end) * 100}%`, width: `${Math.max(0.4, ((b.to - b.from) / end) * 100)}%` }} />)}
        </div>
        <input data-analytics-id="lab-input-1" data-analytics-event="parameter_change" className="ct-range" type="range" min={0} max={end} step={1} value={t} aria-label={label} aria-valuetext={`T plus ${(t / 60).toFixed(1)} minutes`}
          onChange={(e) => { setPlaying(false); setT(+e.target.value); }} style={{ ["--ct-fill" as string]: fill }} />
      </div>
      <span className="ct-time" aria-live="off">{format ? format(t) : `T+${(t / 60).toFixed(1)} min`}</span>
      <label className="ct-speed">
        <span className="ct-sr">Playback speed (simulated seconds per second)</span>
        <select data-analytics-id="lab-select-1" data-analytics-event="parameter_change" className="ct-select" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {speeds.map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
      </label>
      {after}
    </div>
  );
}

/** True while the element is on screen (3D stages stop rendering when scrolled away). */
export function useInView<T extends Element>(ref: RefObject<T | null>, margin = "200px"): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(!!e?.isIntersecting), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin]);
  return inView;
}

/** The content size of an element. Lesson diagrams choose a drawing from it (phone, wide band, tall
 *  column) instead of scaling one drawing until its text is unreadable. */
export function useBoxSize<T extends Element>(initial = { w: 720, h: 560 }) {
  const ref = useRef<T | null>(null);
  const [box, setBox] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => { if (e && e.contentRect.width > 0) setBox({ w: e.contentRect.width, h: e.contentRect.height }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

/** The diagram layout for a box: phone (narrow), wide (a short band, e.g. tablets) or tall. */
export type DiagramLayout = "phone" | "wide" | "tall";
export function diagramLayout(w: number, h: number): DiagramLayout {
  return w < 520 ? "phone" : w / Math.max(1, h) > 1.7 ? "wide" : "tall";
}
/** " zoom" when a drawing of W × H is shown below 0.9× in this box: its type is then set 15 % larger. */
export function diagramZoom(box: { w: number; h: number }, W: number, H: number): string {
  return Math.min(box.w / W, box.h / H) < 0.9 ? " zoom" : "";
}

/* ------------------------------------------------------------------ clock store (per-frame time without re-rendering the page)
   A lesson owns many components but only a few show the current instant. The replay time lives
   in this small store; components that need it subscribe with useClockTime, so a playing timeline
   re-renders the 3D view, its HUD and the live readouts, never the whole lesson. */
export interface Clock { get(): number; set(t: number): void; subscribe(cb: () => void): () => void }

export function createClock(initial = 0): Clock {
  let t = initial;
  const ls = new Set<() => void>();
  return { get: () => t, set: (v) => { if (v !== t) { t = v; ls.forEach((l) => l()); } }, subscribe: (cb) => { ls.add(cb); return () => { ls.delete(cb); }; } };
}

/** The current time of a clock (re-renders the caller only). */
export function useClockTime(clock: Clock): number {
  return useSyncExternalStore(clock.subscribe, clock.get, clock.get);
}

/** Like usePlayback, but the time lives in a Clock: the owner re-renders only on play, pause and speed changes. */
export function usePlaybackClock(end: number, opts: { initial?: number; speed?: number; autoplay?: boolean; loop?: boolean } = {}) {
  const [clock] = useState(() => createClock(opts.initial ?? 0));
  const [playing, setPlaying] = useState(!!opts.autoplay);
  const [speed, setSpeed] = useState<number>(opts.speed ?? 120);
  const endRef = useRef(end);
  useEffect(() => { endRef.current = end; if (clock.get() > end) clock.set(end); }, [end, clock]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const y = clock.get() + dt * speed;
      if (y <= endRef.current) clock.set(y);
      else if (opts.loop !== false) clock.set(0);
      else { clock.set(endRef.current); setPlaying(false); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, clock, opts.loop]);
  return { clock, end, playing, setPlaying, speed, setSpeed };
}

/** The timeline dock bound to a clock. */
export function ClockTimeline({ pb, bands, step, label, reducedMotion, speeds, format, after }: {
  pb: ReturnType<typeof usePlaybackClock>; bands?: { from: number; to: number }[]; step?: number; label?: string; reducedMotion?: boolean; speeds?: readonly number[]; format?: (t: number) => string;
  /** Extra controls at the end of the dock (e.g. the stage's full-screen button). */
  after?: ReactNode;
}) {
  const t = useClockTime(pb.clock);
  return <Timeline t={Math.min(t, pb.end)} end={pb.end} setT={pb.clock.set} playing={pb.playing} setPlaying={pb.setPlaying} speed={pb.speed} setSpeed={pb.setSpeed} bands={bands} step={step} label={label} reducedMotion={reducedMotion} speeds={speeds} format={format} after={after} />;
}
