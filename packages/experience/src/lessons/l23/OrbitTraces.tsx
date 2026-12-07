"use client";
// One orbit, node by node (lesson 23): the last orbit of the day-long run of the body network.
// The hottest and the coldest face, the inside and the engine's own one-node temperature are drawn
// and labelled; the other faces and the rails are thin grey lines; the band behind them is the
// spread between the hottest and the coldest node at each moment: what one temperature hides.
// Eclipse is shaded; the cursor marks the moment shown elsewhere in the lesson, and pointing at the
// chart moves it (the phase slider does the same from the keyboard).
import { useId, type PointerEvent as RPointerEvent } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import type { BodyNodeId } from "../../../../core/src/thermal-3u";

const K = 273.15;
const FACES = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as const;
const NODES: readonly BodyNodeId[] = [...FACES, "frame", "inside"];
const HOT = "#ffc53d", COLD = "#7cc8ff", INSIDE = "#e6e9ee", ENGINE = "#8a919c";

interface G { W: number; H: number; L: number; R: number; T: number; B: number; maxSteps: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 580, L: 58, R: 150, T: 58, B: 56, maxSteps: 7 },
  wide: { W: 860, H: 340, L: 58, R: 170, T: 46, B: 46, maxSteps: 6 },
  phone: { W: 400, H: 310, L: 42, R: 74, T: 40, B: 44, maxSteps: 5 },
};
const sgn = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v)}`;
const fmt = (k: number) => { const v = Math.round(k - K); return `${v < 0 ? "−" : ""}${Math.abs(v)} °C`; };

function niceTicks(min: number, max: number, maxSteps: number): number[] {
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100]) {
    const lo = Math.floor(min / step) * step, hi = Math.max(Math.ceil(max / step) * step, lo + step);
    if ((hi - lo) / step <= maxSteps) return Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  }
  return [Math.floor(min), Math.ceil(max)];
}

/** Spread label positions apart vertically (at least `gap`), keeping their order. */
function spread(ys: number[], gap: number, lo: number, hi: number): number[] {
  const order = ys.map((y, i) => [y, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(ys.length);
  let prev = -Infinity;
  for (const [y, i] of order) { const v = Math.max(y, prev + gap); out[i] = v; prev = v; }
  // pushed past the bottom: shift the whole stack up
  const over = Math.max(0, Math.max(...out) - hi);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(lo, out[i]! - over);
  return out;
}

export default function OrbitTraces({ t, T, engine, eclipse, cursorS, onScrub, label }: {
  t: readonly number[]; T: Record<BodyNodeId, readonly number[]>; engine: readonly number[]; eclipse: readonly (readonly [number, number])[];
  cursorS: number; onScrub?: (tS: number) => void; label: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, L, R, T: TOP, B } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";

  const hot = FACES.reduce((a, f) => (Math.max(...T[f]) > Math.max(...T[a]) ? f : a), FACES[0] as (typeof FACES)[number]);
  const cold = FACES.reduce((a, f) => (Math.min(...T[f]) < Math.min(...T[a]) ? f : a), FACES[0] as (typeof FACES)[number]);
  const all = NODES.flatMap((n) => T[n].map((k) => k - K)).concat(engine.map((k) => k - K));
  const ticks = niceTicks(Math.min(...all), Math.max(...all), g.maxSteps);
  const lo = ticks[0]!, hi = ticks.at(-1)!;
  const span = Math.max(1, t.at(-1)! - t[0]!);
  const X = (s: number) => L + ((s - t[0]!) / span) * (W - L - R);
  const Y = (k: number) => TOP + (1 - (k - K - lo) / (hi - lo || 1)) * (H - TOP - B);
  const path = (v: readonly number[]) => v.map((k, i) => `${i ? "L" : "M"}${X(t[i]!).toFixed(1)},${Y(k).toFixed(1)}`).join("");
  const maxK = t.map((_, i) => Math.max(...NODES.map((n) => T[n][i]!)));
  const minK = t.map((_, i) => Math.min(...NODES.map((n) => T[n][i]!)));
  const env = `${maxK.map((k, i) => `${i ? "L" : "M"}${X(t[i]!).toFixed(1)},${Y(k).toFixed(1)}`).join("")}${[...minK].reverse().map((k, j) => `L${X(t[t.length - 1 - j]!).toFixed(1)},${Y(k).toFixed(1)}`).join("")}Z`;
  const spreadMax = Math.max(...maxK.map((k, i) => k - minK[i]!));

  // value at the cursor (nearest record)
  let ci = 0;
  for (let i = 0; i < t.length; i++) if (Math.abs(t[i]! - cursorS) < Math.abs(t[ci]! - cursorS)) ci = i;
  const named: { id: string; name: string; v: readonly number[]; color: string; cls: string }[] = [
    { id: "hot", name: phone ? hot.replace("-", "−") : `${hot.replace("-", "−")} hottest face`, v: T[hot], color: HOT, cls: "hot" },
    ...(cold !== hot ? [{ id: "cold", name: phone ? cold.replace("-", "−") : `${cold.replace("-", "−")} coldest face`, v: T[cold], color: COLD, cls: "cold" }] : []),
    { id: "inside", name: "inside", v: T.inside, color: INSIDE, cls: "inside" },
    { id: "engine", name: phone ? "1 node" : "one node (engine)", v: engine, color: ENGINE, cls: "engine" },
  ];
  const endY = spread(named.map((n) => Y(n.v.at(-1)!) + 4), phone ? 15 : 17, TOP + 6, H - B);
  const xTicks: number[] = [];
  const stepMin = phone ? 30 : 15;
  for (let m = 0; m * 60 <= span + 1; m += stepMin) xTicks.push(m);

  const scrub = (e: RPointerEvent<SVGSVGElement>) => {
    if (!onScrub) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    if (px < L - 10 || px > W - R + 10) return;
    onScrub(Math.min(t.at(-1)!, Math.max(t[0]!, t[0]! + ((px - L) / (W - L - R)) * span)));
  };
  const desc = `${label}. Over the orbit the hottest face, ${hot}, runs ${fmt(Math.min(...T[hot]))} to ${fmt(Math.max(...T[hot]))}; the coldest, ${cold}, ${fmt(Math.min(...T[cold]))} to ${fmt(Math.max(...T[cold]))}; the inside ${fmt(Math.min(...T.inside))} to ${fmt(Math.max(...T.inside))}; the engine's one node ${fmt(Math.min(...engine))} to ${fmt(Math.max(...engine))}. The largest difference between two nodes at one moment is ${spreadMax.toFixed(1)} K.`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l23-tr ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}
        onPointerMove={onScrub ? scrub : undefined} onPointerDown={onScrub ? scrub : undefined}>
        <title id={`${uid}-t`}>Every node through one orbit, against the engine&apos;s one node</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 10 : L} y={phone ? 16 : 22} className="l23-k">{phone ? "°C · last orbit" : "Node temperatures, °C · the last orbit of the day"}</text>
        {!phone && <text x={W - 16} y={22} textAnchor="end" className="l23-dim">{label}</text>}
        {eclipse.map(([a, b]) => <rect key={a} x={X(a)} y={TOP} width={Math.max(0, X(b) - X(a))} height={H - TOP - B} className="l23-ecl" />)}
        {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v + K)} y2={Y(v + K)} className={v === 0 ? "l23-grid zero" : "l23-grid"} /><text x={L - 6} y={Y(v + K) + 4} textAnchor="end" className="l23-tk">{sgn(v)}</text></g>)}
        {xTicks.map((m) => <text key={m} x={X(t[0]! + m * 60)} y={H - B + 18} textAnchor="middle" className="l23-tk">{m}</text>)}
        <text x={W - R} y={H - B + (phone ? 34 : 36)} textAnchor="end" className="l23-tk">{phone ? "min" : "minutes into the orbit"}</text>
        <path d={env} className="l23-env" />
        {NODES.filter((n) => n !== hot && n !== cold && n !== "inside").map((n) => <path key={n} d={path(T[n])} className="l23-trace other" />)}
        {[...named].reverse().map((n) => <path key={n.id} d={path(n.v)} className={`l23-trace ${n.cls}`} />)}
        {/* cursor */}
        <line x1={X(t[ci]!)} x2={X(t[ci]!)} y1={TOP} y2={H - B} className="l23-cur" />
        {named.map((n) => <circle key={n.id} cx={X(t[ci]!)} cy={Y(n.v[ci]!)} r={4} fill={n.color} className="l23-dot" />)}
        {/* direct labels at the right end */}
        {named.map((n, i) => <g key={n.id}>
          <line x1={W - R + 4} x2={W - R + 14} y1={endY[i]! - 4} y2={endY[i]! - 4} stroke={n.color} strokeWidth={2.4} strokeDasharray={n.cls === "engine" ? "4 3" : undefined} />
          <text x={W - R + 18} y={endY[i]!} className="l23-tl">{n.name}</text>
        </g>)}
        <g transform={`translate(${phone ? 10 : L} ${phone ? 32 : 40})`}>
          {!phone && <><rect x={0} y={-9} width={14} height={9} className="l23-ecl key" /><text x={20} y={0} className="l23-dim">eclipse</text>
            <rect x={86} y={-9} width={14} height={9} className="l23-env key" /><text x={106} y={0} className="l23-dim">{`spread across all eight nodes (at most ${spreadMax.toFixed(1)} K)`}</text>
            <line x1={386} x2={400} y1={-4} y2={-4} className="l23-trace other" /><text x={406} y={0} className="l23-dim">other nodes</text></>}
        </g>
        {phone && <text x={W - 8} y={16} textAnchor="end" className="l23-dim">{`spread ≤ ${spreadMax.toFixed(1)} K`}</text>}
        <text x={X(t[ci]!) + (X(t[ci]!) > (W - R) - 60 ? -6 : 6)} y={TOP + 12} textAnchor={X(t[ci]!) > (W - R) - 60 ? "end" : "start"} className="l23-tk cur">{`${((t[ci]! - t[0]!) / 60).toFixed(0)} min`}</text>
      </svg>
    </div>
  );
}
