"use client";
// When is one temperature enough? (lesson 23). The largest difference between two nodes over the last
// orbit, against the conductance of the face-to-frame joints, both on logarithmic axes. Each point is
// a full day-long run of the body network with everything else as chosen: once with the stack
// mounting as set (the curve levels off when the inside, on its weaker links, takes over) and once
// with the stack as stiff as the joints (it keeps falling as 1/G). The bands compare that
// spread with how far the one-node temperature itself swings over the orbit (a teaching criterion,
// stated in the lesson, not a standard): under a tenth of it, one temperature is enough; over half
// of it, one temperature misleads.
import { useId } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";

export interface SweepPoint { g: number; spreadK: number }
export interface SweepSeries { id: "set" | "stiff"; label: string; short: string; points: readonly SweepPoint[] }
interface G { W: number; H: number; L: number; R: number; T: number; B: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 560, L: 64, R: 150, T: 70, B: 80 },
  wide: { W: 860, H: 340, L: 64, R: 230, T: 46, B: 50 },
  phone: { W: 400, H: 360, L: 46, R: 14, T: 34, B: 86 },
};
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const dec = (e: number) => (e >= -2 && e <= 3 ? String(10 ** e) : `10${e < 0 ? "⁻" : ""}${SUP[Math.abs(e)]!}`);
const kText = (k: number) => (k >= 10 ? k.toFixed(0) : k >= 1 ? k.toFixed(1) : k.toFixed(2));
const gText = (g: number) => (g >= 1 ? (g >= 10 ? g.toFixed(0) : g.toFixed(g % 1 ? 1 : 0)) : g.toPrecision(1));

export default function Sweep({ series, gNow, spreadNow, swingK, label, pending }: {
  series: readonly SweepSeries[]; gNow: number; spreadNow: number; swingK: number; label: string; pending: boolean;
}) {
  const points = series.find((x) => x.id === "set")?.points ?? [];
  const allPts = series.flatMap((x) => x.points);
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, L, R, T, B } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";

  const floorK = 0.01;
  const gs = allPts.map((p) => p.g).concat(gNow), ks = allPts.map((p) => Math.max(floorK, p.spreadK)).concat(Math.max(floorK, spreadNow), 0.1 * swingK);
  const gx0 = Math.floor(Math.log10(Math.min(...gs))), gx1 = Math.ceil(Math.log10(Math.max(...gs)));
  const ky0 = Math.floor(Math.log10(Math.min(...ks) * 0.9)), ky1 = Math.ceil(Math.log10(Math.max(...ks) * 1.1));
  const X = (v: number) => L + ((Math.log10(v) - gx0) / (gx1 - gx0 || 1)) * (W - L - R);
  const Y = (k: number) => T + (1 - (Math.log10(Math.max(floorK, k)) - ky0) / (ky1 - ky0 || 1)) * (H - T - B);
  const yTop = T, yBot = H - B;
  const enough = 0.1 * swingK, rough = 0.5 * swingK;
  const clampY = (y: number) => Math.min(yBot, Math.max(yTop, y));
  const line = (pts: readonly SweepPoint[]) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.g).toFixed(1)},${Y(p.spreadK).toFixed(1)}`).join("");
  // direct labels at the right end, kept apart
  const ends = series.filter((x) => x.points.length).map((x) => ({ x, y: Y(x.points.at(-1)!.spreadK) + 4 }));
  if (ends.length === 2 && Math.abs(ends[0]!.y - ends[1]!.y) < 16) { const m = (ends[0]!.y + ends[1]!.y) / 2, up = ends[0]!.y <= ends[1]!.y ? 0 : 1; ends[up]!.y = m - 8; ends[1 - up]!.y = m + 8; }
  const nowX = X(gNow), nowY = Y(spreadNow);
  const nowRight = nowX < L + (W - L - R) * 0.62;
  // where the curve crosses the "enough" line (log-log interpolation)
  let cross: number | null = null;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    if ((a.spreadK - enough) * (b.spreadK - enough) <= 0 && a.spreadK !== b.spreadK) {
      const f = (Math.log(enough) - Math.log(Math.max(floorK, a.spreadK))) / (Math.log(Math.max(floorK, b.spreadK)) - Math.log(Math.max(floorK, a.spreadK)));
      cross = Math.exp(Math.log(a.g) + f * (Math.log(b.g) - Math.log(a.g)));
      break;
    }
  }
  const desc = `${label}. Largest difference between two nodes over the last orbit, against the face-to-frame joint conductance. ${series.map((x) => `${x.label}: ${x.points.map((p) => `${gText(p.g)} W/K ${kText(p.spreadK)} K`).join(", ")}`).join(". ")}. The one-node temperature swings ${kText(swingK)} K over the orbit; a tenth of that, ${kText(enough)} K, is reached at about ${cross ? `${gText(cross)} W/K` : "no joint in this range"}. Now: ${gText(gNow)} W/K, ${kText(spreadNow)} K.`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l23-sw ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>How far apart the nodes drift, against the joint conductance</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 10 : L} y={phone ? 18 : 24} className="l23-k">{phone ? "Spread, K · joint, W/K" : "Largest node-to-node difference, K · over the last orbit"}</text>
        {layout === "tall" && <text x={W - R} y={44} textAnchor="end" className="l23-dim">{label}</text>}
        {layout === "wide" && <text x={W - 16} y={22} textAnchor="end" className="l23-dim">{label}</text>}
        {layout === "wide" && <text x={W - 16} y={40} textAnchor="end" className="l23-dim">{`bands: a tenth and half of the one-node swing, ${kText(swingK)} K`}</text>}

        {/* the three bands */}
        <rect x={L} y={yTop} width={W - L - R} height={Math.max(0, clampY(Y(rough)) - yTop)} className="l23-band bad" />
        <rect x={L} y={clampY(Y(rough))} width={W - L - R} height={Math.max(0, clampY(Y(enough)) - clampY(Y(rough)))} className="l23-band mid" />
        <rect x={L} y={clampY(Y(enough))} width={W - L - R} height={Math.max(0, yBot - clampY(Y(enough)))} className="l23-band good" />
        {Array.from({ length: ky1 - ky0 + 1 }, (_, i) => ky0 + i).map((e) => <g key={e}><line x1={L} x2={W - R} y1={Y(10 ** e)} y2={Y(10 ** e)} className="l23-grid" /><text x={L - 6} y={Y(10 ** e) + 4} textAnchor="end" className="l23-tk">{dec(e)}</text></g>)}
        {Array.from({ length: gx1 - gx0 + 1 }, (_, i) => gx0 + i).map((e) => <g key={e}><line x1={X(10 ** e)} x2={X(10 ** e)} y1={yTop} y2={yBot} className="l23-grid" /><text x={X(10 ** e)} y={yBot + 18} textAnchor="middle" className="l23-tk">{dec(e)}</text></g>)}
        <text x={W - R} y={yBot + (phone ? 36 : 38)} textAnchor="end" className="l23-tk">{phone ? "joint, W/K" : "face-to-frame joint conductance, W/K"}</text>
        {/* band words, right-aligned inside the plot (wide: beside it) */}
        {(() => {
          // bottom-left corner of each band: the curves start high on the left, so that corner is free
          const bx = L + 8, anchor = "start";
          return <g>
            {clampY(Y(rough)) - yTop > 16 && <text x={bx} y={clampY(Y(rough)) - 6} textAnchor={anchor} className="l23-bw bad">{phone ? "misleads" : "one temperature misleads"}</text>}
            {clampY(Y(enough)) - clampY(Y(rough)) > 16 && <text x={bx} y={clampY(Y(enough)) - 6} textAnchor={anchor} className="l23-bw mid">{phone ? "rough guide" : "a rough guide"}</text>}
            {yBot - clampY(Y(enough)) > 16 && <text x={bx} y={yBot - 6} textAnchor={anchor} className="l23-bw good">{phone ? "enough" : "one temperature is enough"}</text>}
          </g>;
        })()}

        {[...series].reverse().map((x) => <g key={x.id} className={`l23-ss ${x.id}${pending ? " pending" : ""}`}>
          <path d={line(x.points)} className="l23-sline" />
          {x.points.map((p) => <circle key={p.g} cx={X(p.g)} cy={Y(p.spreadK)} r={4} className="l23-sdot"><title>{`${x.short}, ${gText(p.g)} W/K: ${kText(p.spreadK)} K`}</title></circle>)}
        </g>)}
        {!phone && ends.map(({ x, y }) => <g key={x.id} className={`l23-ss ${x.id}`}>
          <line x1={W - R + 6} x2={W - R + 18} y1={y - 4} y2={y - 4} className="l23-sline" />
          <text x={W - R + 22} y={y} className="l23-tl">{phone ? (x.id === "set" ? "as set" : "stack = joint") : x.short}</text>
        </g>)}
        {cross && <g><line x1={X(cross)} x2={X(cross)} y1={Y(enough)} y2={yBot} className="l23-ref one" /><text x={X(cross) + 5} y={yBot - 6} className="l23-tk ref">{`≈ ${gText(cross)} W/K`}</text></g>}
        <circle cx={nowX} cy={nowY} r={7} className="l23-now" />
        <text x={nowX + (nowRight ? 12 : -12)} y={nowY - 10} textAnchor={nowRight ? "start" : "end"} className="l23-tl">{phone ? `${kText(spreadNow)} K` : `your joints: ${gText(gNow)} W/K · ${kText(spreadNow)} K`}</text>
        {pending && <text x={L + 8} y={yTop + 16} className="l23-dim">computing the sweep…</text>}
        {!phone && layout === "tall" && <text x={L} y={H - 12} className="l23-dim">{`Bands: a tenth and half of the one-node swing over the orbit (${kText(swingK)} K), a teaching criterion.`}</text>}
        {phone && <g transform={`translate(10 ${H - 28})`}>
          {series.map((x, k) => <g key={x.id} className={`l23-ss ${x.id}`} transform={`translate(${k * 150} 0)`}><line x1={0} x2={16} y1={-4} y2={-4} className="l23-sline" /><text x={22} y={0} className="l23-dim">{x.short}</text></g>)}
        </g>}
        {phone && <text x={10} y={H - 8} className="l23-dim">{`bands: ⅒ and ½ of the one-node swing (${kText(swingK)} K)`}</text>}
      </svg>
    </div>
  );
}
