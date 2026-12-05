"use client";
// Small presentational primitives shared by the Keynote and the lessons.
import katex from "katex";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type Source = "ENGINE" | "SPEC" | "SYNTHETIC" | "MEASURED" | "ILLUSTRATIVE";

const SOURCE_TITLE: Record<Source, string> = {
  ENGINE: "Computed live by the CubeTwin engine for the current parameters",
  SPEC: "A parameter of the versioned reference mission specification",
  SYNTHETIC: "Engine output passed through a stated noise model; not a measurement",
  MEASURED: "Measured by a physical sensor",
  ILLUSTRATIVE: "Illustrative; not computed",
};

/**
 * A number with its unit and provenance tag. The tag is part of the accessible name.
 * `m` names the quantity: the element then carries data-metric and the unrounded
 * data-value, so browser tests can trace the shown number back to the engine.
 */
export function V({ v, unit, d = 2, src, big, m }: { v: number; unit?: string; d?: number; src: Source; big?: boolean; m?: string }) {
  const text = Number.isFinite(v) ? v.toFixed(d) : "—";
  return (
    <span className={`ctk-v${big ? " ctk-v-big" : ""}`} title={SOURCE_TITLE[src]} data-metric={m} data-value={m ? String(v) : undefined}>
      <span className="ctk-v-num">{text}</span>
      {unit && <span className="ctk-v-unit"> {unit}</span>}
      <span className={`ctk-src ctk-src-${src.toLowerCase()}`} aria-label={`source: ${src.toLowerCase()}`}>{src}</span>
    </span>
  );
}

export function Tex({ children, block }: { children: string; block?: boolean }) {
  const html = useMemo(() => katex.renderToString(children, { displayMode: !!block, throwOnError: false, output: "html", strict: "ignore" }), [children, block]);
  return block ? <div className="ctk-tex" dangerouslySetInnerHTML={{ __html: html }} /> : <span className="ctk-tex" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function Badge({ children, tone = "cyan" }: { children: ReactNode; tone?: "cyan" | "gold" | "muted" | "green" }) {
  return <span className={`ctk-badge ctk-badge-${tone}`}>{children}</span>;
}

export interface Series {
  id: string;
  label: string;
  color: string;
  points: { x: number; y: number }[];
  dashed?: boolean;
  /** Draw as discrete markers (e.g. synthetic measurements). */
  markers?: boolean;
  band?: { x: number; lo: number; hi: number }[];
}

/**
 * Width of an element in CSS pixels, tracked with a ResizeObserver (setState only
 * in the observer callback). Returns `fallback` until measured or when disabled.
 */
export function useElementWidth<T extends HTMLElement>(enabled: boolean, fallback: number) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => { const cw = entries[0]?.contentRect.width; if (cw) setW(Math.max(300, Math.round(cw))); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [enabled]);
  return [ref, enabled ? w : fallback] as const;
}

/**
 * Lightweight SVG line chart with optional eclipse bands, threshold lines and a time cursor.
 * `fluid`: the drawing width follows the container, so text keeps its size and the chart keeps `height` pixels.
 */
export function LineChart({
  series, xLabel, yLabel, yMin, yMax, height = 220, cursor, bands, thresholds, xMax, xMin, title, fluid,
}: {
  series: Series[]; xLabel: string; yLabel: string; yMin?: number; yMax?: number; height?: number; cursor?: number;
  bands?: { from: number; to: number }[]; thresholds?: { y: number; label: string; color: string }[]; xMax?: number; xMin?: number; title: string; fluid?: boolean;
}) {
  const [box, measured] = useElementWidth<HTMLElement>(!!fluid, 640);
  const W = measured, H = height, L = 52, R = 14, T = 12, B = 34;
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  const ys = series.flatMap((s) => s.points.map((p) => p.y)).concat(series.flatMap((s) => (s.band ?? []).flatMap((b) => [b.lo, b.hi])));
  const x0 = xMin ?? 0, x1 = xMax ?? Math.max(1, ...xs);
  const y0 = yMin ?? Math.min(...ys), y1 = yMax ?? Math.max(...ys);
  const sx = (x: number) => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
  const sy = (y: number) => T + (1 - (y - y0) / (y1 - y0 || 1)) * (H - T - B);
  // "Nice" ticks: steps of 1, 2 or 5 times a power of ten inside [a, b].
  const ticks = (a: number, b: number, n: number) => {
    const raw = (b - a) / n || 1, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag;
    const out: number[] = [];
    for (let v = Math.ceil(a / step) * step; v <= b + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return out;
  };
  const fmtTick = (v: number, a: number, b: number) => { const r = Math.abs(b - a); return r < 2 ? v.toFixed(2) : r < 20 ? v.toFixed(1).replace(/\.0$/, "") : v.toFixed(0); };
  const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join("");
  return (
    <figure className="ctk-chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} preserveAspectRatio="none">
        {(bands ?? []).map((b, i) => <rect key={i} x={sx(b.from)} y={T} width={Math.max(0.5, sx(b.to) - sx(b.from))} height={H - T - B} fill="rgba(30,41,59,0.55)" />)}
        {ticks(y0, y1, 4).map((y) => (
          <g key={y}>
            <line x1={L} x2={W - R} y1={sy(y)} y2={sy(y)} stroke="rgba(148,163,184,0.14)" />
            <text x={L - 6} y={sy(y) + 4} textAnchor="end" className="ctk-axis">{fmtTick(y, y0, y1)}</text>
          </g>
        ))}
        {ticks(x0, x1, 5).map((x) => <text key={x} x={sx(x)} y={H - 16} textAnchor="middle" className="ctk-axis">{fmtTick(x, x0, x1)}</text>)}
        {(thresholds ?? []).map((t) => (
          <g key={t.label}>
            <line x1={L} x2={W - R} y1={sy(t.y)} y2={sy(t.y)} stroke={t.color} strokeDasharray="5 4" strokeWidth={1.2} />
            <text x={L + 6} y={sy(t.y) - 4} className="ctk-axis ctk-thr" fill={t.color}>{t.label}</text>
          </g>
        ))}
        {series.map((s) => s.band && (
          <path key={s.id + "band"} d={`${s.band.map((b, i) => `${i ? "L" : "M"}${sx(b.x)},${sy(b.hi)}`).join("")}${[...s.band].reverse().map((b) => `L${sx(b.x)},${sy(b.lo)}`).join("")}Z`} fill={s.color} opacity={0.16} />
        ))}
        {series.map((s) => s.markers
          ? <g key={s.id}>{s.points.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.2} fill={s.color} opacity={0.85} />)}</g>
          : <path key={s.id} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={1.8} strokeDasharray={s.dashed ? "6 4" : undefined} vectorEffect="non-scaling-stroke" />)}
        {cursor !== undefined && <line x1={sx(cursor)} x2={sx(cursor)} y1={T} y2={H - B} stroke="#f8fafc" strokeWidth={1} opacity={0.6} />}
        <text x={W - R} y={H - 2} textAnchor="end" className="ctk-axis">{xLabel}</text>
        <text x={12} y={(H - B + T) / 2} className="ctk-axis" transform={`rotate(-90 12 ${(H - B + T) / 2})`} textAnchor="middle">{yLabel}</text>
      </svg>
      <figcaption className="ctk-legend">{series.map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.label}</span>)}</figcaption>
    </figure>
  );
}

/** Real source code from the repository, with file and line numbers. */
export function Code({ code, path, firstLine, lang }: { code: string; path: string; firstLine: number; lang: string }) {
  return (
    <figure className="ctk-code">
      <figcaption><span>{lang}</span><span className="ctk-mono">{path}:{firstLine}</span></figcaption>
      <pre><code>{code}</code></pre>
    </figure>
  );
}

/**
 * Wraps a stage with a full-screen toggle. Uses the Fullscreen API where it exists;
 * otherwise (e.g. iPhone Safari) it pins the frame over the page. Escape exits both.
 */
export function FullscreenFrame({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [native, setNative] = useState(false);
  const [pinned, setPinned] = useState(false);
  useEffect(() => {
    const onChange = () => setNative(!!ref.current && document.fullscreenElement === ref.current);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPinned(false); };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("fullscreenchange", onChange); window.removeEventListener("keydown", onKey); };
  }, []);
  const on = native || pinned;
  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    if (pinned) { setPinned(false); return; }
    if (typeof el.requestFullscreen === "function") el.requestFullscreen().catch(() => setPinned(true));
    else setPinned(true);
  };
  return (
    <div ref={ref} className={`ctk-fs${pinned ? " ctk-fs-pinned" : ""}${on ? " ctk-fs-on" : ""}${className ? ` ${className}` : ""}`}>
      {children}
      <button type="button" className="ctk-fs-btn" aria-pressed={on} onClick={toggle} aria-label={on ? `Exit full screen: ${label}` : `Full screen: ${label}`}>
        {on ? "Exit full screen" : "Full screen"}
      </button>
    </div>
  );
}
