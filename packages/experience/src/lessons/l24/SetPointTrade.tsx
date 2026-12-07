"use client";
// What the heater costs and what it buys (lesson 24). Each point is a full coupled day at one
// thermostat set point: across, the heater's energy over the day; up, the battery's coldest
// temperature. Two thermostats: on the battery itself (amber) and on the engine's one node (blue).
// Up and to the left is better: a warmer battery for less energy. The ring is the day on the page.
// Points that land on top of each other (a heater that never switches off) share one label.
import { useId } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";

export interface TradePoint { setC: number; heaterKJ: number; minC: number; safeH: number }
export interface TradeSeries { id: "battery" | "node"; label: string; points: readonly TradePoint[] }
interface G { W: number; H: number; L: number; R: number; T: number; B: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 580, L: 56, R: 24, T: 128, B: 64 },
  wide: { W: 860, H: 404, L: 60, R: 40, T: 100, B: 52 },
  phone: { W: 400, H: 350, L: 38, R: 12, T: 78, B: 50 },
};
const cTxt = (v: number, d = 1) => { const s = v.toFixed(d); return `${Number(s) === 0 ? (0).toFixed(d) : s.replace(/^-/, "−")} °C`; };
const num = (v: number) => (v === 0 ? "0" : String(v).replace("-", "−"));
const nice = (span: number) => { const m = 10 ** Math.floor(Math.log10(span / 4)); return [1, 2, 5, 10].map((k) => k * m).find((s) => span / s <= 6)!; };

export default function SetPointTrade({ series, now, setC, label, pending }: {
  series: readonly TradeSeries[]; now: { heaterKJ: number; minC: number } | null; setC: number; label: string; pending: boolean;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, L, R, T, B } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";

  const pts = series.flatMap((s) => s.points);
  const xs = pts.map((p) => p.heaterKJ).concat(now ? [now.heaterKJ] : [], 0);
  const ys = pts.map((p) => p.minC).concat(now ? [now.minC] : []);
  const x1 = Math.max(10, Math.max(...xs) * 1.04), xStep = nice(x1);
  const xHi = Math.ceil(x1 / xStep) * xStep;
  const yLo0 = ys.length ? Math.min(...ys) : -10, yHi0 = ys.length ? Math.max(...ys) : 10;
  const yStep = nice(Math.max(4, yHi0 - yLo0));
  const yLo = Math.floor((yLo0 - 0.4) / yStep) * yStep, yHi = Math.ceil((yHi0 + 0.4) / yStep) * yStep;
  const X = (v: number) => L + (v / xHi) * (W - L - R);
  const Y = (v: number) => T + (1 - (v - yLo) / (yHi - yLo)) * (H - T - B);
  const xT = []; for (let v = 0; v <= xHi + 1e-9; v += xStep) xT.push(v);
  const yT = []; for (let v = yLo; v <= yHi + 1e-9; v += yStep) yT.push(v);
  const line = (p: readonly TradePoint[]) => p.map((q, i) => `${i ? "L" : "M"}${X(q.heaterKJ).toFixed(1)},${Y(q.minC).toFixed(1)}`).join("");
  // one label per cluster of points closer than 16 px (a saturated heater stacks them)
  const groups = (s: TradeSeries) => {
    const out: TradePoint[][] = [];
    for (const p of s.points) {
      const last = out.at(-1)?.at(-1);
      if (last && Math.hypot(X(p.heaterKJ) - X(last.heaterKJ), Y(p.minC) - Y(last.minC)) < 16) out.at(-1)!.push(p);
      else out.push([p]);
    }
    return out;
  };
  const gText = (gr: TradePoint[]) => (gr.length > 1 ? `set ${num(gr[0]!.setC)} to ${cTxt(gr.at(-1)!.setC, 0)}` : `set ${cTxt(gr[0]!.setC, 0)}`);
  // place each group's label at the first of four spots that stays in the plot and clear of other labels and points
  const placed: { x0: number; x1: number; y0: number; y1: number }[] = [];
  // the curve that runs higher gets its labels above, the other below
  const meanMin = (id: TradeSeries["id"]) => { const p = series.find((x) => x.id === id)?.points ?? []; return p.length ? p.reduce((t, q) => t + q.minC, 0) / p.length : 0; };
  const upper: TradeSeries["id"] = meanMin("battery") >= meanMin("node") ? "battery" : "node";
  const dots = pts.map((p) => [X(p.heaterKJ), Y(p.minC)] as const);
  const labels = phone ? [] : series.flatMap((s) => groups(s).map((gr) => {
    const p = gr.at(-1)!, x = X(p.heaterKJ), y = Y(p.minC), text = gText(gr), w = text.length * 6.4;
    const spots = (s.id === upper ? [[-1, -1], [1, -1], [-1, 1], [1, 1]] : [[1, 1], [-1, 1], [1, -1], [-1, -1]]) as [number, number][];
    for (const [sx, sy] of spots) {
      const tx = x + sx * 9, ty = y + (sy < 0 ? -10 : 18), x0 = sx < 0 ? tx - w : tx, b = { x0, x1: x0 + w, y0: ty - 10, y1: ty + 2 };
      if (b.x0 < L + 2 || b.x1 > W - R - 2 || b.y0 < T + 2 || b.y1 > H - B - 2) continue;
      if (placed.some((q) => b.x0 < q.x1 + 6 && b.x1 + 6 > q.x0 && b.y0 < q.y1 + 2 && b.y1 + 2 > q.y0)) continue;
      if (dots.some(([dx, dy]) => dx > b.x0 - 5 && dx < b.x1 + 5 && dy > b.y0 - 5 && dy < b.y1 + 5)) continue;
      placed.push(b);
      return { id: s.id, key: `${s.id}${p.setC}`, x: tx, y: ty, anchor: sx < 0 ? "end" : "start", text };
    }
    return null;
  })).filter((x) => x !== null);
  const desc = `${label}. ${series.map((s) => `${s.label}: ${s.points.map((p) => `set ${cTxt(p.setC, 0)}, ${p.heaterKJ.toFixed(1)} kJ, coldest ${cTxt(p.minC)}, ${p.safeH.toFixed(1)} h in safe mode`).join("; ")}`).join(". ")}.${now ? ` This page's day: ${now.heaterKJ.toFixed(1)} kJ, coldest ${cTxt(now.minC)}.` : ""}`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l24-tr ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Heater energy against the battery&apos;s coldest temperature, for each set point</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 6 : L} y={phone ? 16 : 22} className="l24-k">{phone ? "Heater energy vs coldest battery" : "What the heater costs, and what it buys"}</text>
        {!phone && <text x={W - 16} y={22} textAnchor="end" className="l24-dim">{label}</text>}
        <g transform={`translate(${phone ? 6 : L} ${phone ? 36 : 48})`}>
          {series.map((s, i) => <g key={s.id} className={`l24-s ${s.id}`} transform={phone ? `translate(${i * 128} 0)` : `translate(${i * 230} 0)`}><line x1={0} x2={18} y1={-4} y2={-4} /><circle cx={9} cy={-4} r={3.5} className="l24-pdot" /><text x={24} y={0}>{phone ? (s.id === "battery" ? "on the battery" : "on the one node") : s.label}</text></g>)}
          {now && <g transform={phone ? "translate(260 0)" : layout === "tall" ? "translate(0 26)" : "translate(480 0)"}><circle cx={7} cy={-4} r={6} className="l24-now" /><text x={19} y={0} className="l24-nowt">{phone ? "this day" : `this day (set ${cTxt(setC, 0)})`}</text></g>}
        </g>
        {!phone && <text x={L} y={layout === "tall" ? 98 : 66} className="l24-dim">each point: a full day at one set point · up and to the left is better</text>}

        {yT.map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} className="l24-grid" /><text x={L - 6} y={Y(v) + 4} textAnchor="end" className="l24-tk">{num(v)}</text></g>)}
        {xT.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} className="l24-grid" /><text x={X(v)} y={H - B + 18} textAnchor="middle" className="l24-tk">{v}</text></g>)}
        <text x={phone ? L : W - R} y={H - B + (phone ? 36 : 38)} textAnchor={phone ? "start" : "end"} className="l24-tk">{phone ? "heater energy over the day, kJ" : "heater energy over the day, kJ"}</text>
        <text x={L} y={T - 10} className="l24-tk">{phone ? "coldest battery, °C" : "the battery's coldest temperature, °C"}</text>

        {series.map((s) => <g key={s.id} className={`l24-s ${s.id}${pending ? " pending" : ""}`}>
          <path d={line(s.points)} className="l24-sline" />
          {s.points.map((p) => <circle key={p.setC} cx={X(p.heaterKJ)} cy={Y(p.minC)} r={phone ? 4 : 5} className="l24-pdot"><title>{`${s.label}, set ${cTxt(p.setC, 0)}: ${p.heaterKJ.toFixed(1)} kJ, coldest ${cTxt(p.minC)}, ${p.safeH.toFixed(1)} h in safe mode`}</title></circle>)}
        </g>)}
        {labels.map((l) => <text key={l.key} x={l.x} y={l.y} textAnchor={l.anchor as "start" | "end"} className={`l24-pl ${l.id}`}>{l.text}</text>)}
        {now && <circle cx={X(now.heaterKJ)} cy={Y(now.minC)} r={10} className="l24-now" />}
        {pending && <text x={L + 8} y={T + 18} className="l24-dim">computing the set points…</text>}
      </svg>
    </div>
  );
}
