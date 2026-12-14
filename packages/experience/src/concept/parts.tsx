"use client";
// The film's few drawing elements: a name with a line to the thing it names, a battery chart of engine runs, and a short
// row of steps. Sizes are stage units (u); positions are measured from the middle of the screen.
import { useId, useRef, type ReactNode } from "react";
import { Vector3 } from "three";
import type { PartKey } from "../../../three/src/cinema/craft";
import type { FilmFrame } from "../../../three/src/concept/FilmCanvas";
import { seg, type V3 } from "../../../three/src/cinema/timeline";
import type { Trace } from "../../../three/src/concept/story";
import { MARKS } from "../../../three/src/concept/reach";
import { during, project, show, useFrames } from "./frames";

const P = new Vector3();
/** A point on the spacecraft (body frame, mm), moving with the assembly it belongs to. */
export const at = (p: V3, part?: PartKey) => (f: FilmFrame) => { const o = part ? f.stage.craft.state.offset[part] : [0, 0, 0]; return f.stage.craft.toWorld([p[0] + o[0]!, p[1] + o[1]!, p[2] + o[2]!], P); };

/** A point that the scene itself names with every frame (reach.ts). */
export const mark = (name: string) => () => { const m = MARKS[name]; return m ? P.set(m[0], m[1], m[2]) : P.set(0, 0, 1e9); };

export interface LabelProps {
  n: number; children: ReactNode; small?: ReactNode;
  /** In and out, scene seconds. */
  a: number; b?: number;
  /** The point it names; without one the label stands alone. */
  at?: (f: FilmFrame) => Vector3;
  /** Place of the words on a wide and on a tall screen, u from the middle (right, down). */
  x: number; y: number; tx?: number; ty?: number;
  /** Which side of the words the line leaves from: the words are aligned to the other side. */
  side?: "left" | "right" | "mid";
  /** The side on a tall screen. */
  tside?: "left" | "right" | "mid";
  colour?: string; line?: boolean; size?: number;
}
export function Label({ n, children, small, a, b, at, x, y, tx, ty, side: wide = "left", tside, colour, line = true, size }: LabelProps) {
  const el = useRef<HTMLDivElement>(null), path = useRef<SVGPathElement>(null), dot = useRef<SVGCircleElement>(null);
  useFrames(n, (f) => {
    const k = during(f.t, a, b, 0.7, 0.4), e = el.current!; show(e, k); if (path.current) path.current.style.opacity = dot.current!.style.opacity = "0"; if (k < 0.002) return;
    const side = f.tall ? tside ?? wide : wide, half = e.offsetWidth, from = side === "mid" ? half / 2 : side === "left" ? 0 : half, gap = 14 * f.u, X = Math.max(gap + from, Math.min(f.W - gap - (half - from), f.W / 2 + (f.tall ? tx ?? x * 0.3 : x) * f.u)), Y = f.H / 2 + (f.tall ? ty ?? y : y) * f.u, rise = (1 - seg(f.t, a, a + 0.8)) * 10 * f.u;
    e.style.transform = `translate(${X.toFixed(1)}px, ${(Y + rise).toFixed(1)}px) translate(${side === "mid" ? "-50%" : side === "left" ? "0" : "-100%"}, -50%)`;
    if (!at || !line || !path.current) return;
    const q = project(f, at(f)); if (!q.on) return;
    const far = side === "mid" ? 0 : side === "left" ? -14 : 14, sx = X + far * f.u, sy = side === "mid" ? Y + (q.y < Y ? -26 : 26) * f.u : Y, bend = side === "mid" ? sx : sx + Math.sign(far) * 30 * f.u, go = seg(f.t, a + 0.1, a + 0.9);
    path.current.setAttribute("d", `M${sx.toFixed(1)} ${sy.toFixed(1)}L${bend.toFixed(1)} ${sy.toFixed(1)}L${q.x.toFixed(1)} ${q.y.toFixed(1)}`); path.current.style.strokeDasharray = go >= 1 ? "none" : `${go} 1`; path.current.style.opacity = (0.6 * k).toFixed(3);
    dot.current!.setAttribute("transform", `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) scale(${f.u.toFixed(3)})`); dot.current!.style.opacity = (k * seg(f.t, a + 0.6, a + 0.95)).toFixed(3);
  });
  return (
    <>
      {at && line && <svg className="cd-fill" aria-hidden="true"><path ref={path} pathLength={1} fill="none" stroke={colour ?? "#a9cdec"} strokeWidth="1.3" style={{ opacity: 0 }} /><circle ref={dot} r="3.6" fill={colour ?? "#eaf5ff"} stroke="#04080f" strokeWidth="1.2" style={{ opacity: 0 }} /></svg>}
      <div ref={el} className="cd-label" style={{ textAlign: wide === "right" ? "right" : wide === "mid" ? "center" : "left", ...(colour ? { color: colour } : {}), ...(size ? { fontSize: `calc(${size} * var(--u))` } : {}) }}>{children}{small && <small>{small}</small>}</div>
    </>
  );
}

export interface Line { id: string; trace: Trace; colour: string; width?: number; dash?: string; /** Part of the run that is drawn at scene time t: [from, to] in orbits. */ span: (t: number) => readonly [number, number]; /** Strength, 0–1. */ k?: (t: number) => number; name?: string; /** Where the name stands: orbit and state of charge. */ nameAt?: readonly [number, number]; nameFrom?: number; head?: boolean }
const CW = 1000, CH = 300;
/**
 * State of charge over orbits. Dark bands are the engine's eclipses. Every line is a run of the engine; the dots, where
 * there are any, are simulated telemetry.
 */
export function Chart({ n, a, b, x, y, lines, dots, limits = [], from, className = "", children, bands }: {
  n: number; a: number; b?: number; x: readonly [number, number]; y: readonly [number, number]; lines: readonly Line[];
  dots?: { data: readonly { x: number; soc: number }[]; to: (t: number) => number; colour?: string };
  limits?: readonly { soc: number; name: string; from?: number; end?: boolean }[]; from?: readonly [string, string]; className?: string; children?: ReactNode; bands: Trace;
}) {
  const id = useId(), root = useRef<HTMLDivElement>(null), clips = useRef<(SVGRectElement | null)[]>([]), paths = useRef<(SVGPathElement | null)[]>([]), heads = useRef<(HTMLElement | null)[]>([]), names = useRef<(HTMLElement | null)[]>([]), spots = useRef<SVGGElement>(null), lims = useRef<(HTMLElement | null)[]>([]);
  const X = (v: number) => ((v - x[0]) / (x[1] - x[0])) * CW, Y = (v: number) => (1 - (v - y[0]) / (y[1] - y[0])) * CH;
  const d = (tr: Trace) => { let s = ""; for (let i = 0; i < tr.soc.length; i += 2) { const q = tr.x0 + i * tr.dx; if (q < x[0] - 0.02 || q > x[1] + 0.02) continue; s += `${s ? "L" : "M"}${X(q).toFixed(1)} ${Y(tr.soc[i]!).toFixed(1)}`; } return s; };
  const value = (tr: Trace, q: number) => tr.soc[Math.max(0, Math.min(tr.soc.length - 1, Math.round((q - tr.x0) / tr.dx)))]!;
  const dark: [number, number][] = []; { let s = -1; bands.shadow.forEach((v, i) => { const q = bands.x0 + i * bands.dx; if (v && s < 0) s = q; if ((!v || i === bands.shadow.length - 1) && s >= 0) { if (s < x[1] && q > x[0]) dark.push([Math.max(s, x[0]), Math.min(q, x[1])]); s = -1; } }); }
  useFrames(n, (f) => {
    show(root.current, during(f.t, a, b, 0.9, 0.6));
    lines.forEach((l, i) => {
      const [p, q] = l.span(f.t), c = clips.current[i]!, k = l.k ? l.k(f.t) : 1; c.setAttribute("x", X(p).toFixed(1)); c.setAttribute("width", Math.max(0, X(q) - X(p)).toFixed(1)); paths.current[i]!.style.opacity = (q > p ? k : 0).toFixed(3);
      const h = heads.current[i]; if (h) { const on = q > p && q < x[1] + 1e-6 ? k : 0; h.style.opacity = on.toFixed(3); h.style.left = `${(X(q) / CW) * 100}%`; h.style.top = `${(Y(value(l.trace, q)) / CH) * 100}%`; }
      const m = names.current[i]; if (m) show(m, (l.nameFrom === undefined ? (q > p + 0.02 ? 1 : 0) : during(f.t, l.nameFrom)) * k);
    });
    if (dots && spots.current) { const to = dots.to(f.t); [...spots.current.children].forEach((e, i) => { (e as SVGElement).style.opacity = dots.data[i]!.x <= to ? "1" : "0"; }); }
    limits.forEach((l, i) => show(lims.current[i]!, l.from === undefined ? 1 : during(f.t, l.from)));
  });
  return (
    <div ref={root} className={`cd-chart ${className}`} style={{ opacity: 0 }}>
      <svg viewBox={`0 0 ${CW} ${CH}`} preserveAspectRatio="none" aria-hidden="true">
        {dark.map(([p, q]) => <rect key={p} x={X(p)} width={X(q) - X(p)} y={0} height={CH} fill="rgba(120, 165, 215, 0.10)" />)}
        {lines.map((l, i) => <clipPath key={l.id} id={`${id}${l.id}`} clipPathUnits="userSpaceOnUse"><rect ref={(e) => { clips.current[i] = e; }} x={0} y={-40} width={0} height={CH + 80} /></clipPath>)}
        {lines.map((l, i) => <g key={l.id} clipPath={`url(#${id}${l.id})`}><path ref={(e) => { paths.current[i] = e; }} d={d(l.trace)} fill="none" stroke={l.colour} strokeDasharray={l.dash} vectorEffect="non-scaling-stroke" strokeLinejoin="round" style={{ strokeWidth: `calc(${l.width ?? 2.6} * var(--u))` }} /></g>)}
        {dots && <g ref={spots}>{dots.data.map((p) => <line key={p.x} x1={X(p.x)} x2={X(p.x) + 0.01} y1={Y(p.soc)} y2={Y(p.soc)} stroke={dots.colour ?? "#ffc776"} strokeLinecap="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: "calc(6.5 * var(--u))", opacity: 0 }} />)}</g>}
      </svg>
      {limits.map((l, i) => <span key={l.name} ref={(e) => { lims.current[i] = e; }} className="cd-limit" data-end={l.end || undefined} style={{ top: `${(Y(l.soc) / CH) * 100}%` }}><b>{l.name}</b></span>)}
      {lines.map((l, i) => l.head && <i key={l.id} ref={(e) => { heads.current[i] = e; }} className="cd-dot" style={{ background: l.colour }} />)}
      {lines.map((l, i) => l.name && <span key={l.id} ref={(e) => { names.current[i] = e; }} className="cd-cname" style={{ color: l.colour, left: `${(X(l.nameAt![0]) / CW) * 100}%`, top: `${(Y(l.nameAt![1]) / CH) * 100}%` }}>{l.name}</span>)}
      {dark[0] && X(dark[0][1]) - X(dark[0][0]) > 0.14 * CW && <span className="cd-band" style={{ left: `${((X(dark[0][0]) + X(dark[0][1])) / 2 / CW) * 100}%` }}>In shadow</span>}
      <span className="cd-axis">{from?.[0] ?? "Battery"}</span><span className="cd-axis end">{from?.[1] ?? "Orbits"}</span>
      {children}
    </div>
  );
}

/** A row of words that light up one after the other: at most the current one and its neighbours speak. */
export function Steps({ n, items, a, b, className = "" }: { n: number; items: readonly (readonly [string, number])[]; a: number; b?: number; className?: string }) {
  const root = useRef<HTMLOListElement>(null);
  useFrames(n, (f) => {
    const e = root.current!; show(e, during(f.t, a, b, 0.8)); const now = items.findLastIndex(([, at]) => f.t >= at);
    [...e.children].forEach((c, i) => { const on = seg(f.t, items[i]![1], items[i]![1] + 0.5); (c as HTMLElement).style.opacity = (0.28 + (i === now ? 0.72 : 0.36) * on).toFixed(3); (c as HTMLElement).style.setProperty("--on", on.toFixed(3)); (c as HTMLElement).toggleAttribute("data-now", i === now); });
  });
  return <ol ref={root} className={`cd-steps ${className}`} style={{ opacity: 0 }}>{items.map(([x]) => <li key={x}>{x}</li>)}</ol>;
}

/** Values that follow the film: each is read from the frame. */
export function Figures({ n, a, b, items, className = "" }: { n: number; a: number; b?: number; items: readonly { name: string; value: (f: FilmFrame) => string; from?: number; colour?: string }[]; className?: string }) {
  const root = useRef<HTMLDListElement>(null);
  useFrames(n, (f) => { const e = root.current!; show(e, during(f.t, a, b)); [...e.children].forEach((c, i) => { const x = items[i]!; show(c as HTMLElement, x.from === undefined ? 1 : during(f.t, x.from)); const dd = c.lastElementChild as HTMLElement, v = x.value(f); if (dd.textContent !== v) dd.textContent = v; }); });
  return <dl ref={root} className={`cd-figures ${className}`} style={{ opacity: 0 }}>{items.map((x) => <div key={x.name}><dt>{x.name}</dt><dd style={x.colour ? { color: x.colour } : undefined} /></div>)}</dl>;
}

/** Conditions that are met one after the other. */
export function Checks({ n, items, b, className = "" }: { n: number; items: readonly (readonly [string, number])[]; b?: number; className?: string }) {
  const root = useRef<HTMLUListElement>(null);
  useFrames(n, (f) => { const e = root.current!; show(e, b === undefined ? 1 : 1 - seg(f.t, b - 0.5, b)); [...e.children].forEach((c, i) => { const k = seg(f.t, items[i]![1], items[i]![1] + 0.6); show(c as HTMLElement, k); (c as HTMLElement).style.setProperty("--on", k.toFixed(3)); }); });
  return <ul ref={root} className={`cd-checks ${className}`} style={{ opacity: 0 }}>{items.map(([x]) => <li key={x}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.8l5 5L19.5 7" pathLength={1} /></svg>{x}</li>)}</ul>;
}
