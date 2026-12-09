"use client";
import { useAnalyticsToggle } from "../../../analytics/src/react";
// Small presentational primitives shared by the Keynote and the lessons.
import katex from "katex";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { useNavSlot } from "../design/SiteNav";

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
  return block ? <div data-analytics-view="equation_view" data-analytics-id="equation" className="ctk-tex" dangerouslySetInnerHTML={{ __html: html }} /> : <span className="ctk-tex" dangerouslySetInnerHTML={{ __html: html }} />;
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
  /** SVG dash pattern (secondary encoding next to colour), e.g. "2 4". */
  dash?: string;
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
  series, xLabel, yLabel, yMin, yMax, height = 220, cursor, bands, thresholds, xMax, xMin, title, fluid, hover = true, table, yUnit, xUnit, yDigits = 3,
}: {
  series: Series[]; xLabel: string; yLabel: string; yMin?: number; yMax?: number; height?: number; cursor?: number;
  bands?: { from: number; to: number }[]; thresholds?: { y: number; label: string; color: string }[]; xMax?: number; xMin?: number; title: string; fluid?: boolean;
  /** Crosshair and tooltip on pointer hover and arrow keys (default on). */
  hover?: boolean;
  /** Offer the plotted values as a table (accessibility; at most ~30 rows, evenly sampled). */
  table?: boolean;
  /** Units for the tooltip and table (the axis labels name them too). */
  yUnit?: string; xUnit?: string; yDigits?: number;
}) {
  const [box, measured] = useElementWidth<HTMLElement>(!!fluid, 640);
  const [hx, setHx] = useState<number | null>(null);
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
  // Nearest point of a series at data x (points are sorted by x).
  const nearest = (pts: { x: number; y: number }[], x: number) => {
    if (!pts.length) return null;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid]!.x < x) lo = mid; else hi = mid; }
    return Math.abs(pts[lo]!.x - x) <= Math.abs(pts[hi]!.x - x) ? pts[lo]! : pts[hi]!;
  };
  const fy = (v: number) => (Number.isFinite(v) ? (Math.abs(v) >= 1000 ? v.toFixed(0) : v.toPrecision(yDigits)) : "—");
  const onMove = (e: RPointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHx(Math.min(x1, Math.max(x0, x0 + ((px - L) / (W - L - R || 1)) * (x1 - x0))));
  };
  const ref0 = series.find((s) => s.points.length)?.points ?? [];
  const onKey = (e: RKeyboardEvent) => {
    if (!ref0.length || (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Escape")) return;
    e.preventDefault();
    if (e.key === "Escape") { setHx(null); return; }
    const cur = hx === null ? -1 : ref0.findIndex((p) => p.x >= hx);
    const step = Math.max(1, Math.round(ref0.length / 40));
    const i = Math.min(ref0.length - 1, Math.max(0, (cur < 0 ? 0 : cur) + (e.key === "ArrowRight" ? step : -step)));
    setHx(ref0[i]!.x);
  };
  const hits = hx === null ? [] : series.filter((s) => s.points.length).map((s) => ({ s, p: nearest(s.points, hx)! }));
  const tipLeft = hx === null ? 0 : (sx(hx) / W) * 100;
  const rows = table ? (() => { const n = ref0.length, k = Math.max(1, Math.ceil(n / 30)); return ref0.filter((_, i) => i % k === 0 || i === n - 1).map((p) => p.x); })() : [];
  return (
    <figure data-analytics-view="experiment_result_view" data-analytics-id="chart" className="ctk-chart" ref={box} style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} preserveAspectRatio="none"
        tabIndex={hover ? 0 : undefined} onKeyDown={hover ? onKey : undefined} onBlur={hover ? () => setHx(null) : undefined}
        data-analytics-id="chart" data-analytics-event="chart_interact" onPointerMove={hover ? onMove : undefined} onPointerLeave={hover ? () => setHx(null) : undefined}>
        {(bands ?? []).map((b, i) => <rect key={i} x={sx(b.from)} y={T} width={Math.max(0.5, sx(b.to) - sx(b.from))} height={H - T - B} fill="rgba(30,41,59,0.55)" />)}
        {ticks(y0, y1, 4).map((y) => (
          <g key={y}>
            <line x1={L} x2={W - R} y1={sy(y)} y2={sy(y)} stroke="rgba(148,163,184,0.14)" />
            <text x={L - 6} y={sy(y) + 4} textAnchor="end" className="ctk-axis">{fmtTick(y, y0, y1)}</text>
          </g>
        ))}
        {ticks(x0, x1, 5).map((x) => <text key={x} x={sx(x)} y={H - 16} textAnchor="middle" className="ctk-axis">{fmtTick(x, x0, x1)}</text>)}
        {(thresholds ?? []).map((t) => <line key={t.label} x1={L} x2={W - R} y1={sy(t.y)} y2={sy(t.y)} stroke={t.color} strokeDasharray="5 4" strokeWidth={1.2} />)}
        {series.map((s) => s.band && (
          <path key={s.id + "band"} d={`${s.band.map((b, i) => `${i ? "L" : "M"}${sx(b.x)},${sy(b.hi)}`).join("")}${[...s.band].reverse().map((b) => `L${sx(b.x)},${sy(b.lo)}`).join("")}Z`} fill={s.color} opacity={0.16} />
        ))}
        {series.map((s) => s.markers
          ? <g key={s.id}>{s.points.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.2} fill={s.color} opacity={0.85} />)}</g>
          : <path key={s.id} d={path(s.points)} fill="none" stroke={s.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={s.dash ?? (s.dashed ? "6 4" : undefined)} vectorEffect="non-scaling-stroke" />)}
        {/* Threshold labels after the series, so a line crossing them never hides them */}
        {(thresholds ?? []).map((t) => <text key={t.label} x={L + 6} y={sy(t.y) - 4} className="ctk-axis ctk-thr" fill={t.color}>{t.label}</text>)}
        {cursor !== undefined && <line x1={sx(cursor)} x2={sx(cursor)} y1={T} y2={H - B} stroke="#f8fafc" strokeWidth={1} opacity={0.6} />}
        {hx !== null && (
          <g pointerEvents="none">
            <line x1={sx(hx)} x2={sx(hx)} y1={T} y2={H - B} stroke="#f8fafc" strokeWidth={1} opacity={0.35} strokeDasharray="3 3" />
            {hits.map(({ s, p }) => <circle key={s.id} cx={sx(p.x)} cy={sy(p.y)} r={4.5} fill={s.color} stroke="#0b0d10" strokeWidth={2} />)}
          </g>
        )}
        <text x={W - R} y={H - 2} textAnchor="end" className="ctk-axis">{xLabel}</text>
        <text x={12} y={(H - B + T) / 2} className="ctk-axis" transform={`rotate(-90 12 ${(H - B + T) / 2})`} textAnchor="middle">{yLabel}</text>
      </svg>
      {hx !== null && hits.length > 0 && (
        <div className="ctk-tip" style={{ left: `${tipLeft}%`, transform: `translateX(${tipLeft > 60 ? "calc(-100% - 12px)" : "12px"})` }} aria-hidden="true">
          <b>{fy(hits[0]!.p.x)}{xUnit ? ` ${xUnit}` : ""}</b>
          {hits.map(({ s, p }) => <span key={s.id}><i style={{ background: s.color }} />{s.label}<em>{fy(p.y)}{yUnit ? ` ${yUnit}` : ""}</em></span>)}
        </div>
      )}
      <figcaption className="ctk-legend">{series.length > 1 && series.map((s) => <span key={s.id}><svg width="18" height="6" aria-hidden="true"><line x1="1" x2="17" y1="3" y2="3" stroke={s.color} strokeWidth="2.4" strokeLinecap="round" strokeDasharray={s.dash ?? (s.dashed ? "5 3" : undefined)} /></svg>{s.label}</span>)}</figcaption>
      {table && (
        <details className="ctk-chart-table">
          <summary data-analytics-id="primitives-summary-1" data-analytics-event="feature_open">Data table</summary>
          <div className="ct-table-wrap">
            <table className="ct-table">
              <caption className="ct-sr">{title}</caption>
              <thead><tr><th scope="col">{xLabel}</th>{series.map((s) => <th key={s.id} scope="col">{s.label}{yUnit ? ` (${yUnit})` : ""}</th>)}</tr></thead>
              <tbody>{rows.map((x) => <tr key={x}><td className="num">{fy(x)}</td>{series.map((s) => <td key={s.id} className="num">{fy(nearest(s.points, x)?.y ?? NaN)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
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

/** Full-screen state of one stage frame: the Fullscreen API where it exists; otherwise (e.g. iPhone
 *  Safari) the frame is pinned over the page. Escape exits both. Pass it to FullscreenFrame (`control`)
 *  when the page puts its own FullscreenButton somewhere else, such as a playback dock. */
export function useFullscreen() {
  const ref = useRef<HTMLDivElement>(null);
  const [native, setNative] = useState(false);
  const [pinned, setPinned] = useState(false);
  useAnalyticsToggle(pinned, "fullscreen_enter", "fullscreen_exit");
  useEffect(() => {
    const onChange = () => setNative(!!ref.current && document.fullscreenElement === ref.current);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPinned(false); };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("fullscreenchange", onChange); window.removeEventListener("keydown", onKey); };
  }, []);
  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (document.fullscreenElement) { void document.exitFullscreen(); return; }
    if (pinned) { setPinned(false); return; }
    if (typeof el.requestFullscreen === "function") el.requestFullscreen().catch(() => setPinned(true));
    else setPinned(true);
  };
  return { ref, on: native || pinned, pinned, toggle };
}
export type FullscreenControl = ReturnType<typeof useFullscreen>;

/** The enter/exit full-screen button: expand icon = enter, collapse icon = exit (also Esc). */
export function FullscreenButton({ control, label, className = "ctk-fs-btn" }: { control: FullscreenControl; label: string; className?: string }) {
  const { on, toggle } = control;
  return (
    <button data-analytics-id="primitives-button-1" data-analytics-event="feature_use" type="button" className={className} aria-pressed={on} onClick={toggle} aria-label={on ? `Exit full screen: ${label}` : `Full screen: ${label}`} title={on ? "Exit full screen (Esc)" : "Full screen"}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {on ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
      </svg>
      <span className="ct-sr">{on ? "Exit full screen" : "Full screen"}</span>
    </button>
  );
}

/**
 * Wraps a stage with a full-screen toggle: a round button in the frame's bottom-right corner. A page
 * that offers the toggle elsewhere passes its own `control` and `button="fullscreen"`: the corner
 * button then appears only in full screen, as the way out.
 */
export function FullscreenFrame({ children, className, label, control, button = "always" }: {
  children: ReactNode; className?: string; label: string; control?: FullscreenControl; button?: "always" | "fullscreen";
}) {
  const own = useFullscreen();
  const fs = control ?? own;
  const { on, pinned } = fs;
  // The page's shared navigation, in compact form, while the frame is full screen (null when the host provides none).
  const nav = useNavSlot();
  return (
    <div ref={fs.ref} className={`ctk-fs${pinned ? " ctk-fs-pinned" : ""}${on ? " ctk-fs-on" : ""}${className ? ` ${className}` : ""}`}>
      {on && nav?.(true)}
      {children}
      {(button === "always" || on) && <FullscreenButton control={fs} label={label} />}
    </div>
  );
}
